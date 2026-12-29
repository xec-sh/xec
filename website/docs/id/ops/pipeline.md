---
sidebar_position: 3
sidebar_label: "Pipeline"
title: "Mesin Pipeline CI/CD"
description: "Eksekusi langkah berurutan dan paralel dengan kelas Pipeline"
slug: "/id/docs/ops/pipeline"
locale: "id"
canonicalId: "ops/pipeline"
canonicalSha256: "5a4ca4271de47010"
---

# Mesin Pipeline {#pipeline-engine}

Definisikan pipeline CI/CD multi-langkah dengan DAG dependensi, build matriks, eksekusi kondisional, dan percobaan ulang.

## Pipeline Dasar {#basic-pipeline}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .env({ NODE_ENV: 'test' })
  .step('install', { run: 'pnpm install' })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['lint', 'test'] })
  .run();

console.log(result.summary); // { total: 4, passed: 4, failed: 0, skipped: 0 }
```

## Fitur {#features}

### Dependensi {#dependencies}
Langkah hanya berjalan ketika dependensinya selesai:

```typescript
import { Pipeline } from '@xec-sh/ops';

await Pipeline.create('build')
  .step('a', { run: 'echo a' })
  .step('b', { run: 'echo b', dependsOn: ['a'] })
  .step('c', { run: 'echo c', dependsOn: ['a'] })  // b and c can run in parallel
  .step('d', { run: 'echo d', dependsOn: ['b', 'c'] }) // waits for both
  .run({}, { concurrency: 2 });
```

### Build Matriks {#matrix-builds}
Jalankan langkah yang sama untuk setiap kombinasi parameter. Nilai matriks menjadi variabel lingkungan. Pilih runtime atau target jarak jauh yang sesuai secara eksplisit dalam perintah ketika suatu varian memerlukan versi Node atau sistem operasi yang berbeda.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('test', {
    run: 'pnpm test',
    matrix: {
      node: ['22', '24'],
      os: ['linux', 'macos'],
    },
  })
  // Creates four parameter combinations on the current executor.
  .run();
```

### Lingkungan Perintah {#command-environment}

Secara default, perintah menerima variabel yang dideklarasikan pada pipeline, run, varian matriks, langkah, dan perintah, dalam urutan tersebut. Gunakan `env` milik langkah untuk meneruskan nilai ke target SSH. Perintah lokal juga mewarisi lingkungan proses lokal. Kondisi dan langkah fungsi dieksekusi secara lokal dan dapat membaca variabel host melalui `ctx.env`.

**API 0.13.0** menambahkan `envMode: 'replace'` ke objek `Command` lokal. Hanya `env` milik perintah tersebut yang diteruskan ke proses anak; `env` yang dihilangkan berarti peta kosong. Variabel pipeline/run/matriks/langkah, default mesin, variabel sekitar (ambient), dan penambahan `PATH` dari `preferLocal` dikecualikan. Berikan `PATH` secara eksplisit saat meresolusi executable berdasarkan nama. Shell atau alat yang diluncurkan dapat membuat variabelnya sendiri; opsi ini mengontrol input proses, bukan sandbox OS. Adaptor jarak jauh menolak penggantian alih-alih mengklaim telah mengosongkan lingkungan sesi SSH, kontainer, atau pod. Ini adalah opsi perintah pustaka, bukan bidang tugas YAML. Perilaku penggabungan default tidak berubah.

