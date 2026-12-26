---
title: "Referensi API"
description: "Referensi API lengkap untuk paket inti dan CLI Xec"
slug: "/id/docs/api"
locale: "id"
canonicalId: "api/index"
canonicalSha256: "1abd7afa1e787d4b"
---

# Referensi API {#api-reference}

## Ikhtisar {#overview}

Referensi API lengkap untuk ekosistem Xec, termasuk paket mesin eksekusi inti (`@xec-sh/core`) dan CLI (`@xec-sh/cli`).

## Struktur Paket {#package-structure}

### @xec-sh/core {#xec-shcore}
Mesin eksekusi inti yang menyediakan eksekusi perintah universal di berbagai lingkungan.

- [API Execution Engine](./execution-engine.md) - Antarmuka eksekusi utama
- [API Process Promise](./process-promise.md) - Hasil eksekusi perintah
- [Referensi Tipe](./types.md) - Definisi tipe TypeScript

### @xec-sh/ssh {#xec-shssh}
Protokol SSH, kepercayaan host-key, koneksi, kanal, SFTP, dan tunnel. Core menggunakan
paket ini untuk adapter SSH-nya; impor langsung saat Anda membutuhkan koneksi
atau kanal alih-alih orkestrasi perintah.

- [Ikhtisar SSH](../ssh/overview.md) - kepemilikan koneksi dan contoh
- [Keamanan](../ssh/security.md) - kepercayaan, kriptografi, dan batasan
- [Dibandingkan dengan ssh2](../ssh/comparison.md) - perbedaan cakupan dan API

### @xec-sh/ops {#xec-shops}
Pustaka operasi yang dibungkus tipis oleh CLI — deployment, pipeline,
workflow, pemeriksaan kesehatan, penemuan target, dan rahasia.

- [Operasi](../ops/index.md) - ikhtisar dan titik masuk
- [Deploy](../ops/deploy.md), [Pipeline](../ops/pipeline.md), [Workflow](../ops/workflow.md)
- [Kesehatan](../ops/health.md), [Penemuan](../ops/discovery.md), [Rahasia](../ops/secrets.md)

### @xec-sh/cli {#xec-shcli}
Antarmuka baris perintah untuk Xec.

- [Sistem Perintah](../commands/overview.md) - Ikhtisar sistem perintah
- [Referensi CLI](../commands/cli-reference.md) - Referensi CLI lengkap
- [Konfigurasi](../configuration/overview.md) - Manajemen konfigurasi

### @xec-sh/loader {#xec-shloader}
Pemuatan skrip: transformasi TypeScript, penyelesai modul, REPL, dan
mode pantau. Digunakan melalui `xec run`; juga dapat diimpor secara langsung.

- [Skrip Pertama](../scripting/basics/first-script.md) - menjalankan skrip
- [Penyiapan TypeScript](../scripting/basics/typescript-setup.md) - tipe untuk variabel global

### @xec-sh/kit {#xec-shkit}
UI Terminal: prompt, spinner, tabel, progres, dan warna. Tersedia untuk
skrip sebagai variabel global `kit`.

- [Kit](../kit/index.md) - komponen dan penggunaan

### @xec-sh/testing {#xec-shtesting}
Utilitas pengujian — manajemen fixture Docker, klaster kind, pembantu SSH. Tidak ada
ketergantungan runtime; hanya digunakan oleh rangkaian pengujian.

Lihat [Arsitektur](../introduction/architecture.md) untuk mengetahui bagaimana paket-paket ini saling bergantung.

## Ekspor Inti {#core-exports}

### Fungsi Utama (`$`) {#main-function-}

```typescript
import { $ } from '@xec-sh/core';

// Template literal syntax
const result = await $`ls -la`;

// With target — string shorthands
const sshResult = await $.ssh('deploy@host:2222')`uptime`;
const k8sResult = await $.k8s('prod/api-pod:sidecar')`ls /app`;
const dockerResult = await $.docker('my-app')`ps aux`;

// With target — full options
const dockerResult2 = await $.docker({ container: 'my-app' })`ps aux`;
```

`$.ssh()` menerima string `[user@]host[:port]` atau objek opsi
(`Omit<SSHAdapterOptions, 'type'>`). `$.k8s()` menerima string
`[namespace/]pod[:container]` atau objek opsi
(`Omit<KubernetesAdapterOptions, 'type'>`). `$.docker()` menerima string nama
kontainer, objek opsi, atau tanpa argumen sama sekali, yang mengembalikan
API Docker fluent alih-alih mesin yang terikat pada target.

### Eksekusi Terprogram {#programmatic-execution}

`$.run` dan `$.raw` adalah tagged template. Memanggilnya sebagai fungsi biasa
(`$.run('echo hello')`) akan ditolak sebelum eksekusi. Gunakan `$.exec()` untuk
teks perintah tepercaya dan objek `Command` untuk argumen executable yang eksplisit.

