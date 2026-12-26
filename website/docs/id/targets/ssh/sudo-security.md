---
sidebar_position: 6
title: "Penanganan Kata Sandi Sudo yang Aman"
description: "Cara adapter SSH mengirimkan kata sandi sudo, dan sifat keamanan nyata dari setiap metode"
slug: "/id/docs/targets/ssh/sudo-security"
locale: "id"
canonicalId: "targets/ssh/sudo-security"
canonicalSha256: "d11210b407d06d3a"
---

# Penanganan Kata Sandi Sudo yang Aman {#secure-sudo-password-handling}

## Ringkasan {#overview}

Menetapkan `sudo` pada perintah SSH membungkus *seluruh* perintah di dalam `sudo` (atau `sudo -u <user>`) — jangan menulis `sudo` di dalam string perintah itu sendiri, dan jangan meneruskan perintah sebagai argumen terpisah ke `$.ssh()`: target adalah satu-satunya argumen yang diterima `$.ssh()`, dan perintahnya berasal dari *tagged template*.

```typescript
await $.ssh({
  host: 'server.example.com',
  username: 'user',
  sudo: {
    enabled: true,
    password: process.env['SUDO_PASSWORD'],
    passwordMethod: 'secure',
  },
})`apt-get update`;
```

`sudo` hanya dapat ditetapkan pada pemanggilan awal `$.ssh({...})` (bentuk objek) — tidak ada metode berantai `.sudo(...)` untuk menambahkannya belakangan seperti halnya `.env()` atau `.timeout()`, dan bentuk ringkas string (`$.ssh('user@host')`) tidak memiliki tempat untuk menyatakannya.

## Metode Kata Sandi {#password-methods}

`sudo.passwordMethod` memilih cara kata sandi mencapai `sudo` pada host jarak jauh. Perilaku nyata, terverifikasi terhadap `packages/core/src/adapters/ssh/index.ts`:

### `'secure'` (direkomendasikan) {#secure-recommended}

Menulis skrip askpass sekali pakai ke `/tmp/.xec-askpass-<random>` pada host **jarak jauh** melalui heredoc, menjalankan `chmod 700`, menjalankan perintah melalui `SUDO_ASKPASS=<path> sudo -A`, lalu menghapus skrip dan mempertahankan kode keluar asli perintah — semuanya dalam satu perjalanan bolak-balik (*round trip*). Kata sandi tidak pernah muncul pada keluaran `ps`/daftar proses di host jarak jauh.

```typescript
await $.ssh({ host: 'server.example.com', username: 'deploy', sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' } })`systemctl restart nginx`;
```

### `'stdin'` (default ketika kata sandi ditetapkan) {#stdin-default-when-a-password-is-set}

Menyalurkan kata sandi ke `sudo -S` dengan `printf`: `printf '%s\n' <password> | sudo -S sh -c '<command>'`. Adapter mencatat `console.warn` yang merekomendasikan `'secure'` sebagai gantinya. Kata sandi disematkan di dalam perintah shell jarak jauh. Utamakan `secure` untuk pengiriman kata sandi.

### `'echo'` {#echo}

Pada implementasi saat ini, opsi ini mengeksekusi jalur `printf ... | sudo -S` yang persis sama dengan `'stdin'` — tidak ada perbedaan perilaku di antara keduanya. Opsi ini ada semata-mata sebagai nilai yang diterima demi kompatibilitas mundur; utamakan `'stdin'` atau, lebih baik lagi, `'secure'`.

### `'askpass'` {#askpass}

Menggunakan skrip askpass privat beracak dan jalur pembersihan yang sama dengan `'secure'`.

### Tanpa `password` yang ditetapkan {#no-password-set}

Jika `sudo.enabled` bernilai `true` tetapi tidak ada `password` yang diberikan, perintah dijalankan sebagai `sudo sh -c '<command>'` biasa tanpa pengiriman kata sandi sama sekali. Cara ini hanya berhasil jika akun tersebut memiliki hak sudo `NOPASSWD` pada target, karena tidak ada terminal interaktif pada saluran exec SSH bagi `sudo` untuk meminta kata sandi.

## Menjalankan sebagai Pengguna Tertentu {#running-as-a-specific-user}

```typescript
await $.ssh({
  host: 'db.example.com', username: 'deploy',
  sudo: { enabled: true, user: 'postgres', password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' },
})`psql --version`;
```

menghasilkan `sudo -u postgres sh -c '<command>'`. Nama pengguna divalidasi terhadap `[A-Za-z0-9._][A-Za-z0-9._-]*` (maksimal 32 karakter) sebelum mencapai baris perintah jarak jauh — nilai seperti `root; rm -rf /` langsung ditolak alih-alih dikutip lalu gagal secara diam-diam.

