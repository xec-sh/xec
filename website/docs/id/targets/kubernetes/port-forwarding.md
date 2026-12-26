---
sidebar_position: 4
title: "Penerusan Port"
description: "Penerusan port Kubernetes untuk akses lokal ke layanan pod"
slug: "/id/docs/targets/kubernetes/port-forwarding"
locale: "id"
canonicalId: "targets/kubernetes/port-forwarding"
canonicalSha256: "b3c91ebf4007569c"
---

# Penerusan Port {#port-forwarding}

Penerusan port menjalankan `kubectl port-forward` sebagai proses anak dan mengikat port lokal ke port pod. Operasi ini menargetkan namespace jaringan bersama milik pod, bukan satu kontainer individual — lihat [Pod Multi-Kontainer](./multi-container.md).

## Port Lokal Tetap {#fixed-local-port}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-app');

const forward = await pod.portForward(8080, 80); // already open when this resolves
console.log(`Access app at: http://localhost:${forward.localPort}`);

await $`curl http://localhost:8080/health`;

await forward.close();
```

## Port Lokal Dinamis {#dynamic-local-port}

Biarkan kubectl meminta port lokal dari OS. Nilai `localPort` yang dikembalikan adalah
pendengar (*listener*) aktual yang dilaporkan oleh kubectl, bukan kandidat acak yang ditebak di awal:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForwardDynamic(3000); // remote port 3000, local port assigned
console.log(`API available at: http://localhost:${forward.localPort}`);

await forward.close();
```

## Status Penerusan {#forward-state}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForward(5432, 5432);

console.log(forward.localPort, forward.remotePort, forward.isOpen); // true

await forward.close();
console.log(forward.isOpen); // false
```

Selalu tutup penerusan yang Anda buka — setiap penerusan adalah subproses `kubectl` yang aktif:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const dbForward = await pod.portForward(5432, 5432);
try {
  await $`pg_dump -h localhost -p ${dbForward.localPort} mydb > backup.sql`;
} finally {
  await dbForward.close();
}
```

## Batas Waktu, Pembatalan, dan Kepemilikan {#deadlines-cancellation-and-ownership}

Kedua metode pod menerima `{ timeout, signal, maxBuffer }` sebagai argumen terakhirnya.
`timeout` membatasi kesiapan dalam milidetik (`0` menonaktifkan batas waktu tersebut).
Sinyal tetap terpasang setelah siap, sehingga pembatalan juga menutup penerusan yang sedang terbuka.
Konteks dan kubeconfig dari target pod berlaku untuk operasi ini.

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
import { getExecutionSignal } from '@xec-sh/core';

const forward = await pod.portForwardDynamic(3000, {
  timeout: 10_000,
  signal: getExecutionSignal(),
  maxBuffer: 1024 * 1024,
});
try {
  await $`curl http://localhost:${forward.localPort}/health`;
} finally {
  await forward.close();
}
```

Promise akan ditolak jika kubectl keluar sebelum melaporkan kesiapan, bahkan dengan kode keluar
nol. `close()` menunggu penghentian native; pembuangan (*disposal*) adapter juga menunggu
penerusan yang terbuka atau sedang dimulai. Penerusan yang sudah siap dapat berhenti sewaktu-waktu: `isOpen`
mencerminkan status tersebut, dan konektivitas tingkat aplikasi tetap perlu diperiksa.

## Beberapa Penerusan Sekaligus {#multiple-forwards}

```typescript
const k8s = $.k8s({ namespace: 'production' });

const webForward = await k8s.pod('web-server').portForward(8080, 80);
const dbForward = await k8s.pod('database').portForward(5432, 5432);

await $`curl http://localhost:${webForward.localPort}/health`;
await $`pg_isready -h localhost -p ${dbForward.localPort}`;

await Promise.all([webForward.close(), dbForward.close()]);
```

## Bentuk Adapter Tingkat Rendah {#low-level-adapter-form}

Tanpa pegangan pod (*pod handle*), `portForward` milik adapter sendiri memerlukan pemanggilan `.open()` secara eksplisit — tidak seperti API pod, metode ini tidak terbuka otomatis:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

const forward = await k8s.portForward('nginx-pod', 0, 80, {
  namespace: 'production',
  dynamicLocalPort: true,
});
await forward.open();

await forward.close();
```

## Penanganan Kesalahan {#error-handling}

```typescript
async function robustPortForward(podName: string, localPort: number, remotePort: number) {
  const pod = $.k8s({ namespace: 'default' }).pod(podName);

  try {
    return await pod.portForward(localPort, remotePort);
  } catch (error) {
    if (error instanceof Error && error.message.includes('address already in use')) {
      return await pod.portForwardDynamic(remotePort);
    }
    throw error;
  }
}
```

## Praktik Terbaik {#best-practices}

- Utamakan port dinamis (`portForwardDynamic`) untuk menghindari konflik port lokal.
- Tunggu `close()` di dalam blok `finally` dan teruskan sinyal milik operasi pemegang kendali. Skrip CLI Xec menggunakan cakupan pembatalannya sendiri alih-alih penangan sinyal proses yang saling bersaing.
- `kubectl port-forward` hanya mengikat ke localhost secara default; penerusan tidak dapat dijangkau dari mesin lain tanpa pengaturan tambahan.
- Uji konektivitas sebelum mengandalkan penerusan: `` await $`nc -z localhost ${forward.localPort}`.nothrow() ``.
