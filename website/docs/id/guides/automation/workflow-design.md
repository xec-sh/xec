---
title: "Merancang alur kerja proyek"
description: "Memilih tugas atau perintah, memeriksa situs yang dihasilkan dengan Ops, dan menggunakan kembali grafik build workspace."
slug: "/id/docs/guides/automation/workflow-design"
locale: "id"
canonicalId: "guides/automation/workflow-design"
canonicalSha256: "3848dddc093ddd44"
source_files:
  - packages/ops/src/site.ts
  - .xec/commands/docs.ts
  - .xec/tests/first-automation.test.js
---

# Merancang alur kerja proyek {#design-a-project-workflow}

Mulailah dari hasil akhir yang dibutuhkan pengembang. Untuk
[pemeriksaan katalog](./first-automation.md), satu pengujian dan satu tugas
sudah cukup. Ketika sebuah toko berkembang menjadi workspace, pertahankan
`xec run check` sebagai titik masuk dan biarkan alat workspace menentukan paket
mana yang perlu diuji.

## Memilih titik masuk {#choose-an-entry-point}

| Kebutuhan proyek | Tempat yang tepat |
| --- | --- |
| Perintah bernama dengan batas waktu | Tugas di [`.xec/config.yaml`](../../configuration/overview.md) |
| Proses anak di dalam aplikasi atau pengujian yang sudah ada | [`@xec-sh/core`](../../core/execution-engine/overview.md) |
| TypeScript yang menghitung aksi berikutnya dari sebuah hasil | Skrip yang dijalankan dengan [`xec run`](../../commands/built-in/run.md) |
| Opsi dan bantuan khusus proyek | [Perintah kustom](../../commands/custom/creating-commands.md) di `.xec/commands/` |
| Beberapa operasi dengan dependensi eksplisit | [Pipeline](../../ops/pipeline.md) atau [alur kerja](../../ops/workflow.md) |
| Input terminal dan tampilan progres | [`@xec-sh/kit`](../../kit/index.md) |
| Publikasi paket dan pemulihan | [Alur kerja rilis](../../ops/release.md) |

Pilih satu titik masuk untuk setiap pekerjaan. Jika sebuah tugas dapat
memanggil alatnya secara langsung, skrip yang hanya meneruskan argumen hanya
menambah satu tempat lagi untuk dipelihara.

## Memberi perintah proyek pada operasi yang ada {#give-an-existing-operation-a-project-command}

