---
title: "Định nghĩa kiểu"
description: "Định nghĩa kiểu TypeScript cho thư viện lõi Xec"
slug: "/vi/docs/api/types"
locale: "vi"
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

# Định nghĩa kiểu {#type-definitions}

## Tài liệu tham chiếu triển khai {#implementation-reference}

**Tệp mã nguồn:**
- `packages/core/src/types/command.ts` - `Command` và các kiểu tùy chọn adapter
- `packages/core/src/types/result.ts` - `ExecutionResult`
- `packages/core/src/types/process.ts` - `ProcessPromise`, `ProcessHandle`
- `packages/core/src/types/execution.ts` - `ExecutionEngineConfig`
- `packages/core/src/types/events.ts` - Các kiểu sự kiện
- `packages/core/src/core/failure-kind.ts` - `FailureKind`

`Target` mô tả đích thực thi bằng thuộc tính phân biệt `kind`. Các tùy chọn
adapter mô tả cấu hình thực thi và sử dụng `type`. Hãy phân tích cú pháp một
target trước khi ánh xạ nó sang ngữ cảnh thực thi tương ứng.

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

## Các kiểu cốt lõi {#core-types}

### Các kiểu tùy chọn Adapter {#adapter-option-types}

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

Bốn kiểu này được kết hợp nội bộ thành `AdapterSpecificOptions` (bản thân kiểu
này không được export theo tên) và được gán trên `Command` thông qua
`adapter`/`adapterOptions` — mặc dù trên thực tế bạn sẽ tiếp cận chúng qua
`$.ssh(...)`, `$.docker(...)`, `$.k8s(...)`, `$.local()` thay vì tự tay xây
dựng một đối tượng `Command`.

### Các kiểu thực thi {#execution-types}

#### Command {#command}

Cấu trúc đầy đủ được `$.execute()` chấp nhận và được xây dựng nội bộ bởi mọi
phương thức thực thi khác.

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

`Command` cũng mang theo `stdin`, `cwd`, `signal`, `timeoutSignal`, `retry` và
`progress`. Hãy tạo các tập con tùy chọn bằng `Pick<Command, ...>` để cấu hình
của phía sử dụng luôn được kiểm tra theo hợp đồng công khai.

#### ExecutionResult {#executionresult}

Giá trị mà một `ProcessPromise` (hoặc `execute()`) trả về khi được await:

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

Siêu dữ liệu thực thi ghi tên adapter được chọn và, khi khả dụng, máy chủ từ
xa hoặc container. `stdall` bảo toàn thứ tự được tiến trình cha quan sát giữa
stdout và stderr. `buffer()` trả về các byte gốc đã thu thập.

#### ProcessOutput {#processoutput}

Sử dụng kiểu công khai `ExecutionResult` cho đầu ra của lệnh đã hoàn tất. Các
phương thức tiện ích trên `ProcessPromise` trích xuất văn bản, JSON và từng
dòng từ kiểu này.

### Các kiểu lỗi {#error-types}

`ExecutionError` mang theo loại lỗi đã phân loại, mã lỗi và thông tin chi tiết.
Các lỗi thực thi và lỗi adapter đều kế thừa từ nó. `RetryError` kế thừa `Error`
và bổ sung kết quả của các lần thử thực thi lệnh.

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

Các lớp con cụ thể và những trường mà mỗi lớp thực sự bổ sung:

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

`ExecutionError.kind` xác định nguyên nhân trên mọi adapter. Adapter cục bộ
Node bảo toàn `TimeoutError`. Một transport được phân loại là có thể khôi phục
có thể được thiết lập lại. Hãy kiểm tra một hiệu ứng có khả năng đã hoàn tất
trước khi chạy lại nó. `ExecutionOutcomeUnknownError` ghi nhận tường minh sự
không chắc chắn đó.

`explainExitCode(exitCode: number): string` là hàm thực tế được export để
chuyển một mã thoát trần thành mô tả ngắn gọn — không có enum `ExitCode` nào:

