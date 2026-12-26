---
title: "类型定义"
description: "Xec 核心库的 TypeScript 类型定义"
slug: "/zh/docs/api/types"
locale: "zh"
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

# 类型定义 {#type-definitions}

## 实现参考 {#implementation-reference}

**源文件：**
- `packages/core/src/types/command.ts` - `Command` 与适配器选项类型
- `packages/core/src/types/result.ts` - `ExecutionResult`
- `packages/core/src/types/process.ts` - `ProcessPromise`、`ProcessHandle`
- `packages/core/src/types/execution.ts` - `ExecutionEngineConfig`
- `packages/core/src/types/events.ts` - 事件类型
- `packages/core/src/core/failure-kind.ts` - `FailureKind`

`Target` 使用 `kind` 判别属性来描述目标。适配器选项用于描述执行配置，并使用 `type` 字段。请先解析目标，再将其映射到对应的执行上下文。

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

## 核心类型 {#core-types}

### 适配器选项类型 {#adapter-option-types}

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

这四个类型在内部组合成 `AdapterSpecificOptions`（该联合类型本身未按名称导出），并通过 `adapter`/`adapterOptions` 设置在 `Command` 上——不过在实践中，你通常会通过 `$.ssh(...)`、`$.docker(...)`、`$.k8s(...)`、`$.local()` 来使用它们，而不是手动构造 `Command`。

### 执行类型 {#execution-types}

#### Command {#command}

`$.execute()` 所接受、且所有其他执行方法在内部构建的完整类型结构。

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

`Command` 还包含 `stdin`、`cwd`、`signal`、`timeoutSignal`、`retry` 和 `progress`。可使用 `Pick<Command, ...>` 派生选项子集，使调用方配置持续受公开契约的类型检查约束。

#### ExecutionResult {#executionresult}

等待一个 `ProcessPromise`（或 `execute()`）解析后得到的结果：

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

执行元数据会指明所选用的适配器，并在可用时包含远程主机或容器信息。`stdall` 会按父进程观察到的顺序保留 stdout 与 stderr 的输出交错顺序。`buffer()` 返回捕获到的原始字节。

#### ProcessOutput {#processoutput}

请使用公开的 `ExecutionResult` 类型表示已完成的命令输出。`ProcessPromise` 上的便捷方法会据此派生文本、JSON 和按行拆分的结果。

### 错误类型 {#error-types}

`ExecutionError` 携带已分类的失败类型、错误码和详细信息。执行错误与适配器错误均派生自该类型。`RetryError` 继承自 `Error`，并附带其已尝试命令的结果。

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

具体的子类及其各自实际新增的字段如下：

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

`ExecutionError.kind` 用于跨适配器标识失败原因。Node 本地适配器会保留 `TimeoutError`。被分类为可恢复的传输错误可以重新建立连接。在重放操作之前，请先检查可能已经完成的副作用。`ExecutionOutcomeUnknownError` 会显式记录这种结果不确定性。

`explainExitCode(exitCode: number): string` 是真正导出的函数，用于将裸退出码转换为简短说明——并不存在 `ExitCode` 枚举：

```typescript
import { explainExitCode } from '@xec-sh/core';

explainExitCode(2);   // 'misuse of shell builtins'
explainExitCode(126); // 'command found but not executable'
explainExitCode(127); // 'command not found'
explainExitCode(137); // 'killed — SIGKILL, commonly an out-of-memory kill'
explainExitCode(143); // 'terminated — SIGTERM, commonly an orchestrator stopping the process'
explainExitCode(0);   // '' — nothing worth explaining
```

各处信号均使用普通的 `NodeJS.Signals` 字符串（`kill(signal?: NodeJS.Signals)`、`ExecutionResult.signal?: string`）——没有自定义的 `Signal` 枚举。

### 事件类型 {#event-types}

每个引擎（以及委托给引擎的 SSH/K8s/Docker 上下文）都是一个 `TypedEventEmitter<UshEventMap>`：提供 `.on(event, listener)`、`.once(...)`、`.off(...)`、`.emit(...)`。这里没有通用的 `ExecutionEvent`/`ConnectionEvent` 成对类型——每个事件都有自己独立的命名和特定结构。所有事件共享以下基类：

```typescript
interface BaseUshEvent {
  timestamp: Date;
  adapter: string;
}
```

以下是几个代表性的事件结构：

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

导出的完整事件类型集合包括：`UshEvent`、`UshEventMap`、`UshEventType`、`BaseUshEvent`、`CommandStartEvent`、`CommandCompleteEvent`、`CommandErrorEvent`、`CommandRetryEvent`、`RetryAttemptEvent`、`RetrySuccessEvent`、`RetryFailedEvent`、`ConnectionOpenEvent`、`ConnectionCloseEvent`、`SSHConnectEvent`、`SSHDisconnectEvent`、`SSHReconnectEvent`、`SSHExecuteEvent`、`SSHPoolMetricsEvent`、`DockerRunEvent`、`DockerExecEvent`、`K8sExecEvent`、`TransferStartEvent`、`TransferCompleteEvent`、`TransferErrorEvent`、`TypedEventEmitter`。

## 类型守卫 {#type-guards}

请使用公开的谓词函数进行资源释放判定和传输层错误分类。

```typescript
import { ExecutionEngine, classifyFailure, isRecoverable, isDisposable } from '@xec-sh/core';

const engine = new ExecutionEngine();
console.log(isRecoverable(classifyFailure({ code: 'ECONNREFUSED' })));
if (isDisposable(engine)) await engine.dispose();
```

使用 `type` 判别属性收窄适配器选项类型，使用 `kind` 收窄已解析的目标类型。对于公开错误类请使用 `instanceof`，当抛出的值可能来自其他库时请使用 `classifyFailure()`。

## Result 模式 {#the-result-pattern}

对于以非零状态码完成的命令，`.nothrow()` 会返回一个 `ExecutionResult`。请检查其 `ok`、`exitCode`、`stderr` 和 `cause` 字段。

```typescript
import { $ } from '@xec-sh/core';

const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr, result.cause);
}
```

传输、认证和基础设施故障仍可能以拒绝（reject）形式抛出。请使用带类型的错误继承体系处理这些异常，并保留结果不确定的状态信息。

## 相关文档 {#related-documentation}

- [API 索引](./index.md) - API 概览
- [执行引擎](./execution-engine.md) - 引擎类型
- [Process Promise](./process-promise.md) - Promise 类型
- [配置](../configuration/overview.md) - 配置结构（`@xec-sh/ops`/CLI 级别的任务与目标配置位于此处，而非 `@xec-sh/core`）
