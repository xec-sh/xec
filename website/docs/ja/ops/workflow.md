---
sidebar_position: 4
sidebar_label: "ワークフロー"
title: "DAG ワークフローエンジン"
description: "検証済みの依存関係、データ受け渡し、キャンセル処理を備えた非同期タスク"
slug: "/ja/docs/ops/workflow"
locale: "ja"
canonicalId: "ops/workflow"
canonicalSha256: "af01201b244c79c0"
---

# ワークフローエンジン {#workflow-engine}

`Workflow` は非同期タスクを実行し、その戻り値を依存タスクへ渡し、各タスクの結果を報告します。いずれかのタスクを呼び出す前に、重複した名前、未知の依存関係、循環参照、タイムアウト、およびリトライポリシーを検証します。

## 基本的なワークフロー {#basic-workflow}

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

`ctx.exec` はコア実行エンジンを使用します。テンプレートは置換された値をエスケープし、文字列は信頼されたシェルソースとして扱われます。どちらも非同期です。ゼロ以外の終了コードはタスクを失敗させます。0.12.0 では、`ctx.exec(command).stdout` のような同期的な読み取りを `(await ctx.exec(command)).stdout` に置き換えてください。

想定されるゼロ以外の終了コードを検査するには、`throwOnNonZeroExit: false` を設定した通常のコア `Command` を渡します:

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

`ctx.exec` で開始されたすべてのコマンドはそのタスク試行に属します。うっかり await し忘れたコマンドの Promise を含め、完了処理はそれらの終了を待機します。予期しないコマンド失敗はその試行を無効にします。失敗が想定される結果である場合は、例外を投げない明示的なコマンドを使用してください。

## データの受け渡し {#data-passing}

`ctx.taskOutput(name)` は成功したタスクの値を `unknown` として返します。それらのタスク間で共有されている契約に合わせて型を絞り込んでください。`ctx.vars` は実行全体で共有されるアプリケーション状態であり、`ctx.env` は環境変数および宣言された上書きを公開します。これらは依存関係の宣言を置き換えるものではありません。

失敗したタスクはその子孫タスクをブロックしますが、独立したブランチは引き続き完了できます。`when` 条件が偽となった場合はタスクがスキップされ、失敗としては扱われません。

## 並列実行 {#parallel-execution}

実行可能な状態のタスクのうち `parallel: true` が設定されているものは並行して実行され、それ以外の実行可能なタスクは順次実行されます。依存関係を宣言することで、入力が確定する前にタスクが開始されるのを防げます。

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

## 条件付き実行 {#conditional-execution}

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('preview')
  .task('inspect', async ctx => { await ctx.exec`git status --short`; }, {
    when: ctx => ctx.env['INSPECT'] === 'true',
  }).run({ env: { INSPECT: 'true' } });
```

## エラーハンドリング {#error-handling}

### グローバル失敗ハンドラー {#global-failure-handler}

設定された `onFailure` ハンドラーは、すべてのタスクが確定（settle）した後に一度だけ実行されます。独立した境界付きクリーンアップスコープを持つため、元の実行がキャンセルされても要求されたクリーンアップは妨げられません。このハンドラーの失敗は `failureHandlerError` として記録され、元のタスクエラーを置き換えることはありません。

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => { await ctx.exec`pnpm build`; })
  .onFailure(async (ctx, error) => {
    ctx.log(`Build failed: ${error.message}`);
  }).run();
console.log(result.failureHandlerError);
```

### エラー時に続行 {#continue-on-error}

`continueOnError: true` を指定すると、失敗したタスクの後続の依存タスクを続行できます。その結果は `continued: true` が付いた `status: 'failed'` のままとなり、サマリーでも失敗数にカウントされます。これらの明示的に許容された失敗があっても、実行全体としては成功になり得ます。キャンセルは許容された失敗として扱われることは決してありません。

### リトライ {#retry}

`retry` は初回を含む最大試行回数です。リトライは、前のコールバックとそのコマンドがすべて終了した後にのみ開始されます。安全に繰り返せる操作に対してのみ設定してください。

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

## キャンセル {#cancellation}

`run` に `signal` を渡します。コアコマンドはそのシグナルと試行デッドラインを継承します。関数タスクは自身の非同期処理に `ctx.signal` を渡し、戻る前にクリーンアップを完了する必要があります。タイムアウトしても未完了の JavaScript 処理が消えるわけではありません。ランナーはコールバックの終了を待機し、実行中である間は次のリトライを開始しません。
