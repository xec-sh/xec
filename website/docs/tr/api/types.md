---
title: "Tür Tanımları"
description: "Xec çekirdek kütüphanesi için TypeScript tür tanımları"
slug: "/tr/docs/api/types"
locale: "tr"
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

# Tür Tanımları {#type-definitions}

## Uygulama Referansı {#implementation-reference}

**Kaynak Dosyalar:**
- `packages/core/src/types/command.ts` - `Command` ve bağdaştırıcı seçenek türleri
- `packages/core/src/types/result.ts` - `ExecutionResult`
- `packages/core/src/types/process.ts` - `ProcessPromise`, `ProcessHandle`
- `packages/core/src/types/execution.ts` - `ExecutionEngineConfig`
- `packages/core/src/types/events.ts` - Olay türleri
- `packages/core/src/core/failure-kind.ts` - `FailureKind`

`Target`, `kind` ayırt edicisini (discriminator) kullanarak bir hedefi tanımlar. Bağdaştırıcı
seçenekleri yürütme yapılandırmasını tanımlar ve `type` alanını kullanır. Bir hedefi ilgili
yürütme bağlamına eşlemeden önce ayrıştırın.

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

## Çekirdek Türler {#core-types}

### Bağdaştırıcı Seçenek Türleri {#adapter-option-types}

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

Bu dört tür dahili olarak `AdapterSpecificOptions` şeklinde birleştirilir (bu birleşim
tek başına adıyla dışa aktarılmaz) ve bir `Command` üzerinde `adapter`/`adapterOptions`
aracılığıyla ayarlanır — ancak pratikte bir `Command` nesnesini elle oluşturmak yerine
bunlara `$.ssh(...)`, `$.docker(...)`, `$.k8s(...)`, `$.local()` üzerinden ulaşırsınız.

### Yürütme Türleri {#execution-types}

#### Command {#command}

`$.execute()` tarafından kabul edilen ve diğer tüm yürütme yöntemleri tarafından dahili
olarak oluşturulan tam yapı.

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

`Command` ayrıca `stdin`, `cwd`, `signal`, `timeoutSignal`, `retry` ve `progress`
alanlarını taşır. Tüketici yapılandırmasının genel sözleşmeyle uyumlu kalmasını sağlamak
için `Pick<Command, ...>` ile seçenek alt kümeleri türetin.

#### ExecutionResult {#executionresult}

Beklenen (`await` edilen) bir `ProcessPromise` (veya `execute()`) çağrısının döndürdüğü sonuç:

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

Yürütme üst verileri, seçilen bağdaştırıcıyı ve mümkün olduğunda uzak ana bilgisayarı veya
konteyneri belirtir. `stdall`, üst süreç tarafından stdout ve stderr genelinde gözlemlenen
sırayı korur. `buffer()` yakalanan özgün baytları döndürür.

#### ProcessOutput {#processoutput}

Tamamlanan komut çıktısı için genel `ExecutionResult` türünü kullanın.
`ProcessPromise` üzerindeki yardımcı yöntemler metin, JSON ve satırları bu sonuçtan türetir.

### Hata Türleri {#error-types}

`ExecutionError`, sınıflandırılmış hata türünü, hata kodunu ve ayrıntıları taşır.
Yürütme ve bağdaştırıcı hataları bundan türetilir. `RetryError`, `Error` sınıfını
genişletir ve denenen komutların sonuçlarını ekler.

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

Somut alt sınıflar ve her birinin gerçekte eklediği alanlar:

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

`ExecutionError.kind`, bağdaştırıcılar genelinde nedeni tanımlar. Node yerel
bağdaştırıcısı `TimeoutError` hatasını korur. Kurtarılabilir olarak sınıflandırılan bir
aktarım yeniden kurulabilir. Yeniden yürütmeden önce muhtemelen tamamlanmış bir etkiyi
inceleyin. `ExecutionOutcomeUnknownError` bu belirsizliği açıkça kaydeder.

