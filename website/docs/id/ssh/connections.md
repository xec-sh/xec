---
title: "Koneksi dan kegagalan"
description: "Kelola lease koneksi SSH, pembatalan, dan hasil jarak jauh tanpa mengulang operasi yang tidak pasti."
slug: "/id/docs/ssh/connections"
locale: "id"
canonicalId: "ssh/connections"
canonicalSha256: "95d4e8940bfb879f"
---

# Koneksi dan kegagalan {#connections-and-failures}

Koneksi yang berhasil membangun transport yang terautentikasi. Hal itu tidak membuat perintah berikutnya bersifat transaksional. Bedakan kegagalan koneksi, kegagalan jarak jauh yang eksplisit, dan respons yang tidak pernah diterima.

## Kepemilikan koneksi {#connection-ownership}

Setiap `SSHClient` memiliki satu transport. Pemanggilan `connect` secara bersamaan dan penggantian koneksi yang aktif akan ditolak. Panggil `dispose()` saat selesai; hal ini memulai penutupan lokal secara halus dengan pembersihan paksa yang terbatas. Pembuangan (`disposal`) bukanlah bukti bahwa proses jarak jauh telah berhenti.

Gunakan pool ketika operasi independen harus menggunakan kembali koneksi yang telah terautentikasi:

```typescript
import { SSHConnectionPool } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const pool = new SSHConnectionPool({ maxConnections: 4 });
try {
  const lease = await pool.acquire({
    host: 'build.example.net',
    username: 'builder',
    agent,
    hostKeyChecking: 'strict',
  }, { signal: AbortSignal.timeout(10_000) });
  try {
    const result = await lease.client.exec('uname -s');
    if (result.code !== 0) throw new Error('Remote inspection failed');
    process.stdout.write(result.stdout);
  } catch (error) {
    lease.markFailed();
    throw error;
  } finally {
    lease.release();
  }
} finally {
  await pool.dispose();
}
```

Sebuah lease memiliki `release()` yang idempoten: memanggilnya dua kali tidak dapat melepaskan kepemilikan peminjam lain. Kapasitas mencakup koneksi yang sedang dibuat. Penghentian koneksi menunggu peminjam yang aktif; pembersihan saat diam tidak mengganggu pekerjaan mereka. Ketika semua kapasitas sedang aktif atau dicadangkan dan tidak ada koneksi yang cocok yang dapat digunakan kembali, `acquire` menolak dengan `ENOBUFS`; ia tidak menggusur lease yang aktif atau menunggu dalam antrean global tanpa batas. Pemanggilan `pool.dispose()` secara eksplisit mengakhiri sisa koneksi dan tunnel milik pool, jadi tunggu operasi yang aktif selesai sebelum membuangnya.

Identitas pool mencakup autentikasi dan kebijakan kepercayaan, termasuk identitas callback, algoritma, dan byte kunci privat. Oleh karena itu, merotasi file kunci tidak dapat meminjam koneksi yang diautentikasi dengan isi file lamanya. Soket yang disediakan bersifat eksklusif. Sebelum koneksi yang di-cache dipinjamkan lagi, pool memeriksa ulang kebijakan kepercayaan host saat ini. Operasi aktif yang sudah berjalan tidak dicabut secara surut.

## Batas waktu dan pembatalan {#deadlines-and-cancellation}

| Batasan | Kontrol | Arti |
| --- | --- | --- |
| Koneksi dan verifikasi host | `readyTimeout`, `signal` koneksi | Membatasi pembentukan koneksi dan waktu tunggu verifier |
| Perintah dalam antrean atau berjalan | `exec(..., { signal })` | Membatalkan penerimaan atau channel yang dimiliki |
| Pengakuan permintaan perintah | `channelOpenTimeoutMs` | Membatasi penerimaan server atas permintaan tersebut |
| Permintaan shell, subsistem, atau penerusan | `timeoutMs`, `signal` | Membatasi pembukaan dan menangani balasan yang terlambat dengan aman |
| Aktivitas SFTP | `operationTimeoutMs` | Membatasi ketidakaktifan; progres memperbarui batas waktu |
| Penerimaan SFTP | `maxPendingRequests` | Membatasi permintaan dan stream yang tertunda |