```typescript
import { explainExitCode } from '@xec-sh/core';

explainExitCode(2);   // 'misuse of shell builtins'
explainExitCode(126); // 'command found but not executable'
explainExitCode(127); // 'command not found'
explainExitCode(137); // 'killed — SIGKILL, commonly an out-of-memory kill'
explainExitCode(143); // 'terminated — SIGTERM, commonly an orchestrator stopping the process'
explainExitCode(0);   // '' — nothing worth explaining
```

Tín hiệu xuyên suốt là các chuỗi `NodeJS.Signals` thuần (`kill(signal?: NodeJS.Signals)`,
`ExecutionResult.signal?: string`) — không có enum `Signal` tùy chỉnh nào.

### Các kiểu sự kiện {#event-types}

Mọi engine (và các ngữ cảnh SSH/K8s/Docker, vì chúng ủy quyền cho một engine)
đều là một `TypedEventEmitter<UshEventMap>`: `.on(event, listener)`, `.once(...)`,
`.off(...)`, `.emit(...)`. Không có cặp `ExecutionEvent`/`ConnectionEvent` chung
nào — mỗi sự kiện có tên và cấu trúc riêng biệt. Tất cả sự kiện đều dùng chung
một kiểu cơ sở:

```typescript
interface BaseUshEvent {
  timestamp: Date;
  adapter: string;
}
```

Một vài cấu trúc sự kiện tiêu biểu:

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

Toàn bộ tập hợp kiểu sự kiện được export: `UshEvent`, `UshEventMap`, `UshEventType`,
`BaseUshEvent`, `CommandStartEvent`, `CommandCompleteEvent`, `CommandErrorEvent`,
`CommandRetryEvent`, `RetryAttemptEvent`, `RetrySuccessEvent`, `RetryFailedEvent`,
`ConnectionOpenEvent`, `ConnectionCloseEvent`, `SSHConnectEvent`, `SSHDisconnectEvent`,
`SSHReconnectEvent`, `SSHExecuteEvent`, `SSHPoolMetricsEvent`, `DockerRunEvent`,
`DockerExecEvent`, `K8sExecEvent`, `TransferStartEvent`, `TransferCompleteEvent`,
`TransferErrorEvent`, `TypedEventEmitter`.

## Bộ bảo vệ kiểu {#type-guards}

Sử dụng các hàm kiểm tra công khai để giải phóng tài nguyên và phân loại transport.

```typescript
import { ExecutionEngine, classifyFailure, isRecoverable, isDisposable } from '@xec-sh/core';

const engine = new ExecutionEngine();
console.log(isRecoverable(classifyFailure({ code: 'ECONNREFUSED' })));
if (isDisposable(engine)) await engine.dispose();
```

Thu hẹp các tùy chọn adapter bằng thuộc tính phân biệt `type` và các target đã
phân tích cú pháp bằng `kind`. Sử dụng `instanceof` cho các lớp lỗi công khai và
`classifyFailure()` khi giá trị bị ném ra có thể đến từ một thư viện khác.

## Mẫu Result {#the-result-pattern}

`.nothrow()` trả về một `ExecutionResult` cho lệnh hoàn tất với mã thoát khác
không. Kiểm tra các trường `ok`, `exitCode`, `stderr` và `cause` của nó.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr, result.cause);
}
```

Các lỗi transport, xác thực và hạ tầng vẫn có thể reject. Hãy xử lý chúng bằng
hệ thống phân cấp lỗi định kiểu và bảo toàn các kết quả chưa xác định.

## Tài liệu liên quan {#related-documentation}

- [Tổng quan API](./index.md) - Tổng quan về API
- [Execution Engine](./execution-engine.md) - Các kiểu của engine
- [Process Promise](./process-promise.md) - Các kiểu của Promise
- [Cấu hình](../configuration/overview.md) - Cấu trúc cấu hình (cấu hình task và target ở cấp `@xec-sh/ops`/CLI nằm tại đây, không nằm trong `@xec-sh/core`)
