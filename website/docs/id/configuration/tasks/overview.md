---
title: "Ikhtisar Tugas"
description: "Perintah bernama dan pipeline terbatas, dengan kontrak eksekusi dan kegagalan yang eksplisit"
slug: "/id/docs/configuration/tasks/overview"
locale: "id"
canonicalId: "configuration/tasks/overview"
canonicalSha256: "49d6f595813e39bb"
---

# Ikhtisar Tugas {#tasks-overview}

Gunakan tugas ketika suatu operasi memerlukan perintah proyek yang stabil: `xec run check`, `xec run build`, atau `xec run report --format json`. Sebuah tugas memberi nama pada alat yang sudah ada dan mengoordinasikan eksekusinya. Tugas tidak menggantikan graf build, cache, aturan migrasi skema, atau siklus hidup layanan milik alat tersebut.

Sebagai contoh, Xec mengelola repositori ini melalui perintah dan tugas `.xec`; Turbo tetap memiliki kendali atas graf build/pengujian paket serta cache-nya. Omnitron mengelola aplikasi yang dijalankannya. Pertahankan pemisahan tanggung jawab tersebut saat menulis otomatisasi Anda sendiri.

## Batas versi {#version-boundary}

CLI **0.12.0** yang telah dipublikasikan mendukung tugas, namun eksekutornya memiliki cacat penting: nilai perintah YAML disisipkan sebagai teks shell mentah, tugas skrip mengabaikan dry-run, fail-fast dapat melewatkan `alwaysRun`, dan default pipeline dapat hilang. Jangan gunakan versi tersebut untuk menerima parameter tugas yang tidak tepercaya atau untuk meninjau operasi yang menimbulkan efek samping. Program TypeScript dengan array argumen Core yang eksplisit merupakan batas yang tepat untuk masukan yang tidak tepercaya pada rilis tersebut.

Kontrak di bawah ini tersedia di **Xec 0.13.0**. Tingkatkan versi instalasi lama sebelum mengandalkan jaminan parameter, pratinjau, dan pembersihan ini.

## Struktur Dasar Tugas {#basic-task-structure}

Tempatkan tugas di `.xec/config.yaml`:

```yaml
version: "1.0"
tasks:
  version: node --version
  check:
    description: Check types, then run the package tests
    steps:
      - name: Types
        command: pnpm typecheck
      - name: Tests
        command: pnpm test
```

```bash
pnpm exec xec inspect tasks
pnpm exec xec run version
pnpm exec xec run check
```

Perintah-perintah ini mengasumsikan CLI sudah disematkan (pinned) di dependensi proyek dan paket menyediakan skrip `typecheck` serta `test`. Nama tugas polos juga tersedia melalui dispatcher CLI; `xec run <name>` bersifat tidak ambigu ketika nama tugas berpotensi bertabrakan dengan perintah bawaan atau perintah proyek.

## Jenis Tugas {#task-types}

Sebuah tugas mendefinisikan tepat satu bentuk eksekusi:

| Bentuk | Arti |
| --- | --- |
| `command: string` | Program shell tepercaya, dengan nilai terkonfigurasi diteruskan melalui batas escaping Core |
| `script: path` | Berkas JavaScript/TypeScript lokal yang dimuat melalui Xec; nilainya berupa jalur berkas, bukan kode inline |
| `steps: [...]` | Pipeline berurutan atau paralel terbatas dari perintah, tugas bersarang, dan berkas skrip |

Gunakan skrip TypeScript untuk percabangan, pemrosesan data bertipe, API eksternal, atau operasi yang statusnya harus direkonsiliasi setelah interupsi. Gunakan [perintah proyek](../../commands/custom/creating-commands.md) dinamis untuk CLI khusus dengan opsi dan bantuannya sendiri. Tugas YAML sengaja dibuat lebih ringkas daripada API tersebut.

## Parameter dan data {#parameters-and-data}

```yaml
version: "1.0"
tasks:
  greet:
    params:
      - name: name
        type: string
        default: World
    command: printf 'Hello, %s\n' ${params.name}
```

```bash
pnpm exec xec run greet --name Engineer
pnpm exec xec run greet -p name=Engineer
```

Pada eksekutor yang telah diperkuat, parameter, nilai lingkungan, rahasia, keluaran perintah, dan keluaran langkah yang terdaftar tetap diperlakukan sebagai data. Nilai yang mengandung `${cmd:...}` tidak dieksekusi lagi. Hanya templat variabel yang ditulis langsung dalam konfigurasi yang boleh merujuk secara rekursif ke variabel lain yang dideklarasikan. Hal ini tidak menjadikan konfigurasi yang tidak tepercaya menjadi aman: perintah literal dan skripnya tetap merupakan kode yang dapat dieksekusi.

Penimpaan lingkungan seperti `XEC_VARS_NAME` tetap menjadi data literal bahkan melalui referensi variabel dan simpan/muat ulang. Penimpaan tersebut tidak dapat memperkenalkan definisi tugas, profil, atau ekstensi. Berkas YAML profil terpisah tunduk pada gerbang kepercayaan substitusi perintah yang sama seperti konfigurasi utama. Perlindungan ini disertakan dalam 0.13.0.

