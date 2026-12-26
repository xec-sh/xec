---
title: "Port Forwarding"
description: "Jangkau layanan jarak jauh melalui penerusan SSH dan Kubernetes yang dimiliki secara eksplisit"
slug: "/id/docs/core/execution-engine/features/port-forwarding"
locale: "id"
canonicalId: "core/execution-engine/features/port-forwarding"
canonicalSha256: "1cd23a91a5313b68"
---

# Port Forwarding {#port-forwarding}

Penerusan (forward) mengekspos satu layanan jarak jauh melalui listener lokal.
Penerusan balik (reverse forward) SSH mengekspos layanan lokal melalui listener
di server SSH. Pertahankan handle selama keseluruhan operasi dan tutup di dalam `finally`.

## Ringkasan {#overview}

- Tunnel lokal SSH meneruskan ke host dan port jarak jauh.
- Tunnel balik SSH meneruskan listener jarak jauh ke host dan port lokal.
- Penerusan Kubernetes mengekspos port pod tertentu melalui kubectl.

Gunakan port yang ditetapkan oleh OS ketika pemanggil dapat memakai alamat yang
dikembalikan. Aplikasi yang menggunakan penerusan tersebut tetap bertanggung jawab
atas autentikasi dan kesiapan layanan.

## Penerusan Port SSH {#ssh-port-forwarding}

### Penerusan Port Lokal {#local-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({
  localHost: '127.0.0.1',
  remoteHost: 'api.internal',
  remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
  await dispose();
}
```

Handle yang dikembalikan mengekspos `localPort`, `localHost`, `remoteHost`,
`remotePort`, `isOpen`, dan `closed`. `open()` membuka kembali tunnel lokal yang tertutup.

### Penerusan Port Balik {#reverse-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.reverseTunnel({
  remoteHost: '127.0.0.1', remotePort: 8080,
  localHost: '127.0.0.1', localPort: 3000,
});
try {
  await remote`curl --fail --silent --show-error --max-time 5 http://127.0.0.1:${tunnel.remotePort}/health`;
} finally {
  await tunnel.close();
  await dispose();
}
```

Layanan lokal harus sudah berjalan. Listener jarak jauh menggunakan loopback
secara default. Bind alamat lain hanya jika kebijakan akses deployment memerlukan
eksposur tersebut.

## Penerusan Port Kubernetes {#kubernetes-port-forwarding}

API pod menunggu kubectl melaporkan kesiapan sebelum mengembalikan handle.
Gunakan port yang dikembalikan, termasuk saat memilih port dinamis.

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const forward = await pod.portForwardDynamic(3000, { timeout: 10_000 });
try {
  const response = await fetch(`http://127.0.0.1:${forward.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await forward.close();
}
```

Untuk port lokal tetap, gunakan `pod.portForward(8080, 3000, options)`. Penerusan
tersebut melaporkan `localPort`, `remotePort`, `isOpen`, `open()`, dan `close()`.

## Beberapa Penerusan Sekaligus {#multiple-forwards}

Saat membuka sekumpulan penerusan, pertahankan handle yang berhasil meskipun
pembukaan lainnya gagal. Tunggu seluruh hasil pembukaan sebelum pembersihan
agar yang berhasil belakangan juga ikut ditutup.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const opened = await Promise.allSettled([
  remote.tunnel({ remoteHost: 'api.internal', remotePort: 8080 }),
  remote.tunnel({ remoteHost: 'metrics.internal', remotePort: 9090 }),
]);
const handles = opened.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
try {
  const failures = opened.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward setup failed');
  console.log(handles.map(handle => handle.localPort));
} finally {
  const closed = await Promise.allSettled(handles.map(handle => handle.close()));
  await dispose();
  const failures = closed.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward cleanup failed');
}
```

Aturan kepemilikan yang sama berlaku untuk beberapa penerusan pod.

## Pertimbangan Keamanan {#security-considerations}

Bind listener ke loopback, verifikasi identitas host SSH, dan tetapkan konteks
serta namespace Kubernetes secara eksplisit. Penerusan memberikan akses melalui
otoritas akun SSH atau Kubernetes. Terapkan juga kebijakan autentikasi dan
otorisasi layanan tujuan itu sendiri.

