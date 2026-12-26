---
title: "Kanal dan berkas"
description: "Gunakan PTY bertipe, stream SFTP, dan forwarding dengan kepemilikan eksplisit serta pembersihan yang terikat batas."
slug: "/id/docs/ssh/channels-and-files"
locale: "id"
canonicalId: "ssh/channels-and-files"
canonicalSha256: "df41c98cd07f508a"
---

# Kanal dan berkas {#channels-and-files}

Perintah, terminal interaktif, transfer berkas, dan forwarding berbagi satu implementasi koneksi SSH yang sama. Pertahankan masa hidup sumber daya di dalam callback yang memilikinya, atau buang handle yang dikembalikan secara eksplisit.

## Kanal interaktif {#interactive-channels}

`withShell` memiliki sebuah PTY sepanjang masa hidup callback. Tunggu hingga kanal jarak jauh ditutup sebelum kembali. Batas waktu permintaan membatasi proses pembukaan; aplikasi secara terpisah membatasi penggunaan kanal yang dikembalikan:

```typescript
import { once } from 'node:events';
import { SSHClient } from '@xec-sh/ssh';

async function terminalProbe(ssh: SSHClient): Promise<void> {
  const signal = AbortSignal.timeout(10_000);
  await ssh.withShell(async channel => {
    channel.setWindow(40, 120, 0, 0);
    const closed = once(channel, 'close', { signal });
    channel.end('exit\n');
    await closed;
  }, { term: 'xterm-256color' }, { timeoutMs: 5_000, signal });
}
```

Gunakan `requestShell` ketika pemilik lain membutuhkan kanal melampaui batas callback. Kanal ini adalah stream dupleks bertipe dengan operasi stdout, stderr, resize, dan pengiriman sinyal. Mengirim sinyal meminta tindakan di sisi jarak jauh; hal itu tidak membuktikan penyampaian atau penghentian proses. Pasang listener kesalahan dan penghentian sebelum menulis. Sinyal permintaan menghentikan proses pembukaan; setelah serah terima, pemilik kanal harus menangani masa hidupnya yang sedang berjalan. Dalam contoh, sinyal yang sama membatasi penantian penutupan, dan `withShell` menghancurkan kanal saat callback selesai.

Untuk contoh koneksi lengkap aplikasi terminal dan kunci yang dipin, lihat [SSH interaktif](../targets/ssh/interactive-shell.md).

## Stream SFTP {#sftp-streams}

Gunakan komposisi stream Node agar kesalahan baca, kesalahan tulis, dan backpressure mencapai pemilik yang sama:

```typescript
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { SSHClient } from '@xec-sh/ssh';

async function download(ssh: SSHClient, destination: string): Promise<void> {
  await ssh.withSFTP(async sftp => {
    await pipeline(
      sftp.createReadStream('/srv/export/data.csv'),
      createWriteStream(destination, { flags: 'wx', mode: 0o600 }),
    );
  }, {
    signal: AbortSignal.timeout(60_000),
    operationTimeoutMs: 15_000,
    maxPendingRequests: 32,
  });
}
```

Batas waktu (deadline) membatasi total waktu; batas inaktivitas SFTP membatasi permintaan yang macet. Backpressure hilir yang normal tidak dihitung sebagai kemacetan jaringan. Unduhan yang terputus dapat meninggalkan berkas lokal yang tidak utuh. Untuk publikasi, tulis ke berkas sementara milik aplikasi, verifikasi berkas tersebut, lalu lakukan operasi commit yang dimaksudkan aplikasi.

`requestSFTP` mengekspos antarmuka callback/stream bertipe ketika kepemilikan callback terasa merepotkan. Pemanggil harus mengakhiri atau menghancurkan subsistem tersebut. Penutupan sesi menyelesaikan operasi yang tertunda; callback yang terlambat tidak dapat menghidupkan kembali kepemilikan.

Untuk berkas kecil, `sftp.readFile(path, options, callback)` mengumpulkan hingga 64 MiB secara default. Opsi `maxBytes`-nya menerima bilangan bulat dari 0 hingga 1 GiB dan diperiksa sebelum membuka berkas; pelanggaran batas menggagalkan pembacaan dan menutup handle yang dimiliki. Batas berlaku pada byte yang diterima, bukan ukuran berkas yang diklaim server. Gunakan stream untuk berkas yang lebih besar. Jumlah worker transfer dan ukuran potongan (chunk) dibatasi; operasi handle yang gagal tidak diulang diam-diam terhadap path tersebut.

