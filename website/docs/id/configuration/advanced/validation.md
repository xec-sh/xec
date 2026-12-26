---
title: "Validasi Konfigurasi"
description: "Memeriksa konfigurasi, memahami hasilnya, dan menambahkan pemeriksaan awal eksplisit tanpa menjalankan deployment."
slug: "/id/docs/configuration/advanced/validation"
locale: "id"
canonicalId: "configuration/advanced/validation"
canonicalSha256: "2ffc2465c3fd1ac8"
---

# Validasi Konfigurasi {#configuration-validation}

Periksa konfigurasi sebelum menjalankan operasi. Pisahkan tiga pertanyaan:
apakah dokumen dapat dimuat, apakah konfigurasinya didukung, dan apakah
target yang dituju dapat melakukan operasi? Pemeriksaan konfigurasi yang
berhasil hanya menjawab pemeriksaan yang benar-benar dijalankan; ini bukan bukti deployment.

:::warning Batasan Xec 0.13.0
CLI dapat melaporkan konfigurasi bawaan yang valid setelah berkas YAML yang rusak
dilewati oleh loader non-strict. Jangan gunakan `xec config validate` saja sebagai
pemeriksaan penerimaan fail-closed untuk berkas yang tidak tepercaya atau baru diedit.
Pemeriksaan pustaka strict eksplisit di bawah ini menolak kegagalan pemuatan. Batasan ini masih ada di
0.13.0. Rilis berikutnya menolak berkas konfigurasi yang rusak atau tidak dapat dibaca di
setiap mode loader dan menolak berkas yang dipilih secara eksplisit jika tidak ada. Jalur penemuan opsional
mungkin masih boleh tidak ada. Hingga rilis tersebut terpasang, gunakan
pemeriksaan strict di bawah ini.
:::

## Apa yang diperiksa {#validation-levels}

| Lapisan | Memeriksa | Tidak membuktikan |
| --- | --- | --- |
| Pemuatan | Penguraian YAML, pemilihan sumber, resolusi profil, dan interpolasi nilai | Bahwa setiap berkas yang diharapkan telah dimuat oleh pemanggil non-strict |
| Konfigurasi | Sintaks versi, bidang target, definisi tugas, pewarisan profil, penyedia rahasia yang didukung, dan nilai bawaan perintah CLI | Konektivitas jarak jauh atau kesiapan aplikasi |
| Pemeriksaan awal operasi | Pemeriksaan yang diimplementasikan secara eksplisit oleh tugas atau aplikasi Anda | Rollback otomatis, eksekusi tepat sekali, atau otorisasi untuk memutasikan target |

Validasi dapat memuat konfigurasi. `${cmd:...}` yang ditulis adalah kode yang dapat dieksekusi,
dan penyedia rahasia dapat membaca status eksternal. Gunakan `evaluateCommands: false` untuk
pemeriksaan pustaka yang harus menolak evaluasi tersebut. Penolakan berarti bahwa
nilai tidak dapat ditetapkan di bawah kebijakan tersebut.

### Validasi skema {#1-schema-validation}
Validator memeriksa bidang konfigurasi yang didukung. Validator ini tidak menjanjikan
pemeriksaan JSON Schema lengkap untuk setiap nilai arbitrer di bawah `vars`.

### Validasi semantik {#2-semantic-validation}
Penguraian tugas, pewarisan profil, dan skema nilai bawaan perintah memberikan pemeriksaan yang berbeda.
Nilai runtime yang hilang atau resolusi target dapat gagal nanti saat eksekusi.

### Validasi runtime {#3-runtime-validation}
Jalankan probe eksplisit dan terbatas terhadap target yang dituju. Validasi
konfigurasi itu sendiri tidak menjalankan pengujian kesiapan jarak jauh.

## Bentuk konfigurasi {#configuration-schema}

### Struktur {#schema-structure}
Konfigurasi memiliki `version` serta opsional `vars`, `targets`, `tasks`,
`profiles`, `scripts`, `commands`, dan `secrets`. Lihat
[referensi konfigurasi](../config-file.md) untuk setiap kontrak yang didukung.

