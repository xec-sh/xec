---
title: "Typdefinitionen"
description: "TypeScript-Typdefinitionen für die Xec-Core-Bibliothek"
slug: "/de/docs/api/types"
locale: "de"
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

# Typdefinitionen {#type-definitions}

## Implementierungsreferenz {#implementation-reference}

**Quelldateien:**
- `packages/core/src/types/command.ts` - `Command` und Adapter-Optionstypen
- `packages/core/src/types/result.ts` - `ExecutionResult`
- `packages/core/src/types/process.ts` - `ProcessPromise`, `ProcessHandle`
- `packages/core/src/types/execution.ts` - `ExecutionEngineConfig`
- `packages/core/src/types/events.ts` - Ereignistypen
- `packages/core/src/core/failure-kind.ts` - `FailureKind`

`Target` beschreibt ein Ziel mithilfe des Diskriminators `kind`. Adapter-Optionen
beschreiben die Ausführungskonfiguration und verwenden `type`. Parsen Sie ein Ziel,
bevor Sie es dem entsprechenden Ausführungskontext zuordnen.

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

## Kerntypen {#core-types}

### Adapter-Optionstypen {#adapter-option-types}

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

Diese vier werden intern als `AdapterSpecificOptions` zusammengefasst (selbst
nicht namentlich exportiert) und über `adapter`/`adapterOptions` auf einem `Command`
gesetzt — in der Praxis erreichen Sie sie jedoch über `$.ssh(...)`, `$.docker(...)`,
`$.k8s(...)`, `$.local()`, statt ein `Command` manuell zu erstellen.

### Ausführungstypen {#execution-types}

#### Command {#command}

Die vollständige Struktur, die von `$.execute()` akzeptiert und intern von jeder
anderen Ausführungsmethode erstellt wird.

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

`Command` enthält außerdem `stdin`, `cwd`, `signal`, `timeoutSignal`, `retry` und
`progress`. Leiten Sie Optionsteilmengen mit `Pick<Command, ...>` ab, um die
Konfiguration von Konsumenten gegen den öffentlichen Vertrag zu prüfen.

#### ExecutionResult {#executionresult}

Das Ergebnis, zu dem ein erwartetes `ProcessPromise` (oder `execute()`) auflöst:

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

Die Ausführungsmetadaten benennen den ausgewählten Adapter sowie, sofern verfügbar,
den Remote-Host oder Container. `stdall` bewahrt die vom Elternprozess beobachtete
Reihenfolge über stdout und stderr hinweg. `buffer()` gibt die erfassten
Original-Bytes zurück.

#### ProcessOutput {#processoutput}

Verwenden Sie den öffentlichen Typ `ExecutionResult` für die Ausgabe abgeschlossener
Befehle. Die Hilfsmethoden auf `ProcessPromise` leiten daraus Text, JSON und
Zeilen ab.

### Fehlertypen {#error-types}

`ExecutionError` enthält die klassifizierte Fehlerart, den Fehlercode und
Details. Ausführungs- und Adapterfehler erben davon. `RetryError` erweitert `Error`
und ergänzt die Ergebnisse seiner versuchten Befehle.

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

Die konkreten Unterklassen und die Felder, die jede tatsächlich hinzufügt:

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

`ExecutionError.kind` identifiziert die Ursache über Adapter hinweg. Der lokale
Node-Adapter bewahrt `TimeoutError`. Ein als wiederherstellbar klassifizierter
Transport kann neu aufgebaut werden. Prüfen Sie einen möglicherweise bereits
ausgeführten Effekt, bevor Sie ihn wiederholen. `ExecutionOutcomeUnknownError`
hält diese Unsicherheit explizit fest.

`explainExitCode(exitCode: number): string` ist die tatsächliche, exportierte Funktion,
um einen bloßen Exit-Code in eine kurze Erklärung umzuwandeln — es gibt kein
`ExitCode`-Enum:

