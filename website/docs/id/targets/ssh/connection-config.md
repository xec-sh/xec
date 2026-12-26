---
sidebar_position: 3
title: "Konfigurasi Koneksi SSH"
description: "Pooling koneksi, timeout, dan konfigurasi SSH tingkat adapter"
slug: "/id/docs/targets/ssh/connection-config"
locale: "id"
canonicalId: "targets/ssh/connection-config"
canonicalSha256: "b7b5df76bd0e91da"
---

# Konfigurasi Koneksi SSH {#ssh-connection-configuration}

## Ringkasan {#overview}

Ada dua tingkat konfigurasi yang berbeda. Opsi per perintah (`host`, `username`, `privateKey`, `hostKeyChecking`, ...) dibahas di [Autentikasi](./authentication.md) dan diletakkan pada setiap pemanggilan `$.ssh({...})`. Halaman ini membahas tingkat lainnya: pengaturan tingkat adapter — ukuran pool koneksi, konkurensi SFTP, nilai bawaan sudo — yang berlaku untuk setiap koneksi SSH yang dibuat oleh proses dan dikonfigurasi satu kali, bukan per pemanggilan.

## Pooling Koneksi {#connection-pooling}

Pooling aktif secara bawaan. Pemanggilan ke host yang sama melalui konteks `$.ssh(...)` yang sama menggunakan ulang satu koneksi dasar:

```typescript
const web = $.ssh('deploy@web-1');
await web`uptime`;   // opens a connection
await web`df -h`;    // reuses it
```

Koneksi di-pool berdasarkan username, host, port, **dan** sidik jari kredensial (key/passphrase/password, di-hash — tidak pernah disimpan atau dicatat dalam log sebagai teks biasa). Dua pemanggilan dengan kredensial berbeda untuk `user@host` yang sama mendapatkan koneksi terpisah alih-alih berbagi satu koneksi secara diam-diam.

### Nilai Bawaan Pool {#pool-defaults}

| Pengaturan | Bawaan | Arti |
|---|---|---|
| `enabled` | `true` | Pooling aktif/nonaktif |
| `maxConnections` | `10` | Batas per instance adapter |
| `idleTimeout` | `300000` (5 mnt) | Koneksi menganggur ditutup setelah waktu ini |
| `maxLifetime` | `3600000` (1 jam) | Koneksi menganggur memenuhi syarat untuk didaur ulang setelah waktu ini; lease aktif dipertahankan |
| `keepAlive` | `true` | Kirim keep-alive secara berkala |
| `keepAliveInterval` | `30000` (30d) | Seberapa sering |
| `autoReconnect` | `true` | Sambungkan ulang koneksi pool yang ditemukan mati saat checkout |
| `maxReconnectAttempts` | `3` | Sebelum menyerah dan membuka koneksi baru |
| `reconnectDelay` | `1000` | Jeda dasar antar percobaan penyambungan ulang (dikalikan dengan nomor percobaan) |

Keep-alive menggunakan permintaan transport SSH. Mekanisme ini tidak mengeksekusi perintah shell di host jarak jauh.

### Menerapkan Konfigurasi Tingkat Adapter {#applying-adapter-wide-configuration}

Tidak ada konfigurasi pool per target di `.xec/config.yaml` — resolver target CLI (`apps/xec/src/utils/command-base.ts`) hanya meneruskan `host`, `username`, `port`, `privateKey`, `password`, `passphrase`, `hostKeyChecking`, `knownHostsPath`, dan `env` dari target yang dikonfigurasi ke dalam `$.ssh(...)`. Pengaturan pool, SFTP, dan sudo dikonfigurasi di dalam kode, sekali saja, untuk seluruh proses:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 20,
        idleTimeout: 600_000,
      },
      sftp: { enabled: true, concurrency: 10 },
      hostKeyChecking: 'strict',
      sudo: { enabled: false, method: 'stdin' },
    },
  },
});
```

`configure()` menggantikan instance `$` bawaan, jadi panggil sekali saat startup sebelum penggunaan `$.ssh(...)` apa pun. Untuk beberapa konfigurasi independen dalam proses yang sama, bangun dan daftarkan adapter secara langsung:

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const highTraffic = new SSHAdapter({
  connectionPool: { enabled: true, maxConnections: 50, idleTimeout: 600_000 },
});
$.registerAdapter('ssh', highTraffic);
```

### Perilaku Pool {#pool-behavior}