### Tipe {#type-validation}
Pertahankan angka dan boolean tetap bertipe sesuai di YAML. Penimpaan lingkungan berbentuk string;
validasikan konversi khusus aplikasi alih-alih mengasumsikan pemaksaan tipe (coercion).

## Memeriksa konfigurasi {#validation-commands}

### Validasi dasar {#basic-validation}

Jalankan perintah ini dalam proyek dengan konfigurasi yang sudah ditinjau:

```bash
pnpm exec xec config validate
pnpm exec xec config --output json validate
pnpm exec xec config --config .xec/config.yaml --profile staging validate
pnpm exec xec config tasks validate
```

`--config` memilih berkas dan `--profile` memilih lingkungan. `tasks
validate` memeriksa definisi tugas; perintah ini tidak menjalankannya. `config validate` tidak memiliki
opsi `--runtime`, `--strict`, `--targets`, `--errors-only`, atau `--report`. Gunakan
`xec config --help` dan bantuan subperintah untuk skema perintah yang terpasang.

### Validasi terperinci {#detailed-validation}
Hasil JSON memisahkan kesalahan dan peringatan. Ini menggunakan jalur validasi yang sama
dengan keluaran yang dapat dibaca manusia, dengan batasan yang sama.

Periksa nilai yang terpecahkan secara terpisah:

```bash
pnpm exec xec config list --path targets
pnpm exec xec config get vars.region
pnpm exec xec config --profile staging view
pnpm exec xec inspect tasks check --explain
```

Konfigurasi yang terpecahkan dapat berisi nilai sensitif. Hindari mengumpulkan seluruh
konfigurasi di log CI bersama; pilih hanya bidang yang diperlukan untuk diagnosis.

### Validasi selektif {#selective-validation}
`config tasks validate` memeriksa definisi tugas. Untuk bagian lain, pilih bagian tersebut
dengan `config list --path` dan tambahkan pemeriksaan bertipe dari aplikasi pemiliknya; tidak ada
sakelar validasi `--targets` atau `--variables` generik.

## Menolak kegagalan pemuatan secara eksplisit {#custom-validation}

### Skrip validasi {#validation-scripts}

Pasang `@xec-sh/ops` sebagai dependensi proyek yang dipin. Simpan ini sebagai
`.xec/check-config.ts` dan jalankan `pnpm exec xec run .xec/check-config.ts`:

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
  configFilePath: '.xec/config.yaml',
  strict: true,
  evaluateCommands: false,
});

await manager.load();
const diagnostics = await manager.validate();
if (diagnostics.length > 0) {
  throw new Error(diagnostics.map(item => `${item.path}: ${item.message}`).join('\n'));
}
console.log('Configuration loaded and validated');
```

Berkas terpilih yang hilang atau rusak akan ditolak. Pemuatan strict menolak peringatan validasi
serta kesalahan. Pemeriksaan Ops ini tidak menggantikan validasi CLI terhadap
opsi perintah bawaan; gunakan keduanya saat konfigurasi mendeklarasikan `commands`.
Jika validasi memerlukan rahasia atau penyedia yang dapat dieksekusi, putuskan cakupan yang diizinkan
secara eksplisit alih-alih menggantinya dengan nilai kosong.

### Validasi pra-eksekusi {#pre-execution-validation}

Tugas skrip YAML mereferensikan berkas tersebut; tugas tersebut tidak berisi JavaScript sebaris (inline):

```yaml
version: "1.0"
tasks:
  check-config:
    script: .xec/check-config.ts
  check:
    steps:
      - task: check-config
      - command: pnpm typecheck
