---
title: "型定義"
description: "Xec コアライブラリの TypeScript 型定義"
slug: "/ja/docs/api/types"
locale: "ja"
canonicalId: "api/types"
canonicalSha256: "51e6cf025467e0ab"
source_files:
  - packages/core/src/types/command.ts
  - packages/core/src/types/result.ts
  - packages/core/src/types/process.ts
  - packages/core/src/types/execution.ts
  - packages/core/src/types/events.ts
  - packages/core/src/core/failure-kind.ts
---

# 型定義 {#type-definitions}

## 実装リファレンス {#implementation-reference}

**ソースファイル:**
- `packages/core/src/types/command.ts` - `Command` およびアダプターオプション型
- `packages/core/src/types/result.ts` - `ExecutionResult`
- `packages/core/src/types/process.ts` - `ProcessPromise`、`ProcessHandle`
- `packages/core/src/types/execution.ts` - `ExecutionEngineConfig`
- `packages/core/src/types/events.ts` - イベント型
- `packages/core/src/core/failure-kind.ts` - `FailureKind`

`Target` は `kind` 判別子を用いて接続先を記述します。アダプターオプションは実行設定を記述し、`type` を使用します。ターゲットをパースしてから、対応する実行コンテキストへマッピングしてください。

```typescript
import { parseTarget, formatTarget, type Target } from '@xec-sh/core';

const parsed = parseTarget('ssh://deploy@server.example.com:2222');
if (parsed.ok === true) {
  const target: Target = parsed.target;
  console.log(formatTarget(target));
  if (target.kind === 'ssh') console.log(target.host, target.user, target.port);
} else {
  console.error(parsed.reason);
}
```

## コア型 {#core-types}

### アダプターオプション型 {#adapter-option-types}

#### SSHAdapterOptions {#sshadapteroptions}

```typescript
import type { SSHAdapterOptions } from '@xec-sh/core';

const target = {
  type: 'ssh', host: 'server.example.com', username: 'deploy', port: 2222,
  privateKey: '/home/deploy/.ssh/id_ed25519',
  hostKeyChecking: 'strict', knownHostsPath: '/home/deploy/.ssh/known_hosts',
} satisfies SSHAdapterOptions;
```

#### DockerAdapterOptions {#dockeradapteroptions}

```typescript
import type { DockerAdapterOptions } from '@xec-sh/core';

const target = {
  type: 'docker', container: 'api', user: 'node', workdir: '/app',
} satisfies DockerAdapterOptions;
```

#### KubernetesAdapterOptions {#kubernetesadapteroptions}

```typescript
import type { KubernetesAdapterOptions } from '@xec-sh/core';

const target = {
  type: 'kubernetes', pod: 'api-pod', container: 'main',
  namespace: 'staging', context: 'staging-cluster',
  kubeconfig: '/home/deploy/.kube/config',
} satisfies KubernetesAdapterOptions;
```

#### LocalAdapterOptions {#localadapteroptions}

```typescript
import type { Command } from '@xec-sh/core';

type LocalAdapterOptions = Extract<NonNullable<Command['adapterOptions']>, { type: 'local' }>;
const target: LocalAdapterOptions = { type: 'local' };
```

これら 4 つの型は内部的に `AdapterSpecificOptions` として結合されており（この型自体は名前付きでエクスポートされません）、`adapter` / `adapterOptions` を介して `Command` に設定されます。ただし実際には、`Command` を手動で構築するのではなく、`$.ssh(...)`、`$.docker(...)`、`$.k8s(...)`、`$.local()` を通じて使用します。

### 実行型 {#execution-types}

#### Command {#command}

`$.execute()` が受け取り、その他のすべての実行メソッドが内部的に構築する完全な型定義です。

```typescript
import { $, type Command } from '@xec-sh/core';

const command = {
  command: process.execPath,
  args: ['-e', 'process.stdout.write(process.env.NODE_ENV ?? "unset")'],
  shell: false,
  env: { NODE_ENV: 'test' },
  timeout: '10s',
  maxBuffer: 1024 * 1024,
  stdout: 'pipe',
  stderr: 'pipe',
  adapter: 'local',
  adapterOptions: { type: 'local' },
  onSpawn: handle => console.log('Started', handle.pid),
} satisfies Command;

console.log((await $.execute(command)).stdout);
```