### Eksekusi Kondisional {#conditional-execution}
Lewati langkah berdasarkan kondisi saat runtime:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('deploy', {
    run: 'pnpm deploy',
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'feature' }); // skipped
```

### Percobaan Ulang {#retry}

Kode sumber saat ini memvalidasi semua langkah sebelum menjalankannya. Gunakan bilangan bulat positif dalam rentang aman JavaScript untuk jumlah percobaan, bilangan bulat positif dalam milidetik untuk batas waktu langkah, dan nilai nonnegatif untuk jeda percobaan ulang. Pengaturan `run.timeout` pada perintah mengesampingkan batas waktu langkah dan menerima durasi dalam format Core seperti `'1.5s'`. Nilai 0 menonaktifkan batas waktu perintah. Batas waktu dan jeda masing-masing tidak boleh lebih dari 2.147.483.647 ms.

Ulangi hanya langkah yang efeknya aman untuk diulang. Kebijakan ini mengulang langkah yang gagal; kebijakan ini tidak merekonsiliasi efek jarak jauh sebelumnya yang tidak pasti:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('e2e', {
    run: 'pnpm test:e2e',
    retry: { maxAttempts: 3, delay: 5000 },
  })
  .run();
```

### Lanjutkan Saat Terjadi Kesalahan {#continue-on-error}
Gunakan `continueOnError` hanya jika kegagalan dapat diterima. Langkah dengan opsi ini dapat berjalan setelah dependensi yang gagal. Jika percobaannya sendiri gagal, pipeline mencatat `continued: true` beserta kesalahannya dan memperlakukan langkah tersebut sebagai berhasil untuk pemeriksaan dependensi. Pembatalan tetap menghentikan eksekusi.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('lint', {
    run: 'pnpm lint',
    continueOnError: true,
  })
  .run();
```

### Langkah Fungsi {#function-steps}
Gunakan fungsi TypeScript alih-alih perintah shell:

```typescript
import * as fs from 'node:fs/promises';
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('validate', {
    run: async (ctx) => {
      const config = JSON.parse(await fs.readFile('config.json', { encoding: 'utf8', signal: ctx.signal }));
      if (!config.version) throw new Error('Missing version');
    },
  })
  .run();
```

## Konteks {#context}

Konteks pipeline tersedia dalam kondisi dan langkah fungsi:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('release')
  .env({ CI: 'true' })
  .step('deploy', {
    run: async (ctx) => {
      console.log(ctx.env['CI']);        // 'true'
      console.log(ctx.branch);        // from run() options
      console.log(ctx.outputs);       // step outputs
    },
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'main', commit: 'abc123' });
```

## Eksekusi yang dapat diamati dan dibatalkan {#observable-cancellable-execution}

Perintah menggunakan mesin Xec asinkron. Atur `concurrency` secara eksplisit untuk menjalankan grup langkah independen secara paralel; default-nya adalah satu. Varian matriks berbagi slot grupnya dan berjalan secara berurutan. Seluruh graf divalidasi sebelum eksekusi: nama duplikat, dependensi tidak dikenal, dan siklus adalah kesalahan.

```typescript
import { Pipeline } from '@xec-sh/ops';

const controller = new AbortController();
const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck' })
  .step('tests', { run: 'pnpm test' })
  .run({}, {
    concurrency: 2,
    signal: controller.signal,
    outputLimit: 64 * 1024,
    onEvent: async (event) => {
      // step-start, step-output and step-complete, with timestamps and attempts.
      // Await your journal here: observer failures cancel and reject the run.
      console.log(event);
    },
  });
console.log(result.status); // success | failed | cancelled
```

Setiap langkah mempertahankan tail output UTF-8 terbatas per aliran; `outputTruncated` menyatakan apakah ada konten yang dihilangkan. Pengamat aliran menerima semua potongan (chunk) dengan backpressure. Perintah yang verbose tidak gagal hanya karena log yang dipertahankan sudah penuh. Simpan atau redaksikan output di host sesuai kebijakannya sendiri.

**Dalam sumber saat ini**, langkah yang gagal menyebarkan pelompatan (skip) ke dependen yang dideklarasikan sebelumnya. Tail yang dipertahankan hanya berisi karakter lengkap dan bisa kosong ketika karakter terakhir melebihi batas byte. Kedua aliran output dapat memberi tahu pengamat secara bersamaan. Penyelesaian langkah menunggu kedua aliran dan callback-nya yang tertunda, meskipun salah satu aliran ditutup lebih awal. Kesalahan pengamat pertama menolak run tersebut.