Misalkan toko tersebut menerbitkan panduan produk. Editor meninjau build lokal,
dan CI memeriksa direktori output yang berbeda. Proyek menyediakan domain, berkas
wajib, dan bagian yang didokumentasikan.
[Pemverifikasi situs Ops](../../ops/index.md#modules) bersama sudah mengetahui
cara mengurai HTML dan mengikuti tautan lokal.

Dengan [registri proyek](../../introduction/installation.md#project-installation)
yang telah dikonfigurasi, tambahkan `@xec-sh/ops@0.13.10` sebagai dependensi
pengembangan yang persis. Pertahankan `@xec-sh/cli` pada versi yang sama.
Deklarasikan `commander` untuk impor tipe jika Anda melakukan pemeriksaan tipe
pada perintah proyek. Simpan berkas ini sebagai `.xec/commands/check-site.ts`.

```typescript
import type { Command } from 'commander';
import { verifyStaticSite } from '@xec-sh/ops/site';

export function command(program: Command) {
  program
    .command('check-site')
    .description('Verify links and sections in the published guide')
    .requiredOption('--output <directory>', 'Directory containing the generated HTML')
    .allowExcessArguments(false)
    .action(({ output }: { output: string }) => {
      const { routes, anchors, links } = verifyStaticSite({
        output,
        origin: 'https://shop.example',
        baseline: [{ route: '/', anchors: ['prices'] }],
        requiredFiles: ['/guide.css'],
      });
      console.log(JSON.stringify({ pages: routes.length, anchors, links }));
    });
}
```

Untuk latihan kecil, buat `preview/guide.css` kosong dan simpan kode ini sebagai
`preview/index.html`.

```html
<!doctype html>
<link rel="stylesheet" href="/guide.css">
<h1 id="prices">Prices</h1>
<a href="#prices">Price guide</a>
```

```bash
pnpm exec xec check-site --help
pnpm exec xec check-site --output preview
```

Harapkan hasil `{"pages":1,"anchors":1,"links":2}`. Ubah tautan tersebut saja
menjadi `#missing`. Perintah harus gagal dan mengidentifikasi referensi tersebut.
Pulihkan tautannya, lalu arahkan `--output` ke build yang sebenarnya. Baseline
menghitung bagian yang dipertahankan. Pemeriksaan tautan mencakup setiap
halaman yang dirender, termasuk halaman baru. URL absolut pada origin berbeda
dilewati. Pertahankan origin dan rute wajib di dalam perintah agar kebijakan
yang sama berlaku di CI.

Mendaftarkan perintah tidak boleh menimbulkan efek selain mendeklarasikan
antarmukanya. Baca input dan lakukan pemeriksaan di dalam aksi perintah. Dengan
begitu, `--help` berfungsi pada checkout yang masih segar. Jika suatu pekerjaan
memerlukan beberapa pemeriksaan tetap, panggil perintah tersebut dari satu
[tugas](./ci-cd-pipelines.md#simple-build-pipeline) dengan
`command: xec check-site --output build` setelah langkah build.

## Memisahkan eksekusi dari tujuan {#separate-execution-from-destination}

CLI menjalankan skrip TypeScript secara lokal. Target memilih di mana perintah
Xec dijalankan. Pembacaan berkas lokal tetap menggunakan sistem berkas host CLI.

| Tujuan | Periksa sebelum menjalankan |
| --- | --- |
| Lokal | Direktori kerja, izin akses, dan eksekutabel yang tersedia |
| SSH | Identitas host, kredensial, dan jalur ke input jarak jauh |
| Docker | Akses daemon, isi image, dan berkas yang di-mount |
| Kubernetes | Konteks, namespace, pod, kontainer, dan izin akses |

Sebagai contoh, pengujian di dalam kontainer membutuhkan salinan atau mount
dari katalog yang sama dengan yang digunakan oleh pemeriksaan lokal. Bandingkan
revisi input sebelum menyelidiki perbedaan hasil pengujian.

## Mempertahankan grafik build di tempatnya {#keep-the-build-graph-where-it-belongs}

Misalkan toko sudah menggunakan Turbo. Berkas `turbo.json` mendefinisikan
`build` dan `test`, termasuk pengujian mana yang membutuhkan dependensi yang
telah dikompilasi. Ganti tugas proyek tunggal di `.xec/config.yaml` dengan
tugas workspace ini.

```yaml
version: '1.0'
tasks:
  check:
    description: Build and test the workspace
    command: pnpm exec turbo run build test
```

Pasang dari lockfile terlebih dahulu. Pengembang dan CI kemudian menjalankan
`pnpm exec xec run check`. Turbo menjadwalkan pekerjaan paket dan menggunakan
kembali output berdasarkan input yang dideklarasikan. Jaga agar skrip paket
seperti `test` tetap berfokus pada masing-masing paket. Memanggil pemeriksaan
root dari pengujian suatu paket akan memulai grafik build dari awal lagi.

## Matriks dan cache memiliki tugas berbeda {#matrices-and-caches-have-different-jobs}

Matriks mencantumkan kombinasi yang akan diuji. Baris berlabel `node: 24`
membutuhkan runner atau image yang benar-benar menyediakan Node 24. Minta CI
memilih setiap runtime dan mencatat `node --version` bersama hasilnya.

Cache build memulihkan artefak. Sertakan input yang mengubah output, seperti
versi kompiler. Hasil proses yang di-cache saja tidak dapat memulihkan
direktori `dist/` yang hilang.

## Merancang kegagalan sebelum deployment {#design-failure-before-deployment}

1. Buat sebuah pengujian gagal dan pastikan deployment tidak pernah dimulai.
2. Beri batas pada pekerjaan yang berjalan bersamaan. Tunggu pekerjaan yang sudah
   dimulai hingga selesai atau berhenti sebelum membersihkan direktori
   bersamanya.
3. Jika perintah jarak jauh mengalami timeout, periksa tujuannya. Operasi
   mungkin sudah selesai setelah koneksi terputus.
4. Cocokkan artefak yang di-deploy dengan revisi yang ditinjau sebelum mencoba
   ulang atau melakukan rollback. Jika Anda tidak dapat menentukan revisi mana
   yang aktif, hentikan proses dan laporkan hasil yang tidak pasti tersebut.
