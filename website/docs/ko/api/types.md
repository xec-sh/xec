---
title: "타입 정의"
description: "Xec 코어 라이브러리의 TypeScript 타입 정의"
slug: "/ko/docs/api/types"
locale: "ko"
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

# 타입 정의 {#type-definitions}

## 구현 참조 {#implementation-reference}

**소스 파일:**
- `packages/core/src/types/command.ts` - `Command` 및 어댑터 옵션 타입
- `packages/core/src/types/result.ts` - `ExecutionResult`
- `packages/core/src/types/process.ts` - `ProcessPromise`, `ProcessHandle`
- `packages/core/src/types/execution.ts` - `ExecutionEngineConfig`
- `packages/core/src/types/events.ts` - 이벤트 타입
- `packages/core/src/core/failure-kind.ts` - `FailureKind`

`Target`은 `kind` 판별자(discriminator)를 사용하여 대상을 설명합니다. 어댑터 옵션은 실행 구성을 설명하며 `type`을 사용합니다. 대상을 해당하는 실행 컨텍스트에 매핑하기 전에 먼저 대상을 파싱하세요.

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

## 코어 타입 {#core-types}

### 어댑터 옵션 타입 {#adapter-option-types}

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

이 네 가지 타입은 내부적으로 `AdapterSpecificOptions`로 결합되며(자체 이름으로 내보내지는 않음) `Command`의 `adapter`/`adapterOptions`를 통해 설정됩니다. 하지만 실제로는 `Command`를 직접 구성하기보다 `$.ssh(...)`, `$.docker(...)`, `$.k8s(...)`, `$.local()`을 통해 접근하게 됩니다.

### 실행 타입 {#execution-types}

#### Command {#command}

`$.execute()`가 허용하고 다른 모든 실행 메서드가 내부적으로 구성하는 전체 형태입니다.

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

`Command`는 `stdin`, `cwd`, `signal`, `timeoutSignal`, `retry`, `progress`도 포함합니다. 소비자 구성이 공개 계약과 일치하도록 타입 검사를 유지하려면 `Pick<Command, ...>`로 옵션 하위 집합을 파생하세요.

#### ExecutionResult {#executionresult}

awaited `ProcessPromise`(또는 `execute()`)가 반환하는 결과입니다:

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

실행 메타데이터에는 선택된 어댑터와(사용 가능한 경우) 원격 호스트 또는 컨테이너 이름이 포함됩니다. `stdall`은 부모 프로세스가 stdout과 stderr 전반에서 관찰한 순서를 보존합니다. `buffer()`는 캡처된 원본 바이트를 반환합니다.

#### ProcessOutput {#processoutput}

완료된 명령 출력에는 공개 `ExecutionResult` 타입을 사용하세요. `ProcessPromise`의 편의 메서드는 이 타입에서 텍스트, JSON, 줄 단위 결과를 파생합니다.

### 오류 타입 {#error-types}

`ExecutionError`는 분류된 실패 종류, 오류 코드 및 세부 정보를 포함합니다. 실행 오류와 어댑터 오류는 이 클래스에서 파생됩니다. `RetryError`는 `Error`를 확장하며 시도한 명령들의 결과를 추가합니다.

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

구체적인 하위 클래스와 각 클래스가 실제로 추가하는 필드는 다음과 같습니다:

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

`ExecutionError.kind`는 어댑터 전반에 걸쳐 원인을 식별합니다. Node 로컬 어댑터는 `TimeoutError`를 보존합니다. 복구 가능(recoverable)으로 분류된 트랜스포트는 다시 연결할 수 있습니다. 명령을 재실행하기 전에 이미 완료되었을 가능성이 있는 부수 효과를 먼저 검사하세요. `ExecutionOutcomeUnknownError`는 이러한 불확실성을 명시적으로 기록합니다.

`explainExitCode(exitCode: number): string`은 단순한 종료 코드를 짧은 설명으로 변환하기 위해 실제로 내보내지는 함수입니다. 별도의 `ExitCode` 열거형은 없습니다:

