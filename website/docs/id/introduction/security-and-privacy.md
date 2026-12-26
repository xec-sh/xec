---
title: "Keamanan dan privasi"
description: "Tanggung jawab Xec terhadap eksekusi, data, dependensi, dan penanganan kegagalan."
slug: "/id/docs/introduction/security-and-privacy"
locale: "id"
canonicalId: "introduction/security-and-privacy"
canonicalSha256: "f18e06d9ec4e3acc"
---

# Keamanan dan privasi {#security-and-privacy}

Xec dibangun untuk insinyur dan agen yang mengoperasikan sistem di mana target yang salah,
kredensial yang bocor, atau percobaan ulang yang ambigu dapat menimbulkan konsekuensi nyata. Keamanan dan
privasi merupakan bagian dari kontrak eksekusi, arsitektur paket, dan proses
rilisnya.

Xec bertanggung jawab atas kode, artefak terdistribusi, dan perilakunya sendiri. Hal ini
mencakup tujuan jaringan yang dipilihnya, kode yang dimuatnya, data yang ditulis atau dipancarkannya,
otoritas yang digunakannya, serta hasil yang dilaporkannya. Memanggil program eksternal
tidak membebaskannya dari tanggung jawab jika hasilnya hilang atau efeknya salah direpresentasikan.

## Kontrol atas eksekusi dan data {#control-over-execution-and-data}

| Batasan | Tanggung jawab Xec |
| --- | --- |
| Target | Jalankan pada adaptor dan target yang dipilih; jangan pernah mengganti dengan eksekusi lokal setelah kegagalan jarak jauh. |
| Identitas host | Verifikasi host SSH secara bawaan dan munculkan identitas yang berubah atau tidak dikenal. |
| Pemuatan modul | Pertahankan resolusi lokal tetap lokal. Xec 0.13.0 memverifikasi graf dependensi jarak jauh sebelum eksekusi dan menjaga pin kepercayaan yang tidak dapat diubah di bawah penulis bersamaan. |
| Operasi jaringan | Jadikan target jarak jauh, sumber modul, registri, dan tujuan rilis eksplisit dalam operasi yang dipanggil. |
| Kredensial | Pisahkan penyensoran diagnostik dari payload aplikasi; pertahankan payload yang tepat di tempat yang dijanjikan oleh API. |
| Hasil | Bedakan hasil yang selesai dari pengakuan yang hilang, pembersihan yang gagal, dan efek jarak jauh yang tidak diketahui. |
| Rilis | Terbitkan byte arsip yang diterima; melanjutkan publikasi tidak boleh membangunnya ulang. |

Kode sumbernya tidak memiliki pengumpul telemetri yang dioperasikan Xec atau layanan pelaporan
penggunaan otomatis. Event mesin adalah hook yang menghadap aplikasi: subscriber, skrip,
plugin, dan alat yang dipanggil dapat mengirimkan data, dan berjalan dengan otoritas pemanggil.
Situs web dokumentasi dan perintah milik pengguna sendiri memiliki batas deployment
dan data yang terpisah.

## Dependensi adalah bagian dari produk {#dependencies-are-part-of-the-product}

Target arsitekturnya adalah **tidak ada dependensi runtime npm pihak ketiga dalam
paket Xec yang didistribusikan**. Memindahkan dependensi ke dalam bundel tidak memenuhi target
tersebut. Alat pengembangan dan kualifikasi dilacak secara terpisah; alat tersebut tidak boleh
dihilangkan dari tinjauan rantai pasokan rilis.

Target tersebut belum sepenuhnya terimplementasi. Sumber yang sedang dikembangkan masih mendeklarasikan
paket runtime eksternal:

| Pemilik | Paket runtime eksternal yang tersisa |
| --- | --- |
| Loader | Transformasi TypeScript/JavaScript |
| Ops | Penguraian lingkungan, helper sistem berkas, globbing, YAML, versi semantik, dan validasi skema |
| CLI | Penguraian perintah, helper sistem berkas, globbing, YAML, dan validasi skema |

