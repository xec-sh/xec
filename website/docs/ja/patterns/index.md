---
title: "一般的なパターンとベストプラクティス"
description: "Xec による自動化の設計パターンとベストプラクティス"
slug: "/ja/docs/patterns"
locale: "ja"
canonicalId: "patterns/index"
canonicalSha256: "137b490295cc5fa4"
---

# 一般的なパターンとベストプラクティス {#common-patterns--best-practices}

## 概要 {#overview}

このセクションでは、Xec を用いて堅牢な自動化を構築するための一般的なパターン、ベストプラクティス、および設計アプローチについて解説します。

## パターンカテゴリ {#pattern-categories}

### 実行パターン {#execution-patterns}
- [エラーハンドリング](../guides/advanced/error-handling.md) - 堅牢なエラー管理
- [並列実行](../core/execution-engine/performance/parallel-execution.md) - コマンドの並行実行
- [非同期パターン](../scripting/patterns/async-patterns.md) - async/await の活用

### ターゲットパターン {#target-patterns}
- [マルチターゲット実行](../guides/infrastructure/multi-environment.md#running-one-step-against-many-targets) - 複数ホストに対する単一ステップの実行
- [ターゲット失敗の処理](../guides/infrastructure/multi-environment.md#naming-which-target-failed) - 失敗の正確な把握とロールアウトの早期停止
- [マルチステージパイプライン](../guides/infrastructure/multi-environment.md#stages-that-depend-on-each-other) - 相互に依存するステージ

### データパターン {#data-patterns}
- [ストリーム処理](../scripting/patterns/streaming.md) - リアルタイムデータ処理
- [ファイル操作](../core/execution-engine/features/file-operations.md) - 環境横断のファイル管理
- [シークレット管理](../commands/built-in/secrets.md) - 安全な認証情報の取り扱い

### ワークフローパターン {#workflow-patterns}
- [コマンドのチェイン](../scripting/patterns/chaining.md) - メソッドチェインパターン
- [エラーハンドリング](../scripting/patterns/error-handling.md) - try/catch パターン
- [タスク自動化](../guides/automation/first-automation.md) - 自動化ワークフローの構築

### 統合パターン {#integration-patterns}
- [CI/CD 統合](../guides/automation/ci-cd-pipelines.md) - パイプラインの自動化
- [データベース操作](../recipes/development/database-setup.md) - データベースの自動化
- [コンテナオーケストレーション](../guides/infrastructure/container-orchestration.md) - Docker / Kubernetes パターン
- [デプロイ自動化](../guides/automation/deployment.md) - デプロイパターン

## クイック例 {#quick-examples}

### エラーハンドリングパターン {#error-handling-pattern}

```typescript
import { retry } from '@xec-sh/ops';

// Retry a read-only probe. A deployment retry needs its own idempotency contract.
async function probeWithRetry(host: string) {
  return retry(() => $.ssh({ host, username: 'deploy' })
    `curl --fail --silent http://localhost:3000/health`.timeout(5000), {
      maxAttempts: 3,
      initialDelay: 1000
    });
}
```

### 並列実行パターン {#parallel-execution-pattern}

```typescript
// Execute commands across multiple targets in parallel
async function healthCheckAll(targets: string[]) {
  const results = await Promise.allSettled(
    targets.map(async target => {
      const result = await $.ssh(target)`
        echo "=== System Health ===" &&
        uptime &&
        df -h / &&
        free -m &&
        systemctl status app
      `.nothrow();

      return {
        target,
        healthy: result.exitCode === 0,
        output: result.stdout,
        error: result.stderr
      };
    })
  );

  // Process results
  const summary = results.map((result, i) => {
    if (result.status === 'fulfilled') {
      return result.value;
    } else {
      return {
        target: targets[i],
        healthy: false,
        error: result.reason
      };
    }
  });

  return summary;
}
```

### パイプラインパターン {#pipeline-pattern}

```typescript
// Build a data processing pipeline
async function processLogs(logFile: string) {
  const lines = await $`
    cat ${logFile} |
    grep ERROR |
    awk '{print $1, $2, $NF}' |
    sort |
    uniq -c |
    sort -rn |
    head -20
  `.lines();

  return lines.map(line => {
    const [count, date, time, error] = line.trim().split(/\s+/);
    return { count: parseInt(count), date, time, error };
  });
}
```

### 状態管理パターン {#state-management-pattern}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('validate')
  .step('types', { run: 'npm run typecheck' })
  .step('tests', { run: 'npm test', dependsOn: ['types'] })
  .step('build', { run: 'npm run build', dependsOn: ['tests'] })
  .run();
console.log(result.steps.map(({ name, success, duration }) => ({ name, success, duration })));
if (!result.success) throw new Error('Validation failed');
// This result is an in-memory report, not durable deployment or rollback state.
```

### ストリーム処理パターン {#stream-processing-pattern}

```typescript
import { createInterface } from 'node:readline';
import { createReadStream } from 'node:fs';

async function inspectLogs(file: string) {
  const input = createReadStream(file, { encoding: 'utf8' });
  const lines = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      if (!line.trim()) continue;
      const entry: unknown = JSON.parse(line);
      if (typeof entry !== 'object' || entry === null || !('level' in entry)) {
        throw new Error('Invalid log entry');
      }
      if (entry.level === 'error') console.error(entry);
    }
  } finally {
    lines.close();
    input.destroy();
  }
}
```