## Transfer praktis {#convenience-transfers}

```typescript
import { SSHClient } from '@xec-sh/ssh';

async function transferAssets(ssh: SSHClient): Promise<void> {
  await ssh.putFile('./dist/app.js', '/srv/assets/app.js');
  await ssh.getFile('./downloaded.log', '/srv/log/app.log');
  await ssh.putFiles([
    { local: './dist/index.html', remote: '/srv/assets/index.html' },
    { local: './dist/app.css', remote: '/srv/assets/app.css' },
  ], { concurrency: 2 });
}
```

Baik `putFile` maupun `getFile` menerima **path lokal terlebih dahulu**. Untuk mengontrol batas waktu transfer individu atau batas admisi SFTP, panggil metode tersebut di dalam `withSFTP` dan teruskan subsistem tersebut sebagai argumen ketiganya. Argumen keempat berisi opsi transfer, bukan opsi siklus hidup subsistem. Transfer tidak menyediakan transaksi deployment, verifikasi konten, atau rollback. Pengakuan penulisan yang berhasil bukanlah jaminan durabilitas untuk sistem berkas jarak jauh. Gunakan ekstensi fsync SFTP yang didukung bila server dan aplikasi memerlukannya, dan periksa hasil aktualnya.

Metode transfer direktori mempertahankan direktori kosong, tidak menelusuri symlink atau berkas khusus, dan menolak nama entri jarak jauh yang tidak aman sebelum menggabungkan path. Penelusuran secara default dibatasi pada kedalaman maksimum 64 dan 10.000 entri, termasuk entri yang tersaring; konfigurasikan nilai ini melalui opsi direktori. Unduhan menaruh setiap berkas secara privat sebelum penggantian, menolak tujuan symlink yang sudah ada, dan memeriksa identitas direktori yang diamati. Tujuan harus dimiliki secara eksklusif oleh pemanggil selama operasi berlangsung. API sistem berkas portabel tidak membuat proses ini aman dari penggantian direktori induk secara bersamaan oleh penulis lokal lain; keseluruhan direktori bukanlah satu transaksi atomik. `mkdir` menggunakan SFTP; ia tidak menyusun perintah shell sebagai cadangan.

## Forwarding {#forwarding}

| API | Kepemilikan |
| --- | --- |
| `forwardOut` | Kanal TCP keluar, dimiliki oleh pemanggilnya |
| `forwardOutStreamLocal` | Kanal soket Unix keluar |
| `forwardIn` / `forwardInStreamLocal` | Listener jarak jauh yang diakui dengan `dispose()` dan `closed` |
| `SSHConnectionPool.tunnel` | Listener lokal dan sewa koneksinya |
| `SSHConnectionPool.reverseTunnel` | Koneksi khusus dan kepemilikan listener jarak jauh |

Kedua metode StreamLocal memerlukan peer yang kompatibel dengan OpenSSH. Dengan pemeriksaan vendor default, peer harus mengumumkan OpenSSH 5 atau lebih baru. Peer juga harus mendukung forwarding soket Unix dan mengizinkannya dalam konfigurasi servernya.

Pilih [API tunneling terikat target milik Core](../targets/ssh/tunneling.md) untuk otomasi perintah. Metode forwarding langsung milik pool memerlukan konfigurasi koneksi yang eksplisit.

Permintaan listener jarak jauh tidak memiliki ID permintaan aplikasi di FIFO respons SSH. Kehilangan pengakuan alokasi membatalkan validitas koneksi tersebut dan melaporkan hasil yang tidak diketahui; hal itu tidak boleh diam-diam mengeluarkan alokasi kedua. Menutup listener jarak jauh menunggu pengakuan unbind. Unbind yang ditolak atau melewati batas waktu tetap mempertahankan kepemilikan untuk rekonsiliasi atau percobaan ulang yang disengaja.

## Lihat juga {#see-also}

- [Koneksi dan kegagalan](./connections.md)
- [Kepercayaan dan kriptografi](./security.md)
- [Operasi berkas di Core](../core/execution-engine/features/file-operations.md)
