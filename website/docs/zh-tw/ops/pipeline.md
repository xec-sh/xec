---
sidebar_position: 3
sidebar_label: "管線（Pipeline）"
title: "CI/CD 管線引擎"
description: "使用 Pipeline 類別進行循序與並行步驟執行"
slug: "/zh-tw/docs/ops/pipeline"
locale: "zh-tw"
canonicalId: "ops/pipeline"
canonicalSha256: "5a4ca4271de47010"
---

# 管線引擎 {#pipeline-engine}

定義具備相依性 DAG、矩陣建置（matrix builds）、條件式執行與重試機制的多步驟 CI/CD 管線。

## 基本管線 {#basic-pipeline}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .env({ NODE_ENV: 'test' })
  .step('install', { run: 'pnpm install' })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['lint', 'test'] })
  .run();

console.log(result.summary); // { total: 4, passed: 4, failed: 0, skipped: 0 }
```

## 功能特色 {#features}

### 相依性 {#dependencies}
步驟僅會在所相依的步驟完成後才執行：

```typescript
import { Pipeline } from '@xec-sh/ops';

await Pipeline.create('build')
  .step('a', { run: 'echo a' })
  .step('b', { run: 'echo b', dependsOn: ['a'] })
  .step('c', { run: 'echo c', dependsOn: ['a'] })  // b and c can run in parallel
  .step('d', { run: 'echo d', dependsOn: ['b', 'c'] }) // waits for both
  .run({}, { concurrency: 2 });
```

### 矩陣建置 {#matrix-builds}
針對每組參數組合執行相同的步驟。矩陣數值會轉為環境變數。當不同變體（variant）需要不同的 Node 版本或作業系統時，請在命令中明確選取對應的執行時期或遠端目標。

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('test', {
    run: 'pnpm test',
    matrix: {
      node: ['22', '24'],
      os: ['linux', 'macos'],
    },
  })
  // Creates four parameter combinations on the current executor.
  .run();
```

### 命令環境變數 {#command-environment}

預設情況下，命令會依序接收宣告於管線（pipeline）、執行（run）、矩陣變體（matrix variant）、步驟（step）與命令本身（command）上的變數。請使用步驟的 `env` 來將變數傳遞至 SSH 目標。本地命令同時也會繼承本地程序的環境變數。條件判斷與函式步驟皆在本地執行，並可透過 `ctx.env` 讀取主機變數。

**0.13.0 API** 在本地 `Command` 物件上新增了 `envMode: 'replace'` 選項。啟用時僅會將該命令自身的 `env` 傳遞給子程序；若省略 `env` 則代表空對應表。管線／執行／矩陣／步驟變數、引擎預設值、環境繼承變數以及 `preferLocal` 的 PATH 擴充皆會被排除。當需要依名稱解析執行檔時，請明確提供 `PATH`。shell 或啟動的工具仍可能會建立自己的變數；此選項僅控制程序輸入，而非作業系統層級的沙箱。遠端配接器會拒絕環境取代，而不會宣稱能夠清空 SSH 工作階段、容器或 Pod 的環境變數。此為函式庫命令選項，並非 YAML 任務欄位。預設的合併行為維持不變。

### 條件式執行 {#conditional-execution}
依據執行時期條件略過特定步驟：

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('deploy', {
    run: 'pnpm deploy',
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'feature' }); // skipped
```

### 重試 {#retry}
現行原始碼會在派送執行前驗證所有步驟。嘗試次數必須是正的安全整數，步驟的逾時時間必須是以毫秒為單位的正整數，重試前的等候時間必須大於或等於 0。命令本身的 `run.timeout` 會覆寫步驟的逾時設定，也支援 `'1.5s'` 等 Core 的時間長度格式。在命令上將此值設為 0 即可停用該命令的執行時限。逾時時間和等候時間的上限皆為 2,147,483,647 毫秒。

僅對副作用可安全重複執行的步驟啟用重試。此原則僅會重複執行失敗的步驟，並不會核對先前結果不確定的遠端副作用：

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('e2e', {
    run: 'pnpm test:e2e',
    retry: { maxAttempts: 3, delay: 5000 },
  })
  .run();
```

### 失敗後繼續 {#continue-on-error}
僅在可接受失敗的情境下使用 `continueOnError`。設有此選項的步驟可在相依步驟失敗後繼續執行。若其自身的所有嘗試皆失敗，管線會記錄 `continued: true` 與該錯誤資訊，並在相依性檢查中將該步驟視為成功。然而，取消操作（cancellation）仍會立即停止執行。

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('lint', {
    run: 'pnpm lint',
    continueOnError: true,
  })
  .run();
```

### 函式步驟 {#function-steps}
使用 TypeScript 函式取代 shell 命令：

```typescript
import * as fs from 'node:fs/promises';
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('validate', {
    run: async (ctx) => {
      const config = JSON.parse(await fs.readFile('config.json', { encoding: 'utf8', signal: ctx.signal }));
      if (!config.version) throw new Error('Missing version');
    },
  })
  .run();
```

## 執行內容 {#context}

在條件判斷與函式步驟中可存取管線執行內容（context）：

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('release')
  .env({ CI: 'true' })
  .step('deploy', {
    run: async (ctx) => {
      console.log(ctx.env['CI']);        // 'true'
      console.log(ctx.branch);        // from run() options
      console.log(ctx.outputs);       // step outputs
    },
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'main', commit: 'abc123' });
```

