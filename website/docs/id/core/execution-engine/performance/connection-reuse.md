---
title: "Penggunaan Ulang Koneksi"
description: "Hindari handshake SSH berulang tanpa berbagi siklus hidup operasi"
slug: "/id/docs/core/execution-engine/performance/connection-reuse"
locale: "id"
canonicalId: "core/execution-engine/performance/connection-reuse"
canonicalSha256: "8c7a48b1eb5a822a"
---

# Penggunaan Ulang Koneksi {#connection-reuse}

Gunakan ulang koneksi SSH yang telah terautentikasi untuk operasi terkait. Pisahkan pembatalan, output, dan bukti penyelesaian untuk setiap perintah.

## Ikhtisar {#overview}

Penggunaan ulang koneksi bersifat spesifik per adaptor:

- **SSH** mem-pool koneksi aktif berdasarkan identitas autentikasi dan kepercayaannya secara penuh.
- **Docker** dan **Kubernetes** memanggil CLI bawaan masing-masing untuk setiap perintah. Penggunaan ulang koneksi daemon apa pun menjadi milik alat tersebut, bukan pool Xec.
- Eksekusi **Lokal** memulai proses dan tidak memiliki koneksi transport untuk digunakan ulang.

Implementasi 0.13 mendatang memindahkan pooling SSH ke `@xec-sh/ssh`. Core menggunakan pemilik tunggal tersebut alih-alih mempertahankan pool duplikatnya sendiri. Lihat [Connection Pooling](/id/docs/core/execution-engine/features/connection-pooling) untuk batas versi, nilai default, dan perilaku kegagalan.

## Pooling Koneksi SSH {#ssh-connection-pooling}

### Penggunaan Ulang Otomatis {#automatic-reuse}

```typescript
import { $ } from '@xec-sh/core';

const target = {
  host: 'server.example.com', username: 'deploy',
  agent: process.env.SSH_AUTH_SOCK,
  hostKeyChecking: 'strict' as const,
};
if (!target.agent) throw new Error('Start an SSH agent and load the deployment key');

try {
  await $.ssh(target)`uptime`;
  await $.ssh(target)`df -h`;
} finally {
  await $.dispose();
}
```

Kedua konteks berbagi engine yang sama dan identitas koneksi yang efektif. Membuat konteks tidak langsung membuka koneksi; perintah pertama membuka dan mengautentikasi transport. Kata sandi, kunci, agen, atau kebijakan kepercayaan yang berbeda akan mendapatkan koneksi yang berbeda.

### Konfigurasi Pool {#pool-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        maxConnections: 10,
        idleTimeout: 60_000,
        maxLifetime: 3_600_000,
        keepAliveInterval: 30_000,
      },
    },
  },
}));

try {
  // A bounded operation owns run and any target contexts derived from it.
} finally {
  await run.dispose();
}
```

Kapasitas mencakup autentikasi yang tertunda dan lease tunnel berumur panjang. Pool yang sibuk menolak identitas baru alih-alih menggusur operasi yang sedang aktif. Pembersihan usia maksimum (max-age) dan kondisi diam (idle) berlaku saat koneksi tidak lagi digunakan. Pengaturan `multiplexing` lama tidak mengimplementasikan soket kontrol OpenSSH dan ditolak pada versi 0.13.

### Mengamati Pool {#observing-the-pool}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:pool-metrics', ({ metrics }) => {
  console.log({ active: metrics.activeConnections, idle: metrics.idleConnections,
    reused: metrics.reuseCount });
});
$.on('ssh:reconnect', ({ host, attempts }) => {
  console.log('retrying handshake', host, attempts);
});
```

`activeConnections` menghitung jumlah koneksi, bukan perintah. Event reconnect mengumumkan sebuah upaya, bukan keberhasilannya. Tidak ada dari event tersebut yang menjadi bukti bahwa mutasi jarak jauh telah selesai; gunakan hasil perintah dan rekonsiliasi hasil yang tidak diketahui.

## Docker dan Kubernetes {#docker-and-kubernetes}

Setiap perintah adalah pemanggilan `docker exec`/`docker run` atau `kubectl exec` yang terpisah. Pertahankan konteks target demi keterbacaan dan konfigurasi bersama; jangan mengharapkan transport persisten bergaya SSH atau mengonfigurasi pool yang tidak ada untuk adaptor ini.

## Praktik Terbaik {#best-practices}

Gunakan ulang satu engine di seluruh pekerjaan terkait, buang (dispose) setelah pekerjaan tersebut berakhir, dan batasi konkurensi sesuai kapasitas server sebenarnya. Amati handshake yang gagal secara terpisah dari latensi perintah. Jangan lakukan benchmark pada koneksi yang sudah dipanaskan sebagai login dingin, dan jangan lewati verifikasi host demi mengurangi latensi. Pada versi 0.13 setiap peminjaman dari pool memeriksa ulang kunci host yang tersimpan terhadap kebijakan kepercayaan saat ini.

## Implementasi {#implementation}

- `packages/ssh/src/connection-pool.ts`: kepemilikan koneksi dan listener.
- `packages/core/src/adapters/ssh/index.ts`: adaptasi perintah/stream/hasil Core.

## Lihat Juga {#see-also}

- [Connection Pooling](/id/docs/core/execution-engine/features/connection-pooling)
- [Optimasi Performa](/id/docs/core/execution-engine/performance/optimization)
- [Adaptor SSH](/id/docs/core/execution-engine/adapters/ssh-adapter)
- [Eksekusi Paralel](/id/docs/core/execution-engine/performance/parallel-execution)