```

### Aturan aplikasi {#validation-rules}

Gunakan langkah pertama yang eksplisit untuk pemeriksaan awal (preflight). Tugas `hooks`, `dependsOn`, `schedule`,
dan aturan `validation` arbitrer tidak diimplementasikan. Untuk graf dependensi,
gunakan [Pipeline API](../../ops/pipeline.md); untuk aturan khusus aplikasi,
tulis fungsi bertipe yang dipanggil oleh tugas.

## Mendiagnosis konfigurasi yang ditolak {#common-validation-errors}

| Diagnostik | Pemeriksaan |
| --- | --- |
| Kegagalan pemuatan YAML | Sintaks dan berkas persis yang dipilih oleh `--config` atau `configFilePath` |
| Versi hilang atau tidak valid | `version` konfigurasi seperti `"1.0"`; ini terpisah dari versi paket Xec |
| Port SSH tidak valid | Angka antara 1 dan 65535 |
| Referensi kontainer atau pod hilang | Bidang target `container`/`image` atau `pod`/`selector` |
| Tugas tidak valid | Tepat satu dari `command`, `script`, atau `steps`, ditambah bidang tugas yang didukung |
| Kesalahan pewarisan profil | Profil dasar yang disebutkan ada dan pewarisan bersifat asiklik |
| Penyedia rahasia tidak didukung | Penyedia yang diimplementasikan: `local`, `env`, atau `git` |
| Nilai bawaan perintah tidak valid | Nama dan tipe opsi dalam skema CLI aktual perintah tersebut |

### Bidang wajib hilang {#missing-required-fields}
Validasikan konfigurasi efektif dan pastikan sumber yang dimaksud telah dimuat.
Nilai bawaan dapat memasok nilai; keberadaannya tidak membuktikan berkas tersebut mendeklarasikannya.

### Referensi tidak valid {#invalid-references}
Periksa pengidentifikasi target atau tugas bersarang terhadap konfigurasi yang dimaksud.
Bentuk yang valid saja tidak membuktikan bahwa sumber daya jarak jauh ada.

### Dependensi melingkar {#circular-dependencies}
Hapus siklus dalam pewarisan profil dan pemanggilan tugas bersarang. Untuk DAG
dependensi, gunakan Pipeline API alih-alih bidang `dependsOn` langkah tugas yang tidak didukung.

### Ketidakcocokan tipe {#type-mismatches}
Gunakan tipe parameter tugas yang dideklarasikan dan konversikan input eksternal secara eksplisit.
String seperti `"8080"` tidak otomatis menjadi nilai port tingkat aplikasi.

Variabel adalah data, bukan deklarasi skema: mendefinisikan `vars.port` tidak
menetapkan aturan minimum, maksimum, atau bisnis. Deklarasikan tipe parameter tugas
bila berlaku dan validasikan batasan domain dalam kode. Untuk nilai yang tidak terdefinisi,
gunakan nilai bawaan yang disengaja hanya jika memiliki arti operasional yang valid.

## Variabel {#variable-validation}

### Variabel tidak terdefinisi {#undefined-variables}
Berikan nilai yang diperlukan secara eksplisit. Nilai bawaan harus mewakili pilihan yang valid,
bukan menyembunyikan kredensial, target, atau identitas rilis yang hilang.

### Resolusi {#variable-resolution}
Gunakan `config get vars.NAME` untuk nilai yang dipilih. Parameter tugas diselesaikan dalam
konteks pemanggilan; memeriksa definisi tidak memasok input runtime-nya.

### Referensi melingkar {#circular-references}
Pertahankan referensi variabel yang ditulis tetap asiklik. Pemeriksaan referensi mandiri langsung milik validator
bukanlah bukti bahwa setiap kemungkinan graf interpolasi akan terpecahkan.

## Target {#target-validation}

### Konektivitas {#connectivity-testing}
Pilih probe baca-saja dan batas waktu secara eksplisit. Probe yang berhasil hanya membuktikan
kemampuan dan target yang diamati pada saat itu.

### SSH {#ssh-target-validation}
Skema memeriksa host dan port. Autentikasi, kepercayaan kunci host, dan izin perintah
ditetapkan oleh operasi SSH, bukan oleh validasi YAML.

### Docker {#docker-target-validation}
Deklarasikan kontainer atau image serta daftar volume/port yang bertipe benar. Adaptor Docker
memiliki inventaris, kesalahan daemon, dan kesiapan; validasi tidak menarik image.

### Kubernetes {#kubernetes-target-validation}
Deklarasikan pod atau selector serta namespace/konteks yang dituju. Operasi Kubernetes
menetapkan akses klaster, pemilihan sumber daya, dan izin.

## Tugas {#task-validation}

### Bentuk eksekusi {#task-structure}
Setiap tugas memilih satu bentuk: perintah, jalur skrip, atau daftar langkah.
Bidang yang dapat dieksekusi yang tidak didukung akan ditolak alih-alih diperlakukan sebagai kapabilitas.

### Dependensi langkah {#step-dependencies}
Gunakan langkah berurutan atau mode paralel terbatas milik tugas. Langkah YAML tidak memiliki
kontrak DAG `dependsOn`; Pipeline API yang terpisah memilikinya.

### Parameter {#parameter-validation}
Deklarasikan `required`, `type`, dan batasan yang berlaku seperti enum `values` atau
numerik `min`/`max`. Periksa aturan bisnis lintas bidang dalam fungsi pemiliknya.

## Profil {#profile-validation}

### Pewarisan {#inheritance-chain}
Pertahankan profil dasar tetap terdefinisi dan rantai `extends` bersifat asiklik. Validasi
profil yang benar-benar dipilih oleh operator, termasuk berkas profil terpisah.

### Penggabungan {#profile-merging}
Gunakan `config --profile staging view` untuk memeriksa tampilan efektif yang dipilih.
Profil menimpa konfigurasi proyek dan yang diturunkan dari lingkungan dalam loader ini;
lihat [urutan prioritas sumber](../../ops/config.md#config-sources-priority-order).

## Memeriksa lingkungan yang dituju {#environment-validation}

### Pemeriksaan lingkungan {#environment-checks}

Validasi konfigurasi tidak terhubung ke server SSH, menarik image Docker,
melakukan kueri Kubernetes, atau memeriksa kesehatan aplikasi. Tambahkan pemeriksaan baca-saja menggunakan
target eksplisit yang sama yang akan melakukan operasi. Misalnya, setelah
meninjau dan mencatat kunci host SSH:

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
  const result = await server`node --version`.timeout('10s');
  console.log(result.stdout.trim());
} finally {
  await dispose();
}
```

