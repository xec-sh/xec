---
sidebar_position: 2
sidebar_label: "Panduan Cepat"
title: "Panduan Cepat"
description: "Menjalankan skrip, mendefinisikan tugas, memeriksa konfigurasi, dan memilih target"
slug: "/id/docs/introduction/quick-start"
locale: "id"
canonicalId: "introduction/quick-start"
canonicalSha256: "1afbd2f5f3c82993"
---

# Panduan Cepat {#quick-start}

Gunakan Node.js 22.18.0 atau versi lebih baru. Untuk satu perintah yang sudah
ada, pasang Xec dan langsung menuju ke [contoh tugas](#project-configuration).
Skrip di bawah ini menunjukkan cara membaca argumen dan memproses output dari
sebuah perintah.

## Pasang di proyek Anda {#installation}

Atur [registri proyek](./installation.md#project-installation) untuk npm atau
pnpm 12. Pemasangan publik tidak memerlukan token. Jalankan perintah npm di
direktori yang berisi `package.json`.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
```

Commit pengaturan registri proyek, manifes, dan lockfile. Contoh di bawah ini
menggunakan `npx xec` untuk menjalankan CLI lokal. Dengan pnpm, gunakan
`pnpm exec xec`.

## Menjalankan skrip {#execute-a-script}

Buat `inspect.ts`:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const label = args[0] ?? 'local';
const version = await $`node --version`.text();
console.log({ label, version });
```

```bash
npx xec run inspect.ts workstation
```

Xec menyediakan `$`, `args`, dan variabel global skrip terdokumentasi lainnya.
Referensi tipe membantu editor memahaminya; hal itu tidak meluncurkan Xec. Jika
Anda menjalankan kode di dalam aplikasi yang sudah ada, impor `$` dari
`@xec-sh/core` secara eksplisit.

Gunakan TypeScript ketika alur kerja memerlukan penguraian data, input bertipe,
percabangan, atau `try`/`finally`. Berkas yang dimuat oleh Xec berjalan dengan
hak akses proses CLI; berkas tersebut tidak di-sandbox.

## Memberi nama pada pekerjaan berulang {#project-configuration}

Buat `.xec/config.yaml`:

```yaml
version: "1.0"
name: first-xec-project

tasks:
  check-node:
    description: Report the local Node.js version
    command: node --version

  greet:
    description: Greet a named operator
    params:
      - name: name
        type: string
        default: engineer
    env:
      GREETING: "Hello, ${params.name}"
    command: node -e "console.log(process.env.GREETING)"

  check:
    description: Run the project checks in order
    steps:
      - name: Node version
        task: check-node
      - name: Greeting
        task: greet
```

```bash
npx xec inspect tasks
npx xec inspect tasks check --explain
npx xec run check
npx xec run greet -p name=Ada
```

`check-node`, `greet`, dan `check` merupakan bagian dari proyek ini. `xec run`
adalah perintah bawaan yang menjalankannya. Sapaan dikirim melalui variabel
lingkungan alih-alih menjadi bagian dari perintah shell. Xec 0.13.10 juga
meneruskan substitusi perintah YAML yang didukung melalui escaping argumen
Core. Jaga agar konfigurasi yang dibuat tetap tepercaya: perintah literal dan
skrip di dalamnya adalah kode yang dapat dieksekusi.

## Memilih target {#working-with-different-environments}

Untuk server SSH yang sudah ada, perluas konfigurasi yang sama dengan:

```yaml
targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      hostKeyChecking: strict
```

Verifikasi dan catat kunci host server melalui prosedur kepercayaan SSH Anda
sebelum menggunakan mode strict. Lalu jalankan:

```bash
npx xec inspect targets
npx xec on hosts.build "node --version"
```

Untuk kontainer Docker atau pod Kubernetes yang sudah ada, perintah bawaan yang
sesuai adalah:

```bash
npx xec in containers.app "node --version"
npx xec in pods.api "node --version"
```

Dua perintah terakhir tersebut memerlukan definisi target dan sumber daya yang
sedang berjalan yang sesuai. Xec tidak membuat aplikasi atau memasang Node di
dalam target hanya karena namanya muncul pada baris perintah.

## Menangani hasil secara eksplisit {#error-handling}

Di dalam skrip Xec:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const result = await $`node -e "process.exit(3)"`.nothrow();
if (!result.ok) {
  console.error(`The check exited with ${result.exitCode}`);
}
```

Perintah biasanya menolak (reject) saat keluar dengan nilai bukan nol.
`.nothrow()` memungkinkan Anda memeriksa hasil perintah yang telah selesai;
kegagalan transport dan penyelesaian jarak jauh yang tidak pasti tetap
memerlukan penanganan tersendiri. Jangan mengulangi perintah yang mengubah state
hanya karena pemanggil kehilangan responsnya.

## Mengembangkan antarmuka proyek {#creating-custom-commands}

Pilih [perintah dinamis](../commands/custom/creating-commands.md) ketika
operator memerlukan opsi terstruktur, bantuan kontekstual, atau konfirmasi.
Simpan implementasi di dalam fungsi yang dapat digunakan kembali, dan gunakan
[pipeline Ops](../ops/pipeline.md) ketika langkah-langkah memerlukan grafik
dependensi eksplisit. Keduanya tidak memerlukan runner shell alternatif.

`--dry-run` bersifat spesifik untuk perintah yang dipilih. Pada versi 0.13.10,
pratinjau skrip dan tugas tidak mengeksekusi program. Konfigurasi yang
memerlukan nilai yang dapat dieksekusi ditolak selama pratinjau. Pratinjau tidak
dapat membuktikan konektivitas, kesehatan layanan, atau hasil akhirnya; lihat
[kontrak run](../commands/built-in/run.md).

## Lihat juga {#see-also}

- [Otomasi pertama Anda](../guides/automation/first-automation.md) menjalankan pengujian katalog tanpa pengawasan.
- [Merancang alur kerja proyek](../guides/automation/workflow-design.md) menambahkan pemeriksaan Ops dengan opsi bertipe.
- [Konsep inti](./core-concepts.md): eksekusi, target, dan kepemilikan.
- [Konfigurasi](../configuration/overview.md): berkas, profil, dan variabel.
- [Tugas](../configuration/tasks/overview.md): perilaku dan batasan tugas yang didukung.
- [Referensi `run`](../commands/built-in/run.md): argumen dan mode eksekusi.
