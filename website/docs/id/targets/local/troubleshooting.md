---
sidebar_position: 3
title: "Pemecahan Masalah Target Lokal"
description: "Masalah umum dan solusi untuk eksekusi perintah lokal"
slug: "/id/docs/targets/local/troubleshooting"
locale: "id"
canonicalId: "targets/local/troubleshooting"
canonicalSha256: "be030a803a13e634"
---

# Pemecahan Masalah Target Lokal {#local-target-troubleshooting}

## Perintah tidak ditemukan {#command-not-found}

Dengan shell default (`shell: true`), perintah yang tidak ada bukanlah pengecualian JavaScript — shell berjalan, tidak menemukan perintah, lalu keluar dengan kode 127:

```typescript
import { CommandError } from '@xec-sh/core';

try {
  await $`does-not-exist`;
} catch (error) {
  if (error instanceof CommandError) {
    error.exitCode; // 127
    error.stderr;   // "...: does-not-exist: command not found" (wording varies by shell)
    error.message;  // already includes "127 (command not found)"
  }
}
```

`CommandError` mencari kode keluar yang umum dan menambahkan artinya ke pesan galat, sehingga Anda tidak memerlukan tabel pencarian sendiri untuk kode yang sering muncul (127, 126, 137, 139, ...; daftar lengkapnya ada [di bawah](#exit-codes)).

```typescript
const path = await $.which('command-name');       // null if not found
await $.env({ PATH: `/usr/local/bin:${process.env.PATH}` })`command-name`;
await $`/usr/local/bin/command-name`;              // full path
```

Di macOS, biner Homebrew di bawah `/opt/homebrew/bin` merupakan penyebab umum masalah yang sama jika direktori tersebut belum ada di `PATH`. Skrip yang diunduh juga mungkin perlu dihapus atribut karantinanya sebelum dapat dijalankan: `` await $`xattr -d com.apple.quarantine ./script.sh` ``.

## Izin ditolak {#permission-denied}

Kode keluar 126 berarti berkas ada tetapi tidak dapat dieksekusi:

```typescript
await $`chmod +x ./script.sh`;
await $`./script.sh`;

// Or invoke the interpreter directly, which doesn't need +x
await $`bash script.sh`;
```

## Direktori kerja tidak ada {#working-directory-does-not-exist}

```typescript
import { existsSync, mkdirSync } from 'node:fs';

if (!existsSync('/project')) mkdirSync('/project', { recursive: true });
await $.cd('/project')`npm install`;
```

`cwd` yang tidak ada gagal saat proses di-spawn, bukan sebelumnya — galat muncul sebagai kegagalan spawn alih-alih galat khusus "bad directory".

## Galat sintaks shell {#shell-syntax-errors}

Sintaks khusus Bash (`[[ ]]`, array) gagal di bawah `/bin/sh`. Lihat [Portabilitas](./shell-config.md#portability) untuk padanan yang aman bagi POSIX.

## Variabel lingkungan {#environment-variables}

Perintah selalu mewarisi `process.env`; `env` melapiskan kunci tambahan di atasnya — tidak ada cara untuk memulai perintah dengan lingkungan yang sepenuhnya kosong.

```typescript
await $`echo $HOME`;                            // inherited
await $.env({ MY_VAR: 'value' })`echo $MY_VAR`;  // added
```

Jika variabel yang Anda harapkan tidak terpasang, periksa apakah variabel tersebut bertahan melewati startup shell — lihat [Berkas startup](./shell-config.md#startup-files).

## Buffer dan pengkodean {#buffer-and-encoding}

Tetapkan `maxBuffer` untuk seluruh proses, atau pada mesin turunan untuk perintah yang memerlukan batas berbeda:

```typescript
import { $, configure } from '@xec-sh/core';

configure({ maxBuffer: 100 * 1024 * 1024 });   // every command after this

const generous = $.with({ maxBuffer: 500 * 1024 * 1024 });
await generous`pg_dump mydb`;                   // only this one
```

`encoding` tetap berada di tingkat mesin: atur melalui `configure()`.

Melebihi `maxBuffer` (default 10MB) akan menghentikan proses dan menolak dengan `MaxBufferExceededError`, sambil membawa apa pun yang sempat terkumpul sebelum pemotongan:

```typescript
import { MaxBufferExceededError } from '@xec-sh/core';

try {
  await $`cat huge-file`;
} catch (error) {
  if (error instanceof MaxBufferExceededError) {
    error.limit;          // bytes
    error.partialStdout;  // output collected before the kill
  }
}
```

`result.stdout` selalu berupa teks yang didekodekan, yang bersifat lossy untuk byte sembarang. Untuk keluaran biner, baca `.buffer()` pada hasil yang di-await sebagai gantinya — metode ini mengembalikan byte persis seperti yang ditulis:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

## Timeout {#timeouts}

Secara default, perintah mengalami timeout setelah 30 detik:

```typescript
await $`slow-command`.timeout(0);      // disable
await $`slow-command`.timeout('5m');   // duration string
await $`slow-command`.timeout(300000); // same, in milliseconds

import { TimeoutError } from '@xec-sh/core';

try {
  await $`potentially-slow-command`.timeout(5000);
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
}
```

Timeout menghentikan seluruh pohon proses (lihat di bawah), menggunakan `killSignal` milik adaptor — yang dikonfigurasi sekali saat mesin dibuat (default `SIGTERM`), bukan argumen kedua pada `.timeout(duration, signal)`, yang tidak dirujuk oleh eksekusi lokal.

## Menghentikan perintah beserta turunannya {#killing-a-command-and-its-children}

Perintah lokal berjalan dalam grup prosesnya sendiri secara default. `.kill()` — baik dipanggil langsung, melalui timeout, maupun melalui luapan `maxBuffer` — mengirim sinyal ke seluruh grup tersebut beserta proses turunan mana pun yang lolos darinya, sehingga pembungkus shell (`sh -c 'node server.js'`) tidak dapat meninggalkan proses yatim (orphan) dari apa yang dimulainya:

```typescript
const p = $`long-running-build`;
process.on('SIGINT', () => p.kill('SIGTERM'));
```

## Kode keluar {#exit-codes}

`CommandError.exitCode` adalah kode keluar mentah; pesan galat sudah menjelaskan kode-kode yang umum:

| Kode | Arti |
|------|------|
| 2 | penyalahgunaan builtin shell |
| 126 | ditemukan tetapi tidak dapat dieksekusi |
| 127 | perintah tidak ditemukan |
| 130 | SIGINT (Ctrl-C) |
| 134 | SIGABRT |
| 137 | SIGKILL, sering kali akibat OOM kill |
| 139 | segmentation fault |
| 141 | SIGPIPE, pembaca ditutup lebih awal |
| 143 | SIGTERM |

## Jenis galat {#error-types}

| Kelas | Dilempar ketika |
|-------|-----------------|
| `CommandError` | kode keluar bukan nol — memiliki `.exitCode`, `.signal`, `.stdout`, `.stderr`, `.command`, `.duration` |
| `TimeoutError` | `.timeout()` telah habis |
| `MaxBufferExceededError` | stdout/stderr melebihi `maxBuffer` |
| `AdapterError` | proses tidak dapat di-spawn sama sekali (`cwd` buruk, jalur shell buruk, ...) |

Semuanya mewarisi `ExecutionError`, yang membawa `.kind` yang stabil (misalnya `'command-failed'`, `'timeout'`) untuk percabangan yang tidak bergantung pada susunan kata pesan, serta penanda `.recoverable`.

```typescript
import { CommandError, TimeoutError } from '@xec-sh/core';

try {
  await $`deploy.sh`;
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
  else if (error instanceof CommandError) { /* ... */ }
  else throw error;
}
```

Lewati pengecualian sepenuhnya dengan `.nothrow()`:

```typescript
const result = await $`deploy.sh`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## Men-debug perintah {#debugging-a-command}

Gemakan setiap perintah saat dijalankan:

```typescript
$.verbose = true; // writes "$ <command>" to stderr, credentials masked
```

`result.stdall` memberikan stdout dan stderr yang digabungkan sesuai urutan kedatangan aslinya — berguna ketika yang penting adalah langkah mana yang mencatat baris tertentu, yang hilang jika `stdout`/`stderr` dipisahkan:

```typescript
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

Dengarkan event siklus hidup perintah, misalnya untuk mencatat semua yang dijalankan oleh skrip:

```typescript
$.on('command:start', ({ command, cwd }) => console.log('>', command, cwd));
$.on('command:complete', ({ command, exitCode, duration }) =>
  console.log('<', command, exitCode, `${duration}ms`));
$.on('command:error', ({ command, error }) => console.error('!', command, error));
```

Pesan galat dari perintah yang gagal sudah menyebutkan lokasi pemanggilannya (`at file.ts:42`), sehingga Anda tidak perlu membangun pelacakan call-stack sendiri.

Untuk perintah yang perlu Anda pantau saat berjalan alih-alih setelah selesai, lihat [akses proses langsung](./overview.md#live-process-access) — `.spawned`, `.child`, dan `.pid` memberikan stream stdout/stderr nyata serta pid tanpa menunggu penyelesaian.

## Dokumentasi Terkait {#related-documentation}

- [Ikhtisar Lokal](./overview.md) - dasar-dasar eksekusi lokal
- [Konfigurasi Shell](./shell-config.md) - pengaturan shell dan pengutipan
- [Penanganan Galat](../../scripting/patterns/error-handling.md) - pola penanganan galat
- [Panduan Debugging](../../guides/development/debugging.md) - debugging tingkat lanjut