Batas waktu pengakuan bukanlah batas waktu durasi perintah. Gunakan `AbortSignal` dengan batas waktu perintah yang diinginkan. Pembatalan sebelum pengiriman perintah melaporkan `ABORT_ERR`. Setelah pengiriman, hilangnya bukti penyelesaian melaporkan `SSHOutcomeUnknownError`. Menutup channel lokal tidak dapat memastikan bahwa penulisan atau proses jarak jauh telah dibatalkan.

## Tangani hasil secara eksplisit {#handle-outcomes-explicitly}

```typescript
import { SSHClient, SSHOutcomeUnknownError, SSHOutputLimitError } from '@xec-sh/ssh';

async function inspectHost(ssh: SSHClient): Promise<string> {
  try {
    const result = await ssh.exec('uname -s', {
      signal: AbortSignal.timeout(10_000),
      maxBuffer: 64 * 1024,
    });
    if (result.code !== 0) throw new Error('Remote inspection failed');
    return result.stdout;
  } catch (error) {
    if (error instanceof SSHOutcomeUnknownError || error instanceof SSHOutputLimitError) {
      // Reconcile the operation with its application before deciding to retry.
      console.error('Remote completion is unconfirmed', { code: error.code });
    }
    throw error;
  }
}
```

`SSHError.code` dapat dibaca oleh mesin. `SSHOutcomeUnknownError` membawa `outcome: 'unknown'` dan mempertahankan penyebabnya. `SSHOutputLimitError` juga membawa hasil yang tidak diketahui, stream dan batas byte, serta stdout/stderr parsial yang terbatas. Perlakukan output parsial sebagai data aplikasi: output tersebut mungkin berisi rahasia dan tidak boleh masuk ke diagnostik yang tidak dibatasi.

Pool dapat mencoba ulang kegagalan pembuatan koneksi `ECONNRESET` dan `EPIPE`. Default-nya adalah tiga percobaan tambahan dengan jeda satu detik; gunakan `autoReconnect`, `maxReconnectAttempts`, dan `reconnectDelay` untuk mengonfigurasinya. Pool tidak pernah mengulang perintah yang sudah dikirim. Penolakan autentikasi, penolakan kunci host, dan pembatalan bukanlah kegagalan otoritas sementara yang dapat dicoba ulang secara otomatis.

## Batas sumber daya {#resource-limits}

Secara default, klien menerima delapan channel perintah bersamaan dan paling banyak 256 permintaan yang menunggu. Batas penerimaan perintah ini bersifat tetap pada versi ini; jenis channel lainnya juga mengonsumsi kapasitas sesi server. Retensi output perintah memiliki default 10 MiB per stream. Batas waktu pembukaan permintaan memiliki default 15 detik; ketidakaktifan SFTP memiliki default 30 detik, dengan paling banyak 256 permintaan tertunda dan stream per subsistem. Gunakan streaming dengan retensi dinonaktifkan untuk output besar, dan jaga backpressure hilir tetap utuh.

Default pool adalah sepuluh koneksi, lima menit masa aktif diam, dan satu jam masa aktif maksimum. Ini adalah kebijakan penerimaan dan penggunaan ulang, bukan batas waktu proses jarak jauh. Masa aktif bernilai nol menonaktifkan kedaluwarsa spesifik tersebut; itu tidak menonaktifkan batas kapasitas.

## Lihat juga {#see-also}

- [Kepercayaan dan kriptografi](./security.md)
- [Channel dan file](./channels-and-files.md)
- [Penanganan kesalahan Core](../core/execution-engine/features/error-handling.md)
- [Keandalan target SSH](../targets/ssh/reliability.md)
