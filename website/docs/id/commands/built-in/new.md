---
title: "new"
description: "Membuat proyek awal, skrip, perintah, tugas, dan profil yang dapat dijalankan"
slug: "/id/docs/commands/built-in/new"
locale: "id"
canonicalId: "commands/built-in/new"
canonicalSha256: "ef1ee28157377344"
---

# new {#new}

`new` melakukan scaffolding titik awal kecil yang Anda miliki dan tinjau
sendiri. Perintah ini tidak men-deploy aplikasi atau mendaftarkan runtime
ekstensi.

:::note Scaffolding Xec 0.13.0
Contoh-contoh di bawah menggunakan Xec 0.13.10. Versi 0.12.0 memiliki templat
proyek, tugas, dan profil yang lebih lama, generator ekstensi yang tidak
berfungsi, serta opsi yang tidak menjalankan perilaku yang dijanjikan. Kode
sumber saat ini memperbaiki templat awal tersebut, menolak pratinjau yang tidak
didukung, dan menghapus `--from` serta opsi `new --profile` yang tidak efektif.
Gunakan konfigurasi eksplisit yang telah ditinjau pada versi 0.12.0.
:::

## Sinopsis {#synopsis}

```bash
pnpm exec xec new [type] [name] [options]
pnpm exec xec n [type] [name] [options]
pnpm exec xec init [type] [name] [options]
```

## Argumen {#arguments}

Tipe yang didukung adalah `project`, `script`, `command`, `task`, dan `profile`.
Pada terminal interaktif, pilihan yang dikosongkan akan ditanyakan melalui
prompt. Di dalam pipe atau CI, berikan tipe dan nama secara eksplisit;
`new project` dapat menginisialisasi direktori saat ini.

## Opsi {#options}

| Opsi | Cakupan |
| --- | --- |
| `-d, --desc <text>` | Deskripsi artefak |
| `-f, --force` | Mengganti artefak yang sudah ada secara eksplisit berdasarkan namanya |
| `-m, --minimal` | Proyek tanpa contoh skrip dan dokumentasi |
| `--skip-git` | Tidak menginisialisasi Git untuk proyek |
| `--advanced` | Skrip/perintah lanjutan atau tugas multi-langkah/profil target lokal |
| `--js` | Menghasilkan JavaScript alih-alih TypeScript untuk skrip/perintah |
| `-c, --config <path>` | Berkas eksplisit yang disunting oleh `new task` atau `new profile` |

Tidak ada operasi pengunduhan templat atau aktivasi profil. Kode sumber saat
ini menolak `--dry-run` dan `--output` non-teks sebelum menulis apa pun:
perintah ini tidak dapat menghasilkan pratinjau scaffold umum yang akurat atau
tanda terima terstruktur. Hasilkan di direktori terisolasi untuk memeriksa
templat awal sebelum mengadopsinya.

## Inisialisasi proyek {#project-creation}

