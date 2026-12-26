---
title: "Definiciones de tipos"
description: "Definiciones de tipos de TypeScript para la biblioteca principal de Xec"
slug: "/es/docs/api/types"
locale: "es"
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

# Definiciones de tipos {#type-definitions}

## Referencia de implementación {#implementation-reference}

**Archivos fuente:**
- `packages/core/src/types/command.ts` - `Command` y tipos de opciones de adaptador
- `packages/core/src/types/result.ts` - `ExecutionResult`
- `packages/core/src/types/process.ts` - `ProcessPromise`, `ProcessHandle`
- `packages/core/src/types/execution.ts` - `ExecutionEngineConfig`
- `packages/core/src/types/events.ts` - Tipos de eventos
- `packages/core/src/core/failure-kind.ts` - `FailureKind`

`Target` describe un destino mediante el discriminador `kind`. Las opciones de adaptador
describen la configuración de ejecución y usan `type`. Analiza un destino
antes de asignarlo al contexto de ejecución correspondiente.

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

## Tipos principales {#core-types}

### Tipos de opciones de adaptador {#adapter-option-types}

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

Estos cuatro se combinan internamente como `AdapterSpecificOptions` (que no se
exporta por nombre) y se establecen en un `Command` mediante `adapter`/`adapterOptions` —
aunque en la práctica accedes a ellos a través de `$.ssh(...)`, `$.docker(...)`,
`$.k8s(...)`, `$.local()` en lugar de construir un `Command` manualmente.

### Tipos de ejecución {#execution-types}

#### Command {#command}

La forma completa aceptada por `$.execute()` y construida internamente por cualquier
otro método de ejecución.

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

`Command` también incluye `stdin`, `cwd`, `signal`, `timeoutSignal`, `retry` y
`progress`. Deriva subconjuntos de opciones con `Pick<Command, ...>` para mantener la configuración del consumidor
verificada frente al contrato público.

#### ExecutionResult {#executionresult}

A lo que se resuelve una `ProcessPromise` (o `execute()`) esperada:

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

Los metadatos de ejecución nombran el adaptador seleccionado y, cuando está disponible, el
host remoto o contenedor. `stdall` preserva el orden observado por el
proceso padre entre stdout y stderr. `buffer()` devuelve los bytes originales capturados.

#### ProcessOutput {#processoutput}

Usa el tipo público `ExecutionResult` para la salida de un comando completado. Los
métodos de conveniencia en `ProcessPromise` derivan texto, JSON y líneas a partir de él.

### Tipos de error {#error-types}

`ExecutionError` transporta el tipo de fallo clasificado, el código de error y los detalles.
Los errores de ejecución y de adaptador derivan de él. `RetryError` extiende `Error` y
añade los resultados de sus comandos intentados.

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

Las subclases concretas, y los campos que cada una añade realmente:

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

`ExecutionError.kind` identifica la causa en todos los adaptadores. El adaptador local de Node
preserva `TimeoutError`. Un transporte clasificado como recuperable puede
restablecerse. Inspecciona un efecto posiblemente completado antes de volver a reproducirlo.
`ExecutionOutcomeUnknownError` registra explícitamente esa incertidumbre.

`explainExitCode(exitCode: number): string` es la función real y exportada
para convertir un código de salida numérico en una explicación breve — no existe ningún
enum `ExitCode`:

```typescript
import { explainExitCode } from '@xec-sh/core';

explainExitCode(2);   // 'misuse of shell builtins'
explainExitCode(126); // 'command found but not executable'
explainExitCode(127); // 'command not found'
explainExitCode(137); // 'killed — SIGKILL, commonly an out-of-memory kill'
explainExitCode(143); // 'terminated — SIGTERM, commonly an orchestrator stopping the process'
explainExitCode(0);   // '' — nothing worth explaining
```

Las señales son cadenas simples `NodeJS.Signals` en todo el código (`kill(signal?: NodeJS.Signals)`,
`ExecutionResult.signal?: string`) — no existe ningún enum `Signal` personalizado.

### Tipos de eventos {#event-types}

Cada motor (y los contextos SSH/K8s/Docker, ya que delegan en uno)
es un `TypedEventEmitter<UshEventMap>`: `.on(event, listener)`, `.once(...)`,
`.off(...)`, `.emit(...)`. No existe un par genérico `ExecutionEvent`/`ConnectionEvent` —
cada evento tiene su propia forma específica y nombrada. Todos los eventos comparten una base:

```typescript
interface BaseUshEvent {
  timestamp: Date;
  adapter: string;
}
```

Algunas formas de eventos representativas:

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

El conjunto completo de tipos de eventos exportados: `UshEvent`, `UshEventMap`, `UshEventType`,
`BaseUshEvent`, `CommandStartEvent`, `CommandCompleteEvent`, `CommandErrorEvent`,
`CommandRetryEvent`, `RetryAttemptEvent`, `RetrySuccessEvent`, `RetryFailedEvent`,
`ConnectionOpenEvent`, `ConnectionCloseEvent`, `SSHConnectEvent`, `SSHDisconnectEvent`,
`SSHReconnectEvent`, `SSHExecuteEvent`, `SSHPoolMetricsEvent`, `DockerRunEvent`,
`DockerExecEvent`, `K8sExecEvent`, `TransferStartEvent`, `TransferCompleteEvent`,
`TransferErrorEvent`, `TypedEventEmitter`.

## Guardas de tipo {#type-guards}

Usa los predicados públicos para la liberación de recursos y la clasificación de transporte.

```typescript
import { ExecutionEngine, classifyFailure, isRecoverable, isDisposable } from '@xec-sh/core';

const engine = new ExecutionEngine();
console.log(isRecoverable(classifyFailure({ code: 'ECONNREFUSED' })));
if (isDisposable(engine)) await engine.dispose();
```

Restringe las opciones de adaptador con su discriminador `type` y los destinos analizados
con `kind`. Usa `instanceof` para clases de error públicas y `classifyFailure()`
cuando el valor lanzado pueda provenir de otra biblioteca.

## El patrón de resultado {#the-result-pattern}

`.nothrow()` devuelve un `ExecutionResult` para un comando completado con código distinto de cero.
Inspecciona sus campos `ok`, `exitCode`, `stderr` y `cause`.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr, result.cause);
}
```

Los fallos de transporte, autenticación e infraestructura pueden seguir rechazándose.
Manéjalos con la jerarquía de errores tipados y preserva los resultados inciertos.

## Documentación relacionada {#related-documentation}

- [Índice de la API](./index.md) - Descripción general de la API
- [Motor de ejecución](./execution-engine.md) - Tipos del motor
- [Promesa de proceso](./process-promise.md) - Tipos de promesa
- [Configuración](../configuration/overview.md) - Estructura de configuración (la configuración de tareas y destinos a nivel de `@xec-sh/ops`/CLI reside aquí, no en `@xec-sh/core`)
