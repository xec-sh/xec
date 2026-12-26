---
title: "エラーハンドリング"
description: "エラー型、終了コードの説明、および失敗の分類"
slug: "/ja/docs/core/execution-engine/features/error-handling"
locale: "ja"
canonicalId: "core/execution-engine/features/error-handling"
canonicalSha256: "b9c5769ed497b830"
---

# エラーハンドリング {#error-handling}

終了コードに基づく判断には完了したコマンド結果を使用し、信頼できる結果が得られなかった障害には分類されたエラーを使用してください。操作をリトライするかどうかは別の判断です。応答の喪失は、リモート側の効果が失敗したことの証明にはなりません。

## 概要 {#overview}

エラーハンドリング（`packages/core/src/core/error.ts`）では、以下を提供します。

- 明示的なエラー処理のための **Result パターン**
- メッセージ文言に依存せずプログラムで分岐できる **安定した失敗分類**（`kind`）
- 指数バックオフを備えた **自動リトライロジック**
- アダプタ間での **エラーコンテキストの保持**
- **グレースフルデグラデーション** 戦略
- **イベントベースのロギング** とリカバリ

## Result パターン {#result-pattern}

### 基本的な使い方 {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow() to get a Result instead of throwing
const result = await $`command-that-might-fail`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.error('Exit code:', result.exitCode);
  console.error('Stderr:', result.stderr);
}
```

### Result 型の定義 {#result-type-definition}

`@xec-sh/core` から `ExecutionResult` をインポートします。`ok`、`exitCode`、`signal`、`cause` が完了状態を表します。`stdout`、`stderr`、`stdall`、`buffer()` はキャプチャされた出力を公開します。メタデータには `command`、`duration`、`startedAt`、`finishedAt`、`adapter`、`host`、`container` が含まれます。`throwIfFailed()` は失敗して完了した結果を `CommandError` に変換します。

Xec 0.13.0 では、`.nothrow()` は失敗して完了した結果の扱いのみを変更します。入力解決、認証、起動（spawn）、キャンセル、および結果不明（unknown-outcome）のエラーは、`.text()` や `.cache()` を経由する場合も含めて引き続き reject されます。reject された試行や不確実な試行は完了結果としてキャッシュされません。`.nothrow()` が明示されている場合、非ゼロ終了コードで完了した結果はキャッシュできます。アダプタは、キャンセル後に終了が確認された場合、そのシグナルまたは `aborted` の証拠を伴う結果として報告することがあります。その場合、キャッチされたエラーから推測するのではなく、終了状態そのものを確定させなければなりません。

公開済みの 0.12.0 には、`.nothrow()` 下でこれらの障害を擬似的な終了コード 1 に変換してしまう不具合があります。その擬似値をリモート完了の証拠やリトライの許可として扱わないでください。修正されたリリースを使用するまでは、例外を投げる（throwing）パスを使用してください。

## エラークラス {#error-classes}

`CommandError`、`ConnectionError`、`TimeoutError`、`AdapterError`、`DockerError`、`KubernetesError`、`MaxBufferExceededError` は `ExecutionError` を継承しています。`code` はエラー種別を識別し、`kind` は失敗を分類し、`details` にはアダプタ固有のコンテキストが格納されます。

`RetryError` は `Error` を継承し、試行された結果を記録します。`instanceof` チェックにはパブリッククラスを使用してください。

### 特定のエラーの処理 {#handling-specific-errors}

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $.ssh({ host: 'web-1', username: 'deploy' })`systemctl is-active api`;
} catch (error) {
  if (error instanceof CommandError) console.error('Service check exited', error.exitCode);
  else if (error instanceof ExecutionError) console.error('Transport failure', error.kind);
  throw error;
}
```

### 失敗理由の特定 {#why-a-failure-failed}

```typescript
import { $, classifyFailure } from '@xec-sh/core';

try {
  await $.docker('api')`./migrate.sh`;
} catch (error) {
  const kind = classifyFailure(error);
  if (kind === 'outcome-unknown' || kind === 'connection-lost') {
    console.error('Inspect migration state before deciding whether to repeat it');
  }
  throw new Error(`Migration failed (${kind})`, { cause: error });
}
```

