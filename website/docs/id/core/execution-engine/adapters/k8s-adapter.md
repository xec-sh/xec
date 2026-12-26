---
title: "Adaptor Kubernetes"
description: "Eksekusi perintah di dalam pod Kubernetes melalui kubectl"
slug: "/id/docs/core/execution-engine/adapters/k8s-adapter"
locale: "id"
canonicalId: "core/execution-engine/adapters/k8s-adapter"
canonicalSha256: "e2e97aeb60183e1a"
---

# Adaptor Kubernetes {#kubernetes-adapter}

Adaptor Kubernetes memungkinkan eksekusi perintah di dalam pod Kubernetes yang sudah ada, dengan penerusan port (port forwarding), akses log, dan penyalinan berkas yang dibangun di atas `kubectl`.

## Ikhtisar {#overview}

Adaptor Kubernetes (`packages/core/src/adapters/kubernetes/index.ts`) memanggil `kubectl` dan menyediakan:

- **Eksekusi perintah pod**, termasuk kontainer tertentu dalam pod multi-kontainer
- **Penerusan port** ke sebuah pod
- **Pengambilan dan streaming log**
- **Penyalinan berkas** ke/dari pod (melalui `kubectl cp`)
- **Penargetan namespace dan konteks**

Adaptor ini tidak membuat, menambal (patch), atau menghapus resource kluster — tidak ada pod, Job, ConfigMap, Secret, maupun Namespace. Semua operasi di sini menargetkan pod yang sudah ada; pembuatan pod berada di luar cakupan, sama seperti adaptor SSH tidak melakukan provisi host yang dihubungkan.

## Penggunaan Dasar {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing pod — string shorthand or options object
const pod = $.k8s('production/my-app-7d9f8c6b5-x2vjm');
// same as: $.k8s({ pod: 'my-app-7d9f8c6b5-x2vjm', namespace: 'production' })

const files = await pod`ls -la /app`.text();
console.log(files);

// Execute in a specific container of a multi-container pod
const container = $.k8s({
  pod: 'multi-container-pod',
  container: 'app',
  namespace: 'default'
});

await container`cat /etc/config/app.yaml`;
```

`$.k8s(target)` mengembalikan `K8sExecutionContext` dengan API berantai (chaining) yang sama seperti target lainnya (`.env()`, `.cd()`, `.timeout()`, `.shell()`, `.retry()`, `.with()`, `.pwd()`, `.which()`, `.transfer`, dan sebagainya) — sebuah langkah yang ditulis untuk target K8s berjalan dengan cara yang sama seperti terhadap SSH, Docker, atau lokal.

## Konfigurasi Pod {#pod-configuration}

### Bekerja dengan Pod yang Ada {#working-with-existing-pods}

```typescript
// Connect to a running pod
const existing = $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production'
});

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/app.log`) {
  console.log(line);
}

// A specific container
const sidecar = $.k8s({
  pod: 'app-pod',
  container: 'logging-agent',
  namespace: 'monitoring'
});
```

`KubernetesAdapterOptions` juga menerima `context` (konteks kluster mana yang akan digunakan — tanpanya, menggunakan apa pun yang aktif di `kubectl config current-context`) dan `kubeconfig` (jalur ke berkas kubeconfig tertentu):

```typescript
const staging = $.k8s({
  pod: 'app-pod',
  namespace: 'staging',
  context: 'staging-cluster'
});
```

## Namespace dan Konteks {#namespace-and-context}

Tidak ada API manajemen namespace (`createNamespace`, `deleteNamespace`, dan sejenisnya tidak ada) — `namespace` pada target hanya memilih namespace tempat `kubectl` mencari pod yang Anda sebutkan:

```typescript
// Default namespace
const defaultNs = $.k8s({ pod: 'my-pod' });

// A specific one
const prodNs = $.k8s({ pod: 'app-pod', namespace: 'production' });
```

### Memindahkan Data Antar-Pod {#moving-data-between-pods}

Tidak ada metode penyalinan lintas namespace khusus; tangkap output dan interpolasikan ke perintah berikutnya, sama seperti yang Anda lakukan secara lokal:

```typescript
const source = $.k8s({ pod: 'source-pod', namespace: 'dev' });
const dest = $.k8s({ pod: 'dest-pod', namespace: 'staging' });

const data = (await source`cat /data/export.json`).stdout;
await dest`cat > /data/import.json <<'XEC_EOF'
${data}
XEC_EOF`;
```

## Penerusan Port {#port-forwarding}

Penerusan port adalah metode pada **pod**, diakses melalui `.pod(name)` — tidak ada `$.k8s.portForward(...)`; `k8s` adalah sebuah metode, bukan namespace, dan penerusan tidak diekspos langsung pada konteks:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-service-7d9f8c6b5-x2vjm');

// Forward a fixed local port to a pod port
const forward = await pod.portForward(8080, 80);

// Access the pod locally
const response = await fetch('http://localhost:8080');