## Menetapkan Default untuk Setiap Perintah {#setting-a-default-for-every-command}

Untuk menghindari pengulangan `sudo` pada setiap pemanggilan, konfigurasikan sekali pada adapter alih-alih per perintah:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      sudo: { enabled: false, method: 'secure-askpass' }, // per-command sudo.enabled still overrides this
    },
  },
});
```

Pada tingkat konfigurasi adapter ini, nama kolomnya adalah `method` (bukan `passwordMethod`), dan kolom ini juga menerima `'secure-askpass'` sebagai alias untuk `'secure'` — keduanya menempuh jalur kode yang sama seperti dijelaskan di atas. Tipe `sudo.passwordMethod` per perintah hanya mengekspos `'secure'`.

## `SecurePasswordHandler` {#securepasswordhandler}

`SecurePasswordHandler` (`packages/core/src/adapters/ssh/secure-password.ts`) adalah penyimpan kredensial serbaguna di memori: kelas ini mengenkripsi nilai yang Anda berikan menggunakan AES-256-GCM, dapat menulis skrip askpass *lokal*, dan menolkan (*zero*) buffernya pada `dispose()`. Kelas ini **bukan** komponen yang membangun skrip askpass jarak jauh untuk metode sudo SSH `'secure'` yang dijelaskan di atas — metode tersebut menyusun skripnya langsung di host jarak jauh melalui heredoc shell. `sudo.secureHandler` menerima instans `SecurePasswordHandler` demi kompatibilitas ke depan, tetapi memberikannya saat ini tidak berpengaruh pada perilaku sudo SSH.

API nyatanya yang berfungsi:

```typescript
import { SecurePasswordHandler } from '@xec-sh/core';

const handler = new SecurePasswordHandler();
handler.storePassword('id', 'secret');
const value = handler.retrievePassword('id'); // 'secret'
await handler.cleanup(); // wipes memory and any local temp files it created
```

Tersedia juga: metode statis `SecurePasswordHandler.maskPassword(command, password)` untuk menyamarkan kata sandi dari string sebelum dicatat ke log, serta helper statis `generatePassword(length?)` / `validatePassword(password)`. Tidak ada `getPassword(service)`, `promptPassword()`, ataupun integrasi keychain — kelas ini tidak membaca dari atau meminta input pada sesi interaktif.

## Pertimbangan Keamanan {#security-considerations}

1. Paparan daftar proses: `'stdin'`/`'echo'` memaparkan kata sandi secara singkat kepada proses apa pun yang dapat membaca tabel proses jarak jauh selama pipe berlangsung; `'secure'` tidak.
2. Riwayat shell: tidak satu pun dari metode ini menuliskan kata sandi ke berkas riwayat shell jarak jauh, karena kata sandi disalurkan lewat pipe atau dibaca dari skrip alih-alih diketik sebagai argumen perintah.
3. Pembersihan: `'secure'` menghapus skrip sementaranya tanpa syarat, termasuk ketika perintah yang dibungkus mengalami kegagalan.
4. Utamakan kunci SSH ditambah entri sudoers `NOPASSWD` untuk skenario yang sepenuhnya otomatis daripada meneruskan kata sandi sudo sama sekali.

## Pemecahan Masalah {#troubleshooting}

- **"sudo: no askpass program specified"** — pastikan akun jarak jauh dapat membuat dan mengeksekusi skrip askpass sementara privatnya.
- **Perintah tampak berhasil tetapi tidak melakukan apa pun** — periksa bahwa perintah tidak dimulai dengan `sudo`; membungkus perintah yang sudah berawalan `sudo` menjalankan `sudo sh -c 'sudo …'`, yang biasanya tetap berjalan tetapi bukan yang dimaksud dan menggandakan jalur permintaan kata sandi.
- **Berhasil secara interaktif melalui `ssh` tetapi gagal melalui Xec** — perintah sudo di sini berjalan melalui saluran exec non-interaktif; apa pun yang bergantung pada TTY (permintaan kata sandi interaktif, kebijakan `sudo` yang mewajibkannya) memerlukan `passwordMethod: 'secure'` atau entri `NOPASSWD`, bukan kata sandi biasa.

## Lihat Juga {#see-also}

- [Ringkasan SSH](./overview.md) - kolom `sudo` dalam konteksnya
- [Autentikasi](./authentication.md) - kredensial tingkat koneksi (urusan yang berbeda dari kata sandi sudo)
- [Konfigurasi Koneksi](./connection-config.md) - konfigurasi tingkat adapter melalui `configure()`
