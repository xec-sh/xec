---
title: "型別定義"
description: "Xec 核心函式庫的 TypeScript 型別定義"
slug: "/zh-tw/docs/api/types"
locale: "zh-tw"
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

# 型別定義 {#type-definitions}

## 實作參考 {#implementation-reference}

**原始碼檔案：**
- `packages/core/src/types/command.ts` - `Command` 與配接器選項型別
- `packages/core/src/types/result.ts` - `ExecutionResult`
- `packages/core/src/types/process.ts` - `ProcessPromise`、`ProcessHandle`
- `packages/core/src/types/execution.ts` - `ExecutionEngineConfig`
- `packages/core/src/types/events.ts` - 事件型別
- `packages/core/src/core/failure-kind.ts` - `FailureKind`

`Target` 使用 `kind` 鑑別欄位來描述目標。配接器選項則描述執行組態並使用 `type`。在將目標對應至對應的執行環境之前，請先解析目標。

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

## 核心型別 {#core-types}

### 配接器選項型別 {#adapter-option-types}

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

這四個型別在內部組合成 `AdapterSpecificOptions`（本身並未具名匯出），並透過 `adapter`/`adapterOptions` 設定在 `Command` 上；不過在實務上，你通常是透過 `$.ssh(...)`、`$.docker(...)`、`$.k8s(...)`、`$.local()` 來使用它們，而非手動建構 `Command`。

### 執行型別 {#execution-types}

#### Command {#command}

`$.execute()` 所接受的完整結構，也是所有其他執行方法在內部建構的物件形狀。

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

`Command` 也包含 `stdin`、`cwd`、`signal`、`timeoutSignal`、`retry` 與 `progress`。請使用 `Pick<Command, ...>` 衍生選項子集，以確保取用端的組態符合公開契約的型別檢查。

#### ExecutionResult {#executionresult}

等待 `ProcessPromise`（或 `execute()`）完成後所解析出的結果：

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

執行中繼資料會標明所選的配接器，並在可用時提供遠端主機或容器資訊。`stdall` 會保留父程序在 stdout 與 stderr 之間觀察到的順序。`buffer()` 則傳回擷取到的原始位元組。

#### ProcessOutput {#processoutput}

請使用公開的 `ExecutionResult` 型別來處理已完成的指令輸出。`ProcessPromise` 上的便利方法會從該結果推導出文字、JSON 與逐行資料。

### 錯誤型別 {#error-types}

`ExecutionError` 帶有分類後的失敗種類、錯誤碼與詳細資訊。執行與配接器錯誤皆繼承自它。`RetryError` 繼承 `Error`，並附加其已嘗試指令的執行結果。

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

具體的子類別及其各自實際新增的欄位如下：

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

`ExecutionError.kind` 用於跨配接器識別失敗原因。Node 本機配接器會保留 `TimeoutError`。分類為可復原（recoverable）的傳輸錯誤可重新建立連線。在重試或重播前，請先檢查可能已完成的效果。`ExecutionOutcomeUnknownError` 則會明確記錄該不確定狀態。

`explainExitCode(exitCode: number): string` 是實際匯出的函式，用於將單純的結束碼轉換為簡短說明——並沒有 `ExitCode` 列舉：

```typescript
import { explainExitCode } from '@xec-sh/core';

explainExitCode(2);   // 'misuse of shell builtins'
explainExitCode(126); // 'command found but not executable'
explainExitCode(127); // 'command not found'
explainExitCode(137); // 'killed — SIGKILL, commonly an out-of-memory kill'
explainExitCode(143); // 'terminated — SIGTERM, commonly an orchestrator stopping the process'
explainExitCode(0);   // '' — nothing worth explaining
```

訊號在各處皆為單純的 `NodeJS.Signals` 字串（`kill(signal?: NodeJS.Signals)`、`ExecutionResult.signal?: string`）——沒有自訂的 `Signal` 列舉。

### 事件型別 {#event-types}

每個引擎（以及由於委派給引擎而運作的 SSH/K8s/Docker 環境）都是一個 `TypedEventEmitter<UshEventMap>`：提供 `.on(event, listener)`、`.once(...)`、`.off(...)`、`.emit(...)`。並不存在通用的 `ExecutionEvent`/`ConnectionEvent` 配對——每個事件都有自己具名且專屬的結構。所有事件都共用一個基底型別：

```typescript
interface BaseUshEvent {
  timestamp: Date;
  adapter: string;
}
```

以下列出幾個具代表性的事件結構：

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

完整的匯出事件型別集合包含：`UshEvent`、`UshEventMap`、`UshEventType`、`BaseUshEvent`、`CommandStartEvent`、`CommandCompleteEvent`、`CommandErrorEvent`、`CommandRetryEvent`、`RetryAttemptEvent`、`RetrySuccessEvent`、`RetryFailedEvent`、`ConnectionOpenEvent`、`ConnectionCloseEvent`、`SSHConnectEvent`、`SSHDisconnectEvent`、`SSHReconnectEvent`、`SSHExecuteEvent`、`SSHPoolMetricsEvent`、`DockerRunEvent`、`DockerExecEvent`、`K8sExecEvent`、`TransferStartEvent`、`TransferCompleteEvent`、`TransferErrorEvent`、`TypedEventEmitter`。

## 型別守衛 {#type-guards}

請使用公開的述詞（predicate）函式來判斷資源釋放與傳輸分類。

```typescript
import { ExecutionEngine, classifyFailure, isRecoverable, isDisposable } from '@xec-sh/core';

const engine = new ExecutionEngine();
console.log(isRecoverable(classifyFailure({ code: 'ECONNREFUSED' })));
if (isDisposable(engine)) await engine.dispose();
```

請透過 `type` 鑑別欄位來限縮配接器選項型別，並透過 `kind` 來限縮已解析的目標型別。對公開錯誤類別使用 `instanceof`；若擲出的值可能來自其他函式庫，則使用 `classifyFailure()`。

## 結果模式 {#the-result-pattern}

`.nothrow()` 會在指令以非零狀態結束時傳回一個 `ExecutionResult`。請檢查其中的 `ok`、`exitCode`、`stderr` 與 `cause` 欄位。

```typescript
import { $ } from '@xec-sh/core';

const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr, result.cause);
}
```

傳輸、驗證與基礎設施失敗仍可能導致 Promise 拒絕（reject）。請使用具型別的錯誤階層架構來處理這些狀況，並妥善保留結果不明（uncertain outcome）的狀態。

## 相關文件 {#related-documentation}

- [API 索引](./index.md) - API 概覽
- [執行引擎](./execution-engine.md) - 引擎型別
- [Process Promise](./process-promise.md) - Promise 型別
- [組態設定](../configuration/overview.md) - 組態結構（`@xec-sh/ops`/CLI 層級的任務與目標組態位於此處，而非 `@xec-sh/core` 中）
