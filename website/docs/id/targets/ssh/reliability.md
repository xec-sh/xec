---
sidebar_position: 8
title: "Keandalan dan kepemilikan SSH"
description: "Xec memiliki kebijakan koneksi, operasi terbatas, dan pelaporan kegagalan yang tidak ambigu."
slug: "/id/docs/targets/ssh/reliability"
locale: "id"
canonicalId: "targets/ssh/reliability"
canonicalSha256: "bc489996c07a4235"
---

# Keandalan dan kepemilikan SSH {#ssh-reliability-and-ownership}

Gunakan `@xec-sh/core` untuk operasi yang berorientasi pada target dan `@xec-sh/ssh` ketika aplikasi membutuhkan saluran interaktif atau klien SFTP lengkap. Tipe publik, adaptor autentikasi, dan siklus hidup operasi dimiliki oleh Xec. Aplikasi mengimpor paket SSH milik Xec beserta kontraknya; protokol privatnya diturunkan dari ssh2. Tidak diperlukan executable SSH sistem atau tipe transport terpisah. Halaman ini menjelaskan API 0.13.0 yang telah dipublikasikan.

## Perintah dan hasil yang tidak pasti {#commands-and-uncertain-outcomes}

Perintah yang berhasil memerlukan status keluar atau sinyal serta pengiriman saluran yang selesai. Saluran yang ditutup tanpa keduanya gagal dengan `EXECUTION_OUTCOME_UNKNOWN`, `kind: 'outcome-unknown'`, dan `recoverable: false`. Hal yang sama berlaku ketika koneksi atau konfirmasi (acknowledgement) terputus setelah perintah dikirim. Baik adaptor maupun `.retry()` tidak mengulang operasi tersebut. Ini mencegah eksekusi deployment atau perubahan basis data dua kali hanya karena balasannya hilang.

Pembentukan koneksi dapat dicoba ulang sebelum pengiriman perintah. Penolakan pembukaan saluran yang eksplisit dapat dicoba ulang dalam anggaran terbatas karena perintah belum dimulai. Setelah eksekusi mungkin telah dimulai, pemulihan memerlukan pemeriksaan efeknya atau penggunaan ID operasi tingkat aplikasi dan bukti penerimaan yang tahan lama.

`SSHClient.exec` membatasi output yang ditahan hingga 10 MiB per stream secara default. Konfigurasikan `maxBuffer`, atau gunakan `collectStdout: false` / `collectStderr: false` bersama konsumen streaming. Output UTF-8 didekodekan setelah perakitan paket; input `Buffer` mempertahankan byte aslinya. `AbortSignal` membatalkan pekerjaan yang mengantre maupun yang sedang berjalan. Hal ini tidak menjamin bahwa proses jarak jauh atau turunannya telah berhenti.

