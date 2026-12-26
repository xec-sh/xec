---
title: "Définitions de types"
description: "Définitions de types TypeScript pour la bibliothèque principale de Xec"
slug: "/fr/docs/api/types"
locale: "fr"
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

# Définitions de types {#type-definitions}

## Référence d'implémentation {#implementation-reference}

**Fichiers source :**
- `packages/core/src/types/command.ts` - `Command` et types d'options d'adaptateur
- `packages/core/src/types/result.ts` - `ExecutionResult`
- `packages/core/src/types/process.ts` - `ProcessPromise`, `ProcessHandle`
- `packages/core/src/types/execution.ts` - `ExecutionEngineConfig`
- `packages/core/src/types/events.ts` - Types d'événement
- `packages/core/src/core/failure-kind.ts` - `FailureKind`

`Target` décrit une destination à l'aide du discriminant `kind`. Les options d'adaptateur décrivent la configuration d'exécution et utilisent `type`. Analysez une cible avant de l'associer au contexte d'exécution correspondant.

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

## Types principaux {#core-types}

### Types d'options d'adaptateur {#adapter-option-types}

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

Ces quatre types sont regroupés en interne sous `AdapterSpecificOptions` (qui n'est pas exporté nommément) et définis sur une `Command` via `adapter`/`adapterOptions` — bien qu'en pratique vous y accédiez via `$.ssh(...)`, `$.docker(...)`, `$.k8s(...)`, `$.local()` plutôt qu'en construisant une `Command` à la main.

### Types d'exécution {#execution-types}

#### Command {#command}

La structure complète acceptée par `$.execute()` et construite en interne par toutes les autres méthodes d'exécution.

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

`Command` porte également `stdin`, `cwd`, `signal`, `timeoutSignal`, `retry` et `progress`. Dérivez des sous-ensembles d'options avec `Pick<Command, ...>` afin que la configuration consommée reste vérifiée par rapport au contrat public.

#### ExecutionResult {#executionresult}

Ce vers quoi une `ProcessPromise` attendue (ou `execute()`) est résolue :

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

Les métadonnées d'exécution nomment l'adaptateur sélectionné et, lorsqu'il est disponible, l'hôte distant ou le conteneur. `stdall` préserve l'ordre observé par le processus parent entre stdout et stderr. `buffer()` retourne les octets bruts capturés.

#### ProcessOutput {#processoutput}

Utilisez le type public `ExecutionResult` pour la sortie d'une commande terminée. Les méthodes utilitaires de `ProcessPromise` en dérivent du texte, du JSON et des lignes.

### Types d'erreur {#error-types}

`ExecutionError` contient le type de défaillance classifié (`kind`), le code d'erreur et les détails. Les erreurs d'exécution et d'adaptateur en dérivent. `RetryError` étend `Error` et ajoute les résultats des tentatives de commande.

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

Les sous-classes concrètes et les champs que chacune ajoute réellement :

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

`ExecutionError.kind` identifie la cause entre les adaptateurs. L'adaptateur local Node préserve `TimeoutError`. Un transport classifié comme récupérable peut être rétabli. Inspectez un effet potentiellement terminé avant de le rejouer. `ExecutionOutcomeUnknownError` consigne explicitement cette incertitude.

`explainExitCode(exitCode: number): string` est la véritable fonction exportée permettant de transformer un code de sortie brut en une courte explication — il n'existe pas d'énumération `ExitCode` :

```typescript
import { explainExitCode } from '@xec-sh/core';

explainExitCode(2);   // 'misuse of shell builtins'
explainExitCode(126); // 'command found but not executable'
explainExitCode(127); // 'command not found'
explainExitCode(137); // 'killed — SIGKILL, commonly an out-of-memory kill'
explainExitCode(143); // 'terminated — SIGTERM, commonly an orchestrator stopping the process'
explainExitCode(0);   // '' — nothing worth explaining
```

Les signaux sont de simples chaînes `NodeJS.Signals` partout (`kill(signal?: NodeJS.Signals)`, `ExecutionResult.signal?: string`) — il n'existe pas d'énumération `Signal` personnalisée.

### Types d'événement {#event-types}

Chaque moteur (ainsi que les contextes SSH/K8s/Docker, puisqu'ils délèguent à un moteur) est un `TypedEventEmitter<UshEventMap>` : `.on(event, listener)`, `.once(...)`, `.off(...)`, `.emit(...)`. Il n'existe pas de paire générique `ExecutionEvent`/`ConnectionEvent` — chaque événement possède sa propre forme nommée et spécifique. Tous les événements partagent une base commune :

```typescript
interface BaseUshEvent {
  timestamp: Date;
  adapter: string;
}
```

Quelques formes d'événements représentatives :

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

L'ensemble complet des types d'événement exportés : `UshEvent`, `UshEventMap`, `UshEventType`, `BaseUshEvent`, `CommandStartEvent`, `CommandCompleteEvent`, `CommandErrorEvent`, `CommandRetryEvent`, `RetryAttemptEvent`, `RetrySuccessEvent`, `RetryFailedEvent`, `ConnectionOpenEvent`, `ConnectionCloseEvent`, `SSHConnectEvent`, `SSHDisconnectEvent`, `SSHReconnectEvent`, `SSHExecuteEvent`, `SSHPoolMetricsEvent`, `DockerRunEvent`, `DockerExecEvent`, `K8sExecEvent`, `TransferStartEvent`, `TransferCompleteEvent`, `TransferErrorEvent`, `TypedEventEmitter`.

## Gardes de type {#type-guards}

Utilisez les prédicats publics pour la libération des ressources et la classification du transport.

```typescript
import { ExecutionEngine, classifyFailure, isRecoverable, isDisposable } from '@xec-sh/core';

const engine = new ExecutionEngine();
console.log(isRecoverable(classifyFailure({ code: 'ECONNREFUSED' })));
if (isDisposable(engine)) await engine.dispose();
```

Affinez les options d'adaptateur grâce à leur discriminant `type` et les cibles analysées grâce à `kind`. Utilisez `instanceof` pour les classes d'erreur publiques et `classifyFailure()` lorsque la valeur levée peut provenir d'une autre bibliothèque.

## Le modèle Result {#the-result-pattern}

`.nothrow()` retourne un `ExecutionResult` pour une commande terminée avec un code de sortie non nul. Inspectez ses champs `ok`, `exitCode`, `stderr` et `cause`.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr, result.cause);
}
```

Les défaillances de transport, d'authentification et d'infrastructure peuvent tout de même rejeter la promesse. Gérez-les à l'aide de la hiérarchie d'erreurs typées et préservez les résultats incertains.

## Documentation connexe {#related-documentation}

- [Index de l'API](./index.md) - Vue d'ensemble de l'API
- [Moteur d'exécution](./execution-engine.md) - Types du moteur
- [Process Promise](./process-promise.md) - Types des promesses
- [Configuration](../configuration/overview.md) - Structure de la configuration (la configuration des tâches et des cibles au niveau `@xec-sh/ops`/CLI se trouve ici, et non dans `@xec-sh/core`)