Sebelum `pnpm add`, konfigurasikan [registri pnpm 12](../../introduction/installation.md#project-installation)
di proyek yang dihasilkan.

```bash
pnpm exec xec new project automation --skip-git --desc 'Project operations'
cd automation
pnpm add -D -E @xec-sh/cli@0.13.10
pnpm exec xec run check
```

Di dalam proyek Node yang sudah ada, perintah ini menggunakan direktori proyek
saat ini beserta metadatanya. Tinjau direktori yang terdeteksi; memberikan nama
tidak memaksa pembuatan proyek bersarang ketika `package.json` sudah ada.
`--force` mengizinkan penggantian konfigurasi Xec pada proyek tersebut.

Scaffold standar menyertakan tugas `hello` yang dapat dijalankan dan rangkaian
`check` yang memeriksa Node serta memanggil `hello`. Mode minimal hanya
menyimpan konfigurasi kecil. Perintah ini tidak memasang dependensi untuk Anda.

:::filetree{title="Proyek standar"}
- `.xec/`
  - `config.yaml` — Definisi tugas yang dapat dijalankan
  - `.gitignore` — Pengecualian artefak lokal yang dihasilkan
  - `scripts/`
    - `example.ts` — Contoh skrip lokal
  - `commands/` — Perintah proyek native
- `package.json` — Metadata proyek baru dan tipe perintah
- `README.md` — Cara penggunaan; konten README yang ada tetap dipertahankan
:::

### Inisialisasi Git {#git-integration}

Di terminal interaktif, inisialisasi Git ditawarkan kecuali `--skip-git`
diberikan. Scaffolding noninteraktif tidak menginisialisasi Git. Kode sumber
saat ini hanya menjalankan `git init` setelah konfirmasi; perintah ini tidak
melakukan stage pada working tree atau membuat commit. Tinjau konten yang
dihasilkan dan commit sendiri.

## Skrip {#script-creation}

```bash
pnpm exec xec new script inspect-runtime --desc 'Inspect the local runtime'
pnpm exec xec run .xec/scripts/inspect-runtime.ts
pnpm exec xec new script inspect-target --advanced --js
pnpm exec xec run .xec/scripts/inspect-target.js -- --dry-run
```

### Berkas skrip {#file-permissions}

Skrip ditulis di bawah `.xec/scripts/` dan ditandai sebagai dapat dieksekusi.
Templat awal dasar melakukan observasi lokal. Templat awal lanjutan mengurai
argumennya sendiri: `--env`, `--dry-run`, dan `--verbose`. Pengembangan memilih
lokal; staging/produksi memerlukan target SSH terkonfigurasi yang sesuai dan
tidak pernah beralih diam-diam ke eksekusi lokal. Percobaan ulang (retry) hanya
mencakup pemeriksaan runtime yang idempoten.

Di kode sumber saat ini, pratinjaunya melarang evaluasi perintah konfigurasi dan
tidak mengeksekusi pemeriksaan runtime. Skrip tersebut tetap merupakan program
biasa yang harus Anda tinjau sebelum menambahkan efek atau perilaku percobaan
ulang tambahan.

## Perintah native {#command-creation}

```bash
pnpm exec xec new command inspect-app
pnpm exec xec inspect-app --help
pnpm exec xec new command inventory --advanced --js
pnpm exec xec inventory list
```

Perintah ditulis di bawah `.xec/commands/` dan didaftarkan melalui Commander.
Contoh lanjutan mendemonstrasikan subperintah dan konfirmasi eksplisit. Contoh
aksi create/delete di dalamnya hanyalah demonstrasi; aksi tersebut tidak
menyimpan inventaris secara persisten. Gantilah dengan operasi pemilik yang
sebenarnya sebelum menyajikan perintah tersebut sebagai API aplikasi.

Tidak diperlukan manifes ekstensi, kelas dasar CLI privat, atau parser penerus
kedua. Lihat [pengembangan perintah native](../custom/creating-commands.md).

## Tugas dan profil {#task-creation}

```bash
pnpm exec xec new task inspect --advanced --desc 'Check runtime and print a message'
pnpm exec xec run inspect --message 'Reviewed input'
pnpm exec xec new profile staging --advanced
XEC_PROFILE=staging pnpm exec xec run inspect
```

Tugas dan profil ditambahkan ke berkas proyek, atau berkas `--config` yang
dipilih secara eksplisit. Entri bernama yang sudah ada memerlukan `--force`
untuk diganti. Konfigurasi yang dihasilkan divalidasi sebelum disimpan, dan
deskripsi tetap menjadi data YAML literal meskipun mengandung tanda baca atau
baris baru.

Tugas lanjutan memiliki parameter string yang dideklarasikan, pemetaan
lingkungan tugas, dan dua langkah perintah lokal. Tugas ini tidak menciptakan
penjadwalan, hook event, deployment otomatis, atau rollback.

### Profil {#profile-creation}

Profil lanjutan menambahkan `NODE_ENV` target lokal; profil ini tidak merujuk
ke profil dasar atau server jarak jauh yang tidak ada. Contoh terakhir
menggunakan sintaks penetapan lingkungan POSIX.

## Ekstensi yang tidak didukung {#extension-creation}

`new extension` kini gagal sebelum membuat berkas apa pun, karena Xec tidak
memiliki pemuat ekstensi. Kunci konfigurasi `extensions` yang lama juga ditolak
sebelum inisialisasi provider atau substitusi perintah. Gunakan perintah native,
tugas eksplisit, atau paket impor biasa sebagai gantinya.

## Validasi dan kegagalan {#validation}

Nama tidak boleh mengandung pemisah jalur. Nama proyek menggunakan huruf, angka,
tanda hubung, dan garis bawah; nama skrip selain itu juga mengizinkan titik;
nama perintah/tugas/profil selain itu mengizinkan titik dua. Direktori saat ini
adalah kasus inisialisasi proyek eksplisit, bukan celah jalur sembarang.

### Kegagalan {#error-handling}

Tidak ada prompt yang diasumsikan diterima pada proses noninteraktif. Input yang
tidak valid, fitur yang tidak didukung, dan penolakan penimpaan menghasilkan
status gagal. Lihat [kontrak kode keluar bersama](../cli-reference.md#exit-codes);
kode numerik khusus artefak tidak dijanjikan.

## Lihat Juga {#see-also}

- [Run](./run.md)
- [Menyunting konfigurasi](./config.md)
- [Pengembangan perintah native](../custom/creating-commands.md)
- [Instalasi](../../introduction/installation.md)
