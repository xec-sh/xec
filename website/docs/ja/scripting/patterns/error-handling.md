---
title: "エラーハンドリングパターン"
description: "本番スクリプト向けのエラーハンドリングパターン"
slug: "/ja/docs/scripting/patterns/error-handling"
locale: "ja"
canonicalId: "scripting/patterns/error-handling"
canonicalSha256: "65b366f49e274c7a"
---

# エラーハンドリングパターン {#error-handling-patterns}

堅牢なエラーハンドリングは本番スクリプトにとって不可欠です。このガイドでは、基本的な try-catch から高度なリカバリ戦略まで、Xec スクリプト向けの包括的なエラーハンドリングパターンを解説します。

## 基本的なエラーハンドリング {#basic-error-handling}

### Try-Catch パターン {#try-catch-pattern}

```typescript
import { $, CommandError, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`.timeout('2m');
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(diagnostic.message);
  if (error instanceof CommandError) console.error('Exit code', error.exitCode);
  process.exitCode = 1;
}
```

### 例外をスローしないコマンド {#non-throwing-commands}

例外を防ぎ、手動でエラーを処理するには `.nothrow()` を使用します:

```javascript
const result = await $`test -f /nonexistent`.nothrow();

if (result.exitCode !== 0) {
  console.log('File does not exist');
} else {
  console.log('File exists');
}

// Using the ok property
if (!result.ok) {
  console.error('Command failed:', result.cause);
}
```

`result.ok` は、コマンドが終了コード 0 で終了し、シグナルによって強制終了されなかった場合にのみ `true` になります。`false` の場合は、`result.cause` が短い理由（`exitCode: 1` や `signal: SIGTERM`）を示します。

## エラーリカバリパターン {#error-recovery-patterns}

### 指数バックオフによるリトライ {#retry-with-exponential-backoff}

各試行の内部で新しいコマンドを作成してください。安全に繰り返すことができる作用を持つ操作をリトライしてください。

```typescript
import { $ } from '@xec-sh/core';
import { RetryPolicy } from '@xec-sh/ops';

const signal = AbortSignal.timeout(30_000);
const policy = RetryPolicy.create()
  .maxAttempts(3)
  .backoff('exponential', { initial: 250, max: 2_000 })
  .signal(signal)
  .build();
await policy.execute(() => $`pg_isready -h localhost -p 5432`.signal(signal).timeout('5s'));
```

変更操作後のトランスポート障害では、結果が不明（unknown outcome）な状態になる可能性があります。その変更を繰り返す前に、結果の状態を検証してください。

### サーキットブレーカーパターン {#circuit-breaker-pattern}

長時間稼働する呼び出し元は、連続した失敗の後に作業の受け付けを停止し、クールダウン後に復旧をプローブできます。その状態は所有元のサービスで保持し、影響を受けたターゲットを記録してください。Xec は受け付けられたコマンドの実行とキャンセルを提供します。短命なスクリプトは、最初に失敗した前提条件で停止できます。

### フォールバック戦略 {#fallback-strategy}

代替エンドポイントは同じ読み取り契約を満たす必要があります。どちらのソースも成功しなかった場合は、両方の原因を保持してください。

```typescript
import { $ } from '@xec-sh/core';

async function readData() {
  try {
    return await $`curl --fail https://primary-api.example.com/data`.timeout('5s').text();
  } catch (primaryError) {
    try {
      return await $`curl --fail https://backup-api.example.com/data`.timeout('5s').text();
    } catch (fallbackError) {
      throw new AggregateError([primaryError, fallbackError], 'Both data sources failed');
    }
  }
}
const data = await readData();
console.log(data);
```

## 構造化エラー型 {#structured-error-types}

### カスタムエラークラス {#custom-error-classes}

元の原因を保持したままドメインコンテキストを追加します。

```typescript
class VerificationError extends Error {
  constructor(readonly target: string, cause: unknown) {
    super(`Verification failed for ${target}`, { cause });
    this.name = 'VerificationError';
  }
}
```

## エラーコンテキストとロギング {#error-context-and-logging}

### コンテキスト付きエラーラッピング {#contextual-error-wrapping}

```typescript
import { $ } from '@xec-sh/core';

async function checkHost(host: string) {
  try {
    return await $.ssh(`deploy@${host}`)`uptime`.timeout('30s');
  } catch (cause) {
    throw new Error(`Health check failed for ${host}`, { cause });
  }
}
```

### 構造化ロギング {#structured-logging}

診断情報にエラーを書き込む際は、共有のサニタイザーを使用してください。

```typescript
import { $, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`;
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(JSON.stringify({ event: 'test-failed', message: diagnostic.message }));
  process.exitCode = 1;
}
```

## グレースフルデグラデーション {#graceful-degradation}

### 機能フラグ {#feature-flags}

ディスパッチ前に任意の前提条件を確認します。意図的にスキップされた機能は結果に記録してください。必須の前提条件が満たされない場合は操作を失敗させる必要があります。

### 部分的成功の処理 {#partial-success-handling}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm typecheck', 'pnpm lint'], { maxConcurrent: 2 });
console.log({ succeeded: result.succeeded.length, failed: result.failed.length });
if (result.failed.length) throw new AggregateError(result.failed, 'Verification incomplete');
```

## クリーンアップとリソース管理 {#cleanup-and-resource-management}

### Finally ブロック {#finally-blocks}

```typescript
import { $ } from '@xec-sh/core';

const tunnel = await $.ssh('deploy@bastion.example.com').tunnel({
  localPort: 0, remoteHost: '127.0.0.1', remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
}
```

### エラーリカバリを伴うリソースプール {#resource-pool-with-error-recovery}

SSH アダプターは自身の接続プールを所有します。エンジンと安定したターゲットオプションを再利用し、所有元のアプリケーションが終了するときに破棄を `await` してください。コマンド結果は実行データであり、リソース解放メソッドを持ちません。

## エラー集約 {#error-aggregation}

### 複数のエラーの収集 {#collecting-multiple-errors}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.allSettled([$`pnpm lint`, $`pnpm typecheck`]);
const failures: unknown[] = [];
for (const result of results) {
  if (result.status === 'rejected') failures.push(result.reason);
}
if (failures.length) throw new AggregateError(failures, 'Project checks failed');
```

## 完全なエラーハンドリングの例 {#complete-error-handling-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify-and-build')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('tests', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'tests'], timeout: 180_000 })
  .run({}, { concurrency: 2 });
for (const step of result.steps) console.log(step.name, step.success, step.skipped, step.error);
if (!result.success) process.exitCode = 1;
```