Array diekspansi menjadi argumen terpisah dan harus muncul di luar tanda kutip literal. Nilai skalar bertanda kutip POSIX/PowerShell normal didukung. Ekspansi shell yang kompleks, here-document, dan posisi interpolasi yang di-escape akan gagal secara eksplisit; pindahkan logika tersebut ke dalam skrip dan gunakan array argumen yang eksplisit.

## Cakupan eksekusi {#execution-scope}

Sebuah pipeline membawa `target`, `workdir`, `env`, dan `timeout` perintah miliknya ke langkah-langkah dan tugas bersarang di dalamnya. Target langkah yang eksplisit menimpa target yang diwariskan; opsi pemanggil menimpa default tugas. Penerusan lingkungan hanya mencakup konfigurasi target/tugas/langkah/pemanggil yang eksplisit. Perintah lokal tetap mewarisi lingkungan proses lokal di dalam adaptor lokal.

Sebuah tugas perintah dapat menyediakan `targets` berbeda untuk fan-out. Setiap target diselesaikan sebelum perintah dimulai; batas konkurensi default adalah 8. Tetapkan `maxConcurrent` bila fan-out terbatas yang lebih kecil atau lebih besar dirasa tepat. `target` dan `targets` bersifat saling eksklusif. Beberapa target pada definisi skrip atau pipeline akan ditolak; panggil tugas per target secara eksplisit sebagai gantinya.

Sebuah skrip berjalan secara lokal. Default perintah yang diwariskan mengonfigurasi handle `$target` miliknya; default tersebut tidak mengubah `process.cwd()`, memutasikan `process.env`, memindahkan JavaScript ke host jarak jauh, atau memberlakukan tenggat waktu pada JavaScript sembarang. Langkah skrip dalam proses, termasuk tugas skrip bersarang, tidak dapat berjalan di dalam pipeline paralel.

## Penyelesaian dan kegagalan {#completion-and-failure}

CLI keluar dengan kode bukan nol untuk tugas yang gagal. API `TaskManager` mengembalikan `TaskResult`; pemanggil harus memeriksa `success` alih-alih berasumsi bahwa promise yang terpenuhi membuktikan keberhasilan.

```typescript
import { ConfigurationManager, TaskManager } from '@xec-sh/ops';

const manager = new TaskManager({ configManager: new ConfigurationManager() });
const result = await manager.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project checks failed');
}
```

Hasil pipeline mempertahankan urutan dan indeks sumber, bahkan ketika nama berulang atau langkah-langkah selesai secara bersamaan. Langkah yang dilewati menyertakan alasannya. `alwaysRun` melakukan pembersihan setelah kegagalan; dalam pipeline paralel, fitur ini menunggu setiap langkah yang sudah mulai berjalan. Pembersihan yang berhasil tidak mengubah operasi yang gagal menjadi berhasil.

`failFast` menghentikan pekerjaan dalam antrean; fitur ini tidak membatalkan pekerjaan yang sudah berjalan. Pengulangan otomatis dibatasi pada satu perintah dengan kode keluar bukan nol yang terkonfirmasi. Timeout atau respons yang hilang bukanlah bukti bahwa suatu efek tidak terjadi. Pemulihan untuk operasi kritis memerlukan kontrak status/kepemilikan khusus operasi; pipeline tugas umum tidak menyediakan transaksi tahan lama atau rollback otomatis.

## Pratinjau {#preview}

Di Xec 0.13.0, `xec run <task> --dry-run` memvalidasi bentuk tugas dan menampilkan operasi yang ditulis tanpa memuat skrip, menyelesaikan target, mengevaluasi kondisi, atau menjalankan penyedia nilai yang dapat dieksekusi. Nilai yang memerlukan evaluasi perintah atau penyedia rahasia saat pemuatan konfigurasi menyebabkan penolakan eksplisit. Nilai tersebut dianggap tidak diketahui, bukan diganti dengan nilai rekayasa.

Keberhasilan pratinjau berarti pratinjau telah selesai. Ini bukan tanda terima eksekusi atau bukti bahwa target dapat dijangkau. Gunakan 0.13.0 atau versi lebih baru untuk kontrak pratinjau ini.

## Batasan yang disengaja {#deliberate-limits}

Eksekutor tugas tidak mengimplementasikan `hooks`, `emits`, langganan event melalui `on`, `cache`, `schedule`, `template`, atau `dependsOn`. Xec 0.13.0 menolak kunci-kunci ini alih-alih mengabaikannya secara diam-diam, dan tipe publik `TaskDefinition` tidak mencantumkannya (`@xec-sh/ops/config/types`). `TaskStep.parallel` juga ditolak; konkurensi merupakan milik tugas penampungnya. Penangan `register`, `onSuccess` langkah, serta `onSuccess`/`onError` tugas yang telah diimplementasikan tetap tersedia. Gunakan langkah eksplisit, API operasi pemiliknya, penjadwal eksternal, dan cache alat build jika relevan.

`private` menyembunyikan tugas dari daftar biasa. Ini bukan otorisasi: pemanggil yang mengetahui namanya tetap dapat mengeksekusinya.

## Lihat Juga {#see-also}

- [Tugas perintah dan skrip](./simple-tasks.md)
- [Eksekusi dan pemulihan pipeline](./multi-step-tasks.md)
- [Perintah `run`](../../commands/built-in/run.md)
- [Memilih CLI, skrip, tugas, atau API pustaka](../../introduction/when-to-use.md)
