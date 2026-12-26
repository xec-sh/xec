---
sidebar_position: 2
sidebar_label: "Apa itu Xec?"
title: "Apa itu Xec?"
description: "Toolkit TypeScript untuk eksekusi perintah, CLI proyek, dan alur kerja operasional"
slug: "/id/docs/introduction/what-is-xec"
locale: "id"
canonicalId: "introduction/what-is-xec"
canonicalSha256: "a8a1ccc1dfe7f6da"
---

# Apa itu Xec? {#what-is-xec}

Xec adalah toolkit TypeScript untuk pekerjaan di sekitar aplikasi: skrip, perintah proyek, antarmuka terminal, orkestrasi, dan rilis. Pustaka Core-nya mengeksekusi perintah secara lokal, melalui SSH, di dalam kontainer Docker, dan di dalam pod Kubernetes melalui satu API.

## Masalah yang diselesaikan {#the-problem-xec-solves}

Sebuah alur kerja operasional sering kali dimulai dari beberapa perintah sederhana. Seiring waktu, alur kerja tersebut bertambah kompleks dengan parameter, beberapa target, penguraian output, pemeriksaan, dan pemulihan. Memelihara fragmen shell, klien SSH, dan implementasi CI secara terpisah membuat perilakunya sulit ditinjau dan digunakan kembali.

Xec memungkinkan alur kerja tersebut berada di dalam kode biasa dan memberinya antarmuka proyek publik. Fungsi yang sama dapat melayani tindakan baris perintah dan pemanggil otomatis, dengan target serta hasil yang eksplisit alih-alih prosedur khusus agen saja.

## Gunakan sesuai kebutuhan proyek {#the-xec-solution}

| Lapisan | Tanggung Jawab |
| --- | --- |
| Pustaka Core | Membangun dan mengeksekusi perintah; mengekspos output dan kegagalan. |
| Skrip CLI | Menjalankan otomatisasi TypeScript tanpa langkah kompilasi skrip terpisah. |
| Konfigurasi/tugas | Menamai lingkungan dan tindakan proyek yang dapat diulang. |
| Perintah dinamis | Menyajikan argumen, bantuan, dan keputusan operator. |
| Ops | Menyusun pipeline, alur kerja, deployment, dan operasi rilis. |
| Kit | Menyediakan antarmuka terminal yang konsisten. |

Repositori yang hanya berjalan secara lokal tetap dapat memanfaatkan antarmuka tugas Xec dan skrip TypeScript. Memiliki beberapa target jarak jauh bukanlah prasyarat. Sebaliknya, sebuah aplikasi dapat menggunakan Core tanpa mengadopsi konfigurasi atau CLI Xec.

## Apa yang dijamin oleh API bersama—dan yang tidak {#core-concepts}

Template perintah bertag meng-escape nilai yang diinterpolasi untuk shell yang dipilih. Hasil eksekusi mengekspos status keluar dan output yang ditangkap. Adapter target menjaga eksekusi lokal, SSH, Docker, dan Kubernetes di balik satu antarmuka umum.

Target tetap menentukan alat yang tersedia, sintaksis shell, path, dan hak akses. Tipe data tidak mengotorisasi perubahan infrastruktur. Kode keluar saja tidak memastikan kesiapan atau kemampuan pemulihan aplikasi. String shell yang dimuat dari YAML adalah teks eksekusi tepercaya, bukan API tagged-template.

## Posisi alat lain {#when-should-you-use-xec}

Gunakan Xec untuk mengorkestrasi alat yang sudah memiliki state sendiri: alat build paket untuk graf build, sistem provisioning untuk infrastruktur yang diinginkan, dan manajer layanan seperti Omnitron untuk proses yang berjalan lama. Task runner Xec bukanlah penjadwal terdistribusi yang persisten atau supervisor aplikasi.

[Panduan kasus penggunaan](./when-to-use.md) menjelaskan lapisan mana yang cocok untuk setiap skenario. [Mulai cepat](./quick-start.md) dimulai dengan skrip lokal dan konfigurasi tugas lengkap, tanpa mengasumsikan infrastruktur produksi.

## Lihat juga {#see-also}

- [Mulai cepat](./quick-start.md).
- [Konsep inti](./core-concepts.md).
- [Ekosistem paket](./ecosystem.md).
- [Merancang alur kerja proyek](../guides/automation/workflow-design.md).