`Command` には `stdin`、`cwd`、`signal`、`timeoutSignal`、`retry`、`progress` も含まれます。コンシューマー側の設定がパブリックコントラクトに準拠しているかを型チェックするには、`Pick<Command, ...>` でオプションのサブセットを派生させてください。

#### ExecutionResult {#executionresult}

`await` された `ProcessPromise`（または `execute()`）が解決する値です。

```typescript
interface ExecutionResult {
  stdout: string;
  stderr: string;
  stdall: string;         // stdout and stderr merged in arrival order
  exitCode: number;
  signal?: string;
  ok: boolean;            // exitCode === 0 && !signal
  cause?: string;          // set when !ok

  command: string;
  duration: number;
  startedAt: Date;
  finishedAt: Date;

  adapter: string;
  host?: string;           // set for SSH
  container?: string;      // set for Docker/Kubernetes

  toMetadata(): object;
  throwIfFailed(): void;
  text(): string;
  json<T = any>(): T;
  lines(): string[];
  buffer(): Buffer;        // exact original bytes — binary-safe
}
```

実行メタデータには、選択されたアダプターと、利用可能な場合はリモートホスト名またはコンテナ名が含まれます。`stdall` は、親プロセスが観測した順序で stdout と stderr の出力を保持します。`buffer()` はキャプチャされた元のバイト列を返します。

#### ProcessOutput {#processoutput}

完了したコマンドの出力にはパブリックな `ExecutionResult` 型を使用してください。`ProcessPromise` のコンビニエンスメソッドは、そこからテキスト、JSON、および行単位の結果を派生させます。

### エラー型 {#error-types}

`ExecutionError` は分類された失敗種別（failure kind）、エラーコード、および詳細を保持します。実行エラーおよびアダプターエラーはこれを継承します。`RetryError` は `Error` を継承し、試行されたコマンドの結果を追加します。

```typescript
import type { ExecutionError } from '@xec-sh/core';

type FailureDetails = Pick<ExecutionError, 'kind' | 'code' | 'details' | 'recoverable'>;
```

```typescript
import type { FailureKind } from '@xec-sh/core';

const guidance = {
  'command-failed': 'Inspect the exit code and command output',
  'outcome-unknown': 'Verify the remote effect before considering another attempt',
  timeout: 'Inspect termination and the operation deadline',
  'connection-lost': 'Restore transport and reconcile any possible effect',
  'connection-refused': 'Check that the target is reachable and accepting connections',
  authentication: 'Correct the credentials',
  'not-found': 'Check the resource identity',
  'permission-denied': 'Check the required permission',
  'invalid-usage': 'Correct the command or configuration',
  'host-key-mismatch': 'Verify the peer identity',
  unknown: 'Inspect the original cause',
} satisfies Record<FailureKind, string>;
```

具象サブクラスと、それぞれが実際に追加するフィールドは次のとおりです。

```typescript
import type {
  CommandError, ConnectionError, TimeoutError, MaxBufferExceededError,
  RetryError, AdapterError, DockerError, KubernetesError,
  ExecutionOutcomeUnknownError,
} from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
type ConnectionFailure = Pick<ConnectionError, 'host' | 'originalError'>;
type DeadlineFailure = Pick<TimeoutError, 'command' | 'timeout'>;
type OutputLimitFailure = Pick<MaxBufferExceededError, 'limit' | 'stream' | 'partialStdout' | 'partialStderr'>;
type RetryFailure = Pick<RetryError, 'attempts' | 'lastResult' | 'results'>;
type AdapterFailure = Pick<AdapterError, 'adapter' | 'operation' | 'originalError'>;
type DockerFailure = Pick<DockerError, 'container' | 'operation' | 'originalError'>;
type PodFailure = Pick<KubernetesError, 'pod' | 'namespace' | 'container'>;
type UncertainExecution = Pick<ExecutionOutcomeUnknownError, 'kind' | 'cause' | 'adapter' | 'operationId' | 'resource'>;
```

`ExecutionError.kind` はアダプターを横断して原因を識別します。Node のローカルアダプターは `TimeoutError` を保持します。回復可能と分類されたトランスポートは再確立できます。再実行（リプレイ）する前に、すでに完了している可能性がある効果を確認してください。`ExecutionOutcomeUnknownError` はその不確実性を明示的に記録します。

