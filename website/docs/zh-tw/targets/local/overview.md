---
sidebar_position: 1
title: "本地目標概觀"
description: "本地命令執行與 shell 環境管理"
slug: "/zh-tw/docs/targets/local/overview"
locale: "zh-tw"
canonicalId: "targets/local/overview"
canonicalSha256: "5dce1d8c754fe0a2"
---

# 本地目標概觀 {#local-target-overview}

本地目標會透過 Node、Bun 與 Deno 皆支援的 `node:child_process` API，直接在執行腳本的機器上執行命令。它是預設目標 — 不需要任何組態即可使用。

```typescript
import { $ } from '@xec-sh/core';

const greeting = await $`echo "Hello, World!"`.text();
console.log(greeting); // "Hello, World!"
```

## 目標組態 {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash   # optional: path to a shell binary, or false to skip the shell
    env:
      NODE_ENV: development
    cwd: /project
```

所有欄位皆為選用；`local` 亦接受 `timeout`、`encoding`、`maxBuffer` 與 `throwOnNonZeroExit`。`shell` 接受布林值或單一可執行檔的路徑 — 不可夾帶額外參數（請參閱 [Shell 組態](./shell-config.md)）。

## 執行模型 {#execution-model}

`LocalAdapter` 在 Node、Bun 與 Deno 上使用同一套處理程序實作。請透過使用對應的可執行檔啟動腳本來選取執行階段。Xec 0.12 移除了 `preferBun` 與 `forceImplementation`；獨立的 Bun 路徑並未實作完整的取消與輸出合約。

OS 層級的選項於建立引擎時組態：

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,
      gid: 1000,
      killSignal: 'SIGTERM',
      forceKillAfterDelay: 1000,
    },
  },
});
```

`uid` 與 `gid` 適用於 Unix 系統。在所有支援的執行階段中，取消、處理程序樹終止、輸出上限與完成狀態皆採用相同的生命週期。已完成的本地取消會回報 `aborted: true`，獨立於原生的結束代碼或訊號之外。

## 環境變數 {#environment-variables}

命令會繼承 `process.env`；以 `env` 傳入的任何項目會依鍵值疊加於其上 — 無法在完全空白的環境中執行命令。

```typescript
await $`echo $HOME`; // current HOME

await $.env({ NODE_ENV: 'production' })`npm run build`; // persists on the returned engine

await $.with({ env: { DEBUG: 'app:*' } })`node app.js`; // this command only
```

## 工作目錄 {#working-directory}

```typescript
$.pwd();                       // directory the engine currently uses
const proj = $.cd('/project'); // returns a new engine rooted there
await proj`npm install`;

await $`pwd`.cwd('/tmp'); // override for a single command -> /tmp

import { within } from '@xec-sh/core';
await within('/project', async () => {
  await $`npm install`;
  await $`npm test`;
}); // reverts afterward
```

## 讀取輸出 {#reading-output}

```typescript
const result = await $`ls -la`;
result.stdout;  // string
result.stderr;  // string
result.stdall;  // stdout and stderr merged in the order they arrived
result.exitCode;
result.ok;      // exitCode === 0 && no signal
```

便捷的讀取方法可直接於待決命令上使用：

```typescript
await $`echo hi`.text();          // trimmed stdout
await $`echo '{"a":1}'`.json();
await $`printf 'a\nb\n'`.lines(); // ['a', 'b']
```

二進位輸出需要使用已 await 結果的 `.buffer()`，它會回傳確切寫入的位元組，而非重新編碼的字串：

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

在長時間執行的命令執行期間逐行串流輸出：

```typescript
for await (const line of $`tail -f app.log`) {
  console.log(line);
}
```

導向（pipe）至另一個命令或串流：

```typescript
await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`npm install`.pipe(process.stdout);

import { createWriteStream } from 'node:fs';
await $`echo content`.pipe(createWriteStream('output.txt'));
```

提供輸入：

```typescript
await $.with({ stdin: 'hello\n' })`cat`;

import { createReadStream } from 'node:fs';
await $.with({ stdin: createReadStream('input.txt') })`wc -l`;
```

## 即時處理程序存取 {#live-process-access}

`` $`cmd` `` 採用延遲執行 — 在被 await、啟動或讀取下列任何即時存取器之前，不會執行任何動作。

```typescript
const p = $`sleep 100`;
p.start(); // begins running, without awaiting

const handle = await p.spawned; // resolves once the process exists
p.pid;     // process id (starts the command if it hasn't already)
p.child;   // ProcessHandle: pid, stdin, stdout, stderr, kill()

p.stdin.write('input\n'); // writable immediately; buffered until the process exists
p.stdin.end();

p.kill('SIGTERM'); // signals the whole process tree, not just the direct child
await p.nothrow();
```

在 POSIX 上，命令預設會在自己的處理程序群組中執行（除非覆寫，否則 `detached: true`），且 `.kill()` 會對該群組以及任何脫離該群組的子孫處理程序發送訊號 — 像 `sh -c 'node server.js'` 這樣的 shell 包裝函式無法使其啟動的處理程序變成孤兒。

## 逾時 {#timeouts}

```typescript
await $`npm install`.timeout(60000);
await $`npm install`.timeout('60s');
```

命令預設在 30 秒後逾時。逾時會以 `TimeoutError` 拒絕（reject），並使用配接器的 `killSignal`（預設為 `SIGTERM`，如上所示於建構時設定）終止處理程序樹。

## 錯誤 {#errors}

預設情況下，非零結束代碼會擲出 `CommandError`（包含 `exitCode`、`signal`、`stdout`、`stderr`、`command`、`duration`）。若要針對單一命令停用此行為，請使用 `.nothrow()`：

```typescript
const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

請參閱[疑難排解](./troubleshooting.md)以了解結束代碼含義與常見失敗原因。

## 相關文件 {#related-documentation}

- [Shell 組態](./shell-config.md) - shell 選取、引號處理、方言
- [本地疑難排解](./troubleshooting.md) - 常見問題與解決方案
- [執行引擎](../../core/execution-engine/overview.md) - 核心執行架構
- [Local Adapter API](../../core/execution-engine/adapters/local-adapter.md) - API 參考文件
