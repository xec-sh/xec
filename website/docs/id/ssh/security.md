---
title: "Kepercayaan dan kriptografi SSH"
description: "Pahami autentikasi host, algoritma native, dekode kunci terbatas, dan batasan pembersihan lokal."
slug: "/id/docs/ssh/security"
locale: "id"
canonicalId: "ssh/security"
canonicalSha256: "86b0473980dfb158"
---

# Kepercayaan dan kriptografi SSH {#ssh-trust-and-cryptography}

Enkripsi SSH hanya mengautentikasi server ketika kuncinya diperiksa terhadap
sumber tepercaya. Klien secara default menerapkan verifikasi host ketat; menghubungkan ke
server yang tidak dikenal dianggap sebagai kesalahan.

Halaman ini menjelaskan implementasi terpublikasi 0.13.0. Ini adalah kontrak teknis
dan panduan peninjauan, bukan klaim sertifikasi keamanan independen.

## Kepercayaan host {#host-trust}

| Kebijakan | Perilaku |
| --- | --- |
| `strict`, default | Mewajibkan kunci tepercaya yang cocok dan sudah ada |
| `accept-new` | Mencatat kunci yang sebelumnya tidak dikenal; menolak kunci yang berubah atau dicabut |
| `off` | Menonaktifkan autentikasi host secara eksplisit |
| `expectedHostFingerprint` | Mewajibkan pin SHA256 yang diverifikasi secara independen |
| `hostVerifier` | Mendelegasikan keputusan ke pemverifikasi boolean/Promise eksplisit |

Pin dan pemverifikasi kustom tidak dapat digabungkan. Salah satunya menggantikan
keputusan `known_hosts` untuk koneksi tersebut; sistem tidak ikut memeriksa berkas itu
untuk pencabutan. Pemverifikasi kustom harus mengembalikan tepat `true` untuk menerima kunci. Perlakukan `accept-new` sebagai kepercayaan penggunaan
pertama (*trust on first use*), bukan verifikasi independen. Koneksi yang berhasil maupun
`SSHClient.probeHostKey` tidak membuktikan keaslian sidik jari yang diamati.
`off` hanya sesuai untuk fixture sekali pakai yang sengaja tidak diautentikasi.

Berkas kepercayaan default adalah `~/.ssh/known_hosts`; atur `knownHostsPath` untuk menggunakan
berkas milik aplikasi. Entri host OpenSSH polos maupun ter-hash, pola nama host,
negasi, dan entri `@revoked` dikenali. Pencabutan lebih diprioritaskan daripada entri
izin yang juga cocok. Nama host DNS dibandingkan tanpa membedakan huruf besar/kecil.
Sertifikat host dan `@cert-authority` tidak otomatis dipercaya.

Setiap verifikasi membaca berkas terkini. Sebuah pool memvalidasi ulang koneksi
sebelum peminjaman baru. Mengubah kepercayaan tidak menghentikan operasi yang sedang berjalan
dari jarak jauh; aplikasi harus menentukan cara memensiunkan sesi yang sudah aktif.

### Penulisan penggunaan pertama {#first-use-writes}

Penulis `accept-new` memegang `<knownHostsPath>.xec-lock`, membaca ulang berkas kepercayaan,
menambahkan keputusannya, dan menyinkronkan berkas tersebut. Pemverifikasi lain menolak kepercayaan
selama pembaruan tersebut aktif atau belum terselesaikan. Hasil penulisan, sinkronisasi, atau penutupan yang hilang
tetap mempertahankan kunci (*lock*) dan melaporkan `EHOSTKEYSTORE`; tidak ada heuristik TTL atau PID yang mengambil alih kunci tersebut.

Simpan berkas dan kunci yang belum terselesaikan sebagai bukti. Rute pemulihan yang aman adalah
menyiapkan berkas kepercayaan terpisah dengan kunci yang diverifikasi secara independen, lalu
memilihnya secara eksplisit dengan `knownHostsPath`. Menggunakan ulang berkas asli memerlukan kepastian
bahwa penulisnya telah berhenti dan merekonsiliasi entri yang meragukan sebelum melepaskan
kunci persis tersebut. Pustaka ini tidak memiliki API pembukaan kunci atau rekonsiliasi otomatis. Perangkat lunak lain yang menulis
berkas yang sama harus dikoordinasikan secara terpisah; kunci milik Xec bukanlah transaksi di seluruh sistem berkas.

## Kunci dan penandatanganan {#keys-and-signing}

Kunci privat didekodekan, bukan diterima hanya karena teksnya menyerupai PEM.
Penguraian asimetris PEM, penandatanganan, dan verifikasi menggunakan kriptografi `KeyObject`
native. Masukan publik menerima PEM tidak terenkripsi, kontainer kunci privat OpenSSH, baris
kunci publik OpenSSH, dan blob kunci publik SSH biner; masukan DER sembarang bukan
format kunci yang didukung. Kontainer OpenSSH memiliki panjang bidang yang terbatas dan satu kunci privat;
bagian publik dan privatnya harus cocok.

PKCS8 terenkripsi dan PEM terenkripsi lawas ditolak sebelum penguraian kunci native:
beban kerja KDF yang tertanam di dalamnya tidak dibatasi oleh API runtime. Gunakan kontainer OpenSSH
terenkripsi dalam batas di bawah ini, atau agen SSH yang menangani pembukaan kunci
(*unlocking*). PEM menerima satu amplop kunci publik/privat yang cocok dan tidak pernah
meneruskan frasa sandi ke penguraian native. Melabeli ulang data terenkripsi tidak
mengaktifkan dekripsi native. Kebijakan yang sama berlaku untuk validasi, berkas kunci, dan
autentikasi, termasuk penangan autentikasi kustom.