Saat langkah selesai, pengamat menerima salinan keadaan saat itu. Perubahan pada salinan ini tidak memengaruhi keluaran yang tercatat atau pemeriksaan dependensi. Jika pembatalan melalui konteks atau opsi eksekusi terjadi saat menunggu pengamat `step-start`, percobaan itu tidak akan dimulai.

Perintah string menggunakan shell. Objek `Command` secara default menggunakan eksekusi langsung, jadi gunakan `{ command: process.execPath, args: ['script.mjs', userInput] }` ketika nilai harus tetap menjadi data. `execute` dapat menyediakan mesin Xec yang sudah ada milik host.

Jika host mengembalikan hasil Core lengkap, kode sumber saat ini memeriksa kode keluar beserta `ok`, `signal`, dan `aborted`. Sinyal penghentian tetap tercatat pada langkah meskipun aliran keluaran ditutup lebih awal. Perintah yang melaporkan pembatalan tidak dicoba ulang ataupun dianggap berhasil. Properti `signal` milik objek `Command` berlaku sebelum eksekusi, selama eksekusi, dan sepanjang jeda percobaan ulang. Pembatalan lewat sinyal ini menghentikan langkah tersebut. Langkah lain yang independen tetap dapat dijalankan.

Pembatalan menghentikan penerimaan langkah lebih lanjut dan menunggu eksekutor yang aktif. Langkah fungsi harus bekerja sama dengan `ctx.signal`; fungsi JavaScript tidak dapat dihentikan secara paksa dengan aman di dalam host-nya. Untuk skrip yang ditulis pengguna gunakan API proses terpisah di bawah ini. Pembatalan jarak jauh memberi sinyal ke channel SSH; pembatalan ini tidak dapat menjamin bahwa pekerjaan jarak jauh yang berubah menjadi daemon atau mengabaikan sinyal telah berhenti. Verifikasi statusnya sebelum mencoba ulang efek. Percobaan ulang memerlukan langkah yang idempoten. `cache` tetap menjadi bidang cadangan dan tidak meng-cache eksekusi.

## Skrip TypeScript dalam proses terpisah {#typescript-scripts-in-a-separate-process}

```typescript
import { Pipeline, prepareScript } from '@xec-sh/ops';

const script = await prepareScript(
  'const result = await $target`uname -s`; console.log(result.stdout);',
  { cwd: process.cwd(), params: { environment: 'staging' } },
);
try {
  const result = await Pipeline.create('inspect')
    .step('script', { run: script.command, timeout: 30_000 })
    .run();
  if (!result.success) throw new Error(result.steps[0]?.stderr);
} finally {
  await script.dispose();
}
```

`prepareScript` mengompilasi TypeScript melalui loader yang ada dan menyediakan perintah untuk Xec, tanpa mengevaluasi sumber di dalam pemanggil. Skrip menerima `$`, `$target`, `params`, `args`, `argv`, `__filename`, dan `__dirname`. `$` mengalamatkan host lokal. Dengan `target: { type: 'ssh', host, username, hostKeyChecking: 'strict' }`, `$target` mengalamatkan host SSH tersebut, sementara orkestrasi skrip dan operasi sistem berkas JavaScript tetap lokal.

Sumber disimpan dalam direktori sementara privat di bawah `cwd`, sehingga memungkinkan resolusi modul proyek normal. Dependensi harus sudah terpasang. Selalu panggil `dispose()` setelah perintah selesai, termasuk saat pembatalan; crash host dapat meninggalkan direktori sementaranya untuk pembersihan administratif. Parameter dan kredensial SSH dikirim melalui stdin, bukan argumen perintah. Tidak ada berkas kredensial yang dibuat. Ini adalah isolasi proses, **bukan sandbox keamanan**: skrip memiliki wewenang pengguna OS yang memanggilnya. Kode yang ditulis agen atau tidak tepercaya memerlukan sandbox eksternal dan batasan eksekusi yang diotorisasi secara terpisah.
