---
sidebar_label: "Konsep"
title: "Konsep Adapter"
description: "Eksekusi bersama, siklus hidup, dan hasil di berbagai lingkungan Xec"
slug: "/id/docs/core/execution-engine/adapters/concept"
locale: "id"
canonicalId: "core/execution-engine/adapters/concept"
canonicalSha256: "087d05bf81a3238c"
---

# Konsep Adapter {#adapter-concept}

Adapter menghubungkan engine eksekusi ke suatu lingkungan. Perintah mempertahankan kontrak hasil, pembatalan, dan diagnostik yang sama sementara setiap adapter memiliki siklus hidup transport dan proses yang dibutuhkan oleh targetnya.

## Arsitektur Sistem Adapter {#adapter-system-architecture}

```mermaid
flowchart TD
    Engine["ExecutionEngine"] --> Base["Shared adapter contract"]
    Base --> Local["Local processes"]
    Base --> SSH["SSH sessions"]
    Base --> Docker["Docker workloads"]
    Base --> Kubernetes["Kubernetes workloads"]
```

## Kelas Adapter Dasar {#base-adapter-class}

`BaseAdapter` adalah implementasi internal yang digunakan bersama oleh adapter konkret. Kelas ini menggabungkan nilai bawaan perintah, membuat hasil, menyamarkan diagnostik, dan menyediakan penanganan stream. Paket publik mengekspor engine serta kelas-kelas adapter konkret. Konfigurasikan engine untuk eksekusi perintah normal.

### Konfigurasi Adapter {#adapter-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  defaultTimeout: '30s',
  defaultCwd: process.cwd(),
  maxBuffer: 4 * 1024 * 1024,
});
const run = createCallableEngine(engine);
try {
  console.log(await run`node --version`.text());
} finally {
  await engine.dispose();
}
```

## Siklus Hidup Eksekusi {#execution-lifecycle}

### 1. Pemilihan Adapter {#1-adapter-selection}

Pilih lingkungan menggunakan API targetnya atau opsi adapter bertipe milik perintah. Perintah `$` biasa menggunakan adapter lokal.

```typescript
import { $ } from '@xec-sh/core';

await $.ssh({ host: 'server', username: 'deploy' })`uname -s`;
await $.with({
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' },
})`uname -s`;
await $`node --version`;
```

### 2. Persiapan Perintah {#2-command-preparation}

Nilai per-perintah menimpa nilai bawaan. Metode konfigurasi mengembalikan target dengan pengaturan yang diminta dan mempertahankan sumber daya adapter bersama.

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd(process.cwd()).env({ NODE_ENV: 'production' }).timeout('5m');
await build`npm run build`;
```

### 3. Eksekusi {#3-execution}

Engine memanggil adapter yang dipilih dengan perintah, argumen, dan opsi eksekusi. Untuk eksekutabel lokal, `shell: false` mempertahankan argumen sebagai nilai-nilai terpisah.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec(process.execPath, {
  args: ['--version'],
  shell: false,
  timeout: '5s',
});
console.log(result.text());
```

### 4. Pemrosesan Hasil {#4-result-processing}

Setiap perintah yang selesai mengembalikan `ExecutionResult`. Properti `ok` miliknya mempertimbangkan baik kode keluar (*exit code*) maupun sinyal penghentian.

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return { ok: result.ok, exitCode: result.exitCode, signal: result.signal, duration: result.duration };
}
console.log(summarize(await $`node --version`));
```

## Tipe-Tipe Adapter {#adapter-types}

### LocalAdapter {#localadapter}

Adapter lokal mengelola proses sistem operasi dan stream standarnya.

```typescript
import { $ } from '@xec-sh/core';
await $.local()`node --version`;
```

### SSHAdapter {#sshadapter}

