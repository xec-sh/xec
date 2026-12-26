---
sidebar_position: 1
title: "Ikhtisar Target Kubernetes"
description: "Eksekusi perintah di dalam pod Kubernetes melalui kubectl exec, dengan penargetan pod/namespace/kontainer dan konteks multi-kluster"
slug: "/id/docs/targets/kubernetes/overview"
locale: "id"
canonicalId: "targets/kubernetes/overview"
canonicalSha256: "7c3f7ed6c488b883"
---

# Ikhtisar Target Kubernetes {#kubernetes-target-overview}

## Ikhtisar {#overview}

Target Kubernetes menjalankan perintah di dalam pod dengan memanggil `kubectl exec`. Xec tidak berkomunikasi langsung dengan API Kubernetes — ia menggerakkan biner `kubectl` dengan cara yang sama seperti Anda melakukannya dari terminal. Adaptor ini berada di `packages/core/src/adapters/kubernetes/`.

## Prasyarat {#prerequisites}

```bash
kubectl version --client
kubectl cluster-info
kubectl config current-context
```

Adaptor mencari `kubectl` di lokasi instalasi umum (Homebrew, Docker Desktop, jalur Linux standar) dan jika tidak ditemukan akan beralih ke `kubectl` di `PATH`. Atur `kubectlPath` secara eksplisit jika biner Anda berada di tempat lain.

## Eksekusi Dasar {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// Shorthand: [namespace/]pod[:container]
await $.k8s('api-pod')`ls -la /app`;
await $.k8s('prod/api-7d9f')`hostname`;
await $.k8s('prod/api-7d9f:sidecar')`ps aux`;

// Object form — the only form that accepts every option
await $.k8s({ pod: 'api-pod', namespace: 'production', container: 'app' })`npm test`;
```

`$.k8s(target)` menerima tepat satu argumen, baik string ringkas maupun objek opsi — keduanya tidak dapat digabungkan. Tidak ada `.container(...)` untuk dirangkai setelahnya; atur pada pemanggilan awal atau akhiran `:container` pada bentuk ringkas.

## Perangkaian (Chaining) {#chaining}

`$.k8s(...)` mengembalikan konteks yang dapat Anda sempurnakan sebelum menjalankan apa pun:

```typescript
const app = $.k8s({ pod: 'api-pod' })
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000)                              // milliseconds; duration strings such as '30s' also work
  .retry({ maxRetries: 3, initialDelay: 1000 });

await app`npm test`;
```

Setiap pemanggilan mengembalikan konteks baru alih-alih mengubah konteks saat ini, sehingga tersusun seperti adaptor lainnya. `.env(...)` digabungkan dengan nilai yang sudah diatur sebelumnya; sisanya menggantikan nilai lama.

## API Pod {#the-pod-api}

`.pod(name)` mengembalikan handle yang terikat pada satu pod, di namespace yang sudah diatur pada konteks, dengan kemampuan lebih dari sekadar exec biasa:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');

await pod.exec`hostname`;                // through a shell, interpolated values quoted
await pod.raw`echo "no escaping here"`;  // values interpolated literally

await pod.logs({ tail: 100 });
await pod.portForward(8080, 80);
await pod.copyTo('./config.json', '/app/config.json');
```

`pod.exec` dan `pod.raw` sama-sama mengembalikan `ProcessPromise` seperti perintah Xec lainnya — `.nothrow()`, `.timeout()`, iterasi baris `for await`, dan `.pipe()` semuanya berfungsi. Lihat [Eksekusi Pod](./pod-execution.md) dan [Pod Multi-Kontainer](./multi-container.md) untuk pemilihan kontainer, [Streaming Log](./log-streaming.md), [Penerusan Port](./port-forwarding.md), serta [Operasi Berkas](./file-operations.md) untuk masing-masing kemampuan secara mendalam.

## Kluster dan Konteks {#cluster-and-context}

Setiap pemanggilan dapat menyebutkan klusternya sendiri:

```typescript
await $.k8s({ pod: 'api', context: 'production-cluster', kubeconfig: '/etc/kubernetes/production.yaml' })`whoami`;
```

Tanpa `context`, target berjalan pada apa pun yang saat ini ditunjuk oleh `kubectl config current-context` di mesin yang menjalankannya — atur secara eksplisit untuk apa pun yang harus mendarat di kluster tertentu terlepas dari status kubectl lokal operator.

Untuk mengatur default bagi setiap pemanggilan `$.k8s(...)` alih-alih mengulanginya, konfigurasikan adaptor sekali di awal:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    kubernetes: {
      context: 'production-cluster',
      kubeconfig: '/etc/kubernetes/production.yaml',
      namespace: 'production',
      kubectlPath: '/usr/local/bin/kubectl',
      kubectlTimeout: 30000,
    },
  },
});
```

Nilai per target yang diteruskan ke masing-masing pemanggilan `$.k8s(...)` akan menimpa default ini.

## Akses Adaptor Tingkat Rendah {#low-level-adapter-access}

Untuk hal-hal yang tidak dicakup oleh API pod — memeriksa kesiapan pod, menyelesaikan pemilih label (label selector), menjalankan `kubectl` sembarang — akses adaptor secara langsung:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.isPodReady('api-pod', 'production');
const pod = await k8s.getPodFromSelector('app=web', 'production');
const { stdout } = await k8s.executeKubectl(['get', 'pods', '-o', 'name'], {
  context: 'production-cluster', throwOnNonZeroExit: true,
  timeout: 10_000, maxBuffer: 1024 * 1024,
});
```

`new KubernetesAdapter(config)` membangun instans mandiri di luar engine, menggunakan bentuk konfigurasi yang sama seperti `configure()` di atas. Instans ini tidak dikelola oleh `$`, jadi panggil `.dispose()` miliknya sendiri setelah Anda selesai menggunakannya.

## Penanganan Kesalahan {#error-handling}

`executeKubectl` mengembalikan `{ stdout, stderr, exitCode }` untuk status keluar bukan nol biasa secara default. Teruskan `throwOnNonZeroExit: true` untuk menolaknya. Kegagalan spawn, batas output, batas waktu, atau pembatalan tetap menolak; hal tersebut tidak pernah diubah menjadi hasil kosong yang berhasil. Batas waktu dan pembatalan menunggu pembersihan proses yang dimiliki.

Status keluar kubectl yang ditolak menggunakan `ExecutionError` dengan `code: 'KUBERNETES_ERROR'` — stdout/stderr berada pada `.details`, bukan langsung pada objek error:

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s('worker-pod')`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    console.error(error.code, error.details?.stderr);
  }
}

// Or without throwing
const result = await $.k8s('worker-pod')`risky-operation`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## Terkait {#related}

- [Eksekusi Pod](./pod-execution.md)
- [Pod Multi-Kontainer](./multi-container.md)
- [Penerusan Port](./port-forwarding.md)
- [Streaming Log](./log-streaming.md)
- [Operasi Berkas](./file-operations.md)
- [Target Kubernetes di `.xec/config.yaml`](../../configuration/targets/kubernetes-targets.md)
- [`xec in` — Eksekusi pod CLI](../../commands/built-in/in.md)
