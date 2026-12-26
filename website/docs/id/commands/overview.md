---
title: "Ringkasan Sistem Perintah"
description: "Pilih perintah bawaan, skrip, tugas, atau perintah proyek bawaan aplikasi"
slug: "/id/docs/commands/overview"
locale: "id"
canonicalId: "commands/overview"
canonicalSha256: "84c795c58d2bbd4b"
---

# Ringkasan Sistem Perintah {#command-system-overview}

Xec memberi proyek satu antarmuka operator untuk eksekusi lokal maupun jarak jauh.
Mulailah dengan perintah bawaan untuk satu operasi tunggal. Simpan orkestrasi yang dapat digunakan ulang
di dalam TypeScript atau konfigurasi, dan ekspos perintah native ketika operasi tersebut membutuhkan
argumen, opsi, serta bantuannya sendiri.

## Memilih antarmuka {#command-types}

| Kebutuhan | Antarmuka | Contoh |
| --- | --- | --- |
| Memeriksa host SSH yang dikonfigurasi | Perintah bawaan | `xec on hosts.staging node --version` |
| Menggunakan ulang urutan bernama | Tugas konfigurasi | `xec run check` |
| Percabangan berdasarkan hasil bertipe atau menerapkan pemulihan | Skrip TypeScript | `xec run .xec/scripts/check.ts` |
| Menyediakan operasi proyek yang tervalidasi | Perintah proyek native | `xec deploy --help`, setelah didefinisikan |
| Menyematkan eksekusi di aplikasi lain | Pustaka Core/Ops | Impor API di aplikasi tersebut |

Proyek mendefinisikan `deploy`, `build`, `test`, dan `release`. Gunakan kembali
[`workspaceRelease`](../ops/release.md#use-the-library-in-another-workspace)
untuk rilis pnpm dengan opsi native dan pemulihan. Perkakas build yang sudah ada dapat
mempertahankan graf paket dan cache-nya sendiri.

## Perintah bawaan {#1-built-in-commands}

| Perintah | Tujuan |
| --- | --- |
| [run](built-in/run.md) | Menjalankan skrip, tugas, program inline, atau REPL |
| [on](built-in/on.md) | Mengeksekusi perintah pada host SSH |
| [in](built-in/in.md) | Mengeksekusi perintah di dalam kontainer atau pod Kubernetes |
| [copy](built-in/copy.md) | Mentransfer berkas antara jalur sumber dan tujuan |
| [forward](built-in/forward.md) | Meneruskan port |
| [logs](built-in/logs.md) | Membaca atau mengikuti log target |
| [watch](built-in/watch.md) | Menjalankan aksi yang dideklarasikan setelah perubahan berkas |
| `docker` | Mengoperasikan sumber daya Docker melalui API Docker bersama |
| [config](built-in/config.md) | Memeriksa dan menyunting konfigurasi |
| [inspect](built-in/inspect.md) | Memeriksa target, tugas, dan metadata proyek |
| [secrets](built-in/secrets.md) | Mengelola nilai melalui penyedia rahasia |
| [new](built-in/new.md) | Membuat kerangka proyek, skrip, perintah, tugas, atau profil |
| [doctor](built-in/doctor.md) | Memeriksa lingkungan eksekusi lokal |
| [completion](built-in/completion.md) | Menghasilkan pelengkapan otomatis shell |

Gunakan instalasi yang dipin, misalnya `pnpm exec xec`, agar terminal lokal,
CI, dan agen AI menggunakan versi yang sama. Opsi `--help` pada perintah yang terpasang merupakan
referensi opsi untuk versi tersebut.

## Struktur perintah {#command-structure}

```bash
pnpm exec xec [global-options] <command> [command-options] [arguments]
pnpm exec xec --cwd ./project config validate
pnpm exec xec run .xec/scripts/check.ts -- --format json
```

Flag root ditempatkan sebelum perintah. `--config`, `--profile`, dan `--dry-run` merupakan
kontrol khusus perintah, bukan kontrol root universal. `--` memisahkan argumen milik
skrip dari opsi Xec.

### Resolusi perintah {#command-resolution}

Sebuah tugas juga dapat dipanggil berdasarkan namanya (`xec check`) apabila tidak ada perintah terdaftar
yang memiliki nama tersebut. `xec run check` membuat maksud pemanggilan tugas menjadi eksplisit. Perintah bawaan dan dinamis
lebih diprioritaskan daripada pintasan tugas. Untuk menjalankan berkas eksekusi lokal
secara tidak ambigu, gunakan `xec -- <executable> [arguments]`. Sumber saat ini mempertahankan
argv literal dan melewati penemuan proyek untuk bentuk ini; eksekusi jarak jauh
membutuhkan target `on`, `in`, atau tugas yang eksplisit.

## Perintah proyek native {#command-development}

Tempatkan berkas JavaScript atau TypeScript di bawah `.xec/commands/`. Ekspor
`command(program)`, `setup(program)`, atau fungsi registrasi default. Daftarkan
argumen, opsi, subperintah, dan aksi dengan program Commander yang disediakan.
Skema tersebut menyediakan penguraian dan bantuan yang dihasilkan otomatis; jangan menambahkan perintah penerus
dan pengurai kedua di belakangnya.

Kode proyek dapat menggunakan global skrip Xec dan API Core/Ops publik. Jangan mengimpor
kelas dasar CLI privat milik Xec. Lihat [perintah kustom](custom/creating-commands.md)
untuk registrasi dan penemuan.

## Target dan konkurensi {#target-selection}

```bash
pnpm exec xec on "hosts.*" node --version
pnpm exec xec on "hosts.*" node --version --parallel --max-concurrent 4
pnpm exec xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### Eksekusi paralel {#parallel-execution}

`on` bersifat sekuensial secara default; mintalah paralelisme terbatas untuk operasi
independen. Apit pola target dengan tanda kutip agar shell pemanggil tidak memperluasnya.
Nama yang memenuhi syarat seperti `hosts.staging`, `containers.worker`, dan `pods.api` mencegah
ambiguitas. Perintah salin menerima dua titik akhir, bukan sumber, target, dan tujuan
sebagai tiga argumen terpisah.

## Rencana, keluaran, dan kegagalan {#error-handling}

### Pratinjau {#dry-run-mode}

Gunakan `--dry-run` yang didukung suatu perintah sebelum menjalankan efek bila diperlukan. Opsi ini adalah
kontrak pratinjau yang dimiliki perintah tersebut, bukan sandbox untuk kode sembarang.
Sumber saat ini menolak evaluasi perintah saat waktu pemuatan selama dry run yang didukung;
versi terpublikasi 0.12.0 belum memuat seluruh perlindungan tersebut.

### Keluaran dan status keluar {#exit-codes}

Keluaran yang dapat dibaca mesin juga bersifat khusus per perintah. Sebagai contoh,
`xec config --output json validate` mengembalikan satu dokumen validasi. Flag keluaran generik
tidak dapat mengubah stdout sembarang dari sebuah skrip menjadi tanda terima terstruktur.

Respons SSH yang hilang atau batas waktu lokal tidak membuktikan bahwa efek jarak jauh tidak pernah
terjadi. Periksa operasi yang sama dan status targetnya sebelum mencoba ulang.
Untuk kegagalan yang ditangani dan pembatalan, lihat [kode keluar](cli-reference.md#exit-codes).

## Lihat Juga {#see-also}

- [Referensi CLI](./cli-reference.md)
- [Konfigurasi](../configuration/overview.md)
- [Membuat perintah kustom](./custom/creating-commands.md)
- [Skrip portabel](../introduction/portable-scripts.md)
