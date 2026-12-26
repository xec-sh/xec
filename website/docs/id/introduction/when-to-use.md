---
sidebar_position: 4
sidebar_label: "Kapan Menggunakan Xec"
title: "Kapan Menggunakan Xec"
description: "Memilih antara eksekusi perintah, skrip, tugas proyek, dan orkestrasi operasional"
slug: "/id/docs/introduction/when-to-use"
locale: "id"
canonicalId: "introduction/when-to-use"
canonicalSha256: "de015752e06da9f2"
---

# Kapan Menggunakan Xec {#when-to-use-xec}

Pilih Xec ketika perintah operasional membutuhkan antarmuka yang dapat digunakan ulang dan diperiksa:
perkakas pengembang lokal, diagnostik remote, pemeriksaan kontainer, pengiriman rilis,
atau kombinasi dari semuanya. Mulailah dari lapisan terkecil yang sesuai dengan kebutuhan Anda.

## Pilih titik masuk Anda {#choose-your-entry-point}

| Kebutuhan | Mulai di sini | Batasan |
| --- | --- | --- |
| Menjalankan satu observasi remote | [`xec on` / `xec in`](../commands/overview.md) | Target dan perintah harus sudah bermakna. |
| Mengurai output dan mengambil keputusan | [Skrip TypeScript](./quick-start.md) | Validasi input dan tangani pembersihan secara eksplisit. |
| Mengeksekusi perintah di dalam layanan/alat | [`@xec-sh/core`](../core/execution-engine/overview.md) | Tidak memerlukan global CLI atau konfigurasi tugas. |
| Menamai aksi proyek yang dapat diulang | [Tugas YAML](../configuration/tasks/overview.md) | Eksekusi sederhana, bukan penjadwalan tahan lama atau rollback otomatis. |
| Memberi manusia dan agen opsi/bantuan terstruktur | [Perintah dinamis](../commands/custom/creating-commands.md) | Kode perintah memegang kebijakan dan validasi. |
| Mengoordinasikan dependensi atau eksekusi matriks | [Pipeline](../ops/pipeline.md) / [Workflow](../ops/workflow.md) | Tinjau kontrak caching, pembatalan, dan percobaan ulang API yang dipilih. |
| Mempublikasikan artefak npm yang sudah diterima | [Alur kerja rilis](../ops/release.md) | Persiapan, penerimaan, dan publikasi tetap terpisah. |
| Membangun antarmuka terminal | [Kit](../kit/index.md) | UI mendampingi API operasi dasar yang sama. |

## Otomasi proyek lokal {#development-tooling}

Gunakan CLI yang disematkan pada proyek untuk memberi setiap pengembang dan CI perintah yang sama.
Tugas dapat menamai proses build atau pemeriksaan; TypeScript dapat menangani path, mengurai JSON, atau
menggabungkan hasil. Anda tidak memerlukan infrastruktur remote untuk memperoleh manfaatnya.

Jika Turbo sudah mengelola graf paket dan cache, biarkan tetap di sana. Tugas Xec
dapat memanggil Turbo; menambahkan penjadwal dependensi paket alternatif akan
menghadirkan sumber kebenaran yang saling bersaing.

## Diagnostik dan pemeliharaan remote {#system-administration}

Gunakan target eksplisit, akun dengan hak istimewa minimal, dan konkurensi terbatas.
Inspeksi baca-saja (read-only) merupakan alur kerja awal yang berguna sebelum menambahkan mutasi.

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function inspectServer(host: string) {
  const engine = createCallableEngine(new ExecutionEngine());
  const server = engine.ssh({ host, username: 'deploy' });
  try {
    return {
      host,
      node: await server`node --version`.text(),
      disk: await server`df -h`.text(),
    };
  } finally {
    await engine.dispose();
  }
}

