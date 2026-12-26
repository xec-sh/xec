---
sidebar_position: 3
title: "本機目標疑難排解"
description: "本機命令執行的常見問題與解決方案"
slug: "/zh-tw/docs/targets/local/troubleshooting"
locale: "zh-tw"
canonicalId: "targets/local/troubleshooting"
canonicalSha256: "be030a803a13e634"
---

# 本機目標疑難排解 {#local-target-troubleshooting}

## 找不到命令 {#command-not-found}

在預設 Shell（`shell: true`）下，缺少命令並不會引發 JavaScript 例外——Shell 會執行並因找不到命令而以 127 結束：

```typescript
import { CommandError } from '@xec-sh/core';

try {
  await $`does-not-exist`;
} catch (error) {
  if (error instanceof CommandError) {
    error.exitCode; // 127
    error.stderr;   // "...: does-not-exist: command not found" (wording varies by shell)
    error.message;  // already includes "127 (command not found)"
  }
}
```

`CommandError` 會查閱常見的結束代碼並將其含義附加到錯誤訊息中，因此您無須為常見代碼（127、126、137、139 等；完整清單見[下方](#exit-codes)）自行維護對照表。

```typescript
const path = await $.which('command-name');       // null if not found
await $.env({ PATH: `/usr/local/bin:${process.env.PATH}` })`command-name`;
await $`/usr/local/bin/command-name`;              // full path
```

在 macOS 上，若 `/opt/homebrew/bin` 尚未加入 `PATH`，位於該目錄下的 Homebrew 二進位檔案是發生此問題的常見原因。下載下來的腳本也可能需要先移除隔離屬性（quarantine attribute）才能執行：`` await $`xattr -d com.apple.quarantine ./script.sh` ``。

## 權限不足 {#permission-denied}

結束代碼 126 表示檔案存在，但不可執行：

```typescript
await $`chmod +x ./script.sh`;
await $`./script.sh`;

// Or invoke the interpreter directly, which doesn't need +x
await $`bash script.sh`;
```

## 工作目錄不存在 {#working-directory-does-not-exist}

```typescript
import { existsSync, mkdirSync } from 'node:fs';

if (!existsSync('/project')) mkdirSync('/project', { recursive: true });
await $.cd('/project')`npm install`;
```

若 `cwd` 不存在，系統會在衍生處理程序（spawn）時才失敗，而非事先檢查——錯誤會以處理程序衍生失敗的形式呈現，而非專用的「目錄無效」錯誤。

## Shell 語法錯誤 {#shell-syntax-errors}

Bash 專屬語法（`[[ ]]`、陣列）在 `/bin/sh` 下執行會失敗。請參閱[可攜性](./shell-config.md#portability)以了解相容於 POSIX 的替代寫法。

## 環境變數 {#environment-variables}

命令一律會繼承 `process.env`；`env` 則會在該基礎上疊加額外的鍵值——沒有辦法以完全空白的環境來啟動命令。

```typescript
await $`echo $HOME`;                            // inherited
await $.env({ MY_VAR: 'value' })`echo $MY_VAR`;  // added
```

如果預期設定的變數未生效，請檢查它是否在 Shell 啟動過程中被覆寫——請參閱[啟動檔案](./shell-config.md#startup-files)。

## 緩衝區與編碼 {#buffer-and-encoding}

可在全處理程序層級設定 `maxBuffer`，或為需要不同上限的命令建立衍生引擎來設定：

```typescript
import { $, configure } from '@xec-sh/core';

configure({ maxBuffer: 100 * 1024 * 1024 });   // every command after this

const generous = $.with({ maxBuffer: 500 * 1024 * 1024 });
await generous`pg_dump mydb`;                   // only this one
```

`encoding` 仍屬於引擎層級設定：請透過 `configure()` 設定。

超過 `maxBuffer`（預設 10MB）會終止該處理程序並拒絕為 `MaxBufferExceededError`，同時攜帶截斷前已收集到的輸出內容：

```typescript
import { MaxBufferExceededError } from '@xec-sh/core';

try {
  await $`cat huge-file`;
} catch (error) {
  if (error instanceof MaxBufferExceededError) {
    error.limit;          // bytes
    error.partialStdout;  // output collected before the kill
  }
}
```

`result.stdout` 一律是經過解碼的文字，對於任意二進位位元組會有失真風險。若需要二進位輸出，請在已等待完成的結果上呼叫 `.buffer()`——它會傳回確切寫入的原始位元組：

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

## 逾時 {#timeouts}

命令預設在 30 秒後逾時：

```typescript
await $`slow-command`.timeout(0);      // disable
await $`slow-command`.timeout('5m');   // duration string
await $`slow-command`.timeout(300000); // same, in milliseconds

import { TimeoutError } from '@xec-sh/core';

try {
  await $`potentially-slow-command`.timeout(5000);
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
}
```

逾時會使用配接器的 `killSignal`（在建立引擎時一次性組態，預設為 `SIGTERM`）終止整個處理程序樹（見下文），而不會採用 `.timeout(duration, signal)` 的第二個參數——本機執行不會參考該參數。

## 終止命令及其子處理程序 {#killing-a-command-and-its-children}

本機命令預設會在各自獨立的處理程序群組中執行。`.kill()`——無論是直接呼叫、由逾時觸發或由 `maxBuffer` 溢位觸發——都會對整個群組以及任何脫離該群組的子處理程序發送訊號，因此 Shell 包裝層（`sh -c 'node server.js'`）無法遺留孤兒處理程序：

```typescript
const p = $`long-running-build`;
process.on('SIGINT', () => p.kill('SIGTERM'));
```

## 結束代碼 {#exit-codes}

`CommandError.exitCode` 為原始結束代碼；錯誤訊息本身已說明了常見代碼的含義：

| 代碼 | 含義 |
|------|---------|
| 2 | Shell 內建命令使用錯誤 |
| 126 | 找到檔案但無法執行 |
| 127 | 找不到命令 |
| 130 | SIGINT (Ctrl-C) |
| 134 | SIGABRT |
| 137 | SIGKILL，通常為 OOM 記憶體不足終止 |
| 139 | 區段錯誤（segmentation fault） |
| 141 | SIGPIPE，讀取端提前關閉 |
| 143 | SIGTERM |

## 錯誤類型 {#error-types}

| 類別 | 拋出時機 |
|-------|-------------|
| `CommandError` | 非零結束代碼 — 包含 `.exitCode`、`.signal`、`.stdout`、`.stderr`、`.command`、`.duration` |
| `TimeoutError` | 超過 `.timeout()` 時間限制 |
| `MaxBufferExceededError` | stdout／stderr 超出 `maxBuffer` 上限 |
| `AdapterError` | 完全無法衍生處理程序（`cwd` 無效、Shell 路徑無效等） |

以上所有類型皆繼承自 `ExecutionError`，其帶有穩定的 `.kind`（例如 `'command-failed'`、`'timeout'`）供條件分支判斷而不必依賴訊息文字，並帶有 `.recoverable` 旗標。

```typescript
import { CommandError, TimeoutError } from '@xec-sh/core';

try {
  await $`deploy.sh`;
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
  else if (error instanceof CommandError) { /* ... */ }
  else throw error;
}
```

使用 `.nothrow()` 可完全略過拋出例外：

```typescript
const result = await $`deploy.sh`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## 偵錯命令 {#debugging-a-command}

在執行每個命令時回顯命令內容：

```typescript
$.verbose = true; // writes "$ <command>" to stderr, credentials masked
```

`result.stdall` 會依實際到達順序合併傳回 stdout 與 stderr——當您需要了解哪個步驟記錄了哪一行輸出時特別實用，分開的 `stdout`/`stderr` 字串會遺失該順序資訊：

```typescript
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

監聽命令生命週期事件，例如用於記錄腳本執行的所有內容：

```typescript
$.on('command:start', ({ command, cwd }) => console.log('>', command, cwd));
$.on('command:complete', ({ command, exitCode, duration }) =>
  console.log('<', command, exitCode, `${duration}ms`));
$.on('command:error', ({ command, error }) => console.error('!', command, error));
```

失敗命令的錯誤訊息已標註其呼叫位置（`at file.ts:42`），因此您無須自行建置呼叫堆疊追蹤機制。

若命令需要在執行過程中即時觀察而非等執行結束後才檢視，請參閱[即時處理程序存取](./overview.md#live-process-access)——`.spawned`、`.child` 與 `.pid` 提供即時的 stdout／stderr 串流與 PID，無須等待命令完成。

## 相關文件 {#related-documentation}

- [本機執行概觀](./overview.md) - 本機執行基礎知識
- [Shell 組態](./shell-config.md) - Shell 設定與引號跳脫
- [錯誤處理](../../scripting/patterns/error-handling.md) - 錯誤處理模式
- [偵錯指南](../../guides/development/debugging.md) - 進階偵錯技巧
