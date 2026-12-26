---
title: "Perbandingan dengan ssh2"
description: "Perbandingan berbasis bukti antara @xec-sh/ssh dan ssh2 1.17.0, mencakup perbaikan keamanan, perubahan API, dan batasan yang disengaja."
slug: "/id/docs/ssh/comparison"
locale: "id"
canonicalId: "ssh/comparison"
canonicalSha256: "9d5d07f6483f149a"
---

# Perbandingan dengan ssh2 {#compared-with-ssh2}

`@xec-sh/ssh` menurunkan implementasi wire privatnya dari [ssh2 1.17.0](https://github.com/mscdex/ssh2/tree/v1.17.0). Paket ini menggabungkan garis keturunan protokol tersebut dengan mekanisme koneksi, kepercayaan (trust), streaming, dan kepemilikan yang sebelumnya dikelola di dalam Xec Core. Klien tingkat tingginya juga mempertahankan atribusi MIT untuk [garis keturunan node-ssh](https://github.com/steelbrain/node-ssh)-nya.

Perbandingan di bawah ini merujuk pada rilis upstream yang dikunci tersebut dan kode sumber Xec 0.13.0 yang sedang dikembangkan. Perbandingan ini tidak menyatakan bahwa upstream sudah terbengkalai, bahwa setiap commit upstream berikutnya memiliki cacat yang sama, atau bahwa Xec merupakan pengganti langsung (drop-in replacement). [PROVENANCE.json](https://github.com/xec-sh/xec/blob/main/packages/ssh/PROVENANCE.json) mencatat sumber dan riwayat patch yang telah ditinjau; pemberitahuan upstream tetap dipertahankan di dalam paket.

## Perbedaan arsitektur {#architectural-differences}

| Aspek | ssh2 1.17.0 | @xec-sh/ssh |
| --- | --- | --- |
| Cakupan | Klien, server, dan agen pembantu | Koneksi klien, channel, SFTP, pooling, dan penerusan |
| API Publik | API transpor berbasis event/callback; deklarasi TypeScript eksternal | ESM, kontrak TypeScript milik sendiri, operasi Promise, dan stream bertipe |
| Kepercayaan host | Pemanggil menyediakan kebijakan verifikasi | `known_hosts` ketat secara bawaan; pin eksplisit atau verifikator kustom |
| Koneksi | Pemanggil mengelola penggunaan ulang dan penghentian koneksi | Lease, reservasi kapasitas, status trust terkini, dan identitas kunci |
| Efek remote | Aplikasi menafsirkan event transpor | Hasil tak diketahui (unknown outcome) eksplisit; tanpa pengulangan perintah otomatis |
| Distribusi kripto | Binding native opsional dan jalur JavaScript | Kriptografi runtime; derivasi kunci OpenSSH milik sendiri; tanpa addon atau build instalasi |
| Algoritma | Mencakup algoritma kompatibilitas dan kompresi | Kebijakan sempit yang diperiksa kapabilitasnya; lihat [negosiasi](./security.md#negotiation) |
| Integrasi | Konsumen membangun lapisan kepemilikannya sendiri | Core mendelegasikan mekanisme SSH ke paket mandiri yang sama |

Upstream sudah menyediakan multiplexing SSH yang sesungguhnya, PTY, SFTP, penerusan (forwarding), dan backpressure. Kemampuan tersebut diwarisi dan diadaptasi, bukan temuan baru dari fork ini. Perubahannya terletak pada kepemilikan, kebijakan yang didukung, kontrak publik, dan kualifikasinya. Lihat [API](https://github.com/mscdex/ssh2/tree/v1.17.0#api) upstream dan [implementasi kriptografinya](https://github.com/mscdex/ssh2/blob/v1.17.0/lib/protocol/crypto.js).

## Perbaikan dan pemeriksaan konkret {#concrete-fixes-and-checks}

Kasus-kasus berikut memiliki acuan regresi yang spesifik. Laporan upstream hanyalah konteks; pemeriksaan yang lulus harus menguji implementasi kandidat yang sebenarnya.

| Batasan | Kegagalan yang ditangani | Perilaku yang diwajibkan |
| --- | --- | --- |
| Pembukaan channel | Ukuran paket nol dapat menghambat kemajuan pengiriman ([1504](https://github.com/mscdex/ssh2/issues/1504)) | Tolak parameter channel tidak valid dari peer |
| Kredit penerimaan | Data berlebih dapat membuat window bernilai negatif ([1505](https://github.com/mscdex/ssh2/issues/1505)) | Tolak byte berlebih sebelum pengiriman; pertahankan kredit yang valid |
| Kredit pengiriman | Penyesuaian window dapat meluap dari rentang protokol | Tolak luapan (overflow); jangan perbesar kredit yang dapat dipakai |
| Penulisan tertunda | Menutup channel dapat membiarkan penulis dalam antrean tidak terselesaikan ([1509](https://github.com/mscdex/ssh2/pull/1509)) | Selesaikan penulisan yang dimiliki saat penutupan terminal |
| Enkripsi paket | Penulisan bersarang dapat memakai ulang state nonce yang berubah ([1523](https://github.com/mscdex/ssh2/pull/1523)) | Cadangkan state nonce/counter sebelum callback |
| Penutupan SFTP | Penutupan yang dipicu server dapat tidak memiliki pengakuan ([1522](https://github.com/mscdex/ssh2/issues/1522)) | Balas satu kali dan selesaikan operasi yang tertunda |
| Stream SFTP | OPEN/CLOSE yang tertunda dan pembatalan dapat membiarkan handle tidak terselesaikan | Pertahankan pengakuan dan kepemilikan pembersihan |
| Kepercayaan host | Keputusan yang di-cache, entri yang dicabut, dan race condition penggunaan pertama | Amati pencabutan terkini; serialisasikan dan konfirmasikan penulisan penggunaan pertama |
| Pola host | Ekspresi reguler backtracking dapat memonopoli CPU | Pencocokan wildcard berbatas |
| Dekode kunci | Teks berbentuk PEM dapat keliru dianggap sebagai kunci yang valid | Dekode dan validasi materi kunci yang sebenarnya |
| Penandatanganan agen | Frame berukuran terlalu besar atau algoritma yang dikembalikan tidak cocok | Batasi input dan validasi kontrak tanda tangan |
| Pengiriman (dispatch) | Penyelesaian yang hilang dapat keliru dianggap sebagai kegagalan yang aman | Laporkan hasil tak diketahui dan larang pengulangan membabi buta |

Tidak semua baris merupakan cacat upstream. Kepercayaan host, lease koneksi, akses file kunci, dan klasifikasi hasil juga memperbaiki atau mengonsolidasikan pembungkus (wrapper) Xec yang lama. Perbedaan ini penting ketika menilai baik asal-usul maupun dampaknya.

## Perubahan kompatibilitas yang disengaja {#intentional-compatibility-changes}

Paket ini tidak memiliki `Server`, `HTTPAgent`, `HTTPSAgent`, jembatan Pageant, atau jembatan Cygwin publik. Paket ini juga tidak mempertahankan cabang kompatibilitas Node lama, PuTTY PPK, tanda tangan SHA1, DSA, CBC/RC4, atau kompresi. Tidak ada jalur impor publik ke dalam engine wire.

Sebagian file protokol privat upstream tetap berupa JavaScript; deklarasi API publik dikelola dalam TypeScript. Paket ini tidak dideskripsikan sebagai penulisan ulang TypeScript secara menyeluruh. Paket ini tidak memiliki dependensi runtime npm eksternal. Tanda tangan IEEE-P1363 native menghilangkan dependensi ASN.1; implementasi bcrypt OpenSSH yang sempit dan beratribusi menggunakan SHA512 native alih-alih TweetNaCl. Sumber yang diwarisi tetap didokumentasikan dalam file lisensi dan provenans.

Server yang memerlukan algoritma yang telah dihapus akan gagal dalam negosiasi. Perbaiki kebijakan server tersebut atau pilih klien lain yang disetujui secara eksplisit; tidak ada fallback kompatibilitas diam-diam.

## Memigrasikan aplikasi {#migrating-an-application}

| Penggunaan sebelumnya | API saat ini |
| --- | --- |
| `new ssh2.Client()` dan callback `ready` | `await new SSHClient().connect(config)` |
| `NodeSSH` Xec dari `@xec-sh/core/ssh` | `SSHClient` dari `@xec-sh/ssh` |
| `execCommand(command)` | `exec(command, options)` |
| Penggabungan `cwd` atau argv tingkat rendah | Core `$.ssh(target).cd(path)` dan tagged template |
| Handle transpor mentah | Metode channel/subsistem/penerusan bertipe |
| Peta koneksi per aplikasi | `SSHConnectionPool` dan lease eksplisit |
| Patch pnpm khusus root | Sumber milik sendiri dan arsip SSH terpublikasi normal |
| Keberhasilan yang disimpulkan setelah pemutusan | Periksa hasil, rekonsiliasi state remote, lalu putuskan |

Verifikator host kustom menerima byte kunci mentah dan mengembalikan boolean atau Promise. Pemilihan hash dan overload callback transpor telah dihapus. Jangan mem-porting `hostVerifier: () => true` demi kepraktisan: sediakan `known_hosts` atau pin yang diverifikasi secara independen.

Tidak ada klaim keunggulan throughput atau waktu startup tanpa pengukuran yang sebanding. Lapisan kepemilikan yang lebih sedikit dan tidak adanya build instalasi native adalah perubahan struktural; latensi aktual bergantung pada runtime, server, dan beban kerja.

## Batasan verifikasi {#verification-boundaries}

Kode sumber mencakup pengujian kripto/kunci/agen/protokol native, fixture server ssh2 independen, regresi koneksi dan pembatalan, serta gerbang konsumen terpaket (packed-consumer gate). Gerbang tersebut harus menginstal arsip Core dan SSH yang persis sedang dirilis, bukan mengemas ulang varian yang tidak terkualifikasi.

Pemeriksaan interoperabilitas runtime dan pengujian sumber tidak menggantikan CI Linux/Windows atau penerimaan artefak terpasang. Gerbang rilis yang berhasil mengkualifikasi byte dan skenario persis tersebut, bukan setiap peer yang mungkin ada atau armada produksi.

## Lihat juga {#see-also}

- [Pustaka SSH](./overview.md)
- [Kepercayaan dan kriptografi](./security.md)
- [Channel dan file](./channels-and-files.md)
- [Rilis terverifikasi](../ops/release.md)
