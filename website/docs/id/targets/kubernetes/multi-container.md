---
sidebar_position: 3
title: "Pod Multi-Kontainer"
description: "Menargetkan kontainer tertentu dalam pod Kubernetes multi-kontainer"
slug: "/id/docs/targets/kubernetes/multi-container"
locale: "id"
canonicalId: "targets/kubernetes/multi-container"
canonicalSha256: "8446113f56cce4d9"
---

# Pod Multi-Kontainer {#multi-container-pods}

Sebuah pod dapat menjalankan beberapa kontainer — proses utama bersama sidecar untuk pencatatan log, proxying, atau metrik. `kubectl exec` hanya berjalan di dalam tepat satu kontainer per pemanggilan, sehingga opsi `container` milik Xec memilih yang mana.

## Menargetkan Kontainer {#targeting-a-container}

`container` disetel di tempat target dibuat — melalui bentuk objek atau akhiran `:container` pada shorthand — bukan melalui chaining:

```typescript
import { $ } from '@xec-sh/core';

await $.k8s({ pod: 'web-app-pod', container: 'app', namespace: 'production' })`curl -s http://localhost:8080/health`;

await $.k8s({ pod: 'web-app-pod', container: 'log-collector', namespace: 'production' })`tail -n 50 /var/log/app.log`;

// Shorthand form
await $.k8s('production/web-app-pod:log-collector')`tail -n 50 /var/log/app.log`;
```

Tanpa `container`, `kubectl exec` menggunakan bawaan pod (kontainer pertamanya).

## Menemukan Kontainer {#discovering-containers}

Tidak ada daftar kontainer tingkat Xec — tanyakan langsung ke `kubectl` melalui adaptor:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

async function getContainers(pod: string, namespace: string): Promise<string[]> {
  const { stdout } = await k8s.executeKubectl([
    'get', 'pod', pod,
    '-n', namespace,
    '-o', 'jsonpath={.spec.containers[*].name}',
  ], { throwOnNonZeroExit: true });
  return stdout.trim().split(' ').filter(Boolean);
}
```

## Menjalankan Perintah di Setiap Kontainer {#running-a-command-in-every-container}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('kubernetes') as KubernetesAdapter;
const { stdout } = await adapter.executeKubectl([
  'get', 'pod', 'multi-container-pod', '-n', 'production',
  '-o', 'jsonpath={.spec.containers[*].name}',
], { throwOnNonZeroExit: true });
const containers = stdout.trim().split(/\s+/).filter(Boolean);

const results = await Promise.all(
  containers.map((container) =>
    $.k8s({ pod: 'multi-container-pod', container, namespace: 'production' })`hostname`.nothrow()
  )
);

containers.forEach((container, i) => {
  console.log(container, results[i]!.ok ? 'ok' : results[i]!.stderr);
});
```

Setiap kontainer mendapatkan proses `kubectl exec`-nya sendiri — tidak ada pengelompokan batch, sehingga ini menjadi satu subproses per kontainer per perintah.

## Kontainer Berbagi Jaringan Pod {#containers-share-the-pods-network}

Semua kontainer dalam sebuah pod berbagi satu namespace jaringan dan karenanya berbagi satu IP. Kontainer yang mendengarkan pada port 8080 dapat dijangkau di `localhost:8080` dari kontainer lain mana pun di pod yang sama, dan [penerusan port](./port-forwarding.md) menargetkan pod, bukan kontainer tertentu — tidak ada opsi `container` pada `portForward`. Pilih kontainer dengan memilih port jarak jauh yang tepat, bukan dengan menyebutkan nama kontainernya.

## Terkait {#related}

- [Eksekusi Pod](./pod-execution.md) untuk TTY, stdin, shell/raw, dan penanganan kesalahan — semuanya berlaku dengan cara yang sama per kontainer.
- [Penerusan Port](./port-forwarding.md)
- [Operasi Berkas](./file-operations.md)
