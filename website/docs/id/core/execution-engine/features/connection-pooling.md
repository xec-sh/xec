---
title: "Pooling Koneksi"
description: "Penggunaan ulang koneksi SSH yang terikat, lease konkuren, dan pemulihan"
slug: "/id/docs/core/execution-engine/features/connection-pooling"
locale: "id"
canonicalId: "core/execution-engine/features/connection-pooling"
canonicalSha256: "1aab4f03ead03eef"
---

# Pooling Koneksi {#connection-pooling}

Autentikasi SSH memakan biaya tinggi. Gunakan ulang koneksi yang telah diautentikasi untuk perintah
yang berbagi kredensial dan kebijakan kepercayaan (trust policy) yang sama, sambil menjaga pembatalan
dan masa hidup setiap operasi tetap terpisah.

> Kontrak kepemilikan dan kepercayaan ketat di bawah ini menjelaskan implementasi
> 0.13 mendatang. Rilis 0.12 yang dipublikasikan belum menyediakan paket mandiri `@xec-sh/ssh`
> maupun memeriksa ulang `known_hosts` sebelum setiap peminjaman dari pool.

## Ringkasan {#overview}

`@xec-sh/ssh` memiliki kendali atas koneksi, admisi terbatas, lease, dan listener tunnel.
Adapter SSH milik Core menggunakan pool tersebut untuk eksekusi perintah dan transfer file. Adapter
tersebut menangani shell quoting, sudo, dan hasil eksekusi; ia tidak mengelola pool kedua.

Satu pool dimiliki oleh satu adapter. Membuat konteks target lain pada engine yang sama
bersifat ringan dan dapat menggunakan ulang pool tersebut. Engine yang berbeda tidak berbagi koneksi.

## Pooling Koneksi SSH {#ssh-connection-pooling}

### Penggunaan Dasar {#basic-usage}

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

const remote = $.ssh({
  host: 'server.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
  hostKeyChecking: 'strict',
});

try {
  await remote`uptime`;
  await remote`df -h`;
} finally {
  await $.dispose();
}
```

Percayai kunci server yang terverifikasi di file `known_hosts` yang dipilih terlebih dahulu. Suatu target
harus mendeklarasikan metode autentikasi; membuat konteks saja tidak melakukan autentikasi.

### Konfigurasi Pool {#pool-configuration}

Konfigurasikan kepemilikan koneksi pada adapter, bukan pada masing-masing target:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300_000,
        maxLifetime: 3_600_000,
        keepAlive: true,
        keepAliveInterval: 30_000,
        autoReconnect: true,
        maxReconnectAttempts: 3,
        reconnectDelay: 1_000,
      },
    },
  },
}));

try {
  // Use run.ssh(...) for this operation's remote work.
} finally {
  await run.dispose();
}
```

Nilai di atas adalah nilai default. Durasi dinyatakan dalam milidetik. `maxConnections` harus berupa
bilangan bulat positif dan mencakup handshake yang tertunda, koneksi aktif, dan koneksi idle.
Saat mencapai kapasitas, pool dapat menghentikan koneksi idle; pool akan menolak
admisi dengan `ENOBUFS` jika hanya tersisa koneksi aktif. Pool tidak menghentikan paksa
perintah yang sedang aktif untuk memberi ruang atau mempertahankan antrean tunggu tak terbatas demi kapasitas.

`idleTimeout: 0` menonaktifkan pengosongan idle. `maxLifetime: 0` menonaktifkan rotasi usia.
Pembersihan berkala berjalan setiap menit dan tidak pernah menghapus lease yang sedang aktif. Koneksi yang
kedaluwarsa akan ditutup ketika lease terakhirnya dilepas. `enabled: false` membuat
koneksi terpisah untuk setiap operasi dan menutupnya saat dilepas; batasan kapasitas tetap berlaku.

### Metrik Pool {#pool-metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('ssh') as SSHAdapter;
const metrics = adapter.getConnectionPoolMetrics();
console.log(metrics.activeConnections, metrics.idleConnections, metrics.reuseCount);
```

`activeConnections` menghitung koneksi dengan satu atau lebih lease, bukan jumlah
perintahnya. `totalConnections` menghitung entri pool yang sudah terbentuk; handshake yang tertunda
memakan kapasitas tetapi belum menjadi entri yang terbentuk. Snapshot ini juga
berisi `connectionsCreated`, `connectionsDestroyed`, `connectionsFailed`,
`averageIdleTime`, `averageUseCount`, dan `lastCleanup`.

Lakukan dispose pada engine pemilik untuk menutup seluruh sumber daya. Konteks target tidak memiliki operasi
`disconnect`, `warmPool`, atau `drainPool` yang terpisah.

## Event Siklus Hidup Koneksi {#connection-lifecycle-events}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:connect', ({ host, port }) => console.log('connected', host, port));
$.on('ssh:disconnect', ({ host, reason }) => console.log('disconnected', host, reason));
$.on('ssh:reconnect', ({ host, attempts }) => console.log('retrying handshake', host, attempts));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
$.on('ssh:pool-cleanup', ({ cleaned, remaining }) => console.log('cleanup', cleaned, remaining));
```

Event reconnect mengumumkan upaya handshake berikutnya; event tersebut bukan tanda terima koneksi
yang berhasil. Jaga agar observer tidak melempar error. Kegagalan pada observer admisi
akan melepas admisi tersebut dan melaporkan `SSH_OBSERVER_ERROR`. Kegagalan observasi di latar belakang
dilaporkan saat disposal tanpa mengganggu pekerjaan aktif lain yang tidak terkait.

