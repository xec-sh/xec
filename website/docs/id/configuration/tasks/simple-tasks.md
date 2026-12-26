---
sidebar_label: "Tugas Sederhana"
title: "Tugas Perintah dan Skrip"
description: "Mengonfigurasi satu perintah atau skrip dengan parameter, target, dan default eksekusi yang eksplisit"
slug: "/id/docs/configuration/tasks/simple-tasks"
locale: "id"
canonicalId: "configuration/tasks/simple-tasks"
canonicalSha256: "158e017b0ada8b91"
---

# Tugas Sederhana {#simple-tasks}

Tugas sederhana menunjuk satu perintah shell atau satu berkas skrip. Mulailah dengan perintah
ketika alat yang ada sudah memiliki perilaku yang Anda butuhkan; gunakan skrip ketika operasi
memerlukan data bertipe, percabangan, atau pemulihan eksplisit.

Perbaikan keamanan dan pewarisan yang dijelaskan di sini ada di **Xec 0.13.0**.
Baca [batasan 0.12.0 yang diterbitkan](./overview.md#version-boundary) sebelum menggunakan
parameter atau dry-run pada rilis yang terpasang.

## Tugas Perintah {#command-tasks}

```yaml
version: "1.0"
tasks:
  version: node --version
  types:
    description: Type-check the current project
    command: pnpm typecheck
```

```bash
pnpm exec xec run types
```

`command` adalah sumber shell tepercaya. Operator seperti pipe dan pengalihan termasuk
dalam sumber tersebut; parameter yang berisi `|`, `;`, atau `$()` tidak memperoleh wewenang yang sama
dalam eksekutor yang diperkeras (hardened executor). Untuk argumen program sembarang, skrip dapat
menggunakan API `shell: false` milik Core.

## Properti Tugas {#task-properties}

| Properti | Kontrak |
| --- | --- |
| `description` | Teks bantuan yang ditampilkan saat inspeksi tugas |
| `command` atau `script` | Tepat satu bentuk yang dapat dieksekusi |
| `target` | Satu referensi target yang dikonfigurasi atau dapat diresolusi |
| `targets` | Referensi target yang berbeda hanya untuk tugas perintah |
| `maxConcurrent` | Bilangan bulat positif yang membatasi fan-out perintah; default 8 |
| `workdir` | Direktori kerja perintah pada target eksekusinya |
| `env` | Lingkungan eksplisit yang diteruskan ke target tersebut |
| `timeout` | Milidetik per perintah atau string `ms`/`s`/`m`/`h`; nol menonaktifkan batas waktu |
| `params` | Definisi dan validasi parameter bernama |
| `private` | Sembunyikan dari daftar normal; tidak membatasi eksekusi |

Batas waktu perintah fallback adalah 60 detik kecuali pemanggil, tugas, target, atau
default eksekutor menyediakannya. String numerik tanpa satuan berarti milidetik dalam
definisi tugas; satuan eksplisit membuat konfigurasi lebih mudah ditinjau.

## Spesifikasi Target {#target-specification}

```yaml
version: "1.0"
targets:
  hosts:
    staging:
      host: staging.example.net
      user: deploy
tasks:
  status:
    target: hosts.staging
    workdir: /srv/project
    timeout: 10s
    command: git status --short
```

Referensi memilih tempat perintah dijalankan. Referensi ini tidak menyalin checkout lokal
ke mesin tersebut, memasang dependensi, atau memberikan akses. SSH menggunakan kebijakan
host-key dan autentikasi yang dideklarasikan.

Untuk beberapa mesin, `targets` adalah daftar referensi eksplisit, bukan string
wildcard:

```yaml
version: "1.0"
tasks:
  versions:
    targets: [hosts.staging, hosts.test]
    maxConcurrent: 2
    command: node --version
```

Kedua host yang dirujuk harus ada dalam konfigurasi proyek. Semua target diresolusi
sebelum eksekusi dimulai. Operasi yang sudah dimulai ditunggu meskipun salah satu gagal;
fan-out parsial dilaporkan sebagai kegagalan. Gunakan tugas terpisah untuk pemulihan per target.

## Variabel Lingkungan {#environment-variables}

```yaml
version: "1.0"
tasks:
  check:
    command: node --version
    env:
      NODE_ENV: test
    workdir: .
    timeout: 30s
```

Urutan prioritasnya adalah target, tugas, langkah, lalu lingkungan pemanggil eksplisit.
`process.env` lokal tersedia untuk resolusi `${env.NAME}`, tetapi tidak otomatis
disalin ke host SSH, kontainer, atau pod. Berikan hanya nilai yang dibutuhkan operasi
jarak jauh. Kredensial tidak boleh muncul dalam argumen perintah atau contoh.

## Parameter {#parameters}

```yaml
version: "1.0"
tasks:
  report:
    params:
      - name: format
        type: enum
        values: [text, json]
        default: text
      - name: limit
        type: number
        min: 1
        max: 100
        default: 20
    command: node tools/report.js --format ${params.format} --limit ${params.limit}
```

`tools/report.js` adalah program laporan milik proyek; Xec tidak menyediakannya.

```bash
pnpm exec xec run report --format json --limit 10
pnpm exec xec run report -p format=json -p limit=10
```

Validasi mendukung `string`, `number`, `boolean`, `array`, dan `enum`, dengan pola string,
batas angka, batas item/jumlah array, parameter wajib, dan nilai default.
Parameter tugas bersifat bernama. Nama CLI bertitik adalah kunci literal, bukan pembentuk objek;
berikan nilai JSON ketika program memerlukan input terstruktur.

## Tugas Skrip {#script-tasks}

Nilai `script` menunjuk ke sebuah berkas. Nilai ini tidak berisi JavaScript sebaris:

```yaml
version: "1.0"
tasks:
  report:
    description: Collect a project report
    script: .xec/scripts/report.ts
```

Berkas berjalan di proses Xec lokal melalui loader skrip. Dalam skrip tugas,
`$target` menyediakan target yang dipilih dan default perintah. `$` biasa tetap menjadi
mesin Core normal. Pemanggilan sistem berkas JavaScript dan permintaan HTTP tetap berjalan secara lokal.

`workdir`, `env`, dan `timeout` mengonfigurasi perintah melalui `$target`; ketiganya bukan
mutasi tingkat proses atau batas waktu untuk CPU, timer, atau panggilan jaringan skrip itu sendiri.
Tempatkan program yang memerlukan batas waktu proses yang ketat di balik tugas perintah.

## Penanganan Kesalahan {#error-handling}

Kode keluar perintah bukan nol menggagalkan tugas dan mempertahankan kode keluarnya. `onError.command`
tingkat tugas dapat menjalankan perintah pembersihan eksplisit; `onError.emit` memancarkan event
eksekutor lokal untuk pelanggan API. Ini bukan broker event eksternal. Bidang yang sama
di bawah `onSuccess` berjalan setelah berhasil di `main` yang diperkeras.

Kegagalan asli tetap terlihat. Jika handler kesalahannya juga gagal, kedua penyebab
dipertahankan. Kesalahan konfigurasi tidak menjalankan handler kesalahan. Jangan gunakan perintah
pembersihan umum sebagai bukti bahwa deployment yang selesai sebagian telah di-rollback.

## Lihat Juga {#see-also}

- [Kontrak tugas dan batasan rilis](./overview.md)
- [Tugas multi-langkah](./multi-step-tasks.md)
- [Interpolasi konfigurasi](../variables/overview.md)
- [Template literal Core](../../core/execution-engine/template-literals.md)
