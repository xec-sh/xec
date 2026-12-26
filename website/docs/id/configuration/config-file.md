---
title: "Struktur Berkas Konfigurasi"
description: "Field konfigurasi, prioritas sumber, dan batasan runtime yang diimplementasikan"
slug: "/id/docs/configuration/config-file"
locale: "id"
canonicalId: "configuration/config-file"
canonicalSha256: "609d5eb3fbf64b4f"
---

# Struktur Berkas Konfigurasi {#configuration-file-structure}

Berkas proyek mendeskripsikan nilai yang dapat digunakan ulang, target eksekusi,
dan tugas. Versi formatnya adalah `version: '1.0'`; ini independen terhadap versi
paket Xec yang terpasang. `name` dan `description` merupakan metadata opsional.

## Lokasi berkas {#file-location}

Dari direktori kerja, penemuan berkas memprioritaskan direktori induk terdekat
yang berisi `.xec/config.yaml` atau `.xec/config.yml`, lalu `package.json` terdekat
dengan `workspaces`, kemudian root `.git` terdekat. Jika tidak ada, penemuan
kembali ke direktori kerja.

Di dalam root yang terpilih, `.xec/config.yaml` dan `.xec/config.yml` didahulukan
dari `xec.yaml` dan `xec.yml` di tingkat root. Jika direktori kerja berbeda,
kandidat `.xec` di dalamnya juga diperiksa sebelum berkas di tingkat root. Berkas
proyek pertama yang ditemukan akan digunakan; kandidat-kandidat ini tidak
semuanya digabungkan.

```bash
pnpm exec xec config validate
pnpm exec xec config --config .xec/preview.yaml validate
```

Opsi `--config` eksplisit menggantikan penemuan proyek untuk perintah yang
mendukung opsi tersebut. Sebaliknya, `XEC_CONFIG` menambahkan berkas berprioritas
lebih tinggi ke konfigurasi yang ditemukan. Keduanya tidak menghapus lapisan
global, environment, atau profil.

## Struktur root {#root-structure}

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example
targets:
  local:
    type: local
tasks:
  runtime:
    command: node --version
profiles:
  staging:
    vars:
      app:
        name: example-staging
```

### Format berkas {#file-format}

Gunakan YAML UTF-8 dan beri tanda kutip pada nilai yang harus tetap berupa string.
Indentasi dua spasi membuat pemetaan mudah dibaca. Hindari kunci pemetaan duplikat:
kunci duplikat tidak dapat merepresentasikan lapisan konfigurasi yang terpisah.

## Variabel {#variables-section}

Variabel adalah data konfigurasi yang dapat digunakan ulang: string, angka,
boolean, array, dan objek bersarang.

### Interpolasi {#variable-interpolation}

| Referensi | Arti |
| --- | --- |
| `${vars.app.name}` atau `${app.name}` | Variabel konfigurasi |
| `${env.HOME}` | Variabel environment proses |
| `${env.DEPLOY_ENV:staging}` | Variabel environment dengan nilai cadangan literal |
| `${params.message}` | Parameter tugas, diselesaikan untuk pemanggilan tersebut |
| `${secrets.api_key}` atau `${secret:api_key}` | Nilai dari penyedia rahasia yang dipilih |
| `${cmd:git rev-parse --short HEAD}` | Stdout yang dipangkas dari perintah shell saat pemuatan |

Pemisah cadangan adalah `:`, bukan `:-` milik Bash. Referensi yang tidak
terselesaikan akan gagal; nilainya tidak diam-diam diganti dengan nilai kosong.
Jangan menamai variabel konfigurasi dengan `env`, `params`, `cmd`, atau `secret`,
karena nama-nama tersebut adalah namespace yang dicadangkan.

### Substitusi perintah {#command-substitution}

Referensi perintah adalah konfigurasi yang dapat dieksekusi. Tinjau dan setujui
berkas tersebut secara tepat sebelum memuatnya dengan
[kepercayaan konfigurasi](../commands/built-in/config.md#configuration-trust).
Perintah yang gagal akan menggagalkan pemuatan. Penyimpanan melalui
`ConfigurationManager` mempertahankan templat asli alih-alih menulis rahasia
atau stdout yang sudah diselesaikan ke disk.

Source saat ini memperlakukan parameter, penimpaan environment, rahasia, dan
stdout perintah sebagai data terminal; ia tidak mengevaluasinya secara rekursif
sebagai templat baru. Perbaikan keamanan ini lebih baru daripada versi terbit
0.12.0. Sebelum melakukan peningkatan versi, jangan masukkan nilai yang tidak
dipercaya ke dalam definisi perintah shell yang diinterpolasi.

## Target {#targets-section}

```yaml
targets:
  defaults:
    timeout: 30000
  local:
    type: local
  hosts:
    staging:
      host: staging.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
      hostKeyChecking: strict
  containers:
    worker:
      container: existing-worker
  pods:
    api:
      namespace: staging
      selector: app=api
