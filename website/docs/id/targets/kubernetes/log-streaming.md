---
sidebar_position: 5
title: "Streaming Log"
description: "Ambil atau ikuti log Kubernetes dengan buffering terbatas dan penyelesaian eksplisit"
slug: "/id/docs/targets/kubernetes/log-streaming"
locale: "id"
canonicalId: "targets/kubernetes/log-streaming"
canonicalSha256: "fea44fe0cdf39fbd"
---

# Streaming Log {#log-streaming}

Handle pod menjalankan `kubectl logs` dengan namespace, konteks, dan kubeconfig yang dipilih pada `$.k8s(...)`. Pengambilan sekali jalan mengembalikan teks; streaming mengekspos handle dengan penyelesaian yang dapat diamati dan penghentian yang ditunggu.

## Pengambilan Statis {#static-retrieval}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const logs = await pod.logs({ tail: 100, timestamps: true });
console.log(logs);

// Requires an actual previous container instance.
const previous = await pod.logs({ previous: true, tail: 200 });
```

`pod.logs()` tidak mengikuti (follow) log. Keluar dari kubectl dengan kode bukan nol akan menolak (reject) dengan `ExecutionError` dan `code: 'KUBERNETES_ERROR'`.

## Streaming Real-Time {#real-time-streaming}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.streamLogs(
  line => process.stdout.write(line),
  { follow: true, tail: 10, maxBuffer: 1024 * 1024 }
);

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

Callback menerima baris utuh, termasuk baris baru (newline) aslinya. Baris kosong, spasi putih, dan UTF-8 yang terpecah di seluruh potongan native tetap dipertahankan. Baris terakhir yang tidak diakhiri newline dikirimkan sekali tanpa menambahkan newline. Pemangkasan atau pemformatan menjadi pilihan pemanggil.

`stream.completion` selesai setelah proses anak dan outputnya selesai. Promise ini menolak pada status keluar yang gagal, kesalahan callback, pembatalan, batas waktu, atau batas buffer. `await stream.stop()` meminta penghentian dan menunggu penyelesaian yang sama; pemanggilan berulang berbagi hasil tersebut. Penghentian yang disengaja tidak memunculkan kesalahan kubectl buatan, tetapi kegagalan yang sudah teramati tetap menjadi kegagalan.

`follow()` mengaktifkan `follow: true`; opsinya menghilangkan `follow` dan `previous`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.follow(line => process.stdout.write(line), {
  tail: 20, timestamps: true,
});

// When the owning operation is finished:
await stream.stop();
```

## Tenggat Waktu dan Pembatalan {#deadlines-and-cancellation}

Stream follow tidak memiliki tenggat waktu secara default. `timeout` dalam satuan milidetik; `0` menonaktifkannya. Stream non-follow menggunakan tenggat waktu yang dikonfigurasi adaptor. `maxBuffer` membatasi setiap baris log dan stderr yang ditangkap alih-alih menahan seluruh stream. Batas atau tenggat waktu menghentikan proses kubectl yang dimiliki sebelum penyelesaian menolak.

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const cancellation = new AbortController();
const stream = await pod.follow(line => process.stdout.write(line), {
  signal: cancellation.signal,
  timeout: 60_000,
  maxBuffer: 1024 * 1024,
});

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

Berikan `AbortSignal` milik operasi pengelola saat menyematkan API ini. Dalam skrip CLI Xec, `getExecutionSignal()` mengekspos cakupan pembatalan kooperatif perintah; jangan pasang penangan sinyal proses yang saling bersaing.

## Streaming Spesifik Kontainer {#container-specific-streaming}

```typescript
const multiPod = $.k8s({ namespace: 'production' }).pod('multi-container-pod');
const stream = await multiPod.follow(line => process.stdout.write(line), {
  container: 'nginx', tail: 50,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## Bentuk Adaptor Tingkat Rendah {#low-level-adapter-form}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;
const stream = await k8s.streamLogs('web-server-pod', line => process.stdout.write(line), {
  namespace: 'production', context: 'production-cluster',
  follow: true, timestamps: true,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## Beberapa Pod {#multiple-pods}

Tidak ada agregasi bawaan. Kelola masing-masing stream, pasang handler penyelesaian, dan tunggu semua penghentian. Blok `finally` juga mencakup skenario ketika stream berikutnya gagal dimulai setelah stream sebelumnya dibuka.

```typescript
import type { K8sLogStream } from '@xec-sh/core';

async function streamAll(pods: string[], namespace: string, signal: AbortSignal) {
  const streams: K8sLogStream[] = [];
  try {
    for (const name of pods) {
      streams.push(await $.k8s({ namespace }).pod(name).follow(
        line => process.stdout.write(`[${name}] ${line}`), { signal, tail: 50 },
      ));
    }
    await Promise.all(streams.map(stream => stream.completion));
  } finally {
    await Promise.allSettled(streams.map(stream => stream.stop()));
  }
}
```

## Praktik Terbaik {#best-practices}

- Batasi `tail` untuk membatasi riwayat awal yang dikirimkan sebelum mengikuti log.
- Amati `completion`; menerima sebuah handle bukanlah bukti bahwa stream tetap sehat.
- Tunggu `stop()` sebelum melepaskan resource yang dimiliki oleh operasi Anda.
- `previous: true` memerlukan instans kontainer sebelumnya yang benar-benar ada; tidak ada fallback.
