---
title: "Variabel Lingkungan"
description: "Input konfigurasi, lingkungan proses anak, dan rahasia tanpa otoritas implisit"
slug: "/id/docs/configuration/variables/environment"
locale: "id"
canonicalId: "configuration/variables/environment"
canonicalSha256: "5017ea94d93283dd"
---

# Variabel Lingkungan {#environment-variables}

Gunakan variabel lingkungan untuk nilai yang disediakan oleh workstation, runner CI, atau
pengelola layanan. Simpan definisi operasi, pemilihan target, dan validasi di dalam
konfigurasi proyek yang telah ditinjau. Sebuah nilai bukanlah izin untuk mengeksekusi perintah.

Tiga lingkungan berikut bersifat terpisah: proses yang menjalankan Xec, konfigurasi
yang diselesaikan oleh Xec, dan proses anak atau target jarak jauh. Menetapkan variabel
konfigurasi tidak secara otomatis mengekspornya ke proses anak atau ke host jarak jauh.

:::note Cakupan versi
Perlakuan literal terhadap input runtime, interpolasi tugas yang aman, pratinjau tanpa
perintah, dan `envMode: 'replace'` menggambarkan implementasi versi 0.13.0.
Jangan mengasumsikan jaminan ini pada Xec 0.12.0 yang sudah dirilis. Jauhkan nilai
tidak tepercaya dari konfigurasi yang dapat dieksekusi pada rilis tersebut; tingkatkan
versi sebelum bergantung pada batasan-batasan ini. Contoh yang hanya membaca nilai
lingkungan biasa tidak memerlukan mode penggantian.
:::

## Jenis Variabel Lingkungan {#environment-variable-types}

### Pengaturan Xec {#1-xec-system-variables}

| Variabel | Tujuan |
| --- | --- |
| `XEC_CONFIG` | File konfigurasi tambahan, digabungkan di atas konfigurasi proyek |
| `XEC_PROFILE` | Profil yang dipilih ketika pemanggil belum memilihnya secara eksplisit |
| `XEC_HOME_DIR` | Direktori konfigurasi global; default-nya adalah `~/.xec` |
| `XEC_COMMANDS_PATH` | Direktori perintah proyek tambahan |
| `XEC_DEBUG` | Mengaktifkan keluaran diagnostik; hapus pengaturannya untuk operasi normal |
| `NO_COLOR` | Meminta keluaran terminal tanpa warna |

Jalur perintah menggunakan pemisah daftar jalur sesuai platform pada versi pengembangan: `:` pada POSIX,
`;` pada Windows. Xec 0.12.0 memisahkan pengaturan ini pada `:`, yang tidak cocok untuk jalur
huruf drive Windows. Direktori perintah berisi kode yang dapat dieksekusi; tambahkan hanya
direktori tepercaya. `XEC_NO_INTERACTIVE` digunakan oleh scaffolding; variabel ini **bukan**
jaminan universal bahwa setiap perintah akan menghindari prompt. Gunakan opsi noninteraktif
eksplisit dan perilaku CI yang terdokumentasi pada masing-masing perintah.

### Variabel konfigurasi {#2-configuration-variables}

Gunakan `XEC_VARS_` untuk data konfigurasi. Setiap garis bawah menjadi pemisah jalur,
dan nilainya tetap berupa string:

```bash
XEC_VARS_DATABASE_HOST=db.example.com pnpm exec xec config get vars.database.host
```

Ini menimpa `vars.database.host`, bukan `vars.database_host`. Untuk kunci yang berisi
garis bawah, deklarasikan kunci tersebut di YAML dan rujuk variabel lingkungan biasa
dengan `${env.NAME}`. Jangan gunakan nama `XEC_` sembarangan untuk pengaturan aplikasi.
Loader memetakan nama berawalan ke jalur konfigurasi; jalur yang tidak didukung dapat
gagal validasi. Versi pengembangan menolak upaya mendefinisikan `tasks` atau `profiles`
melalui penimpaan lingkungan.

### Rahasia {#3-secret-variables}