Skrip mandiri ini melepaskan mesin bawaannya di `finally`. Dalam aplikasi
bersama, pemilik mesin tersebut mengontrol pembuangannya. Lakukan probe hanya pada
kapabilitas yang dibutuhkan operasi. Server yang dapat dijangkau tidak menyiratkan ketersediaan
ruang disk, izin yang memadai, atau layanan yang sehat; tetapkan hal tersebut melalui
API aplikasi pemilik. Probe yang gagal tidak boleh beralih mundur (fallback) ke eksekusi lokal.

### Pemeriksaan sumber daya {#resource-validation}
Ukur kapasitas disk, memori, atau layanan yang diperlukan melalui API biasa milik
target. Jangan gunakan kapasitas mesin lokal sebagai bukti untuk target jarak jauh.

## Otomasi dan laporan {#continuous-validation}

### Umpan balik pra-komit {#pre-commit-hooks}
Pemeriksaan pra-komit dapat mempercepat umpan balik setelah pengeditan. Batasi cakupannya pada
input yang berubah; keberhasilannya tidak mengizinkan deployment berikutnya.

### Integrasi CI {#cicd-integration}

Jalankan pemeriksaan strict eksplisit dan pemeriksaan proyek terdampak sebelum mutasi.
Pin CLI dan pustaka dalam berkas kunci (lockfile), pasang dependensi beku (frozen), dan gunakan kembali
hasil yang berhasil hanya untuk input persis yang diperiksanya. Pemeriksaan pra-komit
adalah umpan balik yang berguna; jalur deployment tetap memegang keputusan penerimaannya sendiri.

