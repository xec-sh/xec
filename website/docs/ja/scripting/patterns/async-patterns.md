---
title: "非同期パターン"
description: "Xec を通じた並行処理、キャンセル処理、および依存関係スケジューリング"
slug: "/ja/docs/scripting/patterns/async-patterns"
locale: "ja"
canonicalId: "scripting/patterns/async-patterns"
canonicalSha256: "2510fa2d4ac9b151"
---

# コマンド実行のための非同期パターン {#async-patterns-for-command-execution}

Xec コマンドは `await` 可能（awaitable）です。プロセスの所有権管理には実行エンジンを使用し、その結果の調整には標準の Promise API を使用してください。

## 逐次実行と並列実行 {#sequential-vs-parallel-execution}

### 逐次実行 {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
```

### 並列実行 {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm lint', 'pnpm typecheck'], {
  maxConcurrent: 2,
  timeout: 120_000,
});
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

### 逐次実行と並列実行の組み合わせ {#mixed-sequential-and-parallel}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .step('install', { run: 'pnpm install --frozen-lockfile' })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['test', 'lint'] })
  .run({}, { concurrency: 2 });
if (!result.success) process.exitCode = 1;
```

## Promise 制御パターン {#promise-control-patterns}

### 耐障害性のある実行のための Promise.allSettled {#promiseallsettled-for-resilient-execution}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const outcomes = await Promise.allSettled(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`));
for (const [index, outcome] of outcomes.entries()) {
  if (outcome.status === 'fulfilled') console.log(hosts[index], outcome.value.stdout);
  else console.error(hosts[index], outcome.reason);
}
if (outcomes.some(outcome => outcome.status === 'rejected')) process.exitCode = 1;
```

これは送信されたすべての操作の完了を待機します。`.nothrow()` を使用している場合、履行（fulfilled）された Promise にも失敗した終了コードが含まれる可能性があるため、`result.ok` も併せて確認してください。

### タイムアウトのための Promise.race {#promiserace-for-timeouts}

コマンドには `.timeout()` を通じて期限を設定してください。タイマーをコマンドとレースさせても外側の Promise が解決されるだけで、コマンド自体は実行され続けてしまいます。

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`.timeout('2m');
```

### フォールバックサーバーのための Promise.any {#promiseany-for-fallback-servers}

読み取り操作では冗長化されたエンドポイントへ同時にクエリを送信できます。最初に成功した結果が得られた後、残りの試行をキャンセルして合流（join）させてください。このパターンは、リクエストを安全に並行実行できる場合にのみ使用してください。

```typescript
const endpoints = ['https://a.example.com/health', 'https://b.example.com/health'];
const controller = new AbortController();
const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
const requests = endpoints.map(async endpoint => {
  const response = await fetch(endpoint, { signal });
  if (!response.ok) throw new Error(`${endpoint} returned ${response.status}`);
  return response.text();
});
try {
  console.log(await Promise.any(requests));
} finally {
  controller.abort();
  await Promise.allSettled(requests);
}
```

## 並行数制御 {#concurrency-control}

### 制限付き並列実行 {#limited-parallelism}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const commands = hosts.map(host => ({
  command: 'uptime',
  adapter: 'ssh' as const,
  adapterOptions: { type: 'ssh' as const, host, username: 'deploy' },
}));
const result = await $.parallel.settled(commands, { maxConcurrent: 2, timeout: 30_000 });
if (result.failed.length) throw new AggregateError(result.failed, 'Host checks failed');
```

### バッチ処理 {#batch-processing}

ローリングワークキューには `maxConcurrent` を使用します。次のグループが現在のグループの完全な結果に依存する場合は、バッチバリアが有用です。次のグループを送信する前に、現在のグループを `await` して結果を検査してください。

## 非同期イテレータとジェネレータ {#async-iterators-and-generators}

### 結果をストリーミングするための非同期ジェネレータ {#async-generator-for-streaming-results}

```typescript
import { $ } from '@xec-sh/core';

async function* inspectHosts(hosts: string[]) {
  for (const host of hosts) {
    const result = await $.ssh(`deploy@${host}`)`uptime`.timeout('30s').nothrow();
    yield { host, result };
  }
}
for await (const { host, result } of inspectHosts(['web1.example.com'])) {
  console.log(host, result.ok);
}
```

### 進捗更新のための非同期イテレータ {#async-iterator-for-progress-updates}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`pnpm build`.timeout('5m')) {
  console.log(line);
}
```

イテレータは完全な出力行を順次発行します。コマンドから発生した例外はそのままコンシューマへ伝播されます。

## イベント駆動の非同期パターン {#event-driven-async-patterns}

### 長時間操作のためのイベントエミッタ {#event-emitter-for-long-operations}

Pipeline は型付きの開始、出力、および完了イベントを提供します。タスクの進捗にはそのオブザーバーを使用してください。オブザーバーが失敗した場合、Pipeline は実行をキャンセルして reject します。

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('build')
  .step('build', { run: 'pnpm build', timeout: 300_000 })
  .run({}, {
    onEvent(event) {
      if (event.type === 'step-output') process.stdout.write(event.text);
    },
  });
if (!result.success) process.exitCode = 1;
```

## キュー管理 {#queue-management}

### 優先度付きキュー {#priority-queue}

有限のジョブリストの場合、`$.parallel` に送信する前に優先度でコマンド記述をソートしてください。スケジューラは並行数制限内でディスパッチ順序を保持します。すでに実行中の作業の優先度を再設定するには、アプリケーション固有のスケジューリングが必要です。

## 非同期協調パターン {#async-coordination-patterns}

### リソース制限のためのセマフォ {#semaphore-for-resource-limiting}

1 つのリソースを競合する作業にはスケジューラを共有してください。`$.parallel` の個別の呼び出しは独立した制限を持ちます。プロセスを跨ぐクリティカルセクションには、[Ops](../../ops/index.md) にあるカーネルベースの `withFileLock` ユーティリティを使用できます。

### バリア同期 {#barrier-synchronization}

複数の `dependsOn` エントリを持つ Pipeline ステップは、それらの依存先がすべて正常に完了した後に実行可能になります。失敗すると依存する作業はスキップされ、最終結果にその状態が表示されます。

## 非同期パイプライン {#async-pipelines}

### パイプラインビルダー {#pipeline-builder}

コマンドグラフには [Pipeline](../../ops/pipeline.md) を、型付きのアプリケーションデータを受け渡すタスクには [Workflow](../../ops/workflow.md) を使用してください。どちらも実行前に依存関係を検証します。関数コールバックは自身のキャンセルシグナルを監視する必要があります。

## 非同期ストリーム処理 {#async-stream-processing}

### コマンド出力のための Transform ストリーム {#transform-stream-for-command-output}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';

await $`pnpm build`
  .timeout('5m')
  .stdout(createWriteStream('build.log', { mode: 0o600 }))
  .stderr(process.stderr);
```

ローカルアダプターは書き込み可能なバックプレッシャーと完了を監視します。行変換とキャンセル処理については[ストリーミング](./streaming.md)を参照してください。

## 完全な非同期ワークフローの例 {#complete-async-workflow-example}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('verify')
  .task('revision', async ctx => (await ctx.exec`git rev-parse HEAD`).stdout.trim())
  .task('test', async ctx => {
    ctx.log(`Testing ${String(ctx.taskOutput('revision'))}`);
    return ctx.exec`pnpm test`;
  }, { dependsOn: ['revision'], timeout: 300_000 })
  .run();
if (!result.success) process.exitCode = 1;
```