```

Ini adalah deklarasi; contoh ini tidak membuat host, kontainer, atau pod. Gunakan
referensi terkualifikasi seperti `hosts.staging` ketika target lain mungkin
memiliki nama pendek yang sama. Untuk konfigurasi SSH field-nya adalah `user`;
Core API terprogram menggunakan `username`. Tinjau kunci host terverifikasi
sebelum terhubung.

Letakkan batas waktu eksekusi di `targets.defaults.timeout` atau pada tugas
tertentu. Tidak ada pengaturan eksekusi `timeout` atau `XEC_TIMEOUT` di tingkat
root. Default khusus adapter berada di bawah `targets.defaults.ssh`, `.docker`,
atau `.kubernetes`; lihat [referensi target](./targets/overview.md) untuk field
yang didukung.

## Tugas {#tasks-section}

```yaml
tasks:
  runtime:
    command: node --version
  message:
    params:
      - name: text
        type: string
        default: Ready
    env:
      MESSAGE: ${params.text}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: message
        args:
          text: Checks completed
```

Sebuah tugas menggunakan satu perintah, satu skrip, atau daftar langkah. Langkah
dapat menjalankan perintah, skrip, atau tugas bernama lainnya. Kemampuan yang
tidak didukung tidak boleh diasumsikan dari kunci YAML sembarangan: penjadwalan,
caching tugas, event hook, dan rollback otomatis tidak diimplementasikan oleh
eksekutor tugas konfigurasi. Source saat ini secara eksplisit menolak deklarasi
yang sebelumnya diterima tersebut.

Default tugas dan langkah, fan-out, pembatalan, dan kebijakan kegagalan
dirinci dalam [panduan tugas](./tasks/simple-tasks.md). Sebuah skrip dapat
mengimplementasikan alur kerja yang lebih kaya melalui Ops. Perintah pemulihan
bukanlah bukti bahwa pemulihan berhasil; verifikasi pascakondisi sebelum
melaporkan keberhasilan.

## Profil {#profiles-section}

```yaml
profiles:
  base:
    vars:
      environment: development
  staging:
    extends: base
    vars:
      environment: staging
    targets:
      local:
        type: local
        env:
          NODE_ENV: ${vars.environment}
```

Profil menimpa `vars` dan `targets`. Pilih salah satu dengan `XEC_PROFILE=staging`,
dengan opsi `profile` pustaka, atau dengan opsi `--profile` yang dideklarasikan
oleh perintah CLI. Ini bukan flag root universal; `xec run` menggunakan `XEC_PROFILE`.
Berkas `.xec/profiles/staging.yaml` yang terpisah berisi isi profil secara langsung,
tanpa pembungkus `profiles:`. Profil yang diwarisi harus ada; pertahankan
hubungannya secara eksplisit.

## Default perintah {#commands-section}

```yaml
commands:
  on:
    parallel: true
    maxConcurrent: 4
  logs:
    tail: 100
  docker:
    service:
      redis:
        port: '16379'