### Pemeriksaan Kesehatan {#health-checks}

Keepalive protokol mendeteksi transport yang terputus. Sebelum menggunakan ulang koneksi yang aktif,
klien memeriksa host key tersimpannya terhadap `known_hosts` saat ini, pin
eksplisit, atau verifier. Kunci yang dicabut atau ditolak menghentikan admisi tanpa menyambung ulang
dan menghentikan koneksi setelah lease yang ada selesai. Pekerjaan remote yang aktif tidak
dihentikan secara diam-diam oleh perubahan file trust di kemudian hari.

## Pooling Multi-Host {#multi-host-pooling}

Identitas mencakup konfigurasi koneksi efektif: host, port, akun,
materi autentikasi, identitas agen, algoritma, dan kebijakan verifikasi.
Kredensial di-hash dalam kunci internal dan tidak diekspos dalam metrik.
Kata sandi, byte kunci, atau kebijakan kepercayaan yang berbeda tidak dapat berbagi koneksi.
File private key dibaca dengan batas ukuran pada setiap akuisisi; byte persis
tersebut digunakan untuk identitas maupun autentikasi, sehingga merotasi file akan mengubah
identitas koneksi. Sinyal pembatalan dimiliki oleh suatu operasi, bukan identitasnya.

Konkurensi ke satu target berbagi koneksinya melalui lease yang independen.
Target yang tidak terkait melakukan akuisisi secara independen hingga mencapai kapasitas pool.

## Optimasi Performa {#performance-optimization}

### Pola Penggunaan Ulang Koneksi {#connection-reuse-patterns}

Pertahankan satu engine tetap aktif untuk serangkaian operasi yang saling terkait. Membuat ulang engine
untuk setiap perintah membuang penghematan biaya autentikasi. Sebaliknya, batasi cakupan
engine pada satu pemilik dengan pembersihan `finally` yang andal; jangan biarkan soket global tetap
hidup setelah pekerjaan suatu tugas selesai.

Pilih kapasitas berdasarkan jumlah identitas koneksi simultan yang berbeda,
bukan sekadar jumlah perintah. Satu koneksi SSH dapat membawa
beberapa kanal perintah. Batas kanal server SSH tetap berlaku.

## Multiplexing Koneksi {#connection-multiplexing}

Kanal SSH melakukan multiplexing perintah dan transfer melalui koneksi dalam pool. Hal ini tidak
menggunakan soket `ControlMaster` OpenSSH. Konfigurasi `multiplexing` yang lama tidak memiliki
implementasi runtime; versi 0.13 menghapusnya dan menolak nilai yang diberikan. Konfigurasikan
`connectionPool` untuk penggunaan ulang koneksi yang sebenarnya.

## Penanganan Error {#error-handling}

`autoReconnect` hanya mencoba ulang handshake yang gagal dengan error otoritatif
`ECONNRESET` atau `EPIPE` sebelum perintah apa pun dikirimkan. `maxReconnectAttempts`
adalah jumlah upaya tambahan; nilai `3` mengizinkan paling banyak empat handshake. Pembatalan (abort),
penolakan autentikasi, dan penolakan host-key tidak pernah dicoba ulang.

Pool tidak pernah memutar ulang perintah yang sudah dikirim. Kehilangan pengakuan (acknowledgement), membatalkan
perintah yang sedang berjalan, atau mencapai batas waktunya dapat membuat hasil akhir di sisi remote
tidak diketahui. Core melaporkan `ExecutionOutcomeUnknownError`; `.nothrow()` tidak mengubah
ketidakpastian tersebut menjadi hasil perintah yang selesai. Rekonsiliasi efek remote sebelum
mempertimbangkan upaya lain. Lihat [Keandalan SSH](/id/docs/targets/ssh/reliability).

## Praktik Terbaik {#best-practices}

### Yang Sebaiknya Dilakukan ✅ {#dos-}

- Deklarasikan autentikasi dan kepercayaan terverifikasi secara eksplisit.
- Gunakan ulang satu engine yang dimiliki untuk operasi terkait dan tunggu (`await`) disposal-nya.
- Tentukan ukuran kapasitas untuk identitas konkuren yang berbeda dan tunnel berumur panjang.
- Gunakan metrik dan hasil aktual untuk membedakan tekanan sumber daya dari kegagalan.

### Yang Sebaiknya Dihindari ❌ {#donts-}

- Jangan menganggap timeout atau hilangnya respons sebagai bukti bahwa mutasi remote gagal.
- Jangan menonaktifkan verifikasi host hanya agar koneksi dalam pool dapat digunakan ulang.
- Jangan menaikkan kapasitas untuk menyembunyikan lease yang bocor atau handle tunnel yang tidak ditutup.
- Jangan menghentikan proses sebelum engine pemilik menyelesaikan pembersihan.

## Detail Implementasi {#implementation-details}

- `packages/ssh/src/connection-pool.ts`: admisi, lease, penghentian, dan tunnel.
- `packages/ssh/src/connection-identity.ts`: identitas autentikasi/kepercayaan efektif.
- `packages/ssh/src/connection-pool-metrics.ts`: snapshot pool.
- `packages/core/src/adapters/ssh/index.ts`: adaptasi perintah dan hasil.

## Lihat Juga {#see-also}

- [Adapter SSH](/id/docs/core/execution-engine/adapters/ssh-adapter)
- [Penggunaan Ulang Koneksi](/id/docs/core/execution-engine/performance/connection-reuse)
- [SSH Tunneling](/id/docs/targets/ssh/tunneling)
- [Penanganan Error](/id/docs/core/execution-engine/features/error-handling)
