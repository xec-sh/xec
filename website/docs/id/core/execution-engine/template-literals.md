---
sidebar_label: "Literal Templat"
title: "API Literal Templat"
description: "Memisahkan sintaks perintah tepercaya dari data argumen, dengan kontrak shell dan argv yang eksplisit"
slug: "/id/docs/core/execution-engine/template-literals"
locale: "id"
canonicalId: "core/execution-engine/template-literals"
canonicalSha256: "d6e0c2ac207d8c37"
---

# API Literal Templat {#template-literals-api}

Templat bertanda (tagged template) memisahkan perintah yang Anda tulis dari nilai
yang diterima saat runtime. Bagian literal adalah sintaks program tepercaya; nilai
yang disubstitusikan adalah argumen. Pertahankan batasan tersebut ketika nilai
berasal dari pengguna, konfigurasi, berkas, API, atau perintah lain.

```typescript
import { $ } from '@xec-sh/core';

const file = 'README.md';
const result = await $`wc -c -- ${file}`;
console.log(result.stdout);
```

Contoh ini menggunakan perkakas POSIX. Pilih perkakas yang tersedia pada target
eksekusi; interpolasi yang aman tidak menjadikan sintaks shell atau program
menjadi portabel.

## Penggunaan Dasar {#basic-usage}

Sebuah templat adalah program shell. Operator dalam teks literalnya, seperti `|`,
`&&`, dan `>`, ditafsirkan oleh shell yang dipilih. Operator di dalam nilai yang
diinterpolasi tetap menjadi data.

```typescript
import { $ } from '@xec-sh/core';

const value = 'text; with $(shell syntax)';
const result = await $`printf '%s\n' ${value}`;
console.log(result.stdout);
```

Gunakan pemisah `--` eksplisit jika program yang dipanggil mendukungnya. Escaping
mencegah nilai berubah menjadi kode sumber shell; ia tidak dapat menghentikan
program memperlakukan argumen seperti `--delete` sebagai sebuah opsi.

## Escaping Otomatis {#automatic-escaping}

Pengutipan mengikuti shell target: kata bertanda kutip tunggal POSIX, string
literal PowerShell, atau pengodean `cmd.exe` yang didukung. Shell dipilih melalui
konfigurasi engine atau target, bukan disimpulkan dari argumennya sendiri.

**Batasan rilis:** penanganan tanda kutip di sekitarnya dan aturan fail-closed di
bawah ini adalah perbaikan di **Xec 0.13.0**, bukan di versi terbit 0.12.0. Pada
0.12.0, letakkan substitusi skalar di luar tanda kutip literal; gunakan array
argumen `shell: false` eksplisit bila diperlukan data sembarang yang persis.

Di Xec 0.13.0, nilai skalar bertanda kutip POSIX dan PowerShell normal juga
didukung. Jangan menambahkan tanda kutip hanya untuk melakukan escape pada
argumen; Xec sudah melakukannya.

```typescript
import { $ } from '@xec-sh/core';

const name = 'Engineer';
await $`printf '%s\n' ${name}`;
```

Ekspansi shell yang kompleks, here-document, literal bertanda kutip ANSI-C, dan
interpolasi yang mengikuti escape atau berada di dalam komentar akan ditolak bila
templat berisi nilai. Array bertanda kutip ditolak karena satu kata bertanda
kutip tidak dapat merepresentasikan beberapa argumen. Selesaikan operasi secara
terpisah atau gunakan skrip dengan array argumen eksplisit; jangan melewati
penolakan tersebut dengan `.raw` untuk input yang tidak tepercaya.

Ekspansi persen `cmd.exe`, ekspansi tertunda, dan pemisah baris tidak dapat
dinetralkan secara andal oleh pengutipan caret di semua mode pemanggilan. `main`
yang diperkeras menolak nilai terinterpolasi tersebut, serta interpolasi di dalam
tanda kutip cmd literal. Eksekusi argv langsung adalah jalur yang tepat. Byte NUL
ditolak karena string argumen sistem operasi tidak dapat memuatnya.

## Argumen langsung tanpa shell {#direct-arguments-without-a-shell}

Gunakan objek perintah publik ketika Anda memiliki executable dan array argumen:

```typescript
import { $ } from '@xec-sh/core';

const values = ['a b', '%PATH%', '$(not executed)', 'line1\nline2'];
const result = await $.execute({
  command: process.execPath,
  args: ['-e', 'console.log(JSON.stringify(process.argv.slice(1)))', '--', ...values],
  shell: false,
});
console.log(result.stdout);
```

Ini menjaga batas argumen tanpa parser shell. Program yang dipanggil tetap
menafsirkan opsi dan inputnya sendiri; validasikan semantik tersebut secara
terpisah. Adapter jarak jauh mungkin perlu mengodekan argv untuk transportnya,
jadi periksa kontrak targetnya alih-alih berasumsi bahwa setiap protokol jarak
jauh menyediakan argv asli.