Penyedia rahasia `env` membaca `SECRET_` secara default. Sebagai contoh,
`${secrets.api-key}` membaca `SECRET_API_KEY`: kunci diubah menjadi huruf besar dan tanda titik/hubung
menjadi garis bawah. Berikan nilainya melalui lingkungan proses Xec,
bukan file yang di-commit atau argumen baris perintah. Lihat [manajemen rahasia](#secret-management).

### Variabel aplikasi {#4-user-environment-variables}

Nama seperti `APP_API_URL`, `NODE_ENV`, dan `PATH` milik aplikasi atau
host. Xec membacanya melalui `${env.NAME}` di konfigurasi atau `process.env.NAME`
di skrip lokal. Gunakan awalan aplikasi alih-alih awalan `XEC_` yang dicadangkan.
Pertahankan variabel host seperti `HOME` dan `PATH` kecuali operasi
secara eksplisit memerlukan nilai yang berbeda.

## Menggunakan Variabel Lingkungan {#using-environment-variables}

### Nilai konfigurasi {#in-configuration-files}

```yaml
version: '1.0'
vars:
  apiUrl: ${env.APP_API_URL:http://localhost:3000}
  mode: ${env.NODE_ENV:development}
```

Nilai yang tidak diatur tanpa default adalah sebuah kesalahan. String kosong adalah nilai yang diberikan;
ia tidak mengaktifkan nilai default. Interpolator pengembangan menerima baik
`${env.NAME:default}` maupun `${env.NAME:-default}` dengan semantik **hanya-ketika-tidak-diatur** yang sama;
ini bukan operator `:-` milik shell untuk kosong-atau-tidak-diatur.

Nilai lingkungan, parameter tugas, hasil rahasia, dan keluaran perintah tetap
literal pada versi pengembangan, bahkan ketika teksnya berisi `${cmd:...}`. Templat konfigurasi
yang telah ditinjau dapat merujuk variabel lain; data runtime tidak dapat
secara rekursif menjadi teks templat yang dieksekusi. Ini tidak menjadikan file konfigurasi
sebagai sandbox: ekspresi `${cmd:...}` yang ditulis adalah kode yang dapat dieksekusi dan memerlukan
[kepercayaan konfigurasi](../../commands/built-in/config.md).

### Tugas perintah {#in-tasks}

```yaml
version: '1.0'
tasks:
  show-mode:
    command: node -e 'console.log(process.env.NODE_ENV)'
    env:
      NODE_ENV: ${env.APP_MODE:development}
```

Jalankan `pnpm exec xec run show-mode`. `env` milik tugas menyediakan nilai proses anak;
ini tidak menggantikan lingkungan lokal yang diwarisi. Untuk tugas multi-langkah,
nilai langkah menimpa nilai tugas, dan opsi eksekusi eksplisit menimpa keduanya.
Default target diterapkan sebelum nilai tugas/eksekusi. Target jarak jauh menerima
nilai yang dideklarasikan untuknya; jangan mengasumsikan seluruh lingkungan lokal Anda diteruskan.

Untuk argumen perintah yang diinterpolasi, biarkan Xec menangani escaping. Pada versi pengembangan,
`${params.name}` adalah data, termasuk di dalam kata berkuotasi POSIX/PowerShell biasa.
Referensi setelah karakter escape shell, di dalam komentar, atau program shell bersarang
yang ambigu akan ditolak; array argumen tidak dapat muncul di dalam tanda kutip. Utamakan
interpolasi tanpa tanda kutip dan argv eksplisit bila memungkinkan. Jangan menyusun teks
perintah shell dari string yang tidak tepercaya.

### Skrip {#in-scripts}

`script` milik tugas adalah jalur file, bukan isi JavaScript inline. Skrip ini memeriksa
keberadaan variabel tanpa mencetak kredensial:

```ts
// verify-environment.ts
const required = ['APP_API_URL', 'SECRET_API_KEY'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  throw new Error(`Missing environment variables: ${missing.join(', ')}`);
}
console.log('Required environment variables are present');
```

Jalankan `pnpm exec xec run ./verify-environment.ts`. Skrip berjalan secara lokal di dalam proses
Xec. Default lingkungan tugas/target berlaku untuk mesin perintah `$target` mereka;
hal itu tidak menulis ulang `process.env`, memindahkan skrip ke mesin jarak jauh, atau
mengisolasi impornya. Gunakan tugas perintah untuk proses anak yang dimiliki secara terpisah.

## Prioritas Variabel Lingkungan {#environment-variable-precedence}

Sumber konfigurasi digabungkan dari prioritas terendah ke tertinggi:

1. Default bawaan.
2. Konfigurasi global di `XEC_HOME_DIR` (biasanya `~/.xec`).
3. Konfigurasi proyek.
4. File yang dipilih oleh `XEC_CONFIG`.
5. Penimpaan lingkungan berawalan seperti `XEC_VARS_PORT`.
6. Penimpaan variabel dan target profil yang aktif.

Oleh karena itu, nilai profil dapat menimpa `XEC_VARS_PORT`. Ini adalah prioritas
konfigurasi, terpisah dari penggabungan lingkungan proses anak. Untuk nilai
nonrahasia, periksa hasilnya dengan `pnpm exec xec config get vars.port`; jangan mencurahkan
konfigurasi terselesaikan yang berisi kredensial ke dalam log CI.

## Mengatur Variabel Lingkungan {#setting-environment-variables}

### Pemanggilan atau shell saat ini {#shell-export}

Pada shell POSIX, awali satu pemanggilan:

```bash
APP_MODE=development pnpm exec xec run show-mode
```

Di PowerShell, atur lingkungan proses sebelum memanggil perintah yang sama:

```powershell
$env:APP_MODE = 'development'
pnpm exec xec run show-mode
```

Contoh-contoh ini mengasumsikan tugas `show-mode` di atas. Contoh tersebut tidak membuat pengaturan
host yang persisten atau men-deploy aplikasi.

### File `.env` {#env-files}

Xec tidak secara otomatis memuat file `.env`, dan `dotenv` bukanlah penyedia rahasia
yang diimplementasikan. Gunakan injeksi lingkungan dari CI/pengelola layanan Anda atau
loader file lingkungan eksplisit yang tepercaya sebelum menjalankan Xec. Perintah `source` shell
mengeksekusi file sebagai kode; itu bukan parser dotenv yang aman. Hindari `export $(cat .env |
xargs)`, yang menghilangkan pengutipan dan dapat mengekspos nilai. Simpan file `.env` asli di luar
kontrol versi; `.env.example` sebaiknya hanya berisi nama dan nilai default yang aman.

### Pekerjaan CI {#cicd-systems}

Sediakan rahasia menggunakan lingkungan terlindungi milik sistem CI, yang cakupannya dibatasi
pada langkah yang membutuhkannya. Instal dependensi proyek yang terkunci sebelum `pnpm exec xec run
<task>`. Tinjau revisi alur kerja dan kontribusi tidak tepercaya mana saja yang dapat mengakses
nilai tersebut. Xec tidak mengonfigurasi izin CI, menyediakan rahasia, atau membuat
deployment berulang menjadi aman hanya karena berbentuk sebuah tugas.

### GitHub Actions {#github-actions}

Atur input nonrahasia di peta `env` pada job/step dan suntikkan kredensial dari
penyimpanan rahasia repositori atau lingkungan. Batasi lingkungan deployment dan
izin secara independen dari Xec. Checkout, instalasi dependensi, dan langkah
`run` eksplisit tetap diperlukan; blok `env` saja bukanlah sebuah alur kerja.

### GitLab CI {#gitlab-ci}

Gunakan variabel CI terlindungi yang cakupannya dibatasi untuk lingkungan dan pekerjaan yang dituju.
Penyembunyian log (masking) tidak menghentikan pekerjaan membaca lingkungannya; tinjau kode pekerjaan dan
kepercayaan runner sebelum menyediakan kredensial.

### Jenkins {#jenkins}

Ikat (bind) kredensial di dalam tahap pipeline yang relevan. Panggil perintah proyek Xec
terkunci yang sama di sana; jangan memasukkan nilai kredensial ke dalam string perintah shell atau
menyimpannya ke dalam konfigurasi proyek yang dihasilkan.

## Pemilihan Profil melalui Lingkungan {#profile-selection-via-environment}

### Default sesi {#default-profile}

`XEC_PROFILE` memilih profil yang dideklarasikan untuk perintah yang memuat konfigurasi
proyek. Ini tidak memengaruhi skrip independen hanya karena variabel tersebut diatur.
Gunakan lingkungan eksplisit atau pekerjaan CI yang ditinjau alih-alih menebak profil
produksi dari nama pengguna, nama branch, atau keberadaan `CI`.

### Satu pemanggilan {#override-profile}

```bash
XEC_PROFILE=staging pnpm exec xec run show-mode
```

Ini mengasumsikan profil `staging` sudah ada. Profil eksplisit yang diteruskan oleh pemanggil
API lebih diutamakan daripada `XEC_PROFILE`. Lihat [profil](../profiles/overview.md)
untuk deklarasi dan pewarisan.

### Pemilihan eksplisit dalam otomatisasi {#dynamic-profile-selection}

Pekerjaan CI dapat memilih profil yang telah ditinjau dari input lingkungannya yang dideklarasikan.
Validasi pilihan tersebut sebelum memanggil Xec dan tolak nilai yang tidak dikenal; jangan gunakan
produksi sebagai cadangan untuk branch atau pengguna yang tidak dikenali.

## Manajemen Rahasia {#secret-management}

### Penyedia lingkungan {#environment-based-secrets}

```yaml
version: '1.0'
secrets:
  provider: env
  config:
    prefix: SECRET_
vars:
  apiKey: ${secrets.api-key}
```

Sediakan `SECRET_API_KEY` sebelum memuat konfigurasi ini. Nilai penyedia yang kosong
diperlakukan sebagai tidak ada; jangan gunakan rahasia kosong sebagai penanda. Penyedia
yang diimplementasikan adalah `local`, `env`, dan `git`; Vault, AWS Secrets Manager, 1Password, dan
dotenv tidak diimplementasikan. Pencarian rahasia juga memiliki cadangan lingkungan `SECRET_`;
awalan penyedia kustom bukanlah batas isolasi.

Penulisan penyedia ke `env` hanya mengubah proses saat ini. Perubahan tersebut tidak bertahan
antar-pemanggilan atau memperbarui penyimpanan rahasia CI. Jangan menaruh rahasia di `vars` kecuali
konsumen membutuhkan nilai terselesaikan tersebut, dan jangan pernah mencetak seluruh hasilnya.

## Men-debug Variabel Lingkungan {#debugging-environment-variables}

### Melacak input nonrahasia {#trace-variable-resolution}

Telusuri input bernama melalui lingkungan host-nya, referensi konfigurasi, dan
penetapan `env` proses anak. Periksa keberadaannya di setiap batas alih-alih
mencetak semua nilai lingkungan atau konfigurasi. [Daftar prioritas](#environment-variable-precedence)
menjelaskan profil tertulis mana yang dapat menimpanya.

### Menguji penimpaan {#test-variable-override}

```bash
XEC_VARS_PORT=3000 pnpm exec xec config get vars.port
```

Gunakan nilai yang aman dan profil yang dimaksudkan oleh proyek. Ini memverifikasi resolusi,
bukan apakah aplikasi menerima port tersebut atau apakah proses jarak jauh menerimanya.

## Pola Umum {#common-patterns}

### Pengembangan {#development-environment}

Simpan alamat API lokal dan mode di dalam profil pengembangan atau default nonrahasia.
Minta kredensial secara eksplisit. Hindari `DEBUG=*` secara menyeluruh pada contoh yang mungkin
disalin ke lingkungan bersama.

### Produksi {#production-environment}

Biarkan pengelola layanan atau lingkungan CI terlindungi menyediakan rahasia runtime.
Pilih target deployment dan profil secara eksplisit. Jangan simpan konfigurasi
terselesaikan yang berisi kredensial sebagai artefak rilis yang dapat digunakan ulang.

### Docker {#docker-environment}

Deklarasikan lingkungan kontainer melalui target Docker atau konfigurasi deployment
yang memilikinya. Jangan menanamkan rahasia ke dalam instruksi `ENV` Dockerfile atau layer
image. `process.env` lokal bukanlah lingkungan kontainer.

### Kubernetes {#kubernetes-environment}

Gunakan referensi lingkungan/Secret yang telah ditinjau milik workload dan kontrol akses
Kubernetes. Meneruskan nilai ke perintah `kubectl exec` tidak memperbarui Deployment
atau merotasi pod-nya. Xec tidak menyediakan efek siklus hidup tersebut secara implisit.

## Praktik Terbaik Keamanan {#security-best-practices}

### Jauhkan kredensial dari kode sumber {#1-never-commit-secrets}

Jauhkan kredensial, file lingkungan asli, dan konfigurasi terselesaikan dari Git.
Mengabaikan file setelah men-commit-nya tidak menghapus riwayatnya; rotasi kredensial yang
terekspos melalui pemiliknya. Gunakan [penyedia rahasia](#secret-management) untuk
menyediakan data tanpa menanamkannya ke dalam teks perintah.

### Pilih pemilik rahasia {#2-use-secret-management}

Gunakan penyedia yang memiliki kredensial tersebut, dengan akses yang dibatasi pada operasi.
Variabel lingkungan adalah media angkut untuk suatu nilai, bukan penyimpanan terenkripsi atau
layanan manajemen rahasia persisten.

### Validasi sebelum efek {#3-validate-required-variables}

Periksa nama yang wajib ada, format nilai, dan target yang dipilih sebelum memulai
mutasi. Dependensi tugas atau pemeriksaan skrip eksplisit dapat memiliki validasi ini;
tidak ada kontrak tugas `hooks.before`. Dry-run adalah pratinjau, bukan izin
untuk melewati validasi atau bukti bahwa deployment akan berhasil.

### Batasi keluaran {#4-sanitize-output}

Laporkan nama variabel yang hilang, bukan nilainya. Penyensoran diagnostik adalah
pengaman lapis kedua, bukan jaminan bahwa setiap rahasia khusus aplikasi dikenali.
Stdout/stderr API mentah sengaja tersedia bagi pemanggil; sanitasi apa yang
Anda publikasikan ke log atau laporan.

### Batasi input anak proses {#5-use-minimal-exposure}

Peta `env` biasanya **menggabungkan** dengan variabel lokal yang diwarisi. Itu bukan
daftar izin (allowlist). Core versi pengembangan mendukung `envMode: 'replace'` lokal eksplisit,
yang juga diteruskan oleh operasi Pipeline dan rilis. Mode tersebut hanya meneruskan peta yang
diberikan, termasuk `PATH` eksplisit bila diperlukan; peta yang dihilangkan berarti lingkungan
kosong. Adaptor jarak jauh menolak mode penggantian sebelum eksekusi. Lihat
[lingkungan Pipeline](../../ops/pipeline.md) dan [input rilis](../../ops/release.md).

Mode penggantian membatasi input proses; ia tidak men-sandbox sistem file, jaringan,
atau akses kernel. Tugas YAML `env` tidak mengaktifkannya. Pilih API eksekusi yang tepat
serta identitas proses/kontainer dengan hak istimewa minimal untuk operasi tersebut.

## Pemecahan Masalah {#troubleshooting}

### Nilai tidak ditemukan {#variable-not-found}

Periksa keberadaan tanpa mengekspos nilai:

```bash
pnpm exec xec -e 'console.log("APP_API_URL present:", process.env.APP_API_URL !== undefined)'
```

Jika pemuatan konfigurasi gagal, pastikan variabel telah diekspor ke proses
Xec dan huruf besar-kecilnya cocok. Nilai dalam file shell induk atau layanan jarak jauh
tidak otomatis tersedia secara lokal. Periksa hanya kunci konfigurasi nonrahasia
yang diketahui.

### Prioritas tidak terduga {#variable-not-overriding}

Periksa profil aktif dan urutan sumber konfigurasi di atas. `XEC_VARS_APP_NAME`
berarti `vars.app.name`, bukan `vars.app_name`. Penimpaan lingkungan bertipe string;
validasi/konversi input aplikasi numerik atau boolean pada batas kepemilikannya.
Hapus pengaturan `XEC_DEBUG` setelah diagnosis, dan tinjau log debug sebelum membagikannya.

### Karakter khusus {#special-characters}

Kutip nilai sesuai dengan shell host sebelum Xec dimulai. Sebagai contoh, tanda kutip
tunggal POSIX mempertahankan `$`, backtick, dan spasi secara literal:

```bash
APP_LABEL='release $candidate with spaces' pnpm exec xec -e 'console.log(process.env.APP_LABEL)'
```

Interpolasi Xec dan parsing shell adalah dua tahap yang berbeda. Hindari parsing shell kedua
atas data runtime; gunakan argumen templat atau argv eksplisit melalui Core.

## Catatan Khusus Platform {#platform-specific-notes}

### Linux dan macOS {#linuxmacos}

Ekspor memengaruhi shell saat ini dan turunannya. Pengelola layanan mungkin menggunakan
lingkungan yang berbeda dari shell interaktif. Jangan berasumsi mengedit file startup
shell akan memperbarui layanan yang sudah berjalan.

### Windows {#windows}

PowerShell `$env:NAME` dan CMD `set NAME=value` memengaruhi pohon proses saat ini.
Pengaturan pengguna/mesin yang persisten memengaruhi proses di masa depan, bukan instans Xec
yang sedang berjalan. Gunakan `;` untuk daftar direktori perintah dengan CLI versi pengembangan.

### WSL {#wsl}

Proses Windows dan WSL memiliki konvensi lingkungan dan jalur yang berbeda. Teruskan
hanya nilai bernama yang Anda butuhkan; jangan membagikan seluruh lingkungan yang berisi rahasia
atau mencampurkan jalur perintah Windows dengan jalur Linux.

## Konfigurasi yang Mudah Dipelihara {#best-practices}

### Dokumentasikan nama yang wajib {#1-document-required-variables}

Untuk setiap input, dokumentasikan pemiliknya, format yang diharapkan, apakah wajib, dan
apakah boleh muncul di log. Daftar di README adalah dokumentasi, bukan validasi yang dapat
dieksekusi; tugas atau aplikasi harus melakukan pemeriksaan tersebut.

### Sediakan contoh yang aman {#2-provide-example-configuration}

File `.env.example` dapat mencantumkan default lokal nonrahasia dan placeholder kosong untuk
kredensial wajib. Jelaskan bagaimana runtime yang dipilih memuatnya; Xec tidak
secara implisit memuat file hanya karena memiliki nama tersebut.

### Jaga kejelasan namespace {#4-use-consistent-naming}

Cadangkan `XEC_` untuk pengaturan dan penimpaan Xec. Gunakan awalan aplikasi yang stabil untuk
nilai biasa dan awalan penyedia rahasia yang dikonfigurasi untuk kredensial.

### Kelompokkan konfigurasi secara terstruktur {#5-group-related-variables}

Gunakan objek `vars` bersarang untuk pengaturan terkait dan validasi bersama-sama. Ingatlah
bahwa `XEC_VARS_DATABASE_HOST` merujuk ke jalur bersarang; garis bawah adalah pemisah,
bukan karakter literal dalam sintaks penimpaan tersebut.

## Lihat Juga {#see-also}

- [Variabel](./overview.md): referensi dan interpolasi.
- [Profil](../profiles/overview.md): konfigurasi khusus lingkungan yang telah ditinjau.
- [Perintah konfigurasi](../../commands/built-in/config.md): inspeksi dan kepercayaan.
- [Tugas](../tasks/overview.md): operasi yang dapat dieksekusi dan dependensinya.
