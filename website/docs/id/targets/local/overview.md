---
sidebar_position: 1
title: "Ikhtisar Target Lokal"
description: "Eksekusi perintah lokal dan pengelolaan lingkungan shell"
slug: "/id/docs/targets/local/overview"
locale: "id"
canonicalId: "targets/local/overview"
canonicalSha256: "5dce1d8c754fe0a2"
---

# Ikhtisar Target Lokal {#local-target-overview}

Target lokal menjalankan perintah langsung di mesin yang mengeksekusi skrip,
melalui API `node:child_process` yang didukung oleh Node, Bun, dan Deno. Ini
adalah target default — tidak diperlukan konfigurasi untuk menggunakannya.

```typescript
import { $ } from '@xec-sh/core';

const greeting = await $`echo "Hello, World!"`.text();
console.log(greeting); // "Hello, World!"
```

## Konfigurasi target {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash   # optional: path to a shell binary, or false to skip the shell
    env:
      NODE_ENV: development
    cwd: /project
```

Semua field bersifat opsional; `local` juga menerima `timeout`, `encoding`,
`maxBuffer`, dan `throwOnNonZeroExit`. `shell` menerima boolean atau jalur ke
satu eksekutabel — opsi ini tidak dapat membawa argumen tambahan (lihat
[Konfigurasi Shell](./shell-config.md)).

## Model eksekusi {#execution-model}

`LocalAdapter` menggunakan satu implementasi proses di seluruh Node, Bun, dan
Deno. Pilih runtime dengan menjalankan skrip menggunakan eksekutabel tersebut.
Xec 0.12 menghapus `preferBun` dan `forceImplementation`; jalur Bun yang
terpisah sebelumnya tidak mengimplementasikan kontrak pembatalan dan output
secara penuh.

Opsi tingkat OS dikonfigurasi saat membuat engine:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,
      gid: 1000,
      killSignal: 'SIGTERM',
      forceKillAfterDelay: 1000,
    },
  },
});
```

`uid` dan `gid` berlaku di Unix. Pembatalan, penghentian pohon proses, batas
output, dan penyelesaian menggunakan siklus hidup yang sama di setiap runtime
yang didukung. Pembatalan lokal yang selesai melaporkan `aborted: true`,
terlepas dari kode keluar atau sinyal native.

## Variabel lingkungan {#environment-variables}

Perintah mewarisi `process.env`; apa pun yang diberikan sebagai `env` dilapiskan
di atasnya, per kunci — tidak ada cara untuk menjalankan perintah dengan
lingkungan yang sepenuhnya kosong.

```typescript
await $`echo $HOME`; // current HOME

await $.env({ NODE_ENV: 'production' })`npm run build`; // persists on the returned engine

await $.with({ env: { DEBUG: 'app:*' } })`node app.js`; // this command only
```

## Direktori kerja {#working-directory}

```typescript
$.pwd();                       // directory the engine currently uses
const proj = $.cd('/project'); // returns a new engine rooted there
await proj`npm install`;

await $`pwd`.cwd('/tmp'); // override for a single command -> /tmp

import { within } from '@xec-sh/core';
await within('/project', async () => {
  await $`npm install`;
  await $`npm test`;
}); // reverts afterward
```

## Membaca output {#reading-output}

```typescript
const result = await $`ls -la`;
result.stdout;  // string
result.stderr;  // string
result.stdall;  // stdout and stderr merged in the order they arrived
result.exitCode;
result.ok;      // exitCode === 0 && no signal
```

Pembaca praktis, tersedia langsung pada perintah yang tertunda:

```typescript
await $`echo hi`.text();          // trimmed stdout
await $`echo '{"a":1}'`.json();
await $`printf 'a\nb\n'`.lines(); // ['a', 'b']
```

Output biner memerlukan `.buffer()` dari hasil yang sudah di-await, yang
mengembalikan byte persis yang ditulis alih-alih string yang dikodekan ulang:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

Alirkan perintah yang berjalan lama baris demi baris saat perintah berjalan:

```typescript
for await (const line of $`tail -f app.log`) {
  console.log(line);
}
```

Salurkan (pipe) ke perintah lain atau ke stream:

```typescript
await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`npm install`.pipe(process.stdout);

import { createWriteStream } from 'node:fs';
await $`echo content`.pipe(createWriteStream('output.txt'));
```

Berikan input:

```typescript
await $.with({ stdin: 'hello\n' })`cat`;

import { createReadStream } from 'node:fs';
await $.with({ stdin: createReadStream('input.txt') })`wc -l`;
```

## Akses proses langsung {#live-process-access}

`` $`cmd` `` bersifat malas (lazy) — tidak ada yang berjalan sampai ia di-await,
dimulai, atau salah satu pengakses langsung di bawah ini dibaca.

```typescript
const p = $`sleep 100`;
p.start(); // begins running, without awaiting

const handle = await p.spawned; // resolves once the process exists
p.pid;     // process id (starts the command if it hasn't already)
p.child;   // ProcessHandle: pid, stdin, stdout, stderr, kill()

p.stdin.write('input\n'); // writable immediately; buffered until the process exists
p.stdin.end();

p.kill('SIGTERM'); // signals the whole process tree, not just the direct child
await p.nothrow();
```

Pada POSIX, perintah berjalan di dalam grup prosesnya sendiri secara default
(`detached: true` kecuali ditimpa), dan `.kill()` mengirim sinyal ke grup
tersebut beserta setiap turunannya yang lolos darinya — pembungkus shell
seperti `sh -c 'node server.js'` tidak dapat meninggalkan proses yatim dari apa
yang dimulainya.

## Batas waktu {#timeouts}

```typescript
await $`npm install`.timeout(60000);
await $`npm install`.timeout('60s');
```

Perintah mengalami timeout setelah 30 detik secara default. Timeout menolak
dengan `TimeoutError` dan menghentikan pohon proses, menggunakan `killSignal`
milik adapter (default `SIGTERM`, diatur saat konstruksi seperti ditunjukkan di
atas).

## Kesalahan {#errors}

Kode keluar bukan nol melempar `CommandError` (`exitCode`, `signal`, `stdout`,
`stderr`, `command`, `duration`) secara default. Pilih keluar per perintah
dengan `.nothrow()`:

```typescript
const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

Lihat [Pemecahan Masalah](./troubleshooting.md) untuk arti kode keluar dan
kegagalan umum.

## Dokumentasi Terkait {#related-documentation}

- [Konfigurasi Shell](./shell-config.md) - pemilihan shell, pengutipan, dialek
- [Pemecahan Masalah Lokal](./troubleshooting.md) - masalah umum dan solusi
- [Execution Engine](../../core/execution-engine/overview.md) - arsitektur eksekusi inti
- [API Local Adapter](../../core/execution-engine/adapters/local-adapter.md) - referensi API