Kunci yang didukung adalah Ed25519, RSA dengan 2048–8192 bit, dan ECDSA P-256/P-384/P-521.
Masukan kunci dibatasi hingga 1 MiB. Kontainer OpenSSH terenkripsi juga membatasi
frasa sandi, salt, dan putaran bcrypt: masing-masing 1024 byte, 16–64 byte, dan maksimal 64 putaran.
Kunci di luar batas ini akan gagal secara eksplisit. Derivasi kunci bcrypt OpenSSH
menggunakan implementasi milik sendiri yang ter-atribusi dengan SHA512 native dan
vektor uji terpublikasi: kripto runtime native tidak mengekspos primitif kontainer tersebut.
Tidak ada paket kripto eksternal atau implementasi SHA JavaScript yang dimuat.

Penandatanganan dan verifikasi ECDSA menggunakan tanda tangan IEEE-P1363 native. Metode
`sign`/`verify` pada kunci yang telah diurai menggunakan `r || s` berlebar tetap: 64, 96, atau 132 byte untuk
P-256, P-384, atau P-521. Protokol mengonversinya satu kali ke/dari bilangan bulat SSH
kanonis. Respons agen menggunakan format wire SSH yang dideklarasikan; klien tidak
menebak format dari byte pertama tanda tangan.

Soket agen dan kontrak `SSHAgent` bertipe mendukung penandatanganan eksternal. Klien
soket bawaan membatasi frame hingga 1 MiB, identitas hingga 256, dan setiap permintaan
soket selama sepuluh detik; algoritma tanda tangan yang dikembalikan harus sesuai dengan permintaan.
`SSHAgent` adalah antarmuka callback yang diimplementasikan oleh aplikasi, bukan konstruktor
publik. Penanda tangan kustom mengelola callback mereka sendiri serta kebijakan hash yang diminta; penerusan
agen juga memerlukan implementasi `getStream` opsional milik mereka. Jembatan Pageant/Cygwin dan penguraian PuTTY PPK bukan bagian
dari klien ini. Pemeriksaan mode POSIX di Windows tidak dapat membuktikan keamanan ACL;
`checkKeyFilePermissions` melaporkan keterbatasan tersebut.

## Negosiasi {#negotiation}

| Lapisan | Kebijakan |
| --- | --- |
| Pertukaran kunci | Curve25519-SHA256; ECDH P-256/P-384/P-521; DH tetap group14-SHA256/group16-SHA512 bila tersedia |
| Tanda tangan host | Ed25519, ECDSA, dan RSA-SHA256/SHA512 |
| Enkripsi paket | AES-128-GCM dan AES-256-GCM |
| Enkripsi paket opsional | OpenSSH ChaCha20-Poly1305 hanya setelah pemeriksaan kapabilitas native dan known-answer |
| Kompresi | `none` |

Klien tidak menawarkan tanda tangan SHA1, DSA, CBC, RC4, AES-CTR yang dinegosiasikan, maupun
kompresi zlib. AES-CTR masih dapat digunakan untuk mendekode kontainer kunci terenkripsi;
ia tidak ditawarkan sebagai cipher transport. Entri `known_hosts` OpenSSH yang di-hash menggunakan
format HMAC-SHA1 yang ditentukan untuk pencarian nama host lokal, bukan tanda tangan jaringan.

OpenSSH ChaCha20-Poly1305 memiliki aturan framing dan nonce yang berbeda dari IETF
ChaCha20-Poly1305. Implementasinya memerlukan ChaCha20 dan Poly1305 mentah secara native;
ia tidak menggantinya dengan API AEAD IETF maupun fallback kripto JavaScript.
Oleh karena itu ketersediaannya bergantung pada runtime. AES-GCM tetap menjadi jalur umum.

Paket diautentikasi sebelum dikirimkan ke pemanggil. Penghitung (*counter*) dicadangkan sebelum callback
dapat menyebabkan penulisan bersarang. Jendela penerimaan, ukuran paket saluran, dan antrean rekey
dibatasi. Klien melakukan rekeying berbasis masa pakai dan menghentikan rekey yang
tidak diakui dalam batas waktunya.

## Cakupan jaminan {#scope-of-the-guarantees}

Enkripsi tidak membuat keluaran jarak jauh menjadi tepercaya atau mengotorisasi penggunaannya sebagai
perintah, jalur, atau keputusan deployment. Terapkan otorisasi di dalam aplikasi
pengonsumsi. Pengakuan SFTP tidak menyediakan transaksi multi-berkas.
Kehilangan transport tidak membuktikan bahwa suatu perintah atau penulisan telah di-rollback.

Regresi protokol native dan pengujian rekan independen menguji jalur yang didukung.
Keduanya tidak membuktikan setiap rekan (*peer*), penyedia FIPS, sistem operasi, atau masukan
berbahaya aman. Bagian [perbandingan](./comparison.md) memisahkan fungsionalitas warisan,
kebijakan baru, kompatibilitas yang dihapus, dan pemeriksaan regresi konkret.

## Lihat juga {#see-also}

- [Koneksi dan kegagalan](./connections.md)
- [Perbandingan dengan ssh2](./comparison.md)
- [Kriptografi Node.js](https://nodejs.org/api/crypto.html)
- [Ekstensi protokol OpenSSH](https://www.openssh.com/specs.html)
