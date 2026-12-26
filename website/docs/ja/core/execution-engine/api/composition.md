---
title: "コンポジション"
description: "実行プリミティブを組み合わせてワークフローを構築する"
slug: "/ja/docs/core/execution-engine/api/composition"
locale: "ja"
canonicalId: "core/execution-engine/api/composition"
canonicalSha256: "938ff5fc2ee2c370"
---

# コンポジション {#composition}

コンポジションにより、シンプルで再利用可能なコンポーネントを組み合わせて高度な自動化パターンを構成し、複雑な実行ワークフローを構築できます。

## 概要 {#overview}

型付きのターゲットコンテキスト、遅延コマンド、パイプ、および制限付きの並列バッチを組み合わせます。依存関係を持つワークフローには Xec タスクを再利用してください。以下の各例では、それぞれに必要な入力を定義しています。

## 関数コンポジション {#function-composition}

### 基本的なコンポジション {#basic-composition}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function production(engine: CallableExecutionEngine) {
  return engine.env({ NODE_ENV: 'production' }).timeout('2m');
}
await production($)`pnpm build`;
```

### コマンドファクトリ {#command-factories}

```typescript
// Create reusable command factories
function createBuildCommand(env: string) {
  return $`npm run build`
    .env({ NODE_ENV: env })
    .timeout(60000)
    .cwd('/app');
}

// Use factories
await createBuildCommand('production');
await createBuildCommand('staging');

// Parameterized factories
function createDeployCommand(options: {
  environment: string;
  region: string;
  version: string;
}) {
  return $`deploy.sh`
    .env({
      ENVIRONMENT: options.environment,
      AWS_REGION: options.region,
      VERSION: options.version
    })
    .timeout(300000);
}
```

## パイプラインコンポジション {#pipeline-composition}

### 線形パイプライン {#linear-pipelines}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(input: string) {
  let pipeline: ProcessPromise = $.with({ stdin: input })`jq '.items[] | select(.active)'`;
  pipeline = pipeline.pipe($`jq -s length`);
  return pipeline.json<number>();
}

console.log(await runPipeline(JSON.stringify({ items: [{ active: true }] })));
```

### 分岐パイプライン {#branching-pipelines}

```typescript
import { $ } from '@xec-sh/core';

const input = JSON.stringify({ items: [1, 2, 3] });
const [formatted, count] = await Promise.all([
  $.with({ stdin: input })`jq .`.text(),
  $.with({ stdin: input })`jq '.items | length'`.json<number>(),
]);
console.log(formatted, count);
```

## 並列コンポジション {#parallel-composition}

### 同時実行 {#concurrent-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const servers = ['web-1.example.com', 'web-2.example.com'];
const probes = servers.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow());
const outcomes = await parallel(probes, { maxConcurrent: 3 });
outcomes.results.forEach((result, index) => console.log(servers[index], result));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Service checks failed');
```

### ファンアウト／ファンイン {#fan-outfan-in}

```typescript
import { $, parallel, type ProcessPromise } from '@xec-sh/core';

async function sumBatches(values: number[]) {
  const batches: ProcessPromise[] = [];
  for (let offset = 0; offset < values.length; offset += 10) {
    batches.push($.with({ stdin: JSON.stringify(values.slice(offset, offset + 10)) })`jq add`);
  }
  const outcomes = await parallel(batches, { maxConcurrent: 4 });
  if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Batch failed');
  return outcomes.succeeded.reduce((total, result) => total + result.json<number>(), 0);
}

console.log(await sumBatches([1, 2, 3]));
```

## 順次コンポジション {#sequential-composition}

### 順序付き操作 {#ordered-operations}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

### 依存関係のある操作 {#dependent-operations}

```typescript
import { $ } from '@xec-sh/core';

const revision = (await $`git rev-parse HEAD`.text()).trim();
await $`pnpm build`.env({ SOURCE_REVISION: revision });
await $`pnpm test`;
```

## 条件付きコンポジション {#conditional-composition}

### 実行時の分岐 {#runtime-branching}

```typescript
import { $ } from '@xec-sh/core';

async function check(options: { build: boolean; integration: boolean }) {
  if (options.build) await $`pnpm build`;
  await $`pnpm test:unit`;
  if (options.integration) await $`pnpm test:integration`;
}
await check({ build: true, integration: process.env.CI === 'true' });
```

### ストラテジーパターン {#strategy-pattern}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type Target = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;
const inspect = (target: Target) => target`node --version`.text();

console.log(await inspect($.local()));
console.log(await inspect($.ssh({ host: 'worker.example.com', username: 'deploy' })));
console.log(await inspect($.docker('worker')));
```

## 高階コンポジション {#higher-order-compositions}

### コマンドデコレータ {#command-decorators}

```typescript
import { $ } from '@xec-sh/core';

async function measure<T>(name: string, command: PromiseLike<T>): Promise<T> {
  const started = performance.now();
  try {
    return await command;
  } finally {
    console.log(name, performance.now() - started);
  }
}
await measure('build', $`pnpm build`);
```

### モナディックコンポジション {#monadic-composition}

```typescript
import { $ } from '@xec-sh/core';

const config = await $`cat config.json`.json<{ database: { host: string } }>();
console.log(config.database.host);
```

出力メソッドは `then`、`catch`、`finally` で合成できる Promise を返します。ジェネリックな JSON 型は期待されるデータ構造を記述します。信頼できないソースからのデータは、使用する前に検証してください。

## ワークフローコンポジション {#workflow-composition}

### 複雑なワークフロー {#complex-workflows}

```yaml
tasks:
  install:
    command: pnpm install --frozen-lockfile
  build:
    dependsOn: [install]
    command: pnpm build
  test:
    dependsOn: [build]
    command: pnpm test
  check:
    dependsOn: [test]
    command: pnpm lint
```

## ベストプラクティス {#best-practices}

### 推奨事項 ✅ {#dos-}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configureBuild(engine: CallableExecutionEngine, cwd: string) {
  return engine.cd(cwd).env({ NODE_ENV: 'production' }).timeout('2m');
}

await configureBuild($, '/srv/app')`pnpm build`;
```

### 非推奨事項 ❌ {#donts-}

依存関係の順序付けは Xec タスクに、データ変換は小さな型付き関数に保ってください。コマンドの失敗はそのまま保持し、失敗した操作を特定できるようにします。トランスポートの結果が不明な状態でデプロイを再実行する場合は、実際の状態を確認する必要があります。

## 実装の詳細 {#implementation-details}

コマンド設定、パイプライン実行、および結果処理はコアエンジンによって実装されています。依存関係のスケジューリングは Xec タスクが担います。上記のタスクグラフは `xec run check` で実行できます。

## 関連項目 {#see-also}

- [実行 API](/ja/docs/core/execution-engine/api/execution-api)
- [チェーン](/ja/docs/core/execution-engine/api/chaining)
- [並列実行](/ja/docs/core/execution-engine/performance/parallel-execution)
- [エラーハンドリング](/ja/docs/core/execution-engine/features/error-handling)