## Transfer berkas terkelola {#managed-file-transfers}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'storage.example.com', username: 'deploy', hostKeyChecking: 'strict' });
const controller = new AbortController();
await remote.downloadDirectory('/srv/assets', './assets', {
  signal: controller.signal,
  timeoutMs: 15_000,
  operationTimeoutMs: 30_000,
  maxPendingRequests: 64,
  concurrency: 4,
  validate: path => !path.endsWith('.tmp'),
});
```

Opsi permintaan yang sama berlaku untuk `uploadFile`, `downloadFile`, dan `uploadDirectory`. `timeoutMs` membatasi pembukaan subsistem; `operationTimeoutMs` mengukur ketidakaktifan permintaan. Kemajuan transfer memperbarui tenggat ketidakaktifan. Pembatalan atau permintaan yang macet menutup subsistem SFTP tersebut dan menyelesaikan seluruh operasi yang tertunda, tanpa menutup saluran SSH lain yang tidak terkait. Stream menghormati backpressure konsumen; writer diam yang sudah dibuka tidak mengalami timeout hanya karena pemanggil belum memasok data lagi.

Nilai defaultnya adalah 15 detik untuk membuka subsistem, 30 detik tanpa kemajuan permintaan, dan 256 permintaan/stream tertunda per subsistem. Operasi berkas menahan koneksi dari pool hingga pembersihan; penggusuran idle-pool tidak dapat mengganggunya. Batch yang gagal berhenti mengirimkan pekerjaan baru dan mengosongkan pekerjaan yang sudah dikirim sebelum melepaskan subsistemnya. Transfer direktori tingkat tinggi menolak pada transfer yang tidak lengkap alih-alih secara diam-diam menganggap penyalinan parsial sebagai keberhasilan.

Penulisan yang terputus melaporkan hasil yang tidak diketahui: byte mungkin sudah ada di tujuan. Transfer bukanlah penggantian atomik, snapshot, transaksi yang dapat dilanjutkan, atau replikasi lintas server otomatis. Verifikasi atau hapus tujuan parsial sesuai kebijakan aplikasi sebelum mencoba ulang. Berkas tersembunyi dan direktori kosong disertakan; tautan simbolik dan berkas khusus tidak disalin. Nama direktori yang diunduh yang mengandung pemisah jalur akan ditolak. Pemanggil tetap harus memilih tujuan lokal yang tepercaya: helper ini bukanlah sandbox sistem berkas dan tidak melindungi direktori lokal yang dimodifikasi secara bersamaan dari penggantian symlink.

## Koneksi dan reverse listener {#connections-and-reverse-listeners}

`connectionPool.maxConnections` membatasi koneksi siap pakai **dan handshake yang sedang berlangsung** (default 10). Perintah, transfer, dan tunnel lokal memperoleh lease sebelum koneksi dapat digusur. Pada kapasitas penuh, Xec dapat mengganti koneksi yang diam; jika semua slot sibuk, operasi baru gagal dengan `ENOBUFS`. Batalkan atau selesaikan pekerjaan, atau tingkatkan anggarannya secara eksplisit. Menonaktifkan penggunaan ulang tetap melacak koneksi, menerapkan anggaran, dan menutupnya setelah operasi terakhir. `dispose()` bersifat terminal dan membatalkan handshake yang tertunda; buat adaptor baru untuk siklus hidup baru.

Diagnostik pool menghitung koneksi dengan lease aktif sebagai aktif dan koneksi tanpa lease sebagai diam (idle). Keepalive protokol SSH memeriksa keaktifan tanpa menjalankan perintah pada target. Koneksi diam yang kedaluwarsa dan status penguncian per targetnya akan diambil kembali; pembersihan tidak dapat melepaskan antrean kunci yang aktif.

Reverse tunnel memiliki **koneksi khusus tersendiri**, menggunakan target, kredensial, verifikasi host, dan anggaran koneksi yang sama dengan operasi lain. Ini mengisolasi permintaan SSH global yang tidak pasti dari perintah dan transfer. `reverseTunnel({ remotePort: 0, localPort: 3000, timeoutMs: 15_000, signal })` menunggu port yang dikonfirmasi server. `timeoutMs` membatasi konfirmasi alokasi setelah autentikasi; `readyTimeout` koneksi membatasi autentikasi. Pembatalan berlaku untuk pembentukan koneksi dan alokasi, bukan tunnel yang sudah dikembalikan; tutup tunnel tersebut secara eksplisit.

`SSHClient.forwardIn(address, port, onConnection, request)` dan `forwardInStreamLocal(path, onConnection, request)` menggunakan tenggat konfirmasi default 15 detik yang sama. Penolakan server secara eksplisit membuat koneksi tingkat rendah tetap dapat digunakan ulang. Batas waktu, pemutusan, atau pembatalan setelah pengiriman melaporkan `SSH_OUTCOME_UNKNOWN` (dipetakan ke `EXECUTION_OUTCOME_UNKNOWN` oleh Core) dan membatalkan validitas koneksi tersebut, karena listener mungkin sudah ada di sisi jarak jauh dan balasan global SSH tidak memiliki ID permintaan. Balasan yang terlambat tidak dapat menghidupkan kembali listener. Pemanggil tingkat rendah yang berbagi klien harus memperhitungkan kegagalan tingkat koneksi ini; gunakan klien khusus untuk reverse listener.

`close()` yang berhasil menunggu konfirmasi pelepasan ikatan (unbind). Jika unbind ditolak atau habis waktunya, handle tetap dimiliki dan penutupan dapat dicoba ulang. `closed` juga terselesaikan saat transport menghilang; itu melepaskan **kepemilikan lokal**, bukan bukti pembersihan jarak jauh seketika selama partisi jaringan. Jangan mengulang alokasi dengan hasil yang tidak diketahui secara membabi buta.

## Klien interaktif dan lanjutan {#interactive-and-advanced-clients}

```typescript
import { SSHClient, type SFTPClient, type SSHChannel } from '@xec-sh/ssh';