## 可觀測且可取消的執行機制 {#observable-cancellable-execution}

命令採用非同步的 Xec 執行引擎。明確設定 `concurrency` 可讓互不相依的步驟群組並行運作；預設值為 1。矩陣變體會共用所屬群組的執行槽並循序執行。整個圖表會在執行前先經過驗證：重複名稱、未知相依性以及循環相依皆會引發錯誤。

```typescript
import { Pipeline } from '@xec-sh/ops';

const controller = new AbortController();
const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck' })
  .step('tests', { run: 'pnpm test' })
  .run({}, {
    concurrency: 2,
    signal: controller.signal,
    outputLimit: 64 * 1024,
    onEvent: async (event) => {
      // step-start, step-output and step-complete, with timestamps and attempts.
      // Await your journal here: observer failures cancel and reject the run.
      console.log(event);
    },
  });
console.log(result.status); // success | failed | cancelled
```

每個步驟會為每個輸出串流保留有上限的 UTF-8 輸出結尾片段；`outputTruncated` 會標示是否有內容被省略。串流觀察者（stream observers）會以背壓（backpressure）機制接收所有資料區塊。輸出大量日誌的命令並不會僅因保留的日誌緩衝區已滿而失敗。請依據主機端自身的原則來持久化保存或遮罩敏弱輸出內容。

**在現行原始碼中**，失敗的步驟會將略過狀態傳播給宣告在它之前的相依步驟。保留的輸出結尾只會包含完整的字元，當最後一個字元超出位元組上限時，該結尾可能為空字串。兩個輸出串流可能會並行通知觀察者。即使其中一個串流提早關閉，步驟完成時仍會等待兩個串流及其所有尚未完成的回呼執行完畢。第一個發生的觀察者錯誤會使整次執行拒絕（reject）。

觀察者收到的步驟完成通知包含一份快照。修改快照不會影響已記錄的輸出或相依性檢查。等候 `step-start` 觀察者處理完畢時，若透過執行內容或執行選項取消執行，該次嘗試就不會啟動。

字串命令會透過 shell 執行。`Command` 物件預設採用直接執行，因此當數值必須保持為純資料時，請使用 `{ command: process.execPath, args: ['script.mjs', userInput] }`。`execute` 可用來提供主機端既有的 Xec 執行引擎。

當主機端回傳完整的 Core 執行結果時，現行原始碼除了檢查結束代碼，還會檢查 `ok`、`signal` 和 `aborted`。即使輸出串流提早關閉，步驟仍會保留終止訊號。若命令回報已取消，管線就不會重試該步驟，也不會將該步驟視為成功而繼續執行。`Command` 物件本身的 `signal` 在派送前、執行期間及等候重試的整段期間都有效。透過此訊號要求中止時，該步驟會取消，其他獨立步驟仍可執行。

取消操作會停止接納後續步驟，並等待執行中的執行器結束。函式步驟必須主動配合 `ctx.signal`；JavaScript 函式無法在其宿主程序內被安全地強制終止。針對使用者撰寫的腳本，請使用下方介紹的獨立程序 API。遠端取消會向 SSH 通道發送訊號；但若遠端工作已背景常駐化（daemonized）或忽略訊號，則無法保證它一定停止。重試任何副作用前請先驗證其狀態。重試機制要求步驟必須具備冪等性（idempotent）。`cache` 目前仍為保留欄位，尚不會快取執行結果。

## 在獨立程序中執行 TypeScript 腳本 {#typescript-scripts-in-a-separate-process}

```typescript
import { Pipeline, prepareScript } from '@xec-sh/ops';

const script = await prepareScript(
  'const result = await $target`uname -s`; console.log(result.stdout);',
  { cwd: process.cwd(), params: { environment: 'staging' } },
);
try {
  const result = await Pipeline.create('inspect')
    .step('script', { run: script.command, timeout: 30_000 })
    .run();
  if (!result.success) throw new Error(result.steps[0]?.stderr);
} finally {
  await script.dispose();
}
```

`prepareScript` 會透過現有的載入器編譯 TypeScript 並為 Xec 提供一條可執行命令，而不會在呼叫端程序內直接求值執行該原始碼。腳本會收到 `$`、`$target`、`params`、`args`、`argv`、`__filename` 與 `__dirname`。`$` 指向本地主機。當指定 `target: { type: 'ssh', host, username, hostKeyChecking: 'strict' }` 時，`$target` 會指向該 SSH 主機，而腳本編排與 JavaScript 檔案系統操作則維持在本地端執行。

原始碼會存放在 `cwd` 底下的私有暫存目錄中，以允許正常的專案模組解析。相關相依套件必須已經事先安裝完成。命令結束後（包含遭到取消時），請務必呼叫 `dispose()`；若宿主程序崩潰，則可能會留下暫存目錄需由管理員清理。參數與 SSH 憑證皆透過 stdin 傳遞，而非命令列引數，且不會建立任何憑證檔案。這僅屬於程序隔離，**而非安全性沙箱**：該腳本仍擁有呼叫端作業系統使用者的相同權限。由 AI 代理或不受信任來源撰寫的程式碼，仍需要外部沙箱與獨立授權的執行邊界。