分類は `command-failed`、`outcome-unknown`、`timeout`、`connection-lost`、`connection-refused`、`authentication`、`not-found`、`permission-denied`、`invalid-usage`、`host-key-mismatch`、`unknown` です。`recoverable` は新しいトランスポートで成功する可能性がある接続障害を識別します。アプリケーション側では、操作の繰り返しが安全かどうかを別途判断する必要があります。

## リトライロジック {#retry-logic}

### 自動リトライ {#automatic-retries}

```typescript
import { $, retry } from '@xec-sh/core';

// retry() takes a function returning a command, not a chained call.
// It retries when the command throws a CommandError (the default for a
// command that isn't .nothrow()'d) — other failures propagate immediately.
const result = await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 5,
  initialDelay: 1000,      // ms before the first retry
  maxDelay: 10000,         // cap on the delay between retries
  backoffMultiplier: 2,    // exponential backoff
  onRetry: (attempt, result, nextDelay) => {
    console.log(`Retry ${attempt} after exit code ${result.exitCode}, waiting ${nextDelay}ms`);
  }
});
```

すべての試行を使い切ると `RetryError` がスローされ、`attempts`、`lastResult`、およびすべての中間結果 `results` が保持されます。

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

try {
  await retry(() => $`curl --fail --silent https://api.example.com/health`, { maxRetries: 3 });
} catch (error) {
  if (error instanceof RetryError) {
    console.log(`Failed after ${error.attempts} attempts`);
    console.log('Last exit code:', error.lastResult.exitCode);
  }
}
```

同じオプションはチェーンとしても利用でき、派生エンジンを通じて実行されるすべてのコマンドに適用されます。各呼び出しを個別に `retry(() => ...)` でラップしたくない場合に便利です。

```typescript
await $.retry({ maxRetries: 3 })`unstable-service`;
```

### 条件付きリトライ {#conditional-retries}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent --show-error https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  jitter: true,
  isRetryable: result => [7, 28, 52, 56].includes(result.exitCode),
});
```

この例では、特定の curl 接続障害に対して読み取り専用のヘルスプローブをリトライします。`CommandError` 以外のトランスポートエラーは即座に伝播します。

### バックオフ {#backoff}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  maxDelay: 5000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => [7, 28].includes(result.exitCode),
});
```

`backoffMultiplier: 1` は一定の遅延になります。`maxRetries` には初回の試行は含まれません。同じコアオプションは `$.retry(options)` でも利用できます。

## エラーコンテキスト {#error-context}

### 結果またはエラーからのコンテキスト読み取り {#reading-context-from-a-result-or-error}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

const result = await remote`failing-command`.nothrow();
if (!result.ok) {
  console.log('Context:', {
    adapter: result.adapter,
    host: result.host,
    command: result.command,
    duration: result.duration,
  });
}
```

`ExecutionError` が把握している失敗の情報はすべて `.details` に格納されており、その構造はクラスによって異なります。`CommandError.details` は `exitCode`、`signal`、`stdout`、`stderr`、`duration`、`callSite` を保持し、`ConnectionError.details` は `host` と `originalError` を保持します。