1. Koneksi yang di-checkout diuji dengan `.isConnected()`; jika mati dan `autoReconnect` aktif, adapter mencoba ulang koneksi (hingga `maxReconnectAttempts`, dengan jeda yang bertambah pada setiap percobaan) sebelum beralih membuka koneksi baru.
2. Kegagalan koneksi sebelum pengiriman perintah dapat dicoba ulang. Begitu perintah mungkin telah mencapai server, balasan yang terputus dilaporkan ke pemanggil agar dapat merekonsiliasi efeknya sebelum mencoba ulang.
3. Pembersihan latar belakang berjalan setiap 60 detik, menutup koneksi yang menganggur melewati `idleTimeout`, lebih tua dari `maxLifetime`, atau ditemukan mati — koneksi dengan perintah yang sedang berjalan tidak pernah dikeluarkan di tengah jalan.
4. Jika pool mencapai `maxConnections` saat koneksi baru dibutuhkan, koneksi menganggur yang paling jarang digunakan terakhir kali (least-recently-used) dikeluarkan untuk memberi ruang.

### Metrik {#metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ connectionPool: { enabled: true } });
$.registerAdapter('ssh', adapter);

await $.ssh('deploy@web-1')`uptime`;

const metrics = adapter.getConnectionPoolMetrics();
// { activeConnections, idleConnections, totalConnections, connectionsCreated,
//   connectionsDestroyed, connectionsFailed, reuseCount, averageIdleTime,
//   averageUseCount, lastCleanup }
```

## Timeout {#timeouts}

Terdapat dua timeout yang independen:

- **Timeout eksekusi perintah** — berapa lama satu perintah boleh berjalan sebelum dihentikan. Atur per pemanggilan dengan `.timeout(ms)` pada konteks SSH, atau secara global melalui `configure({ defaultTimeout: 30_000 })` (30d adalah nilai bawaan sistem, digunakan bersama oleh setiap adapter, bukan khusus SSH).

  ```typescript
  await $.ssh('deploy@web-1').timeout(300_000)`long-running-backup.sh`;
  ```

- **Timeout koneksi/handshake** — berapa lama proses handshake TCP+SSH boleh berlangsung. Atur `readyTimeout` pada target SSH atau gunakan `defaultConnectOptions` pada adapter untuk nilai bawaan bersama.

  ```typescript
  import { SSHAdapter } from '@xec-sh/core';

  const adapter = new SSHAdapter({ defaultConnectOptions: { readyTimeout: 30_000 } });
  $.registerAdapter('ssh', adapter);
  ```

Perintah yang mengalami timeout menghapus koneksinya dari pool (mungkin sedang berada di tengah penulisan pada kanal yang tidak lagi dimiliki pemanggil) alih-alih mengembalikannya untuk digunakan ulang.

## Konkurensi SFTP {#sftp-concurrency}

Transfer berkas (`uploadFile`, `downloadFile`, `uploadDirectory`) menggunakan SFTP, yang dapat dinonaktifkan atau disesuaikan:

```typescript
import { SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ sftp: { enabled: true, concurrency: 5 } }); // 5 is the default
$.registerAdapter('ssh', adapter);
```

Dengan `sftp.enabled: false`, `uploadFile`/`downloadFile`/`uploadDirectory` melempar `AdapterError` alih-alih melakukan koneksi.

## Pemecahan Masalah {#troubleshooting}

| Gejala | Kemungkinan penyebab | Apa yang harus diubah |
|---|---|---|
| Koneksi menggantung, lalu timeout | Firewall atau port salah | `defaultConnectOptions.readyTimeout`, verifikasi port |
| `HOST KEY VERIFICATION FAILED` | Host dibangun ulang, atau ada sesuatu yang mencegat koneksi | Verifikasi sidik jari baru melalui saluran tepercaya, lalu ganti kunci yang disematkan |
| Pool habis / perintah mengantre | `maxConnections` terlalu rendah untuk jumlah fan-out | Naikkan `connectionPool.maxConnections` |
| Setiap perintah membuka koneksi baru | Pooling dinonaktifkan, pengaturan koneksi berbeda, atau koneksi tidak sehat | Periksa pengaturan pool dan pertahankan opsi autentikasi serta endpoint tetap stabil |

## Dokumentasi Terkait {#related-documentation}

- [Ringkasan SSH](./overview.md) - dasar-dasar dan eksekusi perintah
- [Autentikasi](./authentication.md) - opsi koneksi dan autentikasi per perintah
- [Tunneling](./tunneling.md) - penerusan port melalui koneksi pool
- [Operasi Batch](./batch-operations.md) - menjalankan di banyak host sekaligus