Target SSH mendukung penggunaan ulang koneksi, identitas host terverifikasi, transfer, dan *tunnel*. Aplikasi harus mengikat kredensial dan kebijakan verifikasi host ke target yang dikonfigurasi.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh({ host: 'server.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote`uname -s`;
```

### DockerAdapter {#dockeradapter}

Target kontainer mengeksekusi perintah di dalam kontainer yang sudah ada. API Docker yang lancar (*fluent*) juga mengekspos siklus hidup layanan dan operasi pembuatan image.

```typescript
import { $ } from '@xec-sh/core';
await $.docker('app')`node --version`;
console.log(await $.docker().container('app').status());
```

### KubernetesAdapter {#kubernetesadapter}

Sematkan konteks klaster dan namespace bersama pod. Operasi pod berbagi target tersebut di seluruh perintah, log, penyalinan file, dan penerusan port (*port forwarding*).

```typescript
import { $ } from '@xec-sh/core';
const target = $.k8s({ pod: 'app-0', namespace: 'staging', context: 'staging' });
await target`node --version`;
console.log(await target.pod('app-0').logs({ tail: 20 }));
```

### Docker Jarak Jauh (melalui Komposisi SSH) {#remote-docker-via-ssh-composition}

Jalankan perintah Docker pada host jarak jauh melalui target SSH-nya.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh('deploy@server.example.com');
await remote`docker exec app node --version`;
```

## Kemampuan Adapter Umum {#common-adapter-capabilities}

### Pemrosesan Stream {#stream-processing}

Lampirkan callback output sebelum memulai perintah. Promise tetap dapat di-`await` dan mempertahankan hasil eksekusi akhir.

```typescript
import { $ } from '@xec-sh/core';
await $`npm run build`.stdout(chunk => { process.stdout.write(chunk); });
```

### Penyamaran Data Sensitif {#sensitive-data-masking}

Daftarkan kredensial yang mungkin muncul dalam output tanpa label. Batas bersama menggunakan nilai terdaftar dan pola kredensial yang dikenali dalam diagnostik.

```typescript
import { registerSecret } from '@xec-sh/core';
const secret = process.env.SERVICE_TOKEN;
if (!secret || !registerSecret(secret)) throw new Error('A valid SERVICE_TOKEN is required');
```

### Penanganan Batas Waktu {#timeout-handling}

Adapter mengelola batas waktu perintah, pembatalan, dan pelaporan penghentian.

```typescript
import { $, ExecutionError } from '@xec-sh/core';
try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Event Adapter {#adapter-events}

Berlangganan event bertipe pada engine.

```typescript
import { $ } from '@xec-sh/core';
$.on('command:complete', event => {
  console.log(event.adapter, event.exitCode, event.duration);
});
$.on('ssh:disconnect', event => {
  console.error(event.host, event.reason);
});
await $`node --version`;
```

## Membuat Adapter Sendiri {#creating-your-own-adapter}

Metode publik `registerAdapter` menerima kontrak adapter milik engine. `BaseAdapter` saat ini tetap internal, sehingga implementasi pihak ketiga memerlukan kontrak ekstensi publik sebelum dapat mewarisi perilaku terlindungnya. Untuk target yang memiliki klien baris perintah, gunakan jalur eksekusi lokal atau SSH yang sudah ada. Adapter baru di dalam paket harus menjaga pembatalan, hasil perintah yang tepat, penyamaran kredensial, dan pembersihan sumber daya yang dimiliki melalui implementasi bersama.

## Manajemen Sumber Daya {#resource-management}

### Pool Koneksi {#connection-pools}

Satu adapter SSH memiliki pool-nya sendiri. Perintah yang menargetkan host, akun, dan pengaturan kredensial yang kompatibel menggunakan ulang pool tersebut. Konfigurasikan batasnya saat pembuatan engine.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const engine = new ExecutionEngine({
  adapters: { ssh: { connectionPool: {
    enabled: true, maxConnections: 10, idleTimeout: 60_000, keepAlive: true,
  } } },
});
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

### Inisialisasi Lazy {#lazy-initialization}

Membuat konteks target mendeskripsikan tujuan suatu operasi. Koneksinya diperoleh saat perintah atau operasi target dimulai. `await` semua pekerjaan lalu buang (*dispose*) engine pemilik agar sumber daya transport-nya dapat ditutup.

## Penanganan Error {#error-handling}

### Tipe-Tipe Error {#error-types}

Gunakan kelas error yang diekspor dan `ExecutionError.kind` dalam keputusan pemulihan. Operasi jarak jauh dapat memiliki hasil yang tidak diketahui (*unknown outcome*) ketika koneksi terputus setelah eksekusi dimulai.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';
try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode, error.stderr);
  else if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Strategi Penanganan {#handling-strategies}

Perintah kesiapan (*readiness*) yang bersifat baca-saja (*read-only*) dapat menggunakan API percobaan ulang berbatas bersama. Verifikasi hasil tahan lama (*durable outcome*) dari operasi yang mengubah status sebelum memutuskan untuk mencoba lagi.

```typescript
import { $, retry } from '@xec-sh/core';
await retry(() => $`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`, {
  maxRetries: 3,
  isRetryable: result => [7, 22, 28].includes(result.exitCode),
});
```

## Performa {#performance}

### Metrik Adapter {#adapter-metrics}

Kumpulkan pengukuran perintah dari event engine dan pengukuran pool dari event metrik SSH.

```typescript
import { $ } from '@xec-sh/core';
let completed = 0;
let totalDuration = 0;
$.on('command:complete', event => {
  completed++;
  totalDuration += event.duration;
  console.log({ completed, meanDuration: totalDuration / completed });
});
$.on('ssh:pool-metrics', event => { console.log(event.metrics); });
await $`node --version`;
```

### Optimasi {#optimizations}

Gunakan ulang engine, batasi paralelisme sesuai sumber daya yang tersedia, dan jaga agar output tetap berada dalam batas buffer yang dideklarasikan. Simpan ke cache hanya pengamatan yang penggunaannya ulang valid untuk persyaratan status dan kesegaran aplikasi.

## Kesimpulan {#conclusion}

Kontrak eksekusi bersama memungkinkan aplikasi memilih lingkungannya sambil tetap mempertahankan hasil bertipe, kepemilikan siklus hidup, dan diagnostik. Susun operasi melalui kontrak tersebut dan simpan pemulihan khusus aplikasi pada batas aplikasi.
