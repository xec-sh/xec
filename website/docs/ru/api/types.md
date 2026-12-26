---
title: "Определения типов"
description: "Определения типов TypeScript для базовой библиотеки Xec"
slug: "/ru/docs/api/types"
locale: "ru"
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

# Определения типов {#type-definitions}

## Ссылка на реализацию {#implementation-reference}

**Исходные файлы:**
- `packages/core/src/types/command.ts` — `Command` и типы параметров адаптеров
- `packages/core/src/types/result.ts` — `ExecutionResult`
- `packages/core/src/types/process.ts` — `ProcessPromise`, `ProcessHandle`
- `packages/core/src/types/execution.ts` — `ExecutionEngineConfig`
- `packages/core/src/types/events.ts` — типы событий
- `packages/core/src/core/failure-kind.ts` — `FailureKind`

`Target` описывает целевое окружение с помощью дискриминатора `kind`. Параметры
адаптера описывают конфигурацию выполнения и используют `type`. Разберите цель
перед тем, как сопоставлять её с соответствующим контекстом выполнения.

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

## Основные типы {#core-types}

### Типы параметров адаптера {#adapter-option-types}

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

Эти четыре типа объединены внутри в `AdapterSpecificOptions` (сам по себе он не
экспортируется по имени) и задаются в `Command` через `adapter`/`adapterOptions` —
хотя на практике вы обращаетесь к ним через `$.ssh(...)`, `$.docker(...)`,
`$.k8s(...)`, `$.local()`, а не собираете `Command` вручную.

### Типы выполнения {#execution-types}

#### Command {#command}

Полная структура, которую принимает `$.execute()` и формирует внутри себя любой
другой метод выполнения.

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

`Command` также содержит поля `stdin`, `cwd`, `signal`, `timeoutSignal`, `retry` и
`progress`. Выводите подмножества параметров с помощью `Pick<Command, ...>`, чтобы
конфигурация на стороне потребителя проверялась по публичному контракту.

#### ExecutionResult {#executionresult}

Значение, с которым разрешается `ProcessPromise` (или `execute()`):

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

Метаданные выполнения содержат имя выбранного адаптера и, где доступно,
удалённый хост или контейнер. `stdall` сохраняет порядок, в котором родительский
процесс наблюдал вывод между stdout и stderr. `buffer()` возвращает исходные
перехваченные байты.

#### ProcessOutput {#processoutput}

Используйте публичный тип `ExecutionResult` для вывода завершённой команды.
Вспомогательные методы `ProcessPromise` извлекают из него текст, JSON и строки.

### Типы ошибок {#error-types}

`ExecutionError` содержит классифицированный тип сбоя, код ошибки и подробности.
От него наследуются ошибки выполнения и ошибки адаптеров. `RetryError` расширяет
`Error` и добавляет результаты выполненных попыток.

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

Конкретные подклассы и поля, которые добавляет каждый из них:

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

`ExecutionError.kind` определяет причину сбоя независимо от адаптера. Локальный
адаптер Node сохраняет `TimeoutError`. Транспорт, классифицированный как
восстанавливаемый, можно переустановить. Проверьте возможно завершённый эффект,
прежде чем повторять его. `ExecutionOutcomeUnknownError` явно фиксирует эту
неопределённость.

`explainExitCode(exitCode: number): string` — это реально экспортируемая функция,
преобразующая числовой код завершения в краткое пояснение; перечисления `ExitCode`
не существует:

```typescript
import { explainExitCode } from '@xec-sh/core';

explainExitCode(2);   // 'misuse of shell builtins'
explainExitCode(126); // 'command found but not executable'
explainExitCode(127); // 'command not found'
explainExitCode(137); // 'killed — SIGKILL, commonly an out-of-memory kill'
explainExitCode(143); // 'terminated — SIGTERM, commonly an orchestrator stopping the process'
explainExitCode(0);   // '' — nothing worth explaining
```

Сигналы повсеместно представлены обычными строками `NodeJS.Signals`
(`kill(signal?: NodeJS.Signals)`, `ExecutionResult.signal?: string`) —
отдельного перечисления `Signal` нет.

### Типы событий {#event-types}

Каждый движок (а также контексты SSH, K8s и Docker, поскольку они делегируют ему
работу) является `TypedEventEmitter<UshEventMap>`: `.on(event, listener)`,
`.once(...)`, `.off(...)`, `.emit(...)`. Общей пары `ExecutionEvent`/`ConnectionEvent`
нет — у каждого события собственная именованная структура. Все события имеют
общую базу:

```typescript
interface BaseUshEvent {
  timestamp: Date;
  adapter: string;
}
```

Несколько показательных структур событий:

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

Полный набор экспортируемых типов событий: `UshEvent`, `UshEventMap`, `UshEventType`,
`BaseUshEvent`, `CommandStartEvent`, `CommandCompleteEvent`, `CommandErrorEvent`,
`CommandRetryEvent`, `RetryAttemptEvent`, `RetrySuccessEvent`, `RetryFailedEvent`,
`ConnectionOpenEvent`, `ConnectionCloseEvent`, `SSHConnectEvent`, `SSHDisconnectEvent`,
`SSHReconnectEvent`, `SSHExecuteEvent`, `SSHPoolMetricsEvent`, `DockerRunEvent`,
`DockerExecEvent`, `K8sExecEvent`, `TransferStartEvent`, `TransferCompleteEvent`,
`TransferErrorEvent`, `TypedEventEmitter`.

## Защитники типов {#type-guards}

Используйте публичные предикаты для освобождения ресурсов и классификации
транспорта.

```typescript
import { ExecutionEngine, classifyFailure, isRecoverable, isDisposable } from '@xec-sh/core';

const engine = new ExecutionEngine();
console.log(isRecoverable(classifyFailure({ code: 'ECONNREFUSED' })));
if (isDisposable(engine)) await engine.dispose();
```

Сужайте типы параметров адаптера по дискриминатору `type`, а разобранные цели —
по `kind`. Используйте `instanceof` для публичных классов ошибок и
`classifyFailure()`, когда выброшенное значение может прийти из сторонней библиотеки.

## Паттерн Result {#the-result-pattern}

`.nothrow()` возвращает `ExecutionResult` для команды, завершившейся с ненулевым
кодом. Проверяйте поля `ok`, `exitCode`, `stderr` и `cause`.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr, result.cause);
}
```

Ошибки транспорта, аутентификации и инфраструктуры всё равно могут отклонять
промис. Обрабатывайте их с помощью типизированной иерархии ошибок и сохраняйте
информацию о неопределённых исходах.

## Связанная документация {#related-documentation}

- [Обзор API](./index.md) — обзор API
- [Движок выполнения](./execution-engine.md) — типы движка
- [Process Promise](./process-promise.md) — типы промисов
- [Конфигурация](../configuration/overview.md) — структура конфигурации (настройки задач и целей уровня `@xec-sh/ops`/CLI находятся здесь, а не в `@xec-sh/core`)
