---
title: "Definicje typów"
description: "Definicje typów TypeScript dla biblioteki rdzeniowej Xec"
slug: "/pl/docs/api/types"
locale: "pl"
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

# Definicje typów {#type-definitions}

## Dokumentacja referencyjna implementacji {#implementation-reference}

**Pliki źródłowe:**
- `packages/core/src/types/command.ts` - `Command` oraz typy opcji adapterów
- `packages/core/src/types/result.ts` - `ExecutionResult`
- `packages/core/src/types/process.ts` - `ProcessPromise`, `ProcessHandle`
- `packages/core/src/types/execution.ts` - `ExecutionEngineConfig`
- `packages/core/src/types/events.ts` - typy zdarzeń
- `packages/core/src/core/failure-kind.ts` - `FailureKind`

`Target` opisuje cel za pomocą dyskryminatora `kind`. Opcje adaptera opisują konfigurację wykonania i wykorzystują pole `type`. Przeanalizuj cel przed zmapowaniem go na odpowiedni kontekst wykonania.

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

## Typy podstawowe {#core-types}

### Typy opcji adapterów {#adapter-option-types}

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

Te cztery typy są wewnętrznie łączone jako `AdapterSpecificOptions` (sam typ nie jest eksportowany z nazwy) i ustawiane na obiekcie `Command` przez `adapter`/`adapterOptions` — choć w praktyce sięgasz po nie przez `$.ssh(...)`, `$.docker(...)`, `$.k8s(...)`, `$.local()`, zamiast budować obiekt `Command` ręcznie.

### Typy wykonania {#execution-types}

#### Command {#command}

Pełna struktura akceptowana przez `$.execute()` i budowana wewnętrznie przez każdą inną metodę wykonania.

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

`Command` przenosi również pola `stdin`, `cwd`, `signal`, `timeoutSignal`, `retry` oraz `progress`. Wyprowadzaj podzbiory opcji za pomocą `Pick<Command, ...>`, aby konfiguracja po stronie konsumenta była sprawdzana względem publicznego kontraktu.

#### ExecutionResult {#executionresult}

Wartość, do której rozwiązuje się oczekiwany (`await`) obiekt `ProcessPromise` (lub `execute()`):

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

Metadane wykonania wskazują wybrany adapter oraz — tam, gdzie są dostępne — zdalny host lub kontener. `stdall` zachowuje kolejność zaobserwowaną przez proces nadrzędny w ramach stdout i stderr. `buffer()` zwraca przechwycone oryginalne bajty.

#### ProcessOutput {#processoutput}

Dla wyników zakończonego polecenia używaj publicznego typu `ExecutionResult`. Metody pomocnicze na `ProcessPromise` wyprowadzają z niego tekst, JSON i linie.

### Typy błędów {#error-types}

`ExecutionError` zawiera sklasyfikowany rodzaj błędu, kod błędu oraz szczegóły. Błędy wykonania i adapterów dziedziczą po nim. `RetryError` rozszerza `Error` i dodaje wyniki podjętych prób wykonania polecenia.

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

Konkretne podklasy oraz pola, które każda z nich faktycznie dodaje:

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

`ExecutionError.kind` identyfikuje przyczynę niezależnie od adaptera. Lokalny adapter Node zachowuje `TimeoutError`. Transport sklasyfikowany jako możliwy do odzyskania (`recoverable`) może zostać nawiązany ponownie. Przed ponowieniem sprawdź, czy efekt mógł już zostać wykonany. `ExecutionOutcomeUnknownError` jawnie rejestruje tę niepewność.

`explainExitCode(exitCode: number): string` to rzeczywista, eksportowana funkcja zamieniająca sam kod wyjścia na krótkie wyjaśnienie — nie istnieje enum `ExitCode`:

```typescript
import { explainExitCode } from '@xec-sh/core';

explainExitCode(2);   // 'misuse of shell builtins'
explainExitCode(126); // 'command found but not executable'
explainExitCode(127); // 'command not found'
explainExitCode(137); // 'killed — SIGKILL, commonly an out-of-memory kill'
explainExitCode(143); // 'terminated — SIGTERM, commonly an orchestrator stopping the process'
explainExitCode(0);   // '' — nothing worth explaining
```

Sygnały są w całym API zwykłymi ciągami znaków `NodeJS.Signals` (`kill(signal?: NodeJS.Signals)`, `ExecutionResult.signal?: string`) — nie ma niestandardowego enuma `Signal`.

### Typy zdarzeń {#event-types}

Każdy silnik (oraz konteksty SSH/K8s/Docker, ponieważ delegują do niego zadania) jest instancją `TypedEventEmitter<UshEventMap>`: `.on(event, listener)`, `.once(...)`, `.off(...)`, `.emit(...)`. Nie istnieje ogólna para `ExecutionEvent`/`ConnectionEvent` — każde zdarzenie ma własną, nazwaną, konkretną strukturę. Wszystkie zdarzenia dzielą wspólny typ bazowy:

```typescript
interface BaseUshEvent {
  timestamp: Date;
  adapter: string;
}
```

Kilka reprezentatywnych kształtów zdarzeń:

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

Pełny zestaw eksportowanych typów zdarzeń: `UshEvent`, `UshEventMap`, `UshEventType`, `BaseUshEvent`, `CommandStartEvent`, `CommandCompleteEvent`, `CommandErrorEvent`, `CommandRetryEvent`, `RetryAttemptEvent`, `RetrySuccessEvent`, `RetryFailedEvent`, `ConnectionOpenEvent`, `ConnectionCloseEvent`, `SSHConnectEvent`, `SSHDisconnectEvent`, `SSHReconnectEvent`, `SSHExecuteEvent`, `SSHPoolMetricsEvent`, `DockerRunEvent`, `DockerExecEvent`, `K8sExecEvent`, `TransferStartEvent`, `TransferCompleteEvent`, `TransferErrorEvent`, `TypedEventEmitter`.

## Strażnicy typów {#type-guards}

Używaj publicznych predykatów do zwalniania zasobów i klasyfikacji transportu.

```typescript
import { ExecutionEngine, classifyFailure, isRecoverable, isDisposable } from '@xec-sh/core';

const engine = new ExecutionEngine();
console.log(isRecoverable(classifyFailure({ code: 'ECONNREFUSED' })));
if (isDisposable(engine)) await engine.dispose();
```

Zawężaj opcje adapterów za pomocą ich dyskryminatora `type`, a sparsowane cele za pomocą `kind`. Używaj `instanceof` dla publicznych klas błędów oraz `classifyFailure()`, gdy rzucona wartość może pochodzić z innej biblioteki.

## Wzorzec wyniku {#the-result-pattern}

`.nothrow()` zwraca obiekt `ExecutionResult` dla zakończonego polecenia z niezerowym kodem wyjścia. Sprawdzaj jego pola `ok`, `exitCode`, `stderr` i `cause`.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr, result.cause);
}
```

Błędy transportu, uwierzytelniania i infrastruktury nadal mogą odrzucić obietnicę (`Promise`). Obsługuj je za pomocą typowanej hierarchii błędów i zachowuj niepewne wyniki.

## Powiązana dokumentacja {#related-documentation}

- [Indeks API](./index.md) - przegląd API
- [Silnik wykonania](./execution-engine.md) - typy silnika
- [Obietnica procesu](./process-promise.md) - typy obietnic
- [Konfiguracja](../configuration/overview.md) - struktura konfiguracji (konfiguracja zadań i celów na poziomie `@xec-sh/ops`/CLI znajduje się tutaj, a nie w `@xec-sh/core`)
