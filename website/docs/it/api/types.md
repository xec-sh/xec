---
title: "Definizioni dei tipi"
description: "Definizioni dei tipi TypeScript per la libreria core di Xec"
slug: "/it/docs/api/types"
locale: "it"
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

# Definizioni dei tipi {#type-definitions}

## Riferimento all'implementazione {#implementation-reference}

**File sorgente:**
- `packages/core/src/types/command.ts` - `Command` e tipi delle opzioni dell'adapter
- `packages/core/src/types/result.ts` - `ExecutionResult`
- `packages/core/src/types/process.ts` - `ProcessPromise`, `ProcessHandle`
- `packages/core/src/types/execution.ts` - `ExecutionEngineConfig`
- `packages/core/src/types/events.ts` - Tipi di evento
- `packages/core/src/core/failure-kind.ts` - `FailureKind`

`Target` descrive una destinazione utilizzando il discriminatore `kind`. Le opzioni dell'adapter descrivono la configurazione di esecuzione e utilizzano `type`. Analizza un target prima di mapparlo al corrispondente contesto di esecuzione.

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

## Tipi principali {#core-types}

### Tipi di opzioni dell'adapter {#adapter-option-types}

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

Questi quattro tipi vengono combinati internamente come `AdapterSpecificOptions` (che a sua volta non è esportato per nome) e impostati su un `Command` tramite `adapter`/`adapterOptions` — sebbene in pratica li si raggiunga tramite `$.ssh(...)`, `$.docker(...)`, `$.k8s(...)`, `$.local()` invece di costruire manualmente un `Command`.

### Tipi di esecuzione {#execution-types}

#### Command {#command}

La struttura completa accettata da `$.execute()` e costruita internamente da ogni altro metodo di esecuzione.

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

`Command` include inoltre `stdin`, `cwd`, `signal`, `timeoutSignal`, `retry` e `progress`. Deriva sottoinsiemi di opzioni con `Pick<Command, ...>` per mantenere la configurazione del consumer verificata rispetto al contratto pubblico.

#### ExecutionResult {#executionresult}

Ciò a cui si risolve una `ProcessPromise` attesa (o `execute()`):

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

I metadati di esecuzione indicano l'adapter selezionato e, ove disponibile, l'host remoto o il container. `stdall` preserva l'ordine osservato dal processo padre tra stdout e stderr. `buffer()` restituisce i byte originali catturati.

#### ProcessOutput {#processoutput}

Usa il tipo pubblico `ExecutionResult` per l'output di un comando completato. I metodi di utilità su `ProcessPromise` ricavano da esso testo, JSON e righe.

### Tipi di errore {#error-types}

`ExecutionError` trasporta il tipo di errore classificato, il codice di errore e i dettagli. Gli errori di esecuzione e dell'adapter derivano da esso. `RetryError` estende `Error` e aggiunge i risultati dei comandi tentati.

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

Le sottoclassi concrete e i campi che ciascuna aggiunge effettivamente:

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

`ExecutionError.kind` identifica la causa trasversalmente tra gli adapter. L'adapter locale Node preserva `TimeoutError`. Un trasporto classificato come recuperabile può essere ristabilito. Ispeziona un effetto potenzialmente completato prima di ripeterlo. `ExecutionOutcomeUnknownError` registra esplicitamente tale incertezza.

`explainExitCode(exitCode: number): string` è la funzione reale ed esportata per trasformare un codice di uscita numerico in una breve spiegazione — non esiste alcun enum `ExitCode`:

```typescript
import { explainExitCode } from '@xec-sh/core';

explainExitCode(2);   // 'misuse of shell builtins'
explainExitCode(126); // 'command found but not executable'
explainExitCode(127); // 'command not found'
explainExitCode(137); // 'killed — SIGKILL, commonly an out-of-memory kill'
explainExitCode(143); // 'terminated — SIGTERM, commonly an orchestrator stopping the process'
explainExitCode(0);   // '' — nothing worth explaining
```

I segnali sono semplici stringhe `NodeJS.Signals` ovunque (`kill(signal?: NodeJS.Signals)`, `ExecutionResult.signal?: string`) — non esiste alcun enum `Signal` personalizzato.

### Tipi di evento {#event-types}

Ogni engine (e i contesti SSH/K8s/Docker, poiché delegano a uno di essi) è un `TypedEventEmitter<UshEventMap>`: `.on(event, listener)`, `.once(...)`, `.off(...)`, `.emit(...)`. Non esiste una coppia generica `ExecutionEvent`/`ConnectionEvent` — ogni evento ha una propria forma specifica e nominata. Tutti gli eventi condividono una base:

```typescript
interface BaseUshEvent {
  timestamp: Date;
  adapter: string;
}
```

Alcune forme di evento rappresentative:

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

L'insieme completo dei tipi di evento esportati: `UshEvent`, `UshEventMap`, `UshEventType`, `BaseUshEvent`, `CommandStartEvent`, `CommandCompleteEvent`, `CommandErrorEvent`, `CommandRetryEvent`, `RetryAttemptEvent`, `RetrySuccessEvent`, `RetryFailedEvent`, `ConnectionOpenEvent`, `ConnectionCloseEvent`, `SSHConnectEvent`, `SSHDisconnectEvent`, `SSHReconnectEvent`, `SSHExecuteEvent`, `SSHPoolMetricsEvent`, `DockerRunEvent`, `DockerExecEvent`, `K8sExecEvent`, `TransferStartEvent`, `TransferCompleteEvent`, `TransferErrorEvent`, `TypedEventEmitter`.

## Type Guard {#type-guards}

Usa i predicati pubblici per il rilascio delle risorse e la classificazione del trasporto.

```typescript
import { ExecutionEngine, classifyFailure, isRecoverable, isDisposable } from '@xec-sh/core';

const engine = new ExecutionEngine();
console.log(isRecoverable(classifyFailure({ code: 'ECONNREFUSED' })));
if (isDisposable(engine)) await engine.dispose();
```

Restringi le opzioni dell'adapter con il loro discriminatore `type` e i target analizzati con `kind`. Usa `instanceof` per le classi di errore pubbliche e `classifyFailure()` quando il valore lanciato potrebbe provenire da un'altra libreria.

## Il pattern Result {#the-result-pattern}

`.nothrow()` restituisce un `ExecutionResult` per un comando completato con stato diverso da zero. Ispeziona i relativi campi `ok`, `exitCode`, `stderr` e `cause`.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr, result.cause);
}
```

I guasti di trasporto, autenticazione e infrastruttura possono comunque provocare un rigetto. Gestiscili con la gerarchia tipizzata degli errori e preserva gli esiti incerti.

## Documentazione correlata {#related-documentation}

- [Indice API](./index.md) - Panoramica delle API
- [Motore di esecuzione](./execution-engine.md) - Tipi dell'engine
- [Process Promise](./process-promise.md) - Tipi delle Promise
- [Configurazione](../configuration/overview.md) - Struttura della configurazione (la configurazione di task e target a livello di `@xec-sh/ops`/CLI risiede qui, non in `@xec-sh/core`)