const ssh = await new SSHClient().connect({
  host: 'storage.example.com', username: 'deploy',
  agent: process.env['SSH_AUTH_SOCK'], hostKeyChecking: 'strict',
});
try {
  ssh.connection?.once('close', () => console.error('SSH connection closed'));
  await ssh.withSFTP(async (sftp: SFTPClient) => {
    await new Promise<void>((resolve, reject) => sftp.stat('/srv/assets', error => error ? reject(error) : resolve()));
  }, { operationTimeoutMs: 10_000 });
  await ssh.withShell(async (channel: SSHChannel) => {
    channel.setWindow(40, 120, 0, 0);
    await new Promise<void>((resolve, reject) => {
      channel.once('close', () => resolve()); channel.once('error', reject);
      channel.end('exit\n');
    });
  }, { term: 'xterm-256color' });
} finally { ssh.dispose(); }
```

Klien menyediakan shell, exec, subsistem, penerusan TCP dan soket Unix, penerusan balik (reverse forwarding), stream/handle/metadata/ekstensi SFTP, autentikasi keyboard-interactive, pin kunci host, dan agen kustom. Impor `SSHAgent` untuk mengimplementasikan penanda tangan berbasis perangkat keras atau yang dikendalikan aplikasi; Xec menyesuaikannya ke transportnya. `connection` hanya mengekspos event siklus hidup. Ganti pemanggilan transport langsung dengan `requestSubsystem`, `setNoDelay`, `denyNewSessions`, `requestSFTP`, metode penerusan, atau metode perintah. Buang (dispose) klien yang ada sebelum menghubungkannya ke host lain. Pemanggilan langsung `SSHAdapter.tunnel` dan `reverseTunnel` memerlukan argumen target eksplisit; gunakan `$.ssh(target).tunnel(...)` untuk pengikatan target otomatis. Menjalankan perintah sebelumnya tidak lagi memilih tujuan penerusan.

Gunakan `stat` untuk membedakan berkas yang hilang dari kesalahan koneksi. Callback `exists` kompatibilitas juga menyediakan error opsional sebagai argumen keduanya. Boolean negatif saja tidak dapat memastikan bahwa suatu berkas tidak ada.

## Satu kontrak koneksi {#one-connection-contract}

`$.ssh(...)`, target `SSHAdapter`, dan `SSHClient.connect(...)` berbagi `SSHConnectionConfig` milik Xec. Soket agen dan objek `SSHAgent` biasa, handler keyboard-interactive, sidik jari host eksplisit, algoritma, dan pembatalan handshake tidak memerlukan impor pustaka transport. Pengaturan default adaptor memberikan kebijakan umum; opsi target yang ditentukan menimpanya.

```typescript
import { $ } from '@xec-sh/core';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const host = $.ssh({
  host: 'build.example.net',
  username: 'builder',
  agent,
  expectedHostFingerprint: 'SHA256:replace-with-an-independently-verified-pin',
  readyTimeout: 10_000,
});
await host`uname -s`;
```

Identitas pool mencakup kebijakan koneksi yang efektif, termasuk identitas agen/callback dan batasan algoritma. Berkas kunci dibaca sebelum akuisisi, sehingga byte kunci yang dirotasi tidak dapat meminjam koneksi sebelumnya. Soket yang disediakan tetap bersifat eksklusif. Peminjaman yang dibatalkan tidak dapat memperoleh soket terautentikasi yang sudah ada. Batas waktu perintah membatalkan salurannya; kegagalan berulang memensiunkan koneksi setelah penggunanya yang tersisa selesai. Kepercayaan host saat ini divalidasi ulang sebelum setiap penggunaan ulang; mencabut agen atau otoritas tidak secara retroaktif menghentikan operasi yang aktif. Buang sesi-sesi tersebut sesuai kebijakan aplikasi.

## Transport milik sendiri dan artefak rilis {#transport-patches-and-release-artifacts}

Protokol dan siklus hidup tingkat rendah dimiliki oleh @xec-sh/ssh. Core mendelegasikan ke paket tersebut; patch dependensi khusus root, bundling transport, dan salinan prepack khusus telah dihapus. Lihat [perbandingan](../../ssh/comparison.md) untuk asal sumber, perbaikan spesifik, dan perubahan kompatibilitas yang disengaja.

Gerbang rilis SSH memasang arsip Core dan SSH persis seperti yang diterima untuk publikasi serta memeriksa API publik, deklarasi ketat, dan perilaku peer yang bermusuhan. Dalam checkout pengembangan, perintah yang sama dapat memaketkan build yang ada sekali saja. Persiapan rilis menyediakan berkas yang sudah dipaketkan; penerimaan tidak membangun ulang atau memaketkan ulang berkas tersebut. Pemeriksaan jaringan sintetis menggunakan loopback dan tenggat waktu eksternal, tanpa Docker atau kredensial aplikasi yang aktif.

## Verifikasi dan batasan {#verification-and-limits}

Pengujian protokol native menguji kriptografi, kunci, pembingkaian agen, rekeying, kredit saluran, dan konfirmasi SFTP. Pengujian siklus hidup mencakup callback yang hilang, pembatalan, balasan yang hilang, antrean terbatas, dan jalur sistem berkas. Fixture interoperabilitas OpenSSH merupakan suite terpisah; fixture wajib yang tidak tersedia adalah kegagalan penyiapan, bukan pengujian yang lolos.

Ini merupakan pemeriksaan spesifik skenario, bukan klaim bahwa semua kemungkinan cacat protokol telah dihilangkan. Publikasi dan aktivasi armada memiliki batas bukti dan otorisasi yang terpisah.

## Lihat juga {#see-also}

- [Pustaka SSH](../../ssh/overview.md)
- [Kepercayaan dan kriptografi](../../ssh/security.md)
- [Perbandingan dengan ssh2](../../ssh/comparison.md)
