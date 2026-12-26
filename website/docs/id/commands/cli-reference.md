---
title: "Referensi CLI"
description: "Sintaks perintah terpasang, cakupan opsi, lingkungan, dan kontrak kegagalan"
slug: "/id/docs/commands/cli-reference"
locale: "id"
canonicalId: "commands/cli-reference"
canonicalSha256: "a5f00d64443b2d45"
---

# Referensi CLI {#cli-reference}

Gunakan CLI yang di-pin oleh proyek, misalnya `pnpm exec xec`. Contoh di bawah ini mengasumsikan pemasangan tersebut. Nama perintah bawaan dan alias dideklarasikan di `apps/xec/src/utils/command-manifest.ts`; setiap perintah memiliki skema opsinya masing-masing.

## Sinopsis {#synopsis}

```bash
xec [root-options] <command> [command-options] [arguments]
xec [root-options] run <script-file> -- [script-arguments]
xec [root-options] run <task-name> [task-parameters]
xec [root-options] -- <executable> [arguments]
```

Singkatan tugas (`xec check`) hanya tersedia jika tidak ada perintah terdaftar yang memiliki nama tersebut. `deploy`, `build`, dan `test` adalah definisi proyek, bukan alur kerja bawaan. Periksa bantuan atau definisi tugasnya di dalam proyek sebelum menggunakannya.

## Opsi global {#global-options}

| Opsi | Arti |
| --- | --- |
| `-h, --help` | Menampilkan bantuan root atau perintah yang dipilih |
| `-V, --version` | Menampilkan versi CLI yang terpasang |
| `--cwd <path>` | Mengatur direktori kerja sebelum penemuan dan eksekusi |
| `-v, --verbose` | Mengaktifkan diagnostik terperinci |
| `-q, --quiet` | Menekan tampilan nonesensial milik Xec |
| `--no-color` | Menonaktifkan tampilan berwarna |
| `-e, --eval <code>` | Mengevaluasi kode di dalam runtime skrip Xec |
| `--repl` | Membuka runtime skrip interaktif |

### Cakupan opsi {#output-control}

Tempatkan opsi root sebelum kata perintah. Flag pendek dapat memiliki arti berbeda di dalam suatu perintah: `-v` di root berarti verbose; `logs -v` berarti membalik filternya. Mode senyap tidak dapat menekan output sembarang yang dikeluarkan oleh kode proyek.

```bash
xec --version
xec --cwd ./project config validate
xec -e 'console.log(process.version)'
xec -- node --version
```

Untuk eksekusi lokal eksplisit, `xec -- <executable> [arguments]` mempertahankan setiap argumen sebagai data. Spasi, tanda kutip, tanda dolar, dan operator shell tidak ditafsirkan ulang. Minta shell secara eksplisit jika itu operasi yang dimaksudkan, misalnya `xec -- sh -c 'printf "%s\\n" hello | wc -l'` di POSIX. Sumber saat ini melewati penemuan perintah/konfigurasi proyek untuk bentuk ini dan tidak pernah menebak host, kontainer, atau pod. Gunakan `on` atau `in` untuk eksekusi jarak jauh. Perbaikan argv dan penemuan ini lebih baru daripada npm 0.12.0.

## Opsi perintah {#command-options}

Gunakan `xec <command> --help` dan bantuan subperintah untuk skema yang terpasang. `--config`, `--profile`, `--dry-run`, dan `--output` bukanlah flag root. Dukungan dan cakupannya menjadi milik operasi yang dipilih.

