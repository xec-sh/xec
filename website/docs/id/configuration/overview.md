---
title: "Ringkasan Konfigurasi"
description: "Memilih apa yang termasuk dalam konfigurasi, skrip, dan perintah proyek bawaan"
slug: "/id/docs/configuration/overview"
locale: "id"
canonicalId: "configuration/overview"
canonicalSha256: "2e91938c2dfdb1e8"
---

# Ringkasan Konfigurasi {#configuration-overview}

Gunakan `.xec/config.yaml` untuk menamai target eksekusi, menyusun tugas yang dapat diulang, dan
memilih nilai khusus lingkungan. Simpan logika percabangan aplikasi dalam
skrip TypeScript. Berikan perintah proyek bawaannya sendiri untuk sebuah operasi ketika
operasi tersebut membutuhkan opsi tervalidasi, bantuan yang dihasilkan otomatis, dan antarmuka operator yang jelas.

Konfigurasi mendeskripsikan perintah yang akan dijalankan. Konfigurasi ini tidak secara terus-menerus merekonsiliasi
infrastruktur, menemukan prosedur rollback, atau membuktikan bahwa deployment jarak jauh
telah selesai. Alur kerja deployment harus mendefinisikan operasi tersebut dan memverifikasi
hasilnya. Omnitron memiliki siklus hidup aplikasi yang dikelola oleh Omnitron.

## Mulai dengan satu tugas yang dapat dijalankan {#quick-start-example}

Buat `.xec/config.yaml` dalam proyek dengan [CLI yang dipin](../introduction/installation.md):

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example

tasks:
  runtime:
    description: Inspect the local Node runtime
    command: node --version
  hello:
    params:
      - name: message
        type: string
        default: Hello from Xec
    env:
      MESSAGE: ${params.message}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: hello
```

```bash
pnpm exec xec config validate
pnpm exec xec run check
pnpm exec xec run hello --message 'A message with spaces'
```

Dua tugas pertama merupakan operasi yang independen. `check` menyusun keduanya secara berurutan;
kegagalan akan menghentikan urutan kecuali tugas tersebut secara eksplisit mendeklarasikan kebijakan lain.
Pesan tersebut adalah data proses, bukan fragmen teks program shell.

## Memilih pemilik setiap urusan {#key-concepts}

| Urusan | Konfigurasi atau API |
| --- | --- |
| Tempat perintah dijalankan | `targets` dan `target` milik tugas |
| Perintah berulang atau langkah berurutan | `tasks` |
| Nilai yang dibagikan oleh tugas | `vars` |
| Penimpaan lingkungan bernama | `profiles` |
| Kredensial | Penyedia rahasia yang diimplementasikan dan referensi rahasia |
| Nilai bawaan untuk perintah CLI yang ada | `commands.<canonical-name>` |
| Percabangan, data bertipe, pemulihan kustom | `.xec/scripts/*.ts` dan API Core/Ops |
| Antarmuka operator khusus proyek | `.xec/commands/*.ts` atau `.js` |

Skrip berjalan secara lokal; pemanggilan `$` di dalamnya memilih mesin eksekusi lokal atau jarak jauh.
Memuat skrip tidak setara dengan mengunggah seluruh runtime JavaScript-nya ke
target. Xec dapat memanggil Turbo untuk menggunakan graf dependensi paket dan
cache build yang ada; tugas YAML tidak menggantikan graf paket Turbo.

## Hierarki konfigurasi {#configuration-hierarchy}

Manajer menggabungkan sumber-sumber berikut, dari prioritas terendah hingga tertinggi:

1. Garis dasar bawaan bersama.
2. Global `~/.xec/config.yaml`, atau `$XEC_HOME_DIR/config.yaml`.
3. Berkas proyek yang ditemukan, atau berkas yang dipilih secara eksplisit oleh opsi `--config` yang didukung.
4. Berkas tambahan yang dinamai oleh `XEC_CONFIG`.
5. Penimpaan lingkungan `XEC_*` berbasis jalur.
6. Profil yang dipilih, termasuk nilai yang diwarisinya.

Objek digabungkan secara rekursif; array diganti. Parameter tugas disediakan untuk
satu pemanggilan dan memiliki namespace `${params.name}` sendiri. Parameter tersebut bukanlah
lapisan konfigurasi ketujuh.

Setiap garis bawah dalam penimpaan lingkungan memisahkan segmen jalur:
`XEC_VARS_APP_NAME=service` menetapkan `vars.app.name`, bukan `vars.app_name`. Nilai dari
sumber ini berbentuk string. Profil memiliki prioritas lebih tinggi daripada lapisan lingkungan ini,
sehingga profil dapat mengganti nilainya lagi.

## Mengatur struktur proyek {#file-structure}

:::filetree{title="Otomasi proyek"}
- `.xec/`
  - `config.yaml` — Target, tugas, dan nilai yang dapat digunakan kembali
  - `profiles/`
    - `staging.yaml` — Profil terpisah opsional
  - `scripts/`
    - `check.ts` — Orkestrasi bertipe
  - `commands/`
    - `deploy.ts` — Pendaftaran dan implementasi perintah bawaan
- `package.json` — Dependensi Xec yang dipin dan alias tugas yang familier
- `pnpm-lock.yaml` — Resolusi dependensi yang tepat
:::

Komit konfigurasi dan berkas kunci (lockfile). Simpan kredensial di penyedia rahasia
atau lingkungan proses, bukan di dalam contoh, argumen tugas, atau kontrol sumber.

## Validasi sebelum eksekusi {#configuration-validation}

```bash
pnpm exec xec config validate
pnpm exec xec config tasks validate
pnpm exec xec inspect tasks
```

Validasi mendeteksi kesalahan konfigurasi dan definisi tugas. Validasi ini tidak terhubung
ke setiap host yang dideklarasikan, memverifikasi izin jarak jauh, atau menjalankan setiap skrip.
Pemeriksaan skema yang berhasil adalah bukti persiapan, bukan bukti deployment.

`${cmd:...}` menjalankan kode saat memuat konfigurasi dan oleh karena itu memerlukan kepercayaan
pada berkas persis yang telah ditinjau. Utamakan konfigurasi literal ditambah tugas eksplisit
ketika sebuah pengamatan mungkin lambat, gagal, atau menimbulkan efek.

:::note Cakupan versi
Panduan ini menjelaskan Xec 0.13.0. Nilai bawaan perintah menggunakan skema CLI terdaftar,
`doctor` memvalidasi perubahan yang diusulkan, dan scaffolding menghasilkan tugas
serta profil yang didukung. Lihat [validasi konfigurasi](./advanced/validation.md) untuk
batasan loader yang tersisa dan pemeriksaan strict eksplisit.
:::

## Lihat Juga {#see-also}

- [Referensi berkas konfigurasi](./config-file.md)
- [Target](./targets/overview.md)
- [Tugas](./tasks/simple-tasks.md)
- [Profil](./profiles/overview.md)
- [Perintah proyek bawaan](../commands/custom/creating-commands.md)
