---
sidebar_position: 2
title: "Eksekusi Pod"
description: "Menjalankan perintah di dalam pod Kubernetes dengan Xec"
slug: "/id/docs/targets/kubernetes/pod-execution"
locale: "id"
canonicalId: "targets/kubernetes/pod-execution"
canonicalSha256: "7fe9f32da19637d7"
---

# Eksekusi Pod {#pod-execution}

Eksekusi perintah di dalam pod dilakukan melalui `kubectl exec`. Halaman ini membahas opsi yang membentuk pemanggilan tersebut: pemilihan pod, TTY/stdin, shell vs. raw, lingkungan dan direktori kerja, batas waktu, serta penanganan error. Lihat [Ikhtisar Target Kubernetes](./overview.md) untuk dasar-dasar `$.k8s(...)` dan [Pod Multi-Kontainer](./multi-container.md) untuk menargetkan kontainer tertentu.

## Eksekusi Pod Langsung {#direct-pod-execution}

```typescript
import { $ } from '@xec-sh/core';

const processes = await $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production',
})`ps aux`.text();

console.log(processes);
```

## Menggunakan Instans Pod {#using-a-pod-instance}

Untuk beberapa perintah terhadap pod yang sama, dapatkan pegangannya sekali saja:

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('my-app-pod');

const hostname = await pod.exec`hostname`.text();
const processes = await pod.exec`ps aux | grep node`;

console.log(`Pod: ${hostname}`);
```

## Pemilihan Pod Berdasarkan Label {#pod-selection-by-label}

Nilai `pod` yang diawali dengan `-l` akan diresolusi menjadi nama pod yang cocok sebelum pemanggilan exec berjalan — adapter mencari pod pertama yang cocok dengan pemilih (selector) lalu melakukan exec ke pod tersebut, bukan ke pemilih itu sendiri:

```typescript
await $.k8s({
  pod: '-l app=web,env=production',
  namespace: 'production',
})`systemctl status nginx`;
```

Tidak ada pencocokan glob atau regex pada nama pod — nilai `pod` tanpa awalan `-l` digunakan sebagai nama pod literal.

## TTY dan Stdin {#tty-and-stdin}

```typescript
// Full interactive TTY (implies stdin)
await $.k8s({ pod: 'debug-pod', tty: true })`top -b -n 1`;

// Explicitly disable stdin (no -i passed to kubectl)
await $.k8s({ pod: 'worker-pod', stdin: false })`batch-process --config /app/config.json`;
```

`kubectl exec` mendapatkan `-i` secara default setiap kali `stdin` tidak secara eksplisit bernilai `false` — perintah biasa sudah dijalankan dengan stdin terpasang. `tty: true` juga menambahkan `-t` dan selalu menyiratkan `-i`, terlepas dari opsi `stdin`.

## Flag kubectl Kustom {#custom-kubectl-flags}

`execFlags` menambahkan argumen mentah ke pemanggilan `kubectl exec`:

```typescript
await $.k8s({
  pod: 'my-pod',
  execFlags: ['--request-timeout=30s'],
})`long-running-command`;
```

## Eksekusi Shell vs. Raw {#shell-vs-raw-execution}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
// Through a shell — interpolated values are quoted for it
await pod.exec`ps aux | grep node | wc -l`;
await pod.exec`echo $HOME`;                 // shell expands this

const userInput = 'x; rm -rf /tmp/*';
await pod.exec`echo ${userInput}`;          // safe: shell-escaped, printed literally
await pod.raw`echo ${userInput}`;           // unsafe: spliced into the command as-is
```

Keduanya tetap berjalan melalui shell di dalam pod (pipe, `&&`, dan pengalihan bekerja di keduanya) — perbedaannya hanyalah apakah nilai `${}` yang diinterpolasi di-escape terlebih dahulu. `exec` adalah default dan aman untuk nilai yang tidak tepercaya; gunakan `raw` hanya untuk nilai yang sudah Anda percayai atau yang memang dimaksudkan sebagai sintaks shell.

## Lingkungan dan Direktori Kerja {#environment-and-working-directory}

`namespace` dan `container` diatur sekali, saat pemanggilan `$.k8s(...)` atau shorthand — keduanya tidak dapat diubah melalui chaining. `env` dan `cwd` dapat diubah:

```typescript
const configured = $.k8s({ pod: 'my-pod' })
  .env({ DATABASE_URL: 'postgres://localhost:5432/mydb' })
  .cd('/app');

await configured`echo "DB: $DATABASE_URL" && pwd`;
```

Keduanya mencapai pod sebagai pembuka shell (`cd ... && export ... && <command>`) — keduanya berjalan di dalam pod, bukan di mesin yang menjalankan Xec.

## Batas Waktu dan Percobaan Ulang {#timeouts-and-retries}

```typescript
const longRunning = $.k8s({ pod: 'batch-processor' }).timeout(300_000); // ms
await longRunning`large-batch-job --input /data/large-file.csv`;

const resilient = $.k8s({ pod: 'api-pod' }).retry({
  maxRetries: 3,
  initialDelay: 1000,
});
await resilient`curl -f http://external-api/data`;
```

## Streaming Keluaran {#streaming-output}

`ProcessPromise` mendukung iterasi baris asinkron untuk perintah apa pun yang berjalan lama, termasuk kubernetes:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const tail = pod.exec`tail -f /var/log/app.log`;

for await (const line of tail) {
  if (line.includes('ERROR')) console.error(line);
}
```

Keluar dari loop dan panggil `tail.kill()` untuk menghentikannya. Khusus untuk log pod (dibandingkan perintah streaming sembarang), lebih disarankan menggunakan `pod.streamLogs()` / `pod.follow()` — lihat [Streaming Log](./log-streaming.md).

## Penanganan Error {#error-handling}

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s({ pod: 'worker-pod' })`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError && error.code === 'KUBERNETES_ERROR') {
    console.log('kubectl failed:', error.message);
    console.log('stderr:', error.details?.stderr);
  }
}
```

Gunakan `.nothrow()` untuk mendapatkan hasil alih-alih error yang dilempar:

```typescript
const result = await $.k8s({ pod: 'test-pod' })`risky-operation`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed with code:', result.exitCode);
  console.log('Error:', result.stderr);
}
```

## Memeriksa Kesiapan Pod {#checking-pod-readiness}

`isPodReady` dan `getPodFromSelector` berada di adapter, bukan di konteks pod — akses keduanya melalui `$.getAdapter('kubernetes')`:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

if (await k8s.isPodReady('my-pod', 'default')) {
  await $.k8s({ pod: 'my-pod' })`echo ready`;
}
```