// Close forwarding
await forward.close();
```

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'data', context: 'development' }).pod('database-pod');
const forward = await pod.portForwardDynamic(5432);
try {
  await $`psql -h 127.0.0.1 -p ${forward.localPort} -U app -d app -c 'SELECT 1'`;
} finally {
  await forward.close();
}
```

`K8sPortForward` memiliki `.localPort`, `.remotePort`, `.isOpen`, dan `.close()`. Untuk lebih dari satu port pada pod yang sama, buka lebih dari satu penerusan — tidak ada bentuk batch/multi-port.

## Log {#logs}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// One-shot retrieval
const logs = await pod.logs({ tail: 100, timestamps: true });

// A specific container's logs
const nginxLogs = await pod.logs({ container: 'nginx' });

// The previous instance of a crashed/restarted container
const crashLogs = await pod.logs({ previous: true, container: 'app' });
```

### Streaming Log {#streaming-logs}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production', context: 'production' }).pod('worker-0');
const stream = await pod.follow(line => { process.stdout.write(line); }, {
  container: 'app', tail: 100, timeout: 60_000,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

### Log di Beberapa Pod {#logs-across-several-pods}

Tidak ada panggilan agregasi log berbasis label. Daftarkan pod yang cocok secara langsung dengan `kubectl`, lalu baca masing-masing:

```typescript
const names = (await $`kubectl get pods -n production -l app=web-server -o jsonpath='{.items[*].metadata.name}'`.text())
  .split(/\s+/);

for (const name of names) {
  const logs = await $.k8s({ namespace: 'production' }).pod(name).logs({ tail: 50 });
  console.log(`${name}:\n${logs}`);
}
```

`KubernetesAdapter.getPodFromSelector(selector, namespace?)` dan `.isPodReady(pod, namespace?)` juga tersedia dan melakukan versi satu pod dari proses ini (kecocokan pertama untuk pemilih label, dan pemeriksaan kesiapan), dapat diakses melalui `($.getAdapter('kubernetes'))` dengan cast ke `KubernetesAdapter`, namun untuk hal selain satu pod, `kubectl get pods` lebih sederhana.

## Operasi Berkas {#file-operations}

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('app-pod');

// Copy a file (or a directory — kubectl cp handles both) to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs/error.log', '/local/logs/error.log');

// With a specific container
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Tidak ada opsi kompresi — `copyTo`/`copyFrom` menjalankan `kubectl cp` persis seperti perilakunya di baris perintah. Ini adalah panggilan asli pod; permukaan lintas-target yang seragam menjangkau `kubectl cp` yang sama melalui `$.k8s(pod).transfer.upload(local, remote)` dan `.download(remote, local)`, yang membawa namespace, kontainer, dan konteks kluster target. Hanya tata bahasa URL dari `$.transfer.copy()` yang tidak memiliki jalur Kubernetes — metode tersebut menangani jalur lokal/SSH/Docker.

## Pod Multi-Kontainer {#multi-container-pods}

Kontainer sidecar — proxy service mesh seperti milik Istio, agen pencatatan log, atau apa pun yang berjalan bersama kontainer utama di pod yang sama — diakses dengan cara yang sama seperti kontainer lainnya: sebutkan namanya secara eksplisit.

```typescript
// The main container
const app = $.k8s({ pod: 'app-pod', container: 'app', namespace: 'default' });
await app`npm run migrate`;

// A sidecar
const proxy = $.k8s({ pod: 'app-pod', container: 'istio-proxy', namespace: 'default' });
await proxy`curl -s localhost:15000/clusters`;
```

Tidak ada panggilan khusus untuk "mendaftar kontainer di pod ini" — baca langsung dari `kubectl get pod`: `` await $`kubectl get pod app-pod -n default -o jsonpath='{.spec.containers[*].name}'` ``.

## Penanganan Kesalahan {#error-handling}

Kegagalan melempar `KubernetesError` atau `CommandError`, keduanya memperluas `ExecutionError` dengan `kind` untuk percabangan alih-alih kode kesalahan tertentu:

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const pod = $.k8s({ pod: 'app-pod', namespace: 'default' });

try {
  await pod`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Pod or container does not exist');
    } else if (error.kind === 'connection-refused' || error.kind === 'connection-lost') {
      console.error('Cluster unreachable — check kubeconfig and context');
    }
  }
}
```

## Detail Implementasi {#implementation-details}

Adaptor Kubernetes diimplementasikan di:
- `packages/core/src/adapters/kubernetes/index.ts` — adaptor utama, pemanggilan `kubectl`, penerusan port, streaming log, penyalinan berkas
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` — `K8sExecutionContext`/`K8sPod`, antarmuka fluent yang ditampilkan di sepanjang halaman ini
- `packages/core/src/adapters/kubernetes/kubernetes-utils.ts` — penguraian target dan helper

## Lihat Juga {#see-also}

- [Adaptor SSH](/id/docs/core/execution-engine/adapters/ssh-adapter)
- [Adaptor Docker](/id/docs/core/execution-engine/adapters/docker-adapter)
- [Streaming](/id/docs/core/execution-engine/features/streaming)