```typescript
import { $, CommandError } from '@xec-sh/core';
const remote = $.ssh({ host: 'web-1', username: 'deploy' });
try {
  await remote`failing-command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Failed at:', error.callSite);
    console.log('Stderr:', error.stderr);
  }
}
```

### カスタムコンテキストの追加 {#adding-custom-context}

スローされたエラーに任意のカスタムコンテキスト（デプロイ名、サービスバージョンなど）を添付する組み込みの方法はありません。代わりに標準の `cause` チェーンを使用してください。

```typescript
try {
  await $`command`;
} catch (error) {
  throw new Error('deployment failed for web-api@1.2.3', { cause: error });
}
```

## エラーリカバリ {#error-recovery}

### フォールバックチェーン {#fallback-chains}

代替ターゲットは、データ整合性の観点から代替が許容される読み取り処理にのみ定義してください。デプロイやマイグレーションの失敗では、元のターゲットの調査が必要です。利用不可の操作を報告する際は元のエラーを保持してください。Xec は失敗分類を公開しているため、アプリケーション側でこの判断を行えます。

### サーキットブレーカーパターン {#circuit-breaker-pattern}

サーキットブレーカーは呼び出し元のサービスポリシーに属します。ワークフローで必要な場合は、失敗しきい値、クールダウン、読み取り専用のリカバリプローブ、および共有状態を明示的に定義してください。Xec はそのポリシーのために分類された失敗と実行イベントを公開します。SSH コネクションプールはトランスポートの再利用を独立して管理します。

## タイムアウト処理 {#timeout-handling}

### コマンドタイムアウト {#command-timeouts}

```typescript
import { ExecutionError } from '@xec-sh/core';

// Simple timeout
try {
  await $`long-running-command`.timeout(5000);  // 5 seconds
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out:', error.message);
  }
}

// Timeout with a custom signal
await $`server-process`.timeout(10000, 'SIGTERM');

// A duration string reads better than a bare number of milliseconds
await $`graceful-shutdown`.timeout('10s', 'SIGTERM');
```

`.timeout()` は期間と任意のシグナルを受け取ります。そのシグナルでプロセスを停止できなかった後に強制終了（force-kill）するための独立した猶予期間（grace-period）オプションはありません。

確定したローカルタイムアウトでは `TimeoutError` が生成されることがあります。リモートへのディスパッチ後は、完了が通知されなかったために期限切れで `ExecutionOutcomeUnknownError` が生成されることがあります。証拠に応じて `timeout` と `outcome-unknown` の両方を処理してください。`timeout` だけを検査すると、不確実なリモート操作を見落とします。タイムアウトやチャネルのクローズだけでは、リモート側で終了した証明にはなりません。

### カスケードタイムアウト {#cascading-timeouts}

```typescript
// Different timeouts for different stages
async function deployWithTimeouts() {
  const remote = $.ssh({ host: 'server.com', username: 'deploy' });
  
  // Quick commands with short timeout
  await remote`git pull`.timeout(10000);
  
  // Build with longer timeout
  await remote`npm run build`.timeout(60000);
  
  // Deployment with very long timeout
  await remote`npm run deploy`.timeout(300000);
}
```

## 検証とアサーション {#validation-and-assertions}

### 入力検証 {#input-validation}

```typescript
import { $ } from '@xec-sh/core';

async function checkService(service: string) {
  const allowed = new Set(['api', 'worker']);
  if (!allowed.has(service)) throw new Error('Unknown managed service');
  return $`systemctl is-active ${service}`;
}

console.log(await checkService('api'));
```

実行前に操作とその引数を検証してください。テンプレート補間は引数の値をエスケープします。コマンド文字列に対していくつかの禁止部分文字列をチェックするだけでは、シェルプログラム全体が安全であることは保証できません。

### 出力アサーション {#output-assertions}

`ProcessPromise` には組み込みの `.assert()` がないため、結果を直接チェックしてください。

```typescript
const result = await $`echo "test"`;
if (result.exitCode !== 0 || !/test/.test(result.stdout)) {
  throw new Error(`Unexpected output: ${result.stdout}`);
}

// Or against a health check's parsed output
const status = await $`health-check`.json();
if (status.status !== 'healthy') {
  throw new Error('Health check failed');
}
```

## エラー集約 {#error-aggregation}

### 並列エラーハンドリング {#parallel-error-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

// parallel() sorts commands into succeeded/failed by exit code, so a
// .nothrow()'d failure lands in `failed` as an ExecutionResult rather than
// rejecting the whole batch
async function deployToAllServers(servers: string[]) {
  const { failed } = await parallel(
    servers.map(server => $.ssh(server)`deploy.sh`.nothrow())
  );
  
  if (failed.length > 0) {
    console.error('Deployment failures:', failed);
    throw new Error(`${failed.length} of ${servers.length} servers failed`);
  }
}
```