console.log(await inspectServer('build.example.com'));
```

Ini mengasumsikan Node dan utilitas POSIX `df` tersedia pada host tersebut. Memilih SSH mengubah
lokasi eksekusi; itu tidak membuat path atau program lokal tersedia di sana.

## Kontainer dan lingkungan pengujian {#container-management}

Core berguna saat pengujian memiliki kontainer sementara (ephemeral) atau perlu dieksekusi di
kontainer yang sudah ada. Gunakan [Pengujian](../guides/automation/testing.md) untuk fixture sekali pakai
apabila helper-nya sesuai. Bedakan sistem file kontainer dari milik host,
dan jangan mencampuradukkan perintah aplikasi dengan manajemen daemon Docker.

Deployment aplikasi yang berjalan langsung tetap membutuhkan pemilik siklus hidup, kriteria kesiapan,
dan kebijakan pemulihan. `docker exec` yang berhasil hanyalah satu observasi.

## CI, rilis, dan alur kerja agen {#cicd-pipelines}

Ekspos perintah proyek yang sama kepada manusia, CI, dan agen. Simpan validasi dan
pemeriksaan status di dalam operasi itu sendiri, dengan input terstruktur dan hasil yang
dapat diperiksa. Agen tidak seharusnya menyusun ulang urutan perintah shell yang tidak dipublikasikan
untuk melakukan rilis normal.

Alur kerja produksi harus membedakan persiapan dari aktivasi, mengidentifikasi
artefak secara tepat, menyimpan input rollback, serta merekonsiliasi efek remote yang tidak pasti
sebelum mencoba ulang. Jaminan tersebut berasal dari implementasi alur kerja,
bukan dari membungkus perintah sembarang dalam tugas bernama `deploy`.

## Kapan pemilik lain diperlukan {#when-not-to-use-xec}

- **Kondisi target infrastruktur (desired state):** gunakan sistem provisioning/konfigurasi;
  orkestrasikan antarmuka publiknya dari Xec bila bermanfaat.
- **Supervisi aplikasi jangka panjang:** gunakan Omnitron atau manajer layanan
  platform untuk kebijakan restart dan kepemilikan siklus hidup persisten.
- **Pekerjaan terdistribusi yang tahan lama:** gunakan penjadwal yang mencatat dan memulihkan pekerjaan
  di seluruh kegagalan proses/mesin. `schedule:` YAML tidak menyediakan hal ini pada 0.12.0.
- **Komputasi real-time keras atau in-process:** simpan pekerjaan yang sensitif terhadap waktu/padat data
  di runtime yang sesuai. Xec dapat mengoordinasikannya di batas proses.
- **Perintah shell satu kali yang sepele:** mungkin tidak memerlukan perkakas tambahan apa pun.

Batasan ini tidak mengecualikan Xec dari skrip lokal atau dari backend
suatu aplikasi. Mengimpor Core bersifat independen dari pemilihan kerangka UI atau supervisor.

## Performa dan keamanan {#performance-considerations}

Ukur startup, penyiapan koneksi, waktu perintah, dan pembersihan secara terpisah. Gunakan ulang
koneksi di dalam pemiliknya, batasi konkurensi, dan hindari mengulang build
yang input dan output terterimanya belum berubah. Tidak ada angka latensi atau memori
universal yang berlaku untuk setiap host dan target.

Escaping template bertag melindungi konstruksi argumen, bukan otorisasi.
Perlakukan modul perintah proyek dan teks shell YAML sebagai kode. Jauhkan kredensial dari
argumen dan diagnostik, verifikasi kunci host SSH, serta batasi akun
target. Jangan gunakan eksekusi skrip atau `--dry-run` sebagai sandbox keamanan.

## Lihat juga {#see-also}

- [Merancang alur kerja proyek](../guides/automation/workflow-design.md).
- [Konsep inti](./core-concepts.md).
- [Perbandingan dengan alat lain](./comparison.md).
- [Kapabilitas tugas dan batasan yang dipublikasikan](../configuration/tasks/overview.md).
