---
title: "Визначення типів"
description: "Визначення типів TypeScript для базової бібліотеки Xec"
slug: "/uk/docs/api/types"
locale: "uk"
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

# Визначення типів {#type-definitions}

## Посилання на реалізацію {#implementation-reference}

**Вихідні файли:**
- `packages/core/src/types/command.ts` — `Command` та типи параметрів адаптерів
- `packages/core/src/types/result.ts` — `ExecutionResult`
- `packages/core/src/types/process.ts` — `ProcessPromise`, `ProcessHandle`
- `packages/core/src/types/execution.ts` — `ExecutionEngineConfig`
- `packages/core/src/types/events.ts` — типи подій
- `packages/core/src/core/failure-kind.ts` — `FailureKind`

`Target` описує призначення за допомогою дискримінатора `kind`. Параметри адаптера описують конфігурацію виконання та використовують `type`. Спочатку розберіть ціль, перш ніж зіставляти її з відповідним контекстом виконання.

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

## Основні типи {#core-types}

### Типи параметрів адаптерів {#adapter-option-types}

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

Ці чотири типи внутрішньо об’єднані як `AdapterSpecificOptions` (сам тип не експортується за іменем) і задаються в `Command` через `adapter`/`adapterOptions` — хоча на практиці ви звертаєтеся до них через `$.ssh(...)`, `$.docker(...)`, `$.k8s(...)`, `$.local()`, а не створюєте `Command` вручну.

### Типи виконання {#execution-types}

#### Command {#command}

Повна структура, яку приймає `$.execute()` і внутрішньо формує кожен інший метод виконання.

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

`Command` також містить `stdin`, `cwd`, `signal`, `timeoutSignal`, `retry` та `progress`. Отримуйте підмножини параметрів за допомогою `Pick<Command, ...>`, щоб конфігурація споживача перевірялася на відповідність публічному контракту.

#### ExecutionResult {#executionresult}

Значення, до якого обчислюється очікуваний `ProcessPromise` (або `execute()`):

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

Метадані виконання містять назву вибраного адаптера та, де це доступно, віддалений хост або контейнер. `stdall` зберігає порядок, зафіксований батьківським процесом між stdout та stderr. `buffer()` повертає захоплені вихідні байти.

#### ProcessOutput {#processoutput}

Використовуйте публічний тип `ExecutionResult` для результату завершеної команди. Допоміжні методи на `ProcessPromise` отримують із нього текст, JSON та рядки.

### Типи помилок {#error-types}

`ExecutionError` містить класифікований вид збою, код помилки та деталі. Від нього успадковуються помилки виконання та адаптерів. `RetryError` розширює `Error` і додає результати спроб виконання команд.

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

Конкретні підкласи та поля, які фактично додає кожен із них:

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

`ExecutionError.kind` визначає причину в усіх адаптерах. Локальний адаптер Node зберігає `TimeoutError`. Транспорт, класифікований як відновлюваний, можна повторно встановити. Перш ніж повторювати дію, перевірте ефект, який міг уже завершитися. `ExecutionOutcomeUnknownError` явно фіксує цю невизначеність.

`explainExitCode(exitCode: number): string` — це реальна експортована функція для перетворення числового коду виходу на коротке пояснення; переліку `ExitCode` не існує:

```typescript
import { explainExitCode } from '@xec-sh/core';

explainExitCode(2);   // 'misuse of shell builtins'
explainExitCode(126); // 'command found but not executable'
explainExitCode(127); // 'command not found'
explainExitCode(137); // 'killed — SIGKILL, commonly an out-of-memory kill'
explainExitCode(143); // 'terminated — SIGTERM, commonly an orchestrator stopping the process'
explainExitCode(0);   // '' — nothing worth explaining
```

Сигнали скрізь представлені звичайними рядками `NodeJS.Signals` (`kill(signal?: NodeJS.Signals)`, `ExecutionResult.signal?: string`) — спеціального переліку `Signal` немає.

### Типи подій {#event-types}

Кожен рушій (і контексти SSH/K8s/Docker, оскільки вони делегують виконання йому) є `TypedEventEmitter<UshEventMap>`: `.on(event, listener)`, `.once(...)`, `.off(...)`, `.emit(...)`. Узагальненої пари `ExecutionEvent`/`ConnectionEvent` немає — кожна подія має власну іменовану конкретну структуру. Усі події мають спільний базовий тип:

```typescript
interface BaseUshEvent {
  timestamp: Date;
  adapter: string;
}
```

Кілька показових структур подій:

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

Повний набір експортованих типів подій: `UshEvent`, `UshEventMap`, `UshEventType`, `BaseUshEvent`, `CommandStartEvent`, `CommandCompleteEvent`, `CommandErrorEvent`, `CommandRetryEvent`, `RetryAttemptEvent`, `RetrySuccessEvent`, `RetryFailedEvent`, `ConnectionOpenEvent`, `ConnectionCloseEvent`, `SSHConnectEvent`, `SSHDisconnectEvent`, `SSHReconnectEvent`, `SSHExecuteEvent`, `SSHPoolMetricsEvent`, `DockerRunEvent`, `DockerExecEvent`, `K8sExecEvent`, `TransferStartEvent`, `TransferCompleteEvent`, `TransferErrorEvent`, `TypedEventEmitter`.

## Захисники типів {#type-guards}

Використовуйте публічні предикати для вивільнення ресурсів і класифікації транспорту.

```typescript
import { ExecutionEngine, classifyFailure, isRecoverable, isDisposable } from '@xec-sh/core';

const engine = new ExecutionEngine();
console.log(isRecoverable(classifyFailure({ code: 'ECONNREFUSED' })));
if (isDisposable(engine)) await engine.dispose();
```

Звужуйте типи параметрів адаптера за їхнім дискримінатором `type`, а розібрані цілі — за `kind`. Використовуйте `instanceof` для публічних класів помилок і `classifyFailure()`, коли викинуте значення може надходити з іншої бібліотеки.

## Патерн Result {#the-result-pattern}

`.nothrow()` повертає `ExecutionResult` для завершеної команди з ненульовим кодом виходу. Перевіряйте його поля `ok`, `exitCode`, `stderr` та `cause`.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr, result.cause);
}
```

Помилки транспорту, автентифікації та інфраструктури все одно можуть відхиляти проміс. Обробляйте їх за допомогою типізованої ієрархії помилок і зберігайте невизначені результати.

## Пов’язана документація {#related-documentation}

- [Індекс API](./index.md) — огляд API
- [Рушій виконання](./execution-engine.md) — типи рушія
- [Process Promise](./process-promise.md) — типи промісів
- [Конфігурація](../configuration/overview.md) — структура конфігурації (конфігурація завдань і цілей рівня `@xec-sh/ops`/CLI розташована тут, а не в `@xec-sh/core`)