```

Source saat ini memvalidasi bagian ini terhadap pohon opsi Commander yang sama
dengan yang mengurai CLI. Gunakan nama perintah kanonik (`copy`, bukan `cp`),
nama opsi camel-case, dan nama subperintah bersarang yang sebenarnya. Nilai
yang dikonfigurasi menimpa default parser; nilai CLI eksplisit, termasuk `false`,
`0`, dan string kosong, selalu menang. Kunci yang tidak dikenal akan gagal
sebelum operasi pemiliknya dimulai.

Perintah yang menggunakan bagian ini adalah `on`, `in`, `copy`, `forward`,
`watch`, `logs`, dan `docker`. Kontrol pemanggilan seperti `config`, `profile`,
`dryRun`, dan `output` harus dipilih pada baris perintah. Tidak ada penampung
umum `commands.defaults`. Perbaikan prioritas dan validasi ini belum ada di
npm 0.12.0; pada versi tersebut, berikan opsi kritis secara eksplisit dan
verifikasi perilaku efektifnya.

## Skrip {#scripts-section}

Skema yang ada memuat `scripts.env`, `scripts.globals`, dan `scripts.sandbox`,
tetapi pemuat skrip tidak mengimplementasikan kontrol tersebut. `profile.env` juga
mengisi `scripts.env` dan bukan cara yang andal untuk mengonfigurasi proses.
Jangan gunakan salah satu pun dari mereka sebagai batas keamanan.

Tetapkan nilai proses secara eksplisit di dalam skrip atau dalam pemetaan `env`
tugas/target. Impor modul secara eksplisit. Untuk isolasi, gunakan kontainer
sebenarnya atau batas eksekusi lain dan verifikasi pembatasannya.

## Rahasia {#secrets-section}

```yaml
secrets:
  provider: env
```

Penyedia yang diimplementasikan adalah `local`, `env`, dan `git`. Penyedia
environment membaca variabel `SECRET_*` secara default. Penyedia lokal menyimpan
rahasia terenkripsi; konfigurasikan penyimpanannya melalui
[perintah secrets](../commands/built-in/secrets.md). Nama yang dideklarasikan
seperti `vault`, `aws-secrets`, `1password`, dan `dotenv` tidak memiliki
implementasi dan akan ditolak.

Konfigurasi penyedia dipilih sebelum interpolasi variabel umum; jangan berasumsi
bahwa ekspresi `${...}` di dalam pengaturan penyedia sudah diselesaikan. Berikan
konfigurasi konkret yang dibutuhkan oleh API penyedia tersebut.

## Ekstensi yang tidak didukung {#extensions-section}

Versi terbit 0.12.0 menerima array `extensions` tetapi tidak memuat apa pun
darinya. Source saat ini menghapus skema tersebut dan menolak kunci itu sebelum
inisialisasi atau substitusi perintah. Letakkan perintah asli di `.xec/commands/`,
impor paket biasa dari skrip, atau deklarasikan tugas secara langsung. Tidak ada
manifes ekstensi maupun siklus hidup instalasi ekstensi.

## Prioritas konfigurasi {#configuration-precedence}

| Prioritas, rendah ke tinggi | Sumber |
| --- | --- |
| 1 | Baseline bawaan |
| 2 | Konfigurasi global |
| 3 | Berkas proyek atau berkas `--config` eksplisit |
| 4 | Berkas `XEC_CONFIG` tambahan |
| 5 | Penimpaan berbasis path `XEC_*` |
| 6 | Profil aktif |

Sebagai contoh, `XEC_VARS_APP_NAME=web` menulis string `web` pada `vars.app.name`.
Semua garis bawah memisahkan komponen path; mekanisme ini tidak dapat menuliskan
garis bawah literal dalam nama kunci. Parameter tugas merupakan data pemanggilan
terpisah. Source saat ini juga menolak definisi tugas/profil yang dapat dieksekusi
yang diberikan melalui path environment alih-alih berkas konfigurasi yang telah ditinjau.

## Validasi {#schema-validation}

```bash
pnpm exec xec config --output json validate
pnpm exec xec config doctor --dry-run
```

CLI memeriksa konfigurasi dan skema default perintah asli. Ini tidak membuktikan
akses jarak jauh, kebenaran skrip, atau kesehatan deployment. `doctor` adalah
penyuntingan eksplisit: tinjau perubahan yang diusulkannya sebelum menerapkannya.
Tidak ada jaminan migrasi otomatis dari format konfigurasi lama yang dibuat-buat.

## Lihat Juga {#see-also}

- [Ringkasan konfigurasi](./overview.md)
- [CLI Konfigurasi](../commands/built-in/config.md)
- [Variabel](./variables/overview.md)
- [Tugas](./tasks/simple-tasks.md)
- [Target](./targets/overview.md)