## Kasus Penggunaan {#use-cases}

### Akses Basis Data {#database-access}

Gunakan klien basis data melalui listener yang dikembalikan. Contoh ini
mengasumsikan autentikasi PostgreSQL dikonfigurasi untuk `psql` melalui file
kata sandi atau lingkungan kredensial yang disetujui.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({ remoteHost: 'postgres.internal', remotePort: 5432 });
try {
  await $.exec('psql', {
    args: ['--host', '127.0.0.1', '--port', String(tunnel.localPort),
      '--dbname', 'app', '--set', 'ON_ERROR_STOP=1', '--command', 'SELECT 1'],
    shell: false,
    timeout: '10s',
  });
} finally {
  await tunnel.close();
  await dispose();
}
```

### Men-debug Pod Jarak Jauh {#debugging-a-remote-pod}

Ekspos inspector pod pada port lokal dinamis dan biarkan tetap terbuka hingga
operator selesai. Aplikasi harus sudah mengaktifkan inspector-nya terlebih dahulu.

```typescript
import { $ } from '@xec-sh/core';
import { confirm } from '@xec-sh/kit';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const inspector = await pod.portForwardDynamic(9229, { timeout: 10_000 });
try {
  console.log(`Inspector is available at 127.0.0.1:${inspector.localPort}`);
  await confirm({ message: 'Close the inspector forward?' });
} finally {
  await inspector.close();
}
```

## Apa yang Tidak Didukung {#what-isnt-supported}

API ini mendeskripsikan penerusan tujuan tetap individual. Proksi SOCKS, pemilihan
Service Kubernetes, dan penyambungan ulang otomatis memerlukan kontrak tambahan.
Penyambungan ulang mengubah transport dan dapat membatalkan sesi klien yang aktif,
sehingga aplikasi harus memeriksa hasil permintaan yang sedang berjalan sebelum
melanjutkan pekerjaannya.

## Penanganan Error {#error-handling}

Kegagalan penyiapan akan me-reject panggilan pembukaan. Setelah penyiapan, kegagalan
dapat muncul melalui permintaan klien atau transport yang tertutup. Pertahankan
operasi layanan dan pembersihan dalam satu cakupan yang di-await dan simpan errornya
dalam diagnostik aplikasi.

### Pemilihan Port Otomatis {#automatic-port-selection}

Abaikan `localPort` SSH atau panggil `pod.portForwardDynamic(remotePort)` agar
sistem operasi memilih listener. Baca port aktual yang dikembalikan setelah
promise pembukaan terselesaikan. Port tetap yang diminta dapat gagal jika sudah digunakan.

## Praktik Terbaik {#best-practices}

### Yang Harus Dilakukan ✅ {#dos-}

- Pertahankan setiap handle dan await `close()` di dalam `finally`.
- Verifikasi layanan tujuan setelah membuka listener.
- Gunakan port yang dikembalikan dalam konfigurasi klien.
- Batasi penyiapan dan permintaan klien dengan tenggat waktu eksplisit.
- Lacak handle yang berhasil saat membuka beberapa penerusan secara bersamaan.

### Yang Tidak Boleh Dilakukan ❌ {#donts-}

- Listener yang siap tidak membuktikan kesehatan basis data atau aplikasi.
- Kegagalan transport tidak membuktikan bahwa mutasi yang sedang berjalan telah ditolak.
- Pembukaan batch yang gagal tidak menutup handle yang sudah berhasil sebelumnya.

## Detail Implementasi {#implementation-details}

Konteks SSH menggunakan adapter SSH bersama. Kubernetes menggunakan siklus hidup
proses lokal bersama untuk kubectl dan mengonfirmasi kesiapan penerusan dari
keluarannya. Setiap handle memiliki listener atau proses yang dibuatnya.

## Lihat Juga {#see-also}

- [Adapter SSH](/id/docs/core/execution-engine/adapters/ssh-adapter)
- [Adapter Kubernetes](/id/docs/core/execution-engine/adapters/k8s-adapter)
- [Pengelompokan Koneksi](/id/docs/core/execution-engine/features/connection-pooling)