## ベストプラクティス {#best-practices}

### 1. エラーハンドリング {#1-error-handling}

想定内の失敗を処理しつつ、想定外の失敗はそのまま保持します。

```typescript
// Ordinary execution throws on a nonzero exit; preserve that failure.
try {
  await $`npm run deploy`;
} catch (error) {
  console.error('Deployment failed:', error instanceof Error ? error.message : String(error));
  // Invoke recovery only when its application-specific preconditions are known.
  throw error;
}

// Use nothrow only when the exit code is an expected decision input.
const test = await $`npm test`.nothrow();
if (!test.ok) throw new Error(`Tests exited ${test.exitCode}`);
```

### 2. リソース管理 {#2-resource-management}

リソースは必ずクリーンアップします。

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Dispose an engine that this function owns, not a derivative of shared global $.
const engine = new ExecutionEngine();
try {
  await engine.execute({ command: 'node --version' });
} finally {
  await engine.dispose();
}
```

### 3. タイムアウト設定 {#3-timeout-configuration}

適切なタイムアウトを設定します。

```typescript
import { config } from '@xec-sh/ops';

await config.load();
const timeout = config.get<number>('vars.backupTimeoutMs') ?? 600_000;
if (!Number.isSafeInteger(timeout) || timeout < 1) throw new Error('Invalid backupTimeoutMs');
await $`npm run backup`.timeout(timeout);
```

### 4. ロギングと監視 {#4-logging-and-monitoring}

包括的なロギングを追加します。

```typescript
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select an environment');
const startTime = Date.now();
try {
  await $`npm run ${`deploy:${environment}`}`;
  log.success(`Deployment completed in ${Date.now() - startTime} ms`);
} catch (error) {
  log.error(`Deployment failed after ${Date.now() - startTime} ms`);
  throw error;
}
```

### 5. 設定管理 {#5-configuration-management}

設定を外部化します。

```typescript
import { targets } from '@xec-sh/ops';

// Resolve the exact configured target. An absent target is an error.
await targets.exec('hosts.production', 'cd /srv/app && npm run deploy');
```

## 避けるべきアンチパターン {#anti-patterns-to-avoid}

### 1. 終了コードの無視 {#1-ignoring-exit-codes}

```typescript
// Ordinary execution already stops on failure.
await $`npm test`;
await $`npm run deploy`;

// If nothrow is necessary, test the returned result explicitly.
const result = await $`npm test`.nothrow();
if (!result.ok) throw new Error(`Tests failed: exit ${result.exitCode}`);
```

### 2. 長時間処理へのタイムアウト未設定 {#2-no-timeout-on-long-operations}

```typescript
// ❌ Bad - No timeout
await $`long-running-task`;

// ✅ Good - Set timeout
await $`long-running-task`.timeout(300000);
```

### 3. 関心事の混在 {#3-mixing-concerns}

```typescript
async function build() { await $`npm run build`; }
async function test() { await $`npm test`; }
async function deploy() { await $`npm run deploy`; }
await test();
await build();
await deploy();
```

## パフォーマンスパターン {#performance-patterns}

### 接続の再利用 {#connection-reuse}

```typescript
// Derive both commands from the same SSH engine; the root manages the pool.
const server = $.ssh({ host: 'server.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
// The Xec CLI owns final disposal of its global engine.
```

### バッチ処理 {#batch-operations}

```typescript
async function inspectHosts(servers: string[]) {
  return $.parallel.map(servers,
    host => $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000),
    { maxConcurrency: 4 }
  );
}
```

## セキュリティパターン {#security-patterns}

### シークレット管理 {#secret-management}

```typescript
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
// An environment variable keeps the value out of command arguments.
await $`npm run deploy`.env({ API_KEY: apiKey });
```

### 入力検証 {#input-validation}

```typescript
async function inspectHost(host: string) {
  if (!/^[a-zA-Z0-9.-]+$/.test(host)) throw new Error('Invalid hostname');
  // A fixed command is safer than accepting arbitrary shell text from a request.
  await $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000);
}
```

## テストパターン {#testing-patterns}

### コマンドのユニットテスト {#unit-testing-commands}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';

it('preserves arguments containing shell metacharacters', async () => {
  const value = 'a b; literal';
  const result = await $`${process.execPath} -e ${'console.log(process.argv[1])'} ${value}`;
  expect(result.stdout.trim()).toBe(value);
});
```

### 統合テスト {#integration-testing}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';
import { isDockerAvailable } from '@xec-sh/testing';

// Requires Docker and the alpine:3.22 image; this test owns its disposable container.
it.skipIf(!isDockerAvailable())('executes inside the test image', async () => {
  const result = await $.docker({ image: 'alpine:3.22', autoRemove: true })`echo test`;
  expect(result.stdout.trim()).toBe('test');
});
```

## 関連ドキュメント {#related-documentation}

- [エラーハンドリング](../guides/advanced/error-handling.md) - 詳細なエラーハンドリングパターン
- [並列実行](../core/execution-engine/performance/parallel-execution.md) - 並行実行戦略
- [ストリーム処理](../scripting/patterns/streaming.md) - リアルタイムデータ処理
- [API リファレンス](../api/index.md) - Core API ドキュメント
- [レシピ例](../recipes/index.md) - 実践的な例
