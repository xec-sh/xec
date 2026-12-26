---
title: "config"
description: "Periksa dan edit konfigurasi proyek, target, variabel, dan tugas"
slug: "/id/docs/commands/built-in/config"
locale: "id"
canonicalId: "commands/built-in/config"
canonicalSha256: "213c8db2cf57f69c"
---

# config {#config}

`xec config` mengedit konfigurasi proyek melalui loader, skema, dan definisi target yang sama dengan yang digunakan saat eksekusi. Perubahan tetap mempertahankan komentar dan pengaturan lain yang tidak terkait di dalam berkas proyek.

```bash
xec config [command]
xec conf [command]
xec cfg [command]
```

## Membaca konfigurasi {#read-configuration}

```bash
xec config list
xec config list --path targets
xec config list --output json
xec config get targets.hosts.staging.host
xec config view --defaults
```

`list` membaca konfigurasi yang telah di-resolve. `--path` memilih subpohon bersarang. `--json` juga diterima oleh `list`. `get` memilih satu nilai menggunakan notasi titik. `view --defaults` membedakan nilai default turunan dalam tampilan yang mudah dibaca manusia.

## Mengedit nilai {#edit-values}

```bash
xec config set name example
xec config set vars.REGION eu-west-1
xec config set targets.hosts.staging.port 2222 --json
xec config set vars.FEATURES '["search","reports"]' --json
xec config unset vars.OLD_REGION
```

Nilai tetap berupa string kecuali `--json` mengurai nilai JSON. `set` dan `unset` menerima `--dry-run` untuk menampilkan usulan perubahan tanpa mengubah berkas. Pengeditan hanya mengubah dokumen proyek dan menjaga konfigurasi turunan tetap berada di sumber aslinya.

```bash
xec config set vars.REGION eu-central-1 --dry-run
xec config --dry-run unset vars.OLD_REGION
```

## Pengeditan interaktif {#interactive-editing}

Jalankan `xec config` di terminal untuk menelusuri target, variabel, tugas, nilai default, dan pengaturan kustom. Editor interaktif menggunakan prompt Kit. Pembatalan akan menghentikan pengeditan saat ini sebelum disimpan.

Perintah interaktif memerlukan input sekaligus output terminal. Mode CI, input yang diarahkan ulang (redirected), `--quiet`, dan output mesin memerlukan argumen eksplisit untuk operasi yang mendukungnya.

## Target {#targets}

```bash
xec config targets list
xec config targets add
xec config targets edit hosts.staging
xec config targets delete hosts.staging
xec config targets delete hosts.staging --force
```

`add` meminta input untuk host SSH, kontainer Docker, atau pod Kubernetes beserta pengaturan koneksinya. `edit` membuka definisi yang disebutkan. Pengenal berkualifikasi memilih entri persisnya, seperti `hosts.staging` atau `containers.worker`. Nama polos diterima jika merujuk tepat pada satu definisi.

`delete` meminta konfirmasi. `--force` mengonfirmasi penghapusan definisi yang disebutkan secara eksplisit untuk otomatisasi. `add`, `edit`, dan `delete` mendukung `--dry-run`.

## Variabel {#variables}

```bash
xec config vars list
xec config vars set REGION eu-west-1
xec config vars set EMPTY ''
xec config vars set REGION
xec config vars delete REGION --force
xec config vars import .env.local
xec config vars export .env.export
```

Memberikan nilai pada `vars set` akan menulis nilai tersebut secara langsung, termasuk string kosong. Mengosongkan nilai akan membuka prompt input. Nama variabel menggunakan huruf kapital, angka, dan garis bawah, diawali dengan huruf atau garis bawah.

`import` membaca penetapan variabel dari berkas `.env` yang disebutkan. `export` menulis variabel saat ini ke berkas yang disebutkan. Referensi `$secret:` yang tersimpan akan dikeluarkan sebagai komentar yang mengarahkan pembaca ke `xec secrets get`.

`vars delete` meminta konfirmasi di terminal kecuali `--force` disertakan. `set`, `delete`, dan `import` menerima `--dry-run`.

## Tugas {#tasks}

```bash
xec config tasks list
xec config tasks view build
xec config tasks create
xec config tasks validate
xec config tasks delete build --force
```

`view` menampilkan tugas yang disebutkan. `create` membuka editor definisi interaktif. `validate` memeriksa bentuk tugas yang didukung oleh eksekutor. `delete` mengonfirmasi tugas bernama persis tersebut, dengan `--force` untuk otomatisasi. `create` dan `delete` menerima `--dry-run`.

## Nilai default {#defaults}

```bash
xec config defaults view
xec config defaults ssh
xec config defaults docker
xec config defaults k8s
xec config defaults commands
```

Keempat editor menulis nilai default target atau perintah setelah seluruh alur prompt berhasil diselesaikan. Masing-masing menerima `--dry-run`. Berkas biasa dapat membiarkan nilai default tetap implisit. Gunakan `config set` untuk perubahan eksplisit tanpa pengawasan.

Sumber saat ini menurunkan editor default perintah dari opsi dan subperintah perintah bawaan yang terdaftar. Editor ini tidak lagi menampilkan skema `exec`, `sync`, atau alias `cp` yang tidak ada. Kunci yang tidak dikenal dan kontrol khusus pemanggilan akan ditolak. Perubahan ini lebih baru daripada versi terbitan 0.12.0.

## Validasi dan doctor {#validation-and-doctor}

```bash
xec config validate
xec config doctor --dry-run
xec config doctor
xec config doctor --defaults
```

`validate` memuat konfigurasi dan melaporkan masalah skema, target, serta definisi tugas. Kesalahan validasi menghasilkan status keluar gagal. `validate --output json` mengembalikan satu dokumen berisi `valid`, `errors`, dan `warnings`. `doctor --output json` menyertakan perubahan beserta hasil validasinya dalam satu dokumen.

`doctor` menormalisasi versi konfigurasi dan mengusulkan metadata proyek yang belum ada. Pada sumber saat ini, ia memvalidasi kandidat usulan lengkap sebelum menulis perbaikan apa pun; opsi perintah bawaan yang tidak valid juga akan memblokir penulisan. `--dry-run` memvalidasi dan meninjau kandidat tersebut tanpa menyimpannya. `--defaults` menambahkan baseline bersama (`version: '1.0'` dan target lokal), bukan inventaris kedua dari setiap nilai default CLI atau adaptor.

Perbaikan validasi/default ini lebih baru daripada npm 0.12.0. Pada rilis tersebut, tinjau usulan pengeditan dan jalankan validasi eksplisit setelah mengedit. Metadata bersifat opsional, dan target Kubernetes dapat secara sah memilih pod berdasarkan label tanpa nama pod eksplisit.

## Kepercayaan konfigurasi {#configuration-trust}

Konfigurasi yang memuat substitusi perintah dapat mengeksekusi kode selama proses pemuatan. Persetujuan dikaitkan dengan isi berkas yang telah ditinjau.

```bash
xec config trust
xec config trust --list
xec config trust --revoke
```

`trust` mencari `.xec/config.yaml` atau `.xec/config.yml` terdekat tanpa memuat perintahnya, lalu meminta persetujuan. `--list` menampilkan persetujuan yang sudah ada. `--revoke` mencabut persetujuan untuk konfigurasi proyek yang dipilih.

## Panduan terkait {#related-guides}

- [Berkas konfigurasi](../../configuration/config-file.md)
- [Validasi konfigurasi](../../configuration/advanced/validation.md)
- [Inspect](./inspect.md)
- [Secrets](./secrets.md)
