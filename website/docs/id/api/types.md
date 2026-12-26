---
title: "Definisi Tipe"
description: "Definisi tipe TypeScript untuk pustaka inti Xec"
slug: "/id/docs/api/types"
locale: "id"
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

# Definisi Tipe {#type-definitions}

## Referensi Implementasi {#implementation-reference}

**File Sumber:**
- `packages/core/src/types/command.ts` - `Command` dan tipe opsi adapter
- `packages/core/src/types/result.ts` - `ExecutionResult`
- `packages/core/src/types/process.ts` - `ProcessPromise`, `ProcessHandle`
- `packages/core/src/types/execution.ts` - `ExecutionEngineConfig`
- `packages/core/src/types/events.ts` - Tipe event
- `packages/core/src/core/failure-kind.ts` - `FailureKind`

`Target` mendeskripsikan tujuan menggunakan diskriminator `kind`. Opsi adapter mendeskripsikan konfigurasi eksekusi dan menggunakan `type`. Parsing target terlebih dahulu sebelum memetakannya ke konteks eksekusi yang sesuai.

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

## Tipe Inti {#core-types}

### Tipe Opsi Adapter {#adapter-option-types}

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

Keempat tipe ini digabungkan sebagai `AdapterSpecificOptions` secara internal (tidak diekspor berdasarkan nama) dan diatur pada `Command` melalui `adapter`/`adapterOptions` — meskipun dalam praktiknya Anda mengaksesnya melalui `$.ssh(...)`, `$.docker(...)`, `$.k8s(...)`, `$.local()` alih-alih menyusun `Command` secara manual.

### Tipe Eksekusi {#execution-types}

#### Command {#command}

Bentuk lengkap yang diterima oleh `$.execute()` dan dibuat secara internal oleh setiap metode eksekusi lainnya.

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

`Command` juga memuat `stdin`, `cwd`, `signal`, `timeoutSignal`, `retry`, dan `progress`. Turunkan subset opsi dengan `Pick<Command, ...>` agar konfigurasi konsumen tetap terverifikasi terhadap kontrak publik.

#### ExecutionResult {#executionresult}

Nilai yang dihasilkan ketika `ProcessPromise` (atau `execute()`) selesai di-await:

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

Metadata eksekusi mencantumkan adapter yang dipilih serta, bila tersedia, host atau kontainer remote. `stdall` mempertahankan urutan yang diamati oleh proses induk di seluruh stdout dan stderr. `buffer()` mengembalikan byte asli yang ditangkap.

#### ProcessOutput {#processoutput}

Gunakan tipe publik `ExecutionResult` untuk output perintah yang telah selesai. Metode bantu pada `ProcessPromise` menghasilkan teks, JSON, dan baris dari tipe tersebut.

### Tipe Error {#error-types}

`ExecutionError` membawa jenis kegagalan yang diklasifikasikan, kode error, dan detailnya. Error eksekusi dan error adapter merupakan turunannya. `RetryError` mewarisi `Error` dan menambahkan hasil dari perintah-perintah yang dicoba.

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

Subkelas konkretnya, beserta field yang benar-benar ditambahkan oleh masing-masing subkelas:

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

`ExecutionError.kind` mengidentifikasi penyebab di berbagai adapter. Adapter lokal Node mempertahankan `TimeoutError`. Transpor yang diklasifikasikan sebagai dapat dipulihkan dapat dibangun ulang. Periksa efek yang mungkin telah selesai sebelum menjalankannya ulang. `ExecutionOutcomeUnknownError` mencatat ketidakpastian tersebut secara eksplisit.

`explainExitCode(exitCode: number): string` adalah fungsi nyata yang diekspor untuk mengubah kode keluar mentah menjadi penjelasan singkat — tidak ada enum `ExitCode`:

```typescript
import { explainExitCode } from '@xec-sh/core';

explainExitCode(2);   // 'misuse of shell builtins'
explainExitCode(126); // 'command found but not executable'
explainExitCode(127); // 'command not found'
explainExitCode(137); // 'killed — SIGKILL, commonly an out-of-memory kill'
explainExitCode(143); // 'terminated — SIGTERM, commonly an orchestrator stopping the process'
explainExitCode(0);   // '' — nothing worth explaining
```

Sinyal menggunakan string `NodeJS.Signals` biasa di seluruh API (`kill(signal?: NodeJS.Signals)`, `ExecutionResult.signal?: string`) — tidak ada enum `Signal` kustom.

### Tipe Event {#event-types}

Setiap engine (serta konteks SSH/K8s/Docker, karena keduanya mendelegasikan ke salah satu engine) adalah `TypedEventEmitter<UshEventMap>`: `.on(event, listener)`, `.once(...)`, `.off(...)`, `.emit(...)`. Tidak ada pasangan generik `ExecutionEvent`/`ConnectionEvent` — setiap event memiliki nama dan bentuk spesifiknya sendiri. Semua event berbagi tipe dasar yang sama:

```typescript
interface BaseUshEvent {
  timestamp: Date;
  adapter: string;
}
```

Beberapa contoh bentuk event yang representatif:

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

Daftar lengkap tipe event yang diekspor: `UshEvent`, `UshEventMap`, `UshEventType`, `BaseUshEvent`, `CommandStartEvent`, `CommandCompleteEvent`, `CommandErrorEvent`, `CommandRetryEvent`, `RetryAttemptEvent`, `RetrySuccessEvent`, `RetryFailedEvent`, `ConnectionOpenEvent`, `ConnectionCloseEvent`, `SSHConnectEvent`, `SSHDisconnectEvent`, `SSHReconnectEvent`, `SSHExecuteEvent`, `SSHPoolMetricsEvent`, `DockerRunEvent`, `DockerExecEvent`, `K8sExecEvent`, `TransferStartEvent`, `TransferCompleteEvent`, `TransferErrorEvent`, `TypedEventEmitter`.

## Type Guard {#type-guards}

Gunakan predikat publik untuk pembersihan resource dan klasifikasi transpor.

```typescript
import { ExecutionEngine, classifyFailure, isRecoverable, isDisposable } from '@xec-sh/core';

const engine = new ExecutionEngine();
console.log(isRecoverable(classifyFailure({ code: 'ECONNREFUSED' })));
if (isDisposable(engine)) await engine.dispose();
```

Persempit opsi adapter menggunakan diskriminator `type` dan target yang telah di-parsing menggunakan `kind`. Gunakan `instanceof` untuk kelas error publik dan `classifyFailure()` ketika nilai yang dilempar mungkin berasal dari pustaka lain.

## Pola Result {#the-result-pattern}

`.nothrow()` mengembalikan `ExecutionResult` untuk perintah yang selesai dengan status bukan nol. Periksa field `ok`, `exitCode`, `stderr`, dan `cause`.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr, result.cause);
}
```

Kegagalan transpor, autentikasi, dan infrastruktur tetap dapat melempar rejection. Tangani dengan hierarki error bertipe dan pertahankan hasil yang tidak pasti.

## Dokumentasi Terkait {#related-documentation}

- [Indeks API](./index.md) - Ringkasan API
- [Execution Engine](./execution-engine.md) - Tipe-tipe engine
- [Process Promise](./process-promise.md) - Tipe-tipe promise
- [Konfigurasi](../configuration/overview.md) - Struktur konfigurasi (konfigurasi tugas dan target tingkat `@xec-sh/ops`/CLI berada di sini, bukan di `@xec-sh/core`)