```typescript
import { $ } from '@xec-sh/core';

// Full control via a Command object
const result = await $.execute({
  command: 'npm install',
  cwd: '/project',
  timeout: 60000,
});

// Command already assembled in a variable
const cmd = 'echo hello';
await $.exec(cmd);

// Interpolated values represent arguments
const message = 'hello; this remains one argument';
await $`printf '%s\n' ${message}`;
```

### Definisi Tipe {#type-definitions}

```typescript
import type {
  ProcessPromise,
  ExecutionResult,
  Command,
  AdapterType,
  SSHAdapterOptions,
  DockerAdapterOptions,
  KubernetesAdapterOptions,
  CallableExecutionEngine,
  SSHExecutionContext,
  K8sExecutionContext,
  K8sPod,
  DockerOptions,
  RetryOptions,
  PipeTarget,
} from '@xec-sh/core';
```

## Referensi Cepat {#quick-reference}

### Metode Eksekusi {#execution-methods}

| Metode | Deskripsi | Nilai Kembali |
|--------|-------------|---------|
| `` $`command` `` | Eksekusi template literal | `ProcessPromise` |
| `$.execute(command)` | Menjalankan objek `Command` | `Promise<ExecutionResult>` |
| `$.ssh(target)` | Konteks eksekusi SSH (singkatan string atau opsi) | `SSHExecutionContext` |
| `$.docker(container)` | Konteks eksekusi Docker (string nama kontainer atau objek opsi) | `ExecutionEngine` |
| `$.docker()` | API Docker Fluent | `DockerFluentAPI` |
| `$.k8s(target?)` | Konteks eksekusi Kubernetes (singkatan string, opsi, atau kosong) | `K8sExecutionContext` |
| `$.local()` | Konteks eksekusi lokal | `ExecutionEngine` |
| `$.with(config)` | Mesin turunan dengan konfigurasi yang digabungkan | `ExecutionEngine` |

### Metode ProcessPromise {#processpromise-methods}

| Metode | Deskripsi | Nilai Kembali |
|--------|-------------|---------|
| `.pipe(target)` | Mengalirkan keluaran ke perintah, stream, atau fungsi | `ProcessPromise` |
| `.nothrow()` | Tidak melempar error saat kode keluar bukan nol | `ProcessPromise` |
| `.quiet()` | Menekan keluaran | `ProcessPromise` |
| `.timeout(ms, signal?)` | Mengatur batas waktu | `ProcessPromise` |
| `.signal(abortSignal)` | Melampirkan AbortSignal | `ProcessPromise` |
| `.cwd(path)` | Mengatur direktori kerja | `ProcessPromise` |
| `.env(vars)` | Mengatur variabel lingkungan | `ProcessPromise` |
| `.shell(shell)` | Memilih shell (string atau boolean) | `ProcessPromise` |
| `.interactive()` | Mewarisi stdio untuk perintah interaktif | `ProcessPromise` |
| `.stdout(stream)` / `.stderr(stream)` | Mengarahkan ulang stream keluaran | `ProcessPromise` |
| `.cache(options?)` | Menyimpan hasil dalam cache | `ProcessPromise` |
| `.kill(signal?)` | Menghentikan proses | `void` |
| `.text()` | Mendapatkan keluaran teks yang sudah dipangkas | `Promise<string>` |
| `.json()` | Mengurai keluaran JSON | `Promise<T>` |
| `.lines()` | Mendapatkan baris keluaran | `Promise<string[]>` |
| `.buffer()` | Mendapatkan keluaran sebagai `Buffer`, dikodekan ulang dari teks | `Promise<Buffer>` |

`stdin` adalah sebuah properti (`NodeJS.WritableStream`), bukan metode. Sebuah
`ProcessPromise` juga bersifat async-iterable, mengalirkan baris saat tiba
alih-alih menunggu perintah selesai: `for await (const line of $`cmd`)`.
`ProcessPromise.buffer()` mengodekan ulang string `stdout` yang sudah didekodekan, sehingga
tidak aman untuk keluaran biner; panggil `.buffer()` pada `ExecutionResult` yang telah ditunggu
sebagai gantinya (`(await $`cmd`).buffer()`) untuk mendapatkan byte persis
yang ditulis oleh perintah.

### Tipe Opsi Adapter {#adapter-option-types}

