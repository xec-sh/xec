---
sidebar_position: 2
title: "Autentikasi SSH"
description: "Mengonfigurasi kunci, agen, kata sandi, dan kepercayaan host yang ketat melalui kontrak koneksi SSH Xec bersama."
slug: "/id/docs/targets/ssh/authentication"
locale: "id"
canonicalId: "targets/ssh/authentication"
canonicalSha256: "58ff14a24982d742"
---

# Autentikasi SSH {#ssh-authentication}

## Ikhtisar {#overview}

API Xec 0.13.0 yang diterbitkan menggunakan satu `SSHConnectionConfig` dari `@xec-sh/ssh`.
Core menerima kebijakan koneksi tersebut di `$.ssh(...)`. Autentikasi dapat menggunakan
konten atau jalur kunci privat, kata sandi, agen, atau penangan
keyboard-interactive. Autentikasi host merupakan persyaratan terpisah dan secara bawaan menggunakan
verifikasi known-host yang ketat.

## Autentikasi Kunci Privat {#private-key-authentication}

`privateKey` berisi kunci, sedangkan `privateKeyPath` menyebutkan nama berkas. Berikan salah satu
dari bidang tersebut, bukan keduanya. API sistem berkas tidak memperluas `~`; buat jalur absolut
yang relatif terhadap direktori home:

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
    passphrase: process.env.SSH_KEY_PASSPHRASE,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

Kontainer OpenSSH dan kunci PEM tanpa enkripsi menggunakan dekoder yang sama untuk validasi
dan autentikasi. PEM/PKCS8 terenkripsi ditolak sebelum penguraian asli; gunakan
kunci OpenSSH terenkripsi terbatas atau agen SSH sebagai gantinya. Algoritma yang didukung serta batasan ukuran/kerja didokumentasikan dalam
[kepercayaan dan kriptografi](../../ssh/security.md#keys-and-signing). PuTTY PPK dan
kunci DSA lama ditolak.

### Memvalidasi Kunci Sebelum Digunakan {#validating-a-key-before-use}

Gunakan paket SSH ketika formulir pengaturan atau alat penyediaan memerlukan pemeriksaan
sebelum terhubung. Validasi tidak mengautentikasi host atau mengizinkan penggunaan
kunci.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SSHKeyValidator } from '@xec-sh/ssh';

const keyPath = join(homedir(), '.ssh', 'id_ed25519');
const result = await SSHKeyValidator.validateKeyFile(keyPath);
if (!result.isValid) throw new Error(result.issues.join('; '));

const access = await SSHKeyValidator.checkKeyFilePermissions(keyPath);
if (!access.isSecure) throw new Error(access.issues.join('; '));
```

`validatePrivateKey` dan `validatePublicKey` bersifat asinkron dan mendekode materi
kunci yang sebenarnya. `validateSSHOptions` memeriksa input koneksi dan keberadaan
metode autentikasi yang eksplisit. Autentikasi mengurai kunci satu kali; pool
tidak mengurainya ulang secara terpisah sebelum menyerahkannya ke transpor.

Pemeriksaan izin tidak bergantung pada validasi kriptografi. Pemeriksaan POSIX
menolak akses grup/lainnya dan memerlukan berkas reguler yang dapat dibaca pemilik. Perlindungan
ACL Windows memerlukan pemeriksaan yang sesuai dengan platform dan dilaporkan sebagai tidak didukung
oleh pembantu POSIX.

## Autentikasi Kata Sandi {#password-authentication}

Wajibkan kredensial sebelum membangun target, dan jauhkan dari
argumen perintah dan diagnostik:

```typescript
import { $ } from '@xec-sh/core';

const password = process.env.SSH_PASSWORD;
if (!password) throw new Error('Provide SSH_PASSWORD through the credential provider');
try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    password,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

Untuk agen, berikan jalur soketnya atau implementasi `SSHAgent` bertipe.
Meneruskan agen memberi sisi jarak jauh akses ke kemampuan penandatanganannya;
aktifkan `agentForward` hanya untuk target yang dituju. `authHandler` mengontrol urutan
autentikasi eksplisit; `tryKeyboard` dan `onKeyboardInteractive`
menangani tantangan interaktif.

## Verifikasi Kunci Host {#host-key-verification}

| Konfigurasi | Efek |
| --- | --- |
| `hostKeyChecking: 'strict'` | Bawaan: menolak kunci yang tidak dikenal, berubah, atau dicabut |
| `hostKeyChecking: 'accept-new'` | Mencatat kunci yang tidak dikenal secara eksplisit; menolak perubahan dan pencabutan |
| `hostKeyChecking: 'off'` | Menonaktifkan autentikasi host secara eksplisit |
| `expectedHostFingerprint` | Mewajibkan sidik jari SHA256 yang terverifikasi secara independen |
| `hostVerifier` | Menerapkan pemverifikasi boolean/Promise kunci mentah yang disediakan aplikasi |

Atur `knownHostsPath` untuk berkas kepercayaan eksplisit; jika tidak, klien menggunakan
`~/.ssh/known_hosts`. Jangan menggabungkan pin dengan pemverifikasi kustom. Opsi
`hostHash` lama ditolak. Batasan algoritma didukung tetapi tidak dapat
mengaktifkan algoritma yang tidak didukung oleh kebijakan runtime atau paket.

Penolakan autentikasi atau kunci host tidak dicoba ulang secara otomatis. Kunci baru
yang diamati melalui `probeHostKey` tetap tidak tepercaya hingga diverifikasi secara
independen. Untuk perilaku pemulihan penulisan penggunaan pertama dan pencabutan, lihat
[kepercayaan host](../../ssh/security.md#host-trust).

## Praktik Terbaik Keamanan {#security-best-practices}

Sediakan kepercayaan host sebelum koneksi produksi. Simpan kunci privat dan
kata sandi di penyedia kredensial yang sesuai. Utamakan agen atau kunci dengan
otoritas minimum yang diperlukan. Hindari meneruskan agen ketika operasi
jarak jauh dapat menggunakan kredensial khusus.

Rotasi kunci mengubah identitas autentikasi pool. Kepercayaan host diperiksa ulang
sebelum koneksi yang di-cache dipinjamkan kembali, tetapi sesi aktif tidak dicabut
dari jarak jauh oleh penyuntingan berkas. Hentikan sesi tersebut sesuai kebijakan
otorisasi aplikasi.

Login SSH dan sudo adalah batasan yang berbeda: pengiriman kredensial sudo dijelaskan
dalam [keamanan sudo](./sudo-security.md).

## Dokumentasi Terkait {#related-documentation}

- [Pustaka SSH](../../ssh/overview.md)
- [Konfigurasi koneksi](./connection-config.md)
- [Shell interaktif dan pin host](./interactive-shell.md)
- [Kepercayaan dan kriptografi](../../ssh/security.md)
