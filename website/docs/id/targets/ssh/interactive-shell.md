---
sidebar_position: 8
title: "Shell SSH Interaktif"
description: "Gunakan koneksi SSHClient Xec yang ada untuk PTY interaktif tersemat dengan pembatalan dan permintaan shell terbatas."
slug: "/id/docs/targets/ssh/interactive-shell"
locale: "id"
canonicalId: "targets/ssh/interactive-shell"
canonicalSha256: "452cbfc9c8cd3203"
---

# Shell SSH Interaktif {#interactive-ssh-shells}

Impor implementasi SSH yang ada secara langsung saat membangun terminal interaktif:

```typescript
import { SSHClient, sshHostFingerprint } from '@xec-sh/ssh';
```

Paket 0.13.0 yang dipublikasikan ini memiliki klien dan pool yang sama yang
digunakan oleh adapter SSH milik Core. Lihat [panduan pustaka](../../ssh/overview.md)
untuk batasan publiknya.

## Sematkan host sebelum mengirim kredensial {#pin-the-host-before-sending-credentials}

`SSHClient.probeHostKey({ host, port?, timeoutMs?, signal? })` mengamati sidik
jari host SHA256 tanpa melakukan autentikasi. Nilai yang diamati bersifat tidak
tepercaya sampai dibandingkan dengan sumber independen. `sshHostFingerprint(rawPublicKey)`
menghitung sidik jari berformat OpenSSH yang sama dari kunci publik biner; baris
teks authorized key harus didekode dari base64 terlebih dahulu.

Berikan sidik jari yang telah diverifikasi sebelumnya ke `connect`:

```typescript
import { SSHClient } from '@xec-sh/ssh';

const privateKey = process.env.SSH_PRIVATE_KEY;
const fingerprint = process.env.SSH_HOST_FINGERPRINT;
if (!privateKey || !fingerprint) throw new Error('Provide a private key and independently verified fingerprint');
const ssh = new SSHClient();
try {
  await ssh.connect({
    host: 'edge-1.example.com',
    username: 'operator',
    privateKey,
    expectedHostFingerprint: fingerprint,
    readyTimeout: 20_000,
    signal: AbortSignal.timeout(20_000),
  });
  const shell = await ssh.requestShell(
    { term: 'xterm-256color', cols: 100, rows: 30 },
    { timeoutMs: 15_000 },
  );
  shell.on('data', (bytes: Buffer) => process.stdout.write(bytes));
  shell.stderr.on('data', (bytes: Buffer) => process.stderr.write(bytes));
  shell.setWindow(40, 120, 0, 0); // rows, columns, pixel height, pixel width
  shell.write("printf 'connected\\n'\n");
  await new Promise<void>((resolve, reject) => {
    shell.once('close', () => resolve());
    shell.once('error', reject);
    shell.end('exit\n');
  });
} finally {
  ssh.dispose(true);
}
```

Wajibkan kedua nilai konfigurasi sebelum menggunakan contoh ini. Tanpa penyematan
(pin), klien secara default menggunakan verifikasi known-host yang ketat. Jangan
langsung menetapkan hasil `probeHostKey()` ke pin tepercaya tanpa verifikasi independen.

Pin yang tidak cocok akan gagal sebelum autentikasi dengan `EHOSTKEY`.
`expectedHostFingerprint` tidak dapat digabungkan dengan `hostVerifier` kustom;
keduanya meng-hash kunci mentah. Opsi `hostHash` lama ditolak. Pengguna adapter
yang ada dapat mempertahankan `hostKeyChecking` dan `knownHostsPath`: kebijakan
kepercayaan ikut serta dalam kunci pool dan dipertahankan saat menyambung ulang.

## Siklus hidup dan penanganan byte {#lifecycle-and-byte-handling}

`connect` menerima sinyal abort untuk penyiapan koneksi. `requestShell` menerima
`{ timeoutMs, signal }` miliknya sendiri; batas waktu defaultnya adalah 15 detik.
Timeout, abort, atau koneksi tertutup akan me-reject permintaan, menghapus
listener-nya, dan menghancurkan channel yang datang terlambat. Opsi-opsi ini
membatasi penyiapan; pemanggil memiliki masa hidup shell yang sudah terbentuk.

`dispose()` meminta pemutusan koneksi secara anggun (graceful) dan memiliki
fallback satu detik. `dispose(true)` segera menghancurkan koneksi. Selalu lakukan
dispose ketika pemilik pergi atau kehilangan otorisasi. Perintah interaktif
tidak boleh diputar ulang secara otomatis setelah kegagalan koneksi.

Pertahankan keluaran terminal sebagai byte hingga mencapai dekoder streaming atau
emulator terminal. Gunakan backpressure milik channel saat menerima masukan.
Aplikasi yang mengekspos API ini secara jarak jauh juga harus mengimplementasikan
otorisasi, penyimpanan kepercayaan host, batas sesi per pemilik, batas keluaran,
batas waktu pemutusan koneksi, dan audit. Layanan terminal Omnitron adalah salah
satu konsumennya; urusan control-plane tersebut tidak termasuk dalam implementasi
transport Xec.