Kit dan SSH kini tidak memiliki dependensi runtime eksternal. Kit memiliki kontrol terminalnya
sendiri; SSH menggunakan kriptografi bawaan dan memiliki dekoding kunci OpenSSH terbatasnya sendiri. Core bergantung pada paket SSH yang dimiliki. Testing juga mendeklarasikan peer
test-runner-nya; paket ini bukan komponen eksekusi produksi. Manifes paket dan
graf dependensi arsip yang disiapkan bersifat otoritatif. Tabel ini menjelaskan area
pekerjaan, bukan pengecualian atau klaim bahwa penghapusan dependensi sudah selesai.

Gunakan primitif runtime jika primitif tersebut menyediakan kontrak yang diperlukan. Jika implementasi
yang dimiliki sendiri diperlukan, pertahankan asal usul sumber dan lisensi, persempit
cakupannya, dan kualifikasikan batas kegagalannya. Sekadar menyalin atau mengganti nama pustaka
tidak membuktikan kualitas kepemilikan. Format kriptografi harus tetap dapat dioperasikan bersama dan tidak boleh mendapatkan algoritma fallback yang lebih lemah.

## Jaminan agen dan operator {#agent-and-operator-guarantees}

Perintah yang dihasilkan agen adalah input yang tidak tepercaya sampai aplikasi mengotorisasi
operasi tersebut. Nilai bertipe, login SSH yang berhasil, atau instruksi repositori tidak
memberikan otoritas tambahan. Batasi target, argumen, artefak, dan
kredensial sebelum pengiriman.

Batas waktu atau soket yang terputus tidak membuktikan bahwa penulisan jarak jauh telah dibatalkan.
Xec harus mempertahankan ketidakpastian tersebut. Pada versi terbitan 0.13.0, `.nothrow()` mengizinkan
pemeriksaan hasil perintah nyata yang telah selesai; ini tidak memalsukan kode keluar
untuk kegagalan transportasi atau kepemilikan. Rekonsiliasikan efek yang tidak pasti sebelum
memutuskan apakah percobaan ulang aman.

Skrip dan plugin Xec berjalan dengan hak istimewa proses host. Keduanya
bukanlah batas isolasi untuk kode berbahaya. Deployment yang memerlukan pembatasan ruang lingkup (confinement)
harus menyediakan akun, kontainer, atau kebijakan OS dengan otoritas yang dimaksudkan.

## Bukti dan batasan {#evidence-and-limits}

Jaminan yang dapat ditegakkan mengidentifikasi cakupan, nilai bawaan, perilaku kegagalan, dan
pengujiannya. Untuk SSH, ini mencakup pengujian hostile-peer, perubahan kepercayaan, penguraian terbatas,
pembatalan, serta pemeriksaan pasangan arsip Core/SSH persis yang terpasang. Klaim yang dipublikasikan
harus menjelaskan rilis yang terkualifikasi, bukan perubahan sumber yang belum selesai.

Runtime, OS, dan program yang dipilih operator berada di luar implementasi Xec.
Kapabilitas yang dibutuhkannya merupakan prasyarat eksplisit. Dalam batasannya sendiri,
Xec tetap bertanggung jawab untuk memvalidasi kapabilitas tersebut dan melaporkan kegagalan
tanpa menyembunyikannya.

## Lihat juga {#see-also}

- [Praktik keamanan dan penanganan kredensial](../guides/advanced/security.md)
- [Kepercayaan dan kriptografi SSH](../ssh/security.md)
- [SSH dibandingkan dengan ssh2](../ssh/comparison.md)
- [Integritas modul jarak jauh](../scripting/basics/typescript-setup.md#remote-module-integrity)
- [Rilis terverifikasi](../ops/release.md)