`explainExitCode(exitCode: number): string` は、数値のみの終了コードを簡潔な説明に変換するために実際にエクスポートされている関数です（`ExitCode` 列挙型は存在しません）。

```typescript
import { explainExitCode } from '@xec-sh/core';

explainExitCode(2);   // 'misuse of shell builtins'
explainExitCode(126); // 'command found but not executable'
explainExitCode(127); // 'command not found'
explainExitCode(137); // 'killed — SIGKILL, commonly an out-of-memory kill'
explainExitCode(143); // 'terminated — SIGTERM, commonly an orchestrator stopping the process'
explainExitCode(0);   // '' — nothing worth explaining
```

シグナルは全体を通じてプレーンな `NodeJS.Signals` 文字列として扱われます（`kill(signal?: NodeJS.Signals)`、`ExecutionResult.signal?: string`）。カスタムの `Signal` 列挙型はありません。

### イベント型 {#event-types}

すべてのエンジン（およびエンジンに委譲する SSH / K8s / Docker コンテキスト）は `TypedEventEmitter<UshEventMap>` であり、`.on(event, listener)`、`.once(...)`、`.off(...)`、`.emit(...)` を備えています。汎用的な `ExecutionEvent` / `ConnectionEvent` のペアはなく、各イベントは固有の名前と形状を持っています。すべてのイベントは次の基底型を共有します。

```typescript
interface BaseUshEvent {
  timestamp: Date;
  adapter: string;
}
```

代表的なイベントの形状をいくつか示します。

```typescript
import { ExecutionEngine, type CommandStartEvent, type CommandCompleteEvent } from '@xec-sh/core';

const engine = new ExecutionEngine();
engine.on('command:start', (event: CommandStartEvent) => {
  console.log(event.adapter, event.command, event.envKeys);
});
engine.on('command:complete', (event: CommandCompleteEvent) => {
  console.log(event.exitCode, event.duration);
});
await engine.run`node --version`;
await engine.dispose();
```

エクスポートされるイベント型の完全な一覧は次のとおりです: `UshEvent`、`UshEventMap`、`UshEventType`、`BaseUshEvent`、`CommandStartEvent`、`CommandCompleteEvent`、`CommandErrorEvent`、`CommandRetryEvent`、`RetryAttemptEvent`、`RetrySuccessEvent`、`RetryFailedEvent`、`ConnectionOpenEvent`、`ConnectionCloseEvent`、`SSHConnectEvent`、`SSHDisconnectEvent`、`SSHReconnectEvent`、`SSHExecuteEvent`、`SSHPoolMetricsEvent`、`DockerRunEvent`、`DockerExecEvent`、`K8sExecEvent`、`TransferStartEvent`、`TransferCompleteEvent`、`TransferErrorEvent`、`TypedEventEmitter`。

## 型ガード {#type-guards}

リソースの破棄やトランスポートの分類には、公開されている述語関数を使用してください。

```typescript
import { ExecutionEngine, classifyFailure, isRecoverable, isDisposable } from '@xec-sh/core';

const engine = new ExecutionEngine();
console.log(isRecoverable(classifyFailure({ code: 'ECONNREFUSED' })));
if (isDisposable(engine)) await engine.dispose();
```

アダプターオプションは `type` 判別子で、パース済みターゲットは `kind` で型の絞り込みを行います。公開エラークラスには `instanceof` を使用し、スローされた値が外部ライブラリ由来である可能性がある場合は `classifyFailure()` を使用してください。

## Result パターン {#the-result-pattern}

`.nothrow()` は、非ゼロ終了コードで完了したコマンドに対して `ExecutionResult` を返します。`ok`、`exitCode`、`stderr`、`cause` フィールドを確認してください。

```typescript
import { $ } from '@xec-sh/core';

const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr, result.cause);
}
```

トランスポート、認証、およびインフラストラクチャの失敗は引き続き Reject される場合があります。型付きエラー階層でそれらを処理し、結果が不確かな状態（unknown outcome）を保持してください。

## 関連ドキュメント {#related-documentation}

- [API インデックス](./index.md) - API の概要
- [実行エンジン](./execution-engine.md) - エンジンの型
- [ProcessPromise](./process-promise.md) - Promise の型
- [設定](../configuration/overview.md) - 設定の構造（`@xec-sh/core` ではなく `@xec-sh/ops` / CLI レベルのタスクおよびターゲット設定についてはこちらで解説します）