```typescript
import { explainExitCode } from '@xec-sh/core';

explainExitCode(2);   // 'misuse of shell builtins'
explainExitCode(126); // 'command found but not executable'
explainExitCode(127); // 'command not found'
explainExitCode(137); // 'killed — SIGKILL, commonly an out-of-memory kill'
explainExitCode(143); // 'terminated — SIGTERM, commonly an orchestrator stopping the process'
explainExitCode(0);   // '' — nothing worth explaining
```

Signale sind durchgehend einfache `NodeJS.Signals`-Strings (`kill(signal?: NodeJS.Signals)`,
`ExecutionResult.signal?: string`) — es gibt kein benutzerdefiniertes `Signal`-Enum.

### Ereignistypen {#event-types}

Jede Engine (und auch die SSH-/K8s-/Docker-Kontexte, da sie an eine Engine delegieren)
ist ein `TypedEventEmitter<UshEventMap>`: `.on(event, listener)`, `.once(...)`,
`.off(...)`, `.emit(...)`. Es gibt kein generisches `ExecutionEvent`/`ConnectionEvent`-Paar —
jedes Ereignis besitzt seine eigene benannte, spezifische Struktur. Alle Ereignisse
teilen eine gemeinsame Basis:

```typescript
interface BaseUshEvent {
  timestamp: Date;
  adapter: string;
}
```

Einige repräsentative Ereignisstrukturen:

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

Der vollständige Satz exportierter Ereignistypen: `UshEvent`, `UshEventMap`, `UshEventType`,
`BaseUshEvent`, `CommandStartEvent`, `CommandCompleteEvent`, `CommandErrorEvent`,
`CommandRetryEvent`, `RetryAttemptEvent`, `RetrySuccessEvent`, `RetryFailedEvent`,
`ConnectionOpenEvent`, `ConnectionCloseEvent`, `SSHConnectEvent`, `SSHDisconnectEvent`,
`SSHReconnectEvent`, `SSHExecuteEvent`, `SSHPoolMetricsEvent`, `DockerRunEvent`,
`DockerExecEvent`, `K8sExecEvent`, `TransferStartEvent`, `TransferCompleteEvent`,
`TransferErrorEvent`, `TypedEventEmitter`.

## Typprüfungen (Type Guards) {#type-guards}

Verwenden Sie die öffentlichen Prädikate für die Ressourcenfreigabe und Transportklassifizierung.

```typescript
import { ExecutionEngine, classifyFailure, isRecoverable, isDisposable } from '@xec-sh/core';

const engine = new ExecutionEngine();
console.log(isRecoverable(classifyFailure({ code: 'ECONNREFUSED' })));
if (isDisposable(engine)) await engine.dispose();
```

Grenzen Sie Adapter-Optionen über ihren Diskriminator `type` und geparste Ziele über
`kind` ein. Verwenden Sie `instanceof` für öffentliche Fehlerklassen und `classifyFailure()`,
wenn der ausgelöste Wert aus einer anderen Bibliothek stammen könnte.

## Das Result-Muster {#the-result-pattern}

`.nothrow()` gibt ein `ExecutionResult` für einen abgeschlossenen Befehl mit
Exit-Code ungleich null zurück. Prüfen Sie dessen Felder `ok`, `exitCode`, `stderr`
und `cause`.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr, result.cause);
}
```

Transport-, Authentifizierungs- und Infrastrukturfehler können weiterhin abgelehnt
(rejected) werden. Behandeln Sie diese über die typisierte Fehlerhierarchie und
bewahren Sie unsichere Ergebnisse ausdrücklich auf.

## Weiterführende Dokumentation {#related-documentation}

- [API-Übersicht](./index.md) - Überblick über die API
- [Execution Engine](./execution-engine.md) - Engine-Typen
- [Process Promise](./process-promise.md) - Promise-Typen
- [Konfiguration](../configuration/overview.md) - Konfigurationsstruktur (Task- und Zielkonfiguration auf `@xec-sh/ops`/CLI-Ebene befindet sich hier, nicht in `@xec-sh/core`)
