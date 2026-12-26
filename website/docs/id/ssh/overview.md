---
title: "Pustaka SSH"
description: "Gunakan @xec-sh/ssh untuk koneksi bertipe, channel, SFTP, dan penerusan, secara independen dari eksekusi perintah Xec."
slug: "/id/docs/ssh/overview"
locale: "id"
canonicalId: "ssh/overview"
canonicalSha256: "0acf72fb7148b98e"
---

# Pustaka SSH {#ssh-library}

`@xec-sh/ssh` adalah lapisan koneksi dan protokol yang digunakan oleh Xec Core.
Gunakan saat membangun terminal, pengelola file, layanan transfer, atau aplikasi
lain yang perlu memiliki channel SSH secara langsung. Gunakan [target SSH](../targets/ssh/overview.md)
untuk otomasi perintah: Core menambahkan escaping argumen, direktori kerja,
variabel lingkungan, kebijakan sudo, dan hasil eksekusi umum.

**Ketersediaan:** `@xec-sh/ssh` dipublikasikan mulai Xec 0.13.0. Sematkan versi
tersebut atau yang lebih baru saat menggunakan panduan ini. Xec 0.12.0 tidak
berisi paket SSH.

## Mulai dengan satu koneksi {#start-with-one-connection}

Contoh berikut menggunakan agen yang soketnya sudah dikonfigurasi. Sediakan
kunci server yang telah diverifikasi secara independen di `~/.ssh/known_hosts` terlebih dahulu.

```typescript
import { SSHClient } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const ssh = await new SSHClient().connect({
  host: 'build.example.net',
  username: 'builder',
  agent,
  hostKeyChecking: 'strict',
  readyTimeout: 10_000,
});

try {
  const result = await ssh.exec('uname -s', {
    signal: AbortSignal.timeout(10_000),
    maxBuffer: 64 * 1024,
  });
  if (result.code !== 0) throw new Error('The remote command did not exit successfully');
  process.stdout.write(result.stdout);
} finally {
  ssh.dispose();
}
```

`exec` menerima string perintah lengkap yang diinterpretasikan oleh server jarak jauh.
Ini tidak meng-escape teks sembarang yang disisipkan ke dalam string tersebut.
Lebih baik gunakan tagged template milik Core untuk argumen dinamis. Keluaran
yang dikembalikan mempertahankan spasi kosong. Status keluar bukan nol dari server
jarak jauh adalah sebuah hasil; hilangnya konfirmasi penyelesaian akan me-reject
dengan error hasil-tidak-diketahui (unknown-outcome) yang eksplisit.

## Pilih API yang memiliki kontrak {#choose-the-owning-api}

| Kebutuhan | Titik masuk publik |
| --- | --- |
| Menjalankan perintah dengan argumen ter-escape dan hasil umum | `$` dari `@xec-sh/core` |
| Memiliki koneksi beserta channel-nya | `SSHClient` dari `@xec-sh/ssh` |
| Berbagi koneksi terautentikasi dengan kapasitas terbatas | `SSHConnectionPool` |
| Memeriksa kunci tanpa terhubung | `SSHKeyValidator` |
| Memeriksa atau memelihara kepercayaan host eksplisit | `KnownHostsVerifier` dan `sshHostFingerprint` |
| Mengimplementasikan penandatanganan yang dikendalikan aplikasi | `SSHAgent` |
| Mengorkestrasi deployment dan alur kerja yang dapat dipulihkan | `@xec-sh/ops` |

Paket ini memiliki autentikasi, kepercayaan host, multiplexing, batas channel,
SFTP, penerusan, dan pembersihan transport. Core memakai implementasi ini alih-alih
mempertahankan pool kedua atau pembungkus protokol. Internal protokol tidak memiliki
ekspor paket publik.

## Kontrak runtime {#runtime-contract}

Batas minimum Node.js adalah 20.19.0. Implementasinya menggunakan ESM serta API
standar `node:crypto`, `node:net`, `node:fs`, dan `node:stream`. Paket ini tidak
mengandung addon C++, dependensi NAN, kripto WASM, atau kompilasi saat instalasi.

Bun dan Deno menggunakan API kompatibilitas Node mereka dan memerlukan kualifikasi
interoperabilitas untuk rilis yang digunakan. Ketersediaan algoritma dideteksi
dari kapabilitas runtime aktual, bukan disimpulkan dari nomor versi. Kapabilitas
yang tidak tersedia akan menghapus algoritma tersebut dari negosiasi; hal ini tidak
memilih pengganti yang lebih lemah.

Ini adalah pustaka klien. Paket ini tidak mengekspos server SSH, tidak mereproduksi
interpreter file konfigurasi OpenSSH, ataupun mengimplementasikan transport SSH
browser. Pengujian implementasi privat bukanlah sertifikasi untuk setiap sistem
operasi atau server.

## Lihat juga {#see-also}

- [Koneksi dan kegagalan](./connections.md)
- [Channel dan file](./channels-and-files.md)
- [Kepercayaan dan kriptografi](./security.md)
- [Perbandingan dan migrasi dari ssh2](./comparison.md)