`explainExitCode(exitCode: number): string`, salt bir çıkış kodunu kısa bir açıklamaya
dönüştürmek için dışa aktarılan gerçek işlevdir — bir `ExitCode` enum'ı yoktur:

```typescript
import { explainExitCode } from '@xec-sh/core';

explainExitCode(2);   // 'misuse of shell builtins'
explainExitCode(126); // 'command found but not executable'
explainExitCode(127); // 'command not found'
explainExitCode(137); // 'killed — SIGKILL, commonly an out-of-memory kill'
explainExitCode(143); // 'terminated — SIGTERM, commonly an orchestrator stopping the process'
explainExitCode(0);   // '' — nothing worth explaining
```

Sinyaller baştan sona düz `NodeJS.Signals` dizeleridir (`kill(signal?: NodeJS.Signals)`,
`ExecutionResult.signal?: string`) — özel bir `Signal` enum'ı yoktur.

### Olay Türleri {#event-types}

Her motor (ve bir motora devrettikleri için SSH/K8s/Docker bağlamları) bir
`TypedEventEmitter<UshEventMap>` örneğidir: `.on(event, listener)`, `.once(...)`,
`.off(...)`, `.emit(...)`. Genel bir `ExecutionEvent`/`ConnectionEvent` çifti
yoktur — her olayın kendi adlandırılmış, özgün yapısı vardır. Tüm olaylar ortak bir
temeli paylaşır:

```typescript
interface BaseUshEvent {
  timestamp: Date;
  adapter: string;
}
```

Birkaç temsili olay yapısı:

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

Dışa aktarılan olay türlerinin tam kümesi: `UshEvent`, `UshEventMap`, `UshEventType`,
`BaseUshEvent`, `CommandStartEvent`, `CommandCompleteEvent`, `CommandErrorEvent`,
`CommandRetryEvent`, `RetryAttemptEvent`, `RetrySuccessEvent`, `RetryFailedEvent`,
`ConnectionOpenEvent`, `ConnectionCloseEvent`, `SSHConnectEvent`, `SSHDisconnectEvent`,
`SSHReconnectEvent`, `SSHExecuteEvent`, `SSHPoolMetricsEvent`, `DockerRunEvent`,
`DockerExecEvent`, `K8sExecEvent`, `TransferStartEvent`, `TransferCompleteEvent`,
`TransferErrorEvent`, `TypedEventEmitter`.

## Tür Koruyucuları {#type-guards}

Kaynakların serbest bırakılması ve aktarım sınıflandırması için genel doğrulama
işlevlerini (predicates) kullanın.

```typescript
import { ExecutionEngine, classifyFailure, isRecoverable, isDisposable } from '@xec-sh/core';

const engine = new ExecutionEngine();
console.log(isRecoverable(classifyFailure({ code: 'ECONNREFUSED' })));
if (isDisposable(engine)) await engine.dispose();
```

Bağdaştırıcı seçeneklerini `type` ayırt edicisiyle, ayrıştırılmış hedefleri ise
`kind` ile daraltın. Genel hata sınıfları için `instanceof`, fırlatılan değer başka
bir kütüphaneden gelebileceğinde ise `classifyFailure()` kullanın.

## Sonuç Deseni {#the-result-pattern}

`.nothrow()`, sıfır olmayan çıkış koduyla tamamlanan bir komut için `ExecutionResult`
döndürür. `ok`, `exitCode`, `stderr` ve `cause` alanlarını inceleyin.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr, result.cause);
}
```

Aktarım, kimlik doğrulama ve altyapı hataları yine de reddedilebilir (reject).
Bunları türlendirilmiş hata hiyerarşisiyle işleyin ve belirsiz sonuçları koruyun.

## İlgili Belgeler {#related-documentation}

- [API Dizini](./index.md) - API genel bakışı
- [Yürütme Motoru](./execution-engine.md) - Motor türleri
- [Process Promise](./process-promise.md) - Promise türleri
- [Yapılandırma](../configuration/overview.md) - Yapılandırma yapısı (`@xec-sh/ops`/CLI düzeyindeki görev ve hedef yapılandırması `@xec-sh/core` içinde değil burada yer alır)
