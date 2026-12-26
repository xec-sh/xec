---
sidebar_position: 4
sidebar_label: "工作流程"
title: "DAG 工作流程引擎"
description: "具備已驗證相依性、資料傳遞與取消機制的非同步任務"
slug: "/zh-tw/docs/ops/workflow"
locale: "zh-tw"
canonicalId: "ops/workflow"
canonicalSha256: "af01201b244c79c0"
---

# 工作流程引擎 {#workflow-engine}

`Workflow` 會執行非同步任務、將其回傳值傳遞給相依任務，並回報每個任務的結果。在呼叫任何任務之前，它會先驗證重複名稱、未知相依性、循環相依、逾時與重試原則。

## 基本工作流程 {#basic-workflow}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => {
    await ctx.exec`pnpm build`;
    return { artifact: 'dist/' };
  })
  .task('test', async ctx => {
    await ctx.exec('pnpm test');
  }, { dependsOn: ['build'] })
  .task('deliver', async ctx => {
    const { artifact } = ctx.taskOutput('build') as { artifact: string };
    await ctx.exec`rsync -az -- ${artifact} deploy@example.com:/srv/app/`;
  }, { dependsOn: ['test'] })
  .run({ env: { NODE_ENV: 'production' } });

console.log(result.success, result.tasks);
```

`ctx.exec` 使用核心執行引擎。範本字串會跳脫插入的值；一般字串則視為受信任的 Shell 原始碼。兩者皆為非同步執行。非零結束代碼會導致任務失敗。在 0.12.0 中，請將諸如 `ctx.exec(command).stdout` 的同步讀取改寫為 `(await ctx.exec(command)).stdout`。

若要檢視預期的非零結束代碼，請傳入設有 `throwOnNonZeroExit: false` 的一般核心 `Command`：

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('check')
  .task('revision', async ctx => {
    const answer = await ctx.exec({
      command: 'git', args: ['rev-parse', '--verify', 'HEAD'], shell: false,
      throwOnNonZeroExit: false,
    });
    return { initialized: answer.exitCode === 0 };
  }).run();
console.log(result.tasks);
```

所有透過 `ctx.exec` 啟動的命令皆屬於該次任務嘗試。完成判定會等待所有這些命令結束，即使其中有不慎忘記 `await` 的命令 Promise 亦然。未預期的命令失敗會使該次嘗試失效；當失敗屬於預期結果時，請明確使用不拋出例外的命令。

## 資料傳遞 {#data-passing}

`ctx.taskOutput(name)` 會以 `unknown` 型別傳回成功任務的值。請將其限縮為相關任務共用的契約型別。`ctx.vars` 為該次執行的共用應用程式狀態；`ctx.env` 則公開環境變數與宣告的覆寫值。這些機制皆無法取代相依性宣告。

失敗的任務會阻斷其後續相依任務，但獨立的分支仍可完成執行。若 `when` 條件求值為 false，該任務會被標記為已略過，而不會被視為失敗。

## 並行執行 {#parallel-execution}

設定 `parallel: true` 的就緒任務會並行執行；其他就緒任務則依序執行。宣告相依性可防止任務在其輸入尚未就緒前提前啟動。

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('checks')
  .task('install', async ctx => { await ctx.exec`pnpm install --frozen-lockfile`; })
  .task('tests', async ctx => { await ctx.exec`pnpm test`; }, { dependsOn: ['install'], parallel: true })
  .task('types', async ctx => { await ctx.exec`pnpm typecheck`; }, { dependsOn: ['install'], parallel: true })
  .task('build', async ctx => { await ctx.exec`pnpm build`; }, { dependsOn: ['tests', 'types'] })
  .run();
console.log(result.summary);
```

## 條件式執行 {#conditional-execution}

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('preview')
  .task('inspect', async ctx => { await ctx.exec`git status --short`; }, {
    when: ctx => ctx.env['INSPECT'] === 'true',
  }).run({ env: { INSPECT: 'true' } });
```

## 錯誤處理 {#error-handling}

### 全域失敗處理常式 {#global-failure-handler}

組態的 `onFailure` 處理常式會在所有任務底定後執行一次。它擁有獨立且受限的清理範圍，因此原始執行的取消操作不會阻止所需的清理作業。若此處理常式失敗，錯誤會記錄為 `failureHandlerError`，但不會取代原本的任務錯誤。

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => { await ctx.exec`pnpm build`; })
  .onFailure(async (ctx, error) => {
    ctx.log(`Build failed: ${error.message}`);
  }).run();
console.log(result.failureHandlerError);
```

### 發生錯誤時繼續執行 {#continue-on-error}

`continueOnError: true` 允許相依任務在某個任務失敗後繼續執行。該失敗任務的結果仍維持 `status: 'failed'` 並帶有 `continued: true`；摘要統計中仍會計入該次失敗。當僅存在這類明確容許的失敗時，整個執行仍可視為成功。取消操作絕不會被視為可容許的失敗。

### 重試 {#retry}

`retry` 為包含首次執行在內的最大嘗試次數。只有在前一次回呼及其所有命令皆結束後，才會開始下一次重試。請僅對可安全重複執行的操作設定此選項。

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('network-check')
  .task('probe', async ctx => {
    const response = await fetch('https://example.com/health', { signal: ctx.signal });
    await response.body?.cancel();
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  }, { timeout: 5000, retry: 3 })
  .run();
```

## 取消機制 {#cancellation}

將 `signal` 傳遞至 `run`。核心命令會繼承該訊號與該次嘗試的截止期限。函式型任務必須將 `ctx.signal` 傳遞至其自身的非同步作業，並在返回前完成清理。逾時不會讓尚未完成的 JavaScript 憑空消失：執行器會等待該回呼完成，且在它仍在執行期間不會啟動重試。
