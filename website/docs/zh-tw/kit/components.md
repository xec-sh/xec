---
title: "元件"
description: "日誌輸出、提示框、方框、旋轉指示器、進度條與任務執行器"
slug: "/zh-tw/docs/kit/components"
locale: "zh-tw"
canonicalId: "kit/components"
canonicalSha256: "705830610748e213"
---

# 元件 {#components}

輸出元件採用與提示介面一致的視覺風格：左側導引線、主題化符號，以及支援 ASCII 備援的 Unicode 顯示。

## log {#log}

分級的單行輸出。

```typescript
import { log } from '@xec-sh/kit';

log.info('Processing...');
log.success('Complete');
log.warn('Caution');
log.error('Failed');
log.step('Step 1');
log.message('Plain line');
```

每個層級會從主題中取得對應的符號（`info`、`success`、`warning`、`error` 角色）。

## intro / outro / cancel {#intro--outro--cancel}

開啟並結束一段提示流程：

```typescript
import { intro, outro, cancel } from '@xec-sh/kit';

intro('create-app');       // title at the top of the flow
// ... prompts ...
outro('Done');             // closing line
// or, on cancellation:
cancel('Operation cancelled.');
```

## note / box {#note--box}

帶邊框的訊息區塊。兩者皆接受 `(message, title?, opts?)`：

```typescript
import { note, box } from '@xec-sh/kit';

note('Remember to commit', 'Reminder');   // rounded, fits content
box('Boxed content', 'Title');            // full-width box
```

## spinner {#spinner}

```typescript
import { spinner } from '@xec-sh/kit';

const s = spinner();
s.start('Loading...');
// ... work ...
s.stop('Done');
```

回傳物件包含：`start(msg)`、`stop(msg)`、`error(msg)`、`cancel(msg)`、用於執行中途更新文字的 `message(msg)`、`clear()` 以及 `isCancelled`。

選項：

```typescript
import { spinner } from '@xec-sh/kit';

const controller = new AbortController();
spinner({
  signal: controller.signal,
  enabled: !process.argv.includes('--json'),
  output: process.stderr,
  style: 'circle',        // braille (default) | circle | dots | line | arrow | binary | moon
  indicator: 'timer',     // 'dots' (default) animates dots; 'timer' shows elapsed time
  cancelMessage: 'Stopped',
  errorMessage: 'Failed',
  onCancel: () => controller.abort(),
});
```

`enabled: false` 會停用繪製、計時器、輸入與程序監聽器，同時保留指示器的方法介面。這適合用於安靜模式與機器輸出命令。

自訂動畫可直接傳入 `frames: string[]` 與 `delay: number`。管線（pipe）與 CI 輸出會使用附加式進度並搭配週期性心跳訊息。`accessible: true` 同樣會在終端機中選用純附加式文字。傳入 `input`、`output` 與 `signal` 可將指示器連接至其所屬操作。`stop` 回報成功、`error` 回報失敗，而 `cancel` 回報取消。每種結束狀態都會還原終端機並移除其監聽器。

## progress {#progress}

具備與 spinner 相同生命週期並額外提供 `advance` 的進度條：

```typescript
import { progress } from '@xec-sh/kit';

const bar = progress({ max: 100, size: 40, style: 'heavy' });  // light | heavy | block
bar.start('Downloading');
bar.advance(30);                  // +30 of max
bar.advance(20, 'Still going');   // step and new message
bar.stop('Downloaded');
```

## tasks {#tasks}

執行一組函式清單，每個函式各自擁有獨立的 spinner：

```typescript
import { tasks } from '@xec-sh/kit';

await tasks([
  {
    title: 'Installing dependencies',
    task: async (message) => {
      // message('...') updates the spinner line
      await $`pnpm install --frozen-lockfile`.quiet();
      return 'Installed';          // becomes the completion message
    },
  },
  {
    title: 'Optional verification',
    enabled: false,
    task: async () => { await $`pnpm typecheck`.quiet(); },
  },
]);
```

## taskLog {#tasklog}

位於標題底下的即時日誌區塊，在任務進行時顯示輸出，完成時則收合並保留摘要：

```typescript
import { taskLog } from '@xec-sh/kit';

const t = taskLog({ title: 'Running tests', limit: 10 });  // show last 10 lines
t.message('test one passed');
t.message('test two passed');
t.success('Tests passed');       // collapses the log; pass { showLog: true } to keep it
// t.error('Tests failed');      // failure keeps the log visible by default
```

在 CI、管線或無障礙模式下，每則訊息會立即輸出，並在完成時加入一次結果。`limit` 用於限制即時終端機檢視區的行數。`retainLog` 則會在最終終端機報告中保留較舊的檢視區內容。

```typescript
import { taskLog } from '@xec-sh/kit';

const task = taskLog({ title: 'Build', output: process.stderr });
const compile = task.group('TypeScript');
compile.message('Compil', { raw: true });
compile.message('ed 12 modules\n', { raw: true });
compile.success('Types checked');
task.success('Build complete');
```

原始片段會在其群組內合併。標題與資料中的終端機控制命令會被移除，同時保留顯示樣式；無障礙輸出則連同樣式一併移除。

## stream {#stream}

將非同步可疊代物件（async iterable）以提示風格寫入終端機 — 非常適合將程序輸出管線化並呈現與 Kit 一致的外觀：

```typescript
import { stream } from '@xec-sh/kit';

async function* lines() {
  yield 'Build started\n';
  yield 'Build finished\n';
}

await stream.info(lines(), { output: process.stderr, withGuide: false, spacing: 0 });
```

`stream.message`、`info`、`success`、`step`、`warn`/`warning` 與 `error` 接受與 `log` 相同的輸出、導引線、間距與無障礙選項。每個資料塊皆為純文字，因此在需要換行的位置請包含換行字元。輸出也會依據目標端寬度自動換行，同時保留跨越資料塊分割的 Unicode 字素（grapheme）與樣式。

回傳的 Promise 會等待寫入目標完成，並在來源或目標發生錯誤時拒絕（reject）。提前結束會關閉來源疊代器。系統會在每個輸入資料塊之間檢查取消狀態，因此請將相同的 `AbortSignal` 傳遞給可能等待 I/O 的產生端。控制字串酬載會使用有限記憶體以漸進方式丟棄。

## 另請參閱 {#see-also}

- [提示元件](./prompts.md)
- [表格](./table.md)
- [色彩與主題](./theming.md)