```typescript
// SSH (programmatic API uses `username`; YAML target config uses `user`)
interface SSHAdapterOptions {
  type: 'ssh';
  host: string;
  username: string;
  port?: number;
  privateKey?: string | Buffer;
  passphrase?: string;
  password?: string;
  sudo?: {
    enabled: boolean;
    password?: string;
    user?: string;
    passwordMethod?: 'stdin' | 'askpass' | 'echo' | 'secure';
  };
}

// Docker
interface DockerAdapterOptions {
  type: 'docker';
  container: string;
  user?: string;
  workdir?: string;
  tty?: boolean;
  runMode?: 'exec' | 'run';
  image?: string;
  volumes?: string[];
  autoRemove?: boolean;
}

// Kubernetes
interface KubernetesAdapterOptions {
  type: 'kubernetes';
  pod: string;
  container?: string;
  namespace?: string;
  execFlags?: string[];
  tty?: boolean;
  stdin?: boolean;
}
```

### Objek Command {#command-object}

`$.execute()` menerima `Command`:

```typescript
import { $, type Command } from '@xec-sh/core';

const command = {
  command: process.execPath,
  args: ['--version'],
  shell: false,
  cwd: process.cwd(),
  timeout: '10s',
  maxBuffer: 1024 * 1024,
} satisfies Command;
console.log((await $.execute(command)).stdout);
```

## Penanganan Kesalahan {#error-handling}

### Jenis Kesalahan {#error-types}

Kelas kesalahan yang diekspor oleh `@xec-sh/core`:

```typescript
import { $ } from '@xec-sh/core';

import {
  ExecutionError,
  CommandError,
  ConnectionError,
  TimeoutError,
  AdapterError,
  DockerError,
  KubernetesError,
  RetryError,
} from '@xec-sh/core';

try {
  await $`command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Stderr:', error.stderr);
  }
}
```

### Mengapa Kegagalan Terjadi {#why-a-failure-failed}

Setiap `ExecutionError` membawa `kind` — klasifikasi stabil yang dapat dibaca
mesin — dan penanda `recoverable`. Buat percabangan berdasarkan nilai tersebut daripada
teks pesan, yang dapat berubah di antara versi dan alat.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

import { classifyFailure, isRecoverable, type FailureKind } from '@xec-sh/core';

try {
  await $.docker({ container: 'api' })`./migrate.sh`;
} catch (error) {
  if (error instanceof ExecutionError && error.recoverable) {
    // The daemon went away mid-flight; a fresh connection may succeed.
    console.error('Transport recovery is available:', error.kind);
    // Reconcile the migration outcome before deciding whether to run it again.
  }
}
```

`kind` berupa salah satu dari `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`,
`connection-refused`, `authentication`, `not-found`, `permission-denied`,
`invalid-usage`, `host-key-mismatch`, atau `unknown`. Hanya `connection-lost` dan
`connection-refused` yang dilaporkan sebagai `recoverable` — mencoba ulang kredensial
yang ditolak atau kontainer yang hilang hanya melipatgandakan kesalahan, dan kunci host
yang tidak lagi cocok dengan yang tercatat tidak boleh dicoba ulang secara otomatis,
karena peer mungkin adalah penyamar.

`classifyFailure(error)` menerapkan aturan yang sama ke nilai yang dilempar apa pun, termasuk
string stderr mentah dari alat yang Anda panggil sendiri melalui shell.

### Pola Result {#result-pattern}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow for Result pattern
const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr);
}
```

## Penggunaan Lanjutan {#advanced-usage}

### Penggunaan Ulang Koneksi SSH {#ssh-connection-reuse}

Adapter SSH mengelola pool koneksi secara otomatis — perintah berulang terhadap
host yang sama menggunakan ulang satu koneksi. Tidak ada objek pool terpisah yang harus
dikelola:

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh('deploy@server.example.com');

// All of these share a pooled connection
await server`uptime`;
await server`df -h`;
await server`systemctl status app`;
```

### Pemrosesan Aliran {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

// Stream output line by line
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

### Eksekusi Paralel {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];

const results = await Promise.all(
  targets.map(host =>
    $.ssh(host)`uptime`.nothrow()
  )
);

results.forEach((result, i) => {
  console.log(`${targets[i]}: ${result.stdout}`);
});
```

`Promise.all` menjalankan semua perintah sekaligus. `parallel()` menambahkan batas
konkurensi dan mengurutkan perintah menjadi `succeeded` dan `failed` berdasarkan kode keluar, sehingga
kegagalan yang memakai `.nothrow()` masuk ke `failed` sebagai `ExecutionResult` alih-alih
menolak seluruh batch:

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];
const { succeeded, failed } = await parallel(
  targets.map(host => $.ssh(host)`uptime`.nothrow()),
  { maxConcurrent: 5 }
);
```

## Dokumentasi Terkait {#related-documentation}

- [Execution Engine](./execution-engine.md) - API mesin secara terperinci
- [Process Promise](./process-promise.md) - API rantai promise
- [Tipe](./types.md) - Definisi TypeScript
- [Konfigurasi](../configuration/overview.md) - Sistem konfigurasi
- [Perintah](../commands/overview.md) - Referensi perintah
- [Contoh](../scripting/basics/first-script.md) - Contoh penggunaan