### エラーサマリー {#error-summaries}

```typescript
import { ExecutionError } from '@xec-sh/core';
// Summarize multiple errors
class ErrorSummary {
  private errors: ExecutionError[] = [];
  
  add(error: ExecutionError) {
    this.errors.push(error);
  }
  
  getSummary() {
    const byCode = this.errors.reduce((acc, err) => {
      acc[err.code] = (acc[err.code] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    return {
      total: this.errors.length,
      byCode,
      mostCommon: Object.entries(byCode)
        .sort(([,a], [,b]) => b - a)[0],
      samples: this.errors.slice(0, 3)
    };
  }
}
```

## ロギングとデバッグ {#logging-and-debugging}

### エラーロギング {#error-logging}

`command:complete` はアダプタが返した結果を報告します。そのため、`.nothrow()` を付けた場合の非ゼロ終了もこのイベントに到達します。デフォルトの例外を投げるポリシーでは、同じ終了は `CommandError` となり、トランスポートおよび実行エラーと並んで `command:error` に到達します。結果オブザーバーと拒否（rejection）オブザーバーは、コマンドが使用するポリシーと一貫性を保つようにしてください。

```typescript
$.on('command:complete', ({ command, exitCode, duration }) => {
  if (exitCode !== 0) {
    console.error({ level: 'ERROR', command, exitCode, duration });
  }
});

$.on('command:error', ({ command, error, duration, timestamp }) => {
  console.error({
    timestamp: timestamp.toISOString(),
    level: 'ERROR',
    command,
    error,      // the error message, as a string
    duration,
  });
});

// $.verbose echoes every command (with secrets masked) to stderr before it
// runs — the closest built-in equivalent to a debug mode. It only exists on
// the top-level global $; a derived engine needs .config.set({ verbose: true }).
$.verbose = true;
await $`failing-command`;
```

### エラーテレメトリ {#error-telemetry}

```typescript
// Event listeners do not turn background I/O into awaited execution work.
// Handle delivery failure locally; do not let telemetry hide command failure.
$.on('command:error', ({ command, error, duration }) => {
  void fetch('https://telemetry.example.com/errors', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(5_000),
    body: JSON.stringify({
      service: 'xec-automation',
      command,
      error,
      duration,
      timestamp: Date.now()
    })
  }).then(response => {
    if (!response.ok) console.error('Error telemetry was rejected', response.status);
  }).catch(() => console.error('Error telemetry could not be delivered'));
});
```

## ベストプラクティス {#best-practices}

### 推奨事項 ✅ {#dos-}

実際の失敗を分類し、原因（cause）を保持し、リトライと期限に上限を設け、不明なリモート結果の後は状態を確認してください。認証エラー、認可失敗、および完了した非ゼロ終了を診断情報上で区別できるようにしてください。

### 非推奨事項 ❌ {#donts-}

接続がリカバリ可能であるという理由だけで副作用を伴う操作をリトライしたり、失敗した結果を握りつぶしたり、不確実な変更の後にターゲットを切り替えたりしないでください。元のエラーと併せて操作内容とターゲットを報告してください。

## 実装の詳細 {#implementation-details}

エラーハンドリングは以下のファイルに実装されています。
- `packages/core/src/types/result.ts` - `ExecutionResult` 型定義
- `packages/core/src/core/result.ts` - `ExecutionResult` 実装
- `packages/core/src/core/error.ts` - エラークラスと `explainExitCode`
- `packages/core/src/core/failure-kind.ts` - `FailureKind` 分類
- `packages/core/src/utils/retry-adapter.ts` - リトライロジックの実装

## 関連項目 {#see-also}

- [実行 API](/ja/docs/core/execution-engine/api/execution-api)
- [コネクションプーリング](/ja/docs/core/execution-engine/features/connection-pooling)
- [パフォーマンス最適化](/ja/docs/core/execution-engine/performance/optimization)
- [デバッグガイド](/ja/docs/guides/development/debugging)