```typescript
import { explainExitCode } from '@xec-sh/core';

explainExitCode(2);   // 'misuse of shell builtins'
explainExitCode(126); // 'command found but not executable'
explainExitCode(127); // 'command not found'
explainExitCode(137); // 'killed — SIGKILL, commonly an out-of-memory kill'
explainExitCode(143); // 'terminated — SIGTERM, commonly an orchestrator stopping the process'
explainExitCode(0);   // '' — nothing worth explaining
```

시그널은 전반적으로 일반 `NodeJS.Signals` 문자열(`kill(signal?: NodeJS.Signals)`, `ExecutionResult.signal?: string`)로 사용되며, 별도의 사용자 정의 `Signal` 열거형은 없습니다.

### 이벤트 타입 {#event-types}

모든 엔진(및 엔진에 위임하는 SSH/K8s/Docker 컨텍스트)은 `TypedEventEmitter<UshEventMap>`입니다: `.on(event, listener)`, `.once(...)`, `.off(...)`, `.emit(...)`. 범용적인 `ExecutionEvent`/`ConnectionEvent` 쌍은 없으며, 각 이벤트마다 고유한 이름과 구체적인 형태를 가집니다. 모든 이벤트는 다음 기본 형태를 공유합니다:

```typescript
interface BaseUshEvent {
  timestamp: Date;
  adapter: string;
}
```

대표적인 이벤트 형태는 다음과 같습니다:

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

내보내지는 전체 이벤트 타입 목록: `UshEvent`, `UshEventMap`, `UshEventType`, `BaseUshEvent`, `CommandStartEvent`, `CommandCompleteEvent`, `CommandErrorEvent`, `CommandRetryEvent`, `RetryAttemptEvent`, `RetrySuccessEvent`, `RetryFailedEvent`, `ConnectionOpenEvent`, `ConnectionCloseEvent`, `SSHConnectEvent`, `SSHDisconnectEvent`, `SSHReconnectEvent`, `SSHExecuteEvent`, `SSHPoolMetricsEvent`, `DockerRunEvent`, `DockerExecEvent`, `K8sExecEvent`, `TransferStartEvent`, `TransferCompleteEvent`, `TransferErrorEvent`, `TypedEventEmitter`.

## 타입 가드 {#type-guards}

리소스 해제 및 트랜스포트 분류에는 공개 서술자(predicate) 함수를 사용하세요.

```typescript
import { ExecutionEngine, classifyFailure, isRecoverable, isDisposable } from '@xec-sh/core';

const engine = new ExecutionEngine();
console.log(isRecoverable(classifyFailure({ code: 'ECONNREFUSED' })));
if (isDisposable(engine)) await engine.dispose();
```

어댑터 옵션은 `type` 판별자로, 파싱된 대상은 `kind`로 타입을 좁히세요. 공개 오류 클래스에는 `instanceof`를 사용하고, 던져진 값이 다른 라이브러리에서 왔을 가능성이 있는 경우에는 `classifyFailure()`를 사용하세요.

## 결과 패턴 {#the-result-pattern}

`.nothrow()`는 0이 아닌 종료 코드로 완료된 명령에 대해 `ExecutionResult`를 반환합니다. `ok`, `exitCode`, `stderr`, `cause` 필드를 검사하세요.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr, result.cause);
}
```

트랜스포트, 인증 및 인프라 실패는 여전히 Promise를 거부(reject)할 수 있습니다. 타입이 지정된 오류 계층 구조로 이를 처리하고 불확실한 결과 상태를 보존하세요.

## 관련 문서 {#related-documentation}

- [API 색인](./index.md) - API 개요
- [실행 엔진](./execution-engine.md) - 엔진 타입
- [Process Promise](./process-promise.md) - Promise 타입
- [구성](../configuration/overview.md) - 구성 구조 (`@xec-sh/ops`/CLI 수준의 태스크 및 대상 구성은 `@xec-sh/core`가 아닌 여기에 위치합니다)