### Penerimaan operasi {#automated-testing}
Periksa jalur kegagalan serta keberhasilan: berkas hilang, YAML rusak, bidang tugas
tidak didukung, kepercayaan ditolak, dan target tidak tersedia. Gunakan fixture sekali pakai;
pengujian konfigurasi tidak boleh melakukan deployment ke produksi sebagai efek samping.

### Hasil CLI terstruktur {#validation-reports}

#### Menyimpan laporan {#generate-reports}

```bash
pnpm exec xec config --output json validate > validation.json
```

#### Bidang laporan {#report-format}

Hasilnya memiliki bentuk ini:

```json
{
  "valid": true,
  "errors": [],
  "warnings": []
}
```

CLI menetapkan kode keluar bukan nol untuk kesalahan yang dilaporkan. Peringatan terpisah dari
kesalahan. Pertahankan status keluar dan diagnostik; jangan pernah menyimpulkan keberhasilan dari
keberadaan berkas keluaran. Batasan loader 0.13.0 di atas juga berlaku untuk
hasil JSON ini. Tidak ada laporan HTML bawaan atau pengujian konektivitas implisit.

## Kebijakan validasi {#best-practices}

### Validasi pada batas input {#1-validate-early-and-often}
Tolak input yang tidak valid sebelum memulai efek, lalu teruskan nilai yang tervalidasi
ke operasi alih-alih mengurai ulang data yang berbeda nanti.

### Gunakan loader strict eksplisit {#2-use-strict-mode}
Untuk 0.13.0, gunakan pemeriksaan pustaka di atas ketika berkas yang dilewati harus menjadi kegagalan keras.
Tidak ada padanan CLI `config validate --strict`.

### Jaga agar pemeriksaan dapat direproduksi {#3-automate-validation}
Pin toolchain dan dependensi. Ikatkan hasil penerimaan yang dapat digunakan kembali ke
identitas konfigurasi dan artefak aktual, bukan sekadar penanda waktu (timestamp).

### Jelaskan setiap aturan {#4-document-validation-rules}
Jelaskan kegagalan dan tindakan korektif di samping tugas atau API pemiliknya.
Jangan deklarasikan data `vars.validation` arbitrer sebagai kebijakan yang dapat dieksekusi.

### Pisahkan pemeriksaan statis dan langsung {#5-progressive-validation}
Jalankan pemeriksaan statis selama persiapan. Periksa status target yang berubah di dekat
operasi yang bergantung padanya, tanpa mengulang build atau pengujian yang tidak berubah.

## Pemecahan Masalah {#troubleshooting}

### Menemukan kegagalan {#validation-failures}

Pertama-tama pastikan versi yang terpasang, berkas yang dipilih, dan profil aktif. Kurangi
kegagalan ke lapisan pemiliknya: pemuatan YAML, validasi konfigurasi, resolusi
target, lalu eksekusi operasi. Pratinjau tidak menjalankan operasi dan
tidak dapat membuktikan hasil runtime-nya. Jauhkan rahasia dari lampiran diagnostik.

### Memperbaiki input pemilik {#common-solutions}
Perbaiki dokumen, target, atau parameter yang dipilih. Jangan coba ulang mutasi untuk menguji
apakah kesalahan konfigurasi telah hilang, dan jangan membungkam peringatan pemuatan.

## Menerapkan hasil {#next-steps}
Lanjutkan hanya jika input yang diperlukan dan pengamatan target telah ditetapkan.
Pertahankan keputusan pemulihan eksplisit untuk hasil operasi yang tidak diketahui; validasi
yang berhasil tidak dapat mengubah deployment yang belum dikonfirmasi menjadi kegagalan yang diketahui.

## Lihat Juga {#see-also}

- [Sumber dan bidang konfigurasi](../config-file.md)
- [Perintah konfigurasi CLI](../../commands/built-in/config.md)
- [Tugas dan batas eksekusinya](../tasks/overview.md)
- [Nilai lingkungan](../variables/environment.md)
- [Pemecahan masalah konfigurasi](./troubleshooting.md)