## Tipe Data dan Penanganannya {#data-types-and-their-handling}

| Nilai | Representasi |
| --- | --- |
| String | Satu argumen yang di-escape |
| Angka atau boolean | Nilai tekstualnya |
| Array | Argumen yang di-escape secara terpisah; array kosong tidak menyumbang apa pun |
| Objek biasa | Teks JSON sebagai satu argumen |
| `null` atau `undefined` | Satu argumen kosong, mempertahankan posisinya |
| Promise/thenable | Ditunggu (`await`) sebelum dirender |
| Hasil eksekusi | Output teksnya yang dipangkas |

Panggil fungsi untuk menggunakan nilai kembaliannya; menginterpolasi referensi
fungsi tidak akan memanggilnya. Hindari objek yang tidak dapat diserialisasi
sebagai input perintah: objek sirkular dapat jatuh kembali ke representasi
stringnya, yang bukan merupakan kontrak data yang berguna.

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c -- ${files}`;

const flags = process.env['VERBOSE'] === '1' ? ['--verbose'] : [];
await $`git status ${flags}`;
```

Jangan gunakan `undefined` untuk menghilangkan flag: ia menyumbang satu argumen
kosong. Bangunlah array yang berisi argumen yang benar-benar dibutuhkan.

## Promise dan Nilai Asinkron {#promises-and-async-values}

Hasil perintah yang dikembalikan tetap menjadi data pada operasi berikutnya:

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
await $`printf 'Revision: %s\n' ${revision}`;
```

Nilai Promise ditunggu sebelum perintah dimulai. Pembuatan Promise input itu
sendiri dapat memulai pekerjaan, sehingga sifat malas (laziness) sebuah templat
bukan merupakan pratinjau tanpa efek bagi semua kode yang digunakan untuk menyusun
inputnya.

## Mode Mentah - Tanpa Escaping {#raw-mode---without-escaping}

`$.exec(command)` menerima string perintah lengkap yang tepercaya. `$.raw` adalah
templat bertanda yang menyisipkan nilai secara verbatim. Keduanya secara sengaja
memberikan otoritas program shell kepada inputnya.

```typescript
import { $ } from '@xec-sh/core';

// Static program source owned by this script.
const command = 'git status --short';
const result = await $.exec(command);
console.log(result.stdout);
```

Jangan menyusun string ini dengan parameter pengguna, respons API, rahasia, atau
stdout perintah. Berkas konfigurasi lokal tidak otomatis tepercaya hanya karena
berada di disk. Perintah tugas YAML pada `main` yang diperkeras menggunakan batas
literal/data Core yang sama; mereka tidak mengubah setiap nilai yang diselesaikan
menjadi sumber `.raw`.

## Bekerja dengan Environment {#working-with-environment}

Berikan environment secara eksplisit melalui API perintah:

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node --version`.env({ NODE_ENV: 'test' });
console.log(result.stdout);
```

Gunakan kontrak environment/stdin milik target untuk kredensial dan daftarkan
rahasia untuk penyamaran diagnostik. Escaping bukanlah penyamaran: meletakkan
rahasia di dalam argumen dapat mengeksposnya melalui metadata proses meskipun
shell tidak dapat mengeksekusinya sebagai kode.

## Penanganan Kesalahan pada Literal Templat {#error-handling-in-template-literals}

Perintah menolak (reject) saat gagal secara default. `.nothrow()` memungkinkan
Anda memeriksa hasil perintah yang telah selesai; periksa `ok` atau `exitCode`.
Ini tidak mengubah kehilangan transport atau pembatalan yang belum terkonfirmasi
menjadi keberhasilan.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) console.log('Working tree has changes');
else if (!result.ok) throw new Error(`git diff failed: ${result.exitCode}`);
```

Tunggu perintah yang penyelesaiannya penting. Acknowledgement yang hilang bukan
bukti bahwa operasi jarak jauh tidak melakukan apa pun, dan mengulang perintah
memerlukan keputusan khusus operasi.

## Debugging Literal Templat {#debugging-template-literals}

Mode verbose dan event `command:start` mendeskripsikan eksekusi. Keduanya bukan
API dry-run. `ProcessPromise.toString()` tidak mengekspos rencana perintah yang
telah diselesaikan. Untuk otomasi yang dapat ditinjau, pisahkan validasi
input/rencana murni dari eksekusi dan jauhkan penyedia yang memiliki efek samping
dari jalur pratinjau.

## Lihat Juga {#see-also}

- [Konfigurasi shell lokal](../../targets/local/shell-config.md)
- [Skrip portabel](../../introduction/portable-scripts.md)
- [Kontrak nilai tugas dan pratinjau](../../configuration/tasks/overview.md)
- [Kesalahan eksekusi](./features/error-handling.md)
