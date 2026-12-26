---
title: "Definições de Tipos"
description: "Definições de tipos TypeScript para a biblioteca principal do Xec"
slug: "/pt-br/docs/api/types"
locale: "pt-br"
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

# Definições de Tipos {#type-definitions}

## Referência de Implementação {#implementation-reference}

**Arquivos-fonte:**
- `packages/core/src/types/command.ts` - `Command` e tipos de opções de adaptadores
- `packages/core/src/types/result.ts` - `ExecutionResult`
- `packages/core/src/types/process.ts` - `ProcessPromise`, `ProcessHandle`
- `packages/core/src/types/execution.ts` - `ExecutionEngineConfig`
- `packages/core/src/types/events.ts` - Tipos de eventos
- `packages/core/src/core/failure-kind.ts` - `FailureKind`

`Target` descreve um destino usando o discriminador `kind`. As opções de
adaptador descrevem a configuração de execução e usam `type`. Analise um alvo
antes de mapeá-lo para o contexto de execução correspondente.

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

## Tipos Principais {#core-types}

### Tipos de Opções de Adaptadores {#adapter-option-types}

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

Esses quatro tipos são combinados internamente como `AdapterSpecificOptions` (que
não é exportado por nome) e definidos em um `Command` via `adapter`/`adapterOptions` —
embora, na prática, você os utilize por meio de `$.ssh(...)`, `$.docker(...)`,
`$.k8s(...)`, `$.local()`, em vez de construir um `Command` manualmente.

### Tipos de Execução {#execution-types}

#### Command {#command}

O formato completo aceito por `$.execute()` e construído internamente por todos os
outros métodos de execução.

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

`Command` também carrega `stdin`, `cwd`, `signal`, `timeoutSignal`, `retry` e
`progress`. Derive subconjuntos de opções com `Pick<Command, ...>` para manter a
configuração do consumidor verificada contra o contrato público.

#### ExecutionResult {#executionresult}

O que uma `ProcessPromise` aguardada (ou `execute()`) resolve:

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

Os metadados de execução nomeiam o adaptador selecionado e, quando disponível, o
host remoto ou contêiner. `stdall` preserva a ordem observada pelo processo pai
entre stdout e stderr. `buffer()` retorna os bytes originais capturados.

#### ProcessOutput {#processoutput}

Use o tipo público `ExecutionResult` para a saída de comandos concluídos. Os
métodos de conveniência em `ProcessPromise` derivam texto, JSON e linhas a partir dele.

### Tipos de Erro {#error-types}

`ExecutionError` carrega o tipo de falha classificado (`kind`), o código de erro e os detalhes.
Erros de execução e de adaptadores derivam dele. `RetryError` estende `Error` e
adiciona os resultados das tentativas de comandos realizadas.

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

As subclasses concretas e os campos que cada uma realmente adiciona:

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

`ExecutionError.kind` identifica a causa entre os adaptadores. O adaptador local
do Node preserva `TimeoutError`. Um transporte classificado como recuperável pode
ser restabelecido. Inspecione um efeito possivelmente concluído antes de reproduzi-lo.
`ExecutionOutcomeUnknownError` registra explicitamente essa incerteza.

`explainExitCode(exitCode: number): string` é a função real exportada
para transformar um código de saída numérico em uma breve explicação — não existe um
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

Sinais são strings `NodeJS.Signals` simples em toda a API (`kill(signal?: NodeJS.Signals)`,
`ExecutionResult.signal?: string`) — não há um enum `Signal` personalizado.

### Tipos de Eventos {#event-types}

Todo motor (e os contextos SSH/K8s/Docker, já que delegam a um motor)
é um `TypedEventEmitter<UshEventMap>`: `.on(event, listener)`, `.once(...)`,
`.off(...)`, `.emit(...)`. Não há um par genérico `ExecutionEvent`/`ConnectionEvent` —
cada evento possui seu próprio formato nomeado e específico. Todos os eventos compartilham uma base:

```typescript
interface BaseUshEvent {
  timestamp: Date;
  adapter: string;
}
```

Alguns formatos de eventos representativos:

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

O conjunto completo de tipos de eventos exportados: `UshEvent`, `UshEventMap`, `UshEventType`,
`BaseUshEvent`, `CommandStartEvent`, `CommandCompleteEvent`, `CommandErrorEvent`,
`CommandRetryEvent`, `RetryAttemptEvent`, `RetrySuccessEvent`, `RetryFailedEvent`,
`ConnectionOpenEvent`, `ConnectionCloseEvent`, `SSHConnectEvent`, `SSHDisconnectEvent`,
`SSHReconnectEvent`, `SSHExecuteEvent`, `SSHPoolMetricsEvent`, `DockerRunEvent`,
`DockerExecEvent`, `K8sExecEvent`, `TransferStartEvent`, `TransferCompleteEvent`,
`TransferErrorEvent`, `TypedEventEmitter`.

## Type Guards {#type-guards}

Use os predicados públicos para descarte de recursos e classificação de transporte.

```typescript
import { ExecutionEngine, classifyFailure, isRecoverable, isDisposable } from '@xec-sh/core';

const engine = new ExecutionEngine();
console.log(isRecoverable(classifyFailure({ code: 'ECONNREFUSED' })));
if (isDisposable(engine)) await engine.dispose();
```

Restrinja opções de adaptador com seu discriminador `type` e alvos analisados
com `kind`. Use `instanceof` para classes de erro públicas e `classifyFailure()`
quando o valor lançado puder vir de outra biblioteca.

## O Padrão Result {#the-result-pattern}

`.nothrow()` retorna um `ExecutionResult` para um comando concluído com código diferente de zero.
Inspecione seus campos `ok`, `exitCode`, `stderr` e `cause`.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr, result.cause);
}
```

Falhas de transporte, autenticação e infraestrutura ainda podem rejeitar.
Trate-as com a hierarquia de erros tipada e preserve os resultados incertos.

## Documentação Relacionada {#related-documentation}

- [Índice da API](./index.md) - Visão geral da API
- [Motor de Execução](./execution-engine.md) - Tipos do motor
- [Process Promise](./process-promise.md) - Tipos de Promise
- [Configuração](../configuration/overview.md) - Estrutura de configuração (a configuração de tarefas e alvos no nível de `@xec-sh/ops`/CLI fica aqui, não em `@xec-sh/core`)