```bash
xec config --config .xec/preview.yaml validate
xec config --output json validate
xec on hosts.staging node --version --timeout 30s
xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### Konkurensi {#parallel-execution}

`copy` menerima tepat dua titik akhir dan tidak memiliki opsi `--timeout`. `on` berjalan berurutan kecuali `--parallel` diberikan; batas konkurensinya default pada 10. `copy` menggunakan batas 4 saat penyalinan paralel diminta. Batas ini menjelaskan pekerjaan konkuren, bukan jaminan percepatan linear.

### Skrip {#2-script-file-execution}

```bash
xec run .xec/scripts/report.ts -- --format json
xec run hello --message 'Hello from a task'
xec run hello -p message=Hello
```

### Parameter tugas {#3-task-execution}

Contoh tugas memerlukan tugas `hello` yang dideklarasikan dengan parameter `message`. Argumen skrip yang tidak dikenal akan diteruskan; parameter tugas harus diberi nama dan divalidasi terhadap definisi tugas. Parameter tugas bernama `profile` bukanlah pemilih profil. Pilih konfigurasi tugas dengan `XEC_PROFILE`.

Berkas `.ts`, `.js`, atau `.mjs` juga dapat dipanggil secara langsung. Skrip dieksekusi secara lokal dengan `args`, `argv`, `$`, dan utilitas skrip yang terdokumentasi. Mesin eksekusinya memilih tempat perintah shell dijalankan. Transformasi TypeScript menggunakan loader Xec; bootstrap `tsx` atau `ts-node` terpisah tidak diperlukan.

### Perintah dinamis {#5-dynamic-commands}

Proyek memiliki perintah di `.xec/commands/`. Fungsi registrasi yang diekspor menerima program Commander bawaan. Letakkan validasi dan bantuan di skema tersebut, lalu panggil API Core/Ops publik di dalam aksinya. Perintah dinamis adalah kode program tepercaya dan dapat menimbulkan efek bahkan selama pemuatan modul; `--help` atau flag `--dry-run` kustom bukanlah sandbox umum.

## Prioritas konfigurasi {#configuration-precedence}

Lapisan konfigurasi, dari terendah ke tertinggi, adalah: baseline bawaan, berkas global, berkas proyek, berkas `XEC_CONFIG` tambahan, nilai `XEC_*`, profil aktif. Opsi perintah eksplisit kemudian diterapkan oleh perintah CLI pemiliknya. Parameter tugas merupakan namespace pemanggilan yang terpisah.

### Nilai default CLI dan perintah {#1-command-line-options}

Sumber saat ini me-resolve nilai default perintah dari skema aktual perintah tersebut: nilai CLI eksplisit menang atas konfigurasi, yang menang atas nilai default parser. Ia mempertahankan `false`, `0`, dan string kosong secara eksplisit serta menolak kunci yang tidak dikenal. Perbaikan ini belum ada di npm 0.12.0; teruskan nilai penting secara eksplisit pada rilis tersebut. Lihat [bidang konfigurasi](../configuration/config-file.md#commands-section).

## Variabel lingkungan {#environment-variables}

| Variabel | Arti |
| --- | --- |
| `XEC_HOME_DIR` | Direktori konfigurasi global sebagai pengganti `~/.xec` |
| `XEC_CONFIG` | Berkas konfigurasi tambahan, di atas berkas proyek |
| `XEC_PROFILE` | Profil konfigurasi aktif |
| `XEC_COMMANDS_PATH` | Direktori perintah dinamis tambahan |
| `XEC_DEBUG` | Diagnostik tambahan pada subsistem terkait |
| `XEC_NO_INTERACTIVE` | Menonaktifkan prompt scaffold; eksekusi nonterminal juga tidak dapat menampilkan prompt |
| `NO_COLOR`, `FORCE_COLOR=0` | Kontrol warna standar |

Penimpaan path menggunakan huruf kecil dan mengganti setiap garis bawah dengan titik: `XEC_VARS_APP_NAME=web` berarti `vars.app.name = 'web'`. Nilai tetap berupa string. Tidak ada kontrol eksekusi universal bernama `XEC_TIMEOUT`, `XEC_PARALLEL`, `XEC_SHELL`, atau `XEC_VERBOSE`. Gunakan opsi perintah yang sebenarnya atau pengaturan target/tugas.

```bash
XEC_PROFILE=staging xec run check
XEC_VARS_APP_NAME=example xec config get vars.app.name
XEC_CONFIG=.xec/override.yaml xec config validate
```

Penetapan ini menggunakan sintaks shell POSIX. Di Windows, atur variabel lingkungan proses menggunakan sintaks shell pemanggilnya; Xec tidak menulis ulang shell host.

## Pratinjau dan output mesin {#preview-and-machine-output}

Dry run yang didukung harus mengidentifikasi apa yang diketahui tanpa mengeksekusi efeknya. Sumber saat ini menolak substitusi perintah konfigurasi selama dry run; pratinjau script/eval tidak mengevaluasi program sehingga tidak dapat merinci efeknya. `new` secara eksplisit menolak pratinjau yang tidak didukung alih-alih menulis berkas di balik flag `--dry-run`. Perlindungan ini lebih baru daripada npm 0.12.0.

Gunakan output terstruktur hanya apabila perintah mendefinisikan hasil terstruktur. `xec config --output json validate` mengembalikan `valid`, `errors`, dan `warnings`. Jangan mengurai teks berwarna sebagai bukti deployment atau berasumsi flag output generik menserialisasikan semua yang dicetak skrip proyek.

### Rilis workspace {#workspace-release}

Setelah [mendaftarkan perintah](../ops/release.md#use-the-library-in-another-workspace), jalankan `pnpm exec xec release --help`. Pilih satu operasi per pemanggilan.

| Operasi | Efek dengan konfirmasi |
| --- | --- |
| `--list-packages` | Mencetak inventaris publik sesuai urutan dependensi. Tidak memerlukan versi atau konfirmasi. |
| `--prepare` | Meng-commit versi, membangun, memverifikasi arsip, dan membuat tag lokal. Tambahkan `--offline` untuk dependensi yang di-cache. |
| `--push` | Melakukan push cabang yang dikonfigurasi dan tag persisnya secara atomik. |
| `--ship` atau `--resume` | Mensyaratkan CI push yang dikonfigurasi, merekonsiliasi unggahan registri, dan memverifikasi GitHub. Tambahkan `--managed-registry` hanya untuk publikasi Omnitron. |
| `--github-only` | Memverifikasi seluruh unggahan yang ada dan memulihkan GitHub. Hanya operasi ini yang menerima `--workspace <path>`. |

Berikan versi persis tanpa awalan `v`. Gunakan `--dry-run` untuk rencana lokal dan `--yes` untuk menjalankan operasi yang dipilih. Rencana tersebut tidak melakukan kueri ke layanan jarak jauh. Pertahankan [baseline catatan rilis](../ops/release.md#changelog-and-release-notes) yang sama di sepanjang upaya pengiriman dan pemulihan.

## Kode keluar {#exit-codes}

Handler kesalahan bersama memetakan kesalahan yang dikenali sebagai berikut. Kesalahan parser bawaan, kesalahan biasa yang dilemparkan, dan kode keluar proyek eksplisit dapat memiliki asal lain; kode `1` saja tidak mengklasifikasikan hasil jarak jauh suatu operasi.

| Kode | Arti |
| --- | --- |
| 0 | Perintah selesai dengan sukses |
| 1 | Kegagalan umum atau tidak terklasifikasi |
| 2 | `ValidationError` |
| 3 | `ConfigurationError` |
| 4 | `ModuleError` |
| 5 | `TaskError` |
| 6 | `RecipeError` |
| 7 | `NetworkError` |
| 8 | `FileSystemError` |
| 9 | `TimeoutError` |
| 10 | `ENOENT` |
| 11 | `EACCES` |
| 12 / 13 | `ENOTDIR` / `EISDIR` |
| 130 / 143 | Pembatalan `SIGINT` / `SIGTERM` |

Perintah anak yang selesai tetap mempertahankan kode keluar bukan nol miliknya, termasuk dalam mode senyap. Untuk perintah langsung yang berhasil, stdout dan stderr mempertahankan aliran serta spasi putihnya; mode senyap menekan kedua aliran yang tertangkap. Perintah yang gagal menggunakan stderr untuk diagnostik. Sumber saat ini menyertakan pratinjau teredaksi dari setiap aliran yang tertangkap, dibatasi hingga 16 KiB, dan secara eksplisit menandai pemotongan. Kesalahan JSON/YAML mempertahankan `exitCode`, `signal`, `stdout`, `stderr`, dan `outputTruncated` bila tersedia; mode debug tidak menambahkan teks di sekitar dokumen tersebut. Penyebab perintah bersarang menggunakan pratinjau yang sama. Ini memperbaiki output/status yang hilang pada npm 0.12.0. Batas tersebut berlaku untuk tampilan diagnostik, bukan kontrak penangkapan hasil Core.

### Pembatalan {#cancellation}

Sumber saat ini membatalkan cakupan eksekusi pemilik pada sinyal terminasi pertama dan menunggu pembersihannya selesai. Tenggat waktu milik operasi itu sendiri tetap berlaku. Sinyal kedua memaksa keluar dan melaporkan pembersihan yang tidak lengkap. Jalur pembatalan terkoordinasi ini lebih baru daripada versi terbitan 0.12.0.

Lebih baik mengembalikan nilai atau melempar kesalahan dari skrip daripada memanggil `process.exit()`, yang melewati pembersihan yang ditunggu. Pembatalan lokal atau hilangnya transport tidak membuktikan bahwa mutasi jarak jauh telah di-rollback. Rekonsiliasi status target sebelum mencobanya kembali.

## Pemecahan masalah {#debugging-and-troubleshooting}

```bash
xec --version
xec <command> --help
xec config validate
xec inspect tasks
XEC_DEBUG=true xec <command> --help
```

Ganti `<command>` dengan perintah yang sedang Anda diagnosis. Bandingkan versi terpasang dan bantuannya dengan lockfile proyek. Jangan menghapus cache bersama atau memulai ulang layanan hanya untuk mendiagnosis penguraian perintah.

### Mengukur performa {#performance-profiling}

Untuk laporan latensi, catat perintah, versi terpasang, runtime, platform, status cache dingin/hangat, dan pengukuran waktu berulang. Tidak ada jaminan milidetik atau memori universal untuk handshake SSH, kompilasi modul, atau penemuan proyek.

## Lihat Juga {#see-also}

- [Memilih antarmuka perintah](./overview.md)
- [Berkas konfigurasi](../configuration/config-file.md)
- [Run](./built-in/run.md)
- [Perintah kustom](./custom/creating-commands.md)
- [Skrip portabel](../introduction/portable-scripts.md)
