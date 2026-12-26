---
title: "inspect"
description: "Memeriksa tugas, target, variabel, skrip, perintah, dan runtime lokal"
slug: "/id/docs/commands/built-in/inspect"
locale: "id"
canonicalId: "commands/built-in/inspect"
canonicalSha256: "a87b764d2b2a0d3b"
---

# inspect {#inspect}

`xec inspect` membaca definisi proyek melalui pengelola konfigurasi dan tugas normal. Perintah ini menampilkan sumber daya yang dipilih, nilai yang diselesaikan, dan rencana eksekusi.

```bash
xec inspect [type] [name] [options]
xec i [type] [name] [options]
```

## Jenis sumber daya {#resource-types}

| Jenis | Konten | Nama opsional |
| --- | --- | --- |
| `tasks` | Definisi dan metadata tugas | Nama tugas |
| `targets` | Host, kontainer, pod, dan target lokal yang dikonfigurasi | Nama target berkualifikasi atau polos |
| `vars` | Variabel konfigurasi | Nama variabel |
| `scripts` | Berkas di bawah `.xec/scripts` | Nama skrip |
| `commands` | Perintah bawaan dan kustom yang ditemukan | Nama perintah |
| `system` | Observasi runtime dan lingkungan lokal | Kategori sistem |
| `cache` | Statistik cache modul | `stats` atau `clear` |
| `all` | Sumber daya proyek dan observasi sistem | Filter nama sumber daya |

Menjalankan `xec inspect` tanpa argumen akan membuka menu Kit. Menu ini memerlukan terminal interaktif. Pembatalan akan menutup pemeriksaan saat ini. Untuk pipe dan CI, pilih jenis sumber daya secara eksplisit.

## Tugas dan rencana eksekusi {#tasks-and-execution-plans}

```bash
xec inspect tasks
xec inspect tasks deploy --explain
xec inspect tasks deploy --explain --output json
xec inspect tasks deploy --resolve
```

`--explain` meminta pengelola tugas untuk menyertakan rencana eksekusi dari tugas yang disebutkan ke dalam metadata hasil. `--resolve` menyertakan nilai yang diinterpolasi atau kesalahan penyelesaian bersama definisi aslinya.

## Target {#targets}

```bash
xec inspect targets
xec inspect targets hosts.staging
xec inspect targets hosts.staging --validate
```

Pengidentifikasi berkualifikasi memilih cakupan yang dikonfigurasi. Nama polos dapat menampilkan entri dari beberapa grup target. Untuk target yang disebutkan, `--validate` menyelesaikan definisinya dan melaporkan setiap kesalahan penyelesaian. Gunakan perintah eksekusi atau kesehatan untuk mengukur konektivitas jarak jauh.

## Variabel {#variables}

```bash
xec inspect vars
xec inspect vars REGION
xec inspect vars --resolve --output json
```

Hasil variabel menyertakan nilai yang tersimpan, tipenya, dan apakah variabel tersebut mengandung interpolasi. `--resolve` menambahkan nilai yang diselesaikan atau kesalahannya ke metadata.

## Skrip dan perintah {#scripts-and-commands}

```bash
xec inspect scripts
xec inspect commands
xec inspect commands deploy
```

Pemeriksaan skrip melaporkan jalur dan metadata dari `.xec/scripts`. Pemeriksaan perintah menggunakan penemuan perintah CLI dan melaporkan definisi bawaan maupun kustom, termasuk kesalahan penemuan.

## Sistem lokal {#local-system}

```bash
xec inspect system
xec inspect system runtime --output json
xec inspect system hardware --explain
xec inspect system tools
```

Kategori sistem meliputi `runtime`, `os`, `hardware`, `environment`, `network`, `tools`, dan `project`. Versi alat diambil dari perintah versi lokal yang sebenarnya. Alat yang tidak tersedia dilaporkan sebagai tidak ada. Jalur pemeriksaan yang sama berjalan di bawah pengaturan lingkungan development, test, dan production.

`--explain` menampilkan informasi sistem secara terperinci dalam mode teks. Keluaran mesin mempertahankan hasil terstruktur.

## Cache modul {#module-cache}

```bash
xec inspect cache
xec inspect cache stats --output json
xec inspect cache clear
```

`stats` melaporkan entri memori, entri sistem berkas, ukuran, dan direktori cache. `clear` secara eksplisit menghapus modul yang di-cache melalui pemuat modul.

## Penyaringan dan keluaran {#filtering-and-output}

```bash
xec inspect targets --filter 'staging|worker'
xec inspect tasks --format tree
xec inspect tasks --output json
xec inspect vars --output yaml
xec inspect targets --output csv
```

`--filter` menerapkan ekspresi reguler JavaScript yang tidak peka huruf besar-kecil ke setiap nama sumber daya dan datanya. `--format` memilih `table`, `tree`, `json`, atau `yaml`. Flag `--output` bersama memilih `text`, `json`, `yaml`, atau `csv` untuk otomatisasi. Keluaran JSON dan YAML berisi catatan sumber daya lengkap, termasuk metadata.

| Opsi | Efek |
| --- | --- |
| `-c, --config <path>` | Memuat berkas konfigurasi yang ditentukan |
| `-p, --profile <name>` | Memilih profil konfigurasi |
| `-f, --filter <pattern>` | Menyaring nama dan data |
| `-r, --resolve` | Menyertakan hasil interpolasi |
| `-e, --explain` | Menyertakan rencana tugas bernama atau tampilan sistem terperinci |
| `--validate` | Memvalidasi definisi target bernama |
| `-v, --verbose` | Menyertakan diagnostik teks tambahan |

## Panduan terkait {#related-guides}

- [Config](./config.md)
- [Konfigurasi tugas](../../configuration/tasks/overview.md)
- [Perintah kustom](../custom/creating-commands.md)
