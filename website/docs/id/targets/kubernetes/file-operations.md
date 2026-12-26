---
sidebar_position: 6
title: "Operasi Berkas"
description: "Transfer berkas antara sistem berkas lokal dan pod Kubernetes menggunakan kubectl cp"
slug: "/id/docs/targets/kubernetes/file-operations"
locale: "id"
canonicalId: "targets/kubernetes/file-operations"
canonicalSha256: "f3f29551bc5b9802"
---

# Operasi Berkas {#file-operations}

Transfer berkas berjalan melalui `kubectl cp`, di kedua arah, melalui handle pod.

## Menyalin Ke / Dari Pod {#copy-to--from-a-pod}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-server');

await pod.copyTo('./config.json', '/app/config.json');
await pod.copyFrom('/app/logs/application.log', './app-logs.log');
```

Keduanya juga menerima jalur direktori — `kubectl cp` menyalin secara rekursif,
asalkan `tar` tersedia di dalam kontainer target (perintah ini menyalin dengan
mengalirkan arsip tar melalui `kubectl exec`):

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo('./assets/', '/app/assets/');
await pod.copyFrom('/app/generated-reports/', './reports/');
```

Permukaan lintas-target yang seragam menjangkau `kubectl cp` yang sama tanpa
handle pod: `$.k8s(pod).transfer.upload(local, remote)` dan
`.download(remote, local)` membawa namespace, kontainer, dan konteks klaster
target — pemanggilan yang sama berfungsi pada engine `$.ssh(...)` dan
`$.docker(...)`. Lihat halaman
[adapter K8s](../../core/execution-engine/adapters/k8s-adapter.md).

## Menyalin ke Kontainer Tertentu {#copying-to-a-specific-container}

`copyTo`/`copyFrom` menerima argumen ketiga `container`. Xec meneruskannya
sebagai opsi `kubectl cp -c` terpisah; argumen ini tidak pernah menjadi bagian
dari nama berkas. Handle pod mempertahankan namespace, konteks, dan kubeconfig
yang dikonfigurasi untuk kedua arah.

```typescript
const pod = $.k8s({
  namespace: 'production', context: 'production-cluster',
  kubeconfig: '/etc/kubernetes/production.yaml',
}).pod('multi-container-pod');
await pod.copyTo('./nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
await pod.copyFrom('/var/log/nginx/access.log', './access.log', 'nginx');
```

Adapter tingkat lebih rendah mengekspos operasi yang sama ketika handle pod
tidak diperlukan:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.copyFiles('./nginx.conf', 'multi-container-pod:/etc/nginx/nginx.conf', {
  namespace: 'production',
  container: 'nginx',
  direction: 'to',
});
```

## Deployment Konfigurasi {#configuration-deployment}

Urutan umum cadangkan-lalu-deploy-lalu-validasi, hanya menggunakan
`copyTo`/`copyFrom`/`exec`/`nothrow`:

```typescript
async function deployConfig(podName: string, configDir: string) {
  const pod = $.k8s({ namespace: 'production' }).pod(podName);
  const backupDir = `./backup/${Date.now()}`;

  await pod.copyFrom('/app/config/', `${backupDir}/`);
  await pod.copyTo(`${configDir}/`, '/app/config/');

  const validation = await pod.exec`/app/bin/validate-config`.nothrow();
  if (!validation.ok) {
    await pod.copyTo(`${backupDir}/`, '/app/config/'); // roll back
    throw new Error(`Configuration validation failed: ${validation.stderr}`);
  }
}
```

## Pengumpulan Log dan Cadangan {#log-and-backup-collection}

```typescript
async function collectLogs(podName: string, remoteFiles: string[], localDir: string) {
  const pod = $.k8s({ namespace: 'production' }).pod(podName);

  for (const remote of remoteFiles) {
    await pod.copyFrom(remote, `${localDir}/${remote.split('/').pop()}`);
  }
}

async function backupDatabase(dbPod: string) {
  const pod = $.k8s({ namespace: 'production' }).pod(dbPod);
  const remoteFile = `/tmp/backup-${Date.now()}.sql`;

  await pod.exec`pg_dump myapp > ${remoteFile}`;
  await pod.copyFrom(remoteFile, `./backups/${remoteFile.split('/').pop()}`);
  await pod.exec`rm ${remoteFile}`;
}
```

## Penanganan Kesalahan dan Percobaan Ulang {#error-handling-and-retries}

```typescript
import type { K8sPod } from '@xec-sh/core';

async function robustCopy(
  pod: K8sPod,
  localPath: string,
  remotePath: string,
  direction: 'to' | 'from',
  retries = 3
) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      if (direction === 'to') await pod.copyTo(localPath, remotePath);
      else await pod.copyFrom(remotePath, localPath);
      return;
    } catch (error) {
      if (attempt === retries) throw error;
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
}
```

## Verifikasi Integritas {#integrity-verification}

```typescript
import type { K8sPod } from '@xec-sh/core';

async function verifiedCopyTo(pod: K8sPod, localPath: string, remotePath: string) {
  const localHash = (await $`md5sum ${localPath}`.text()).split(' ')[0];

  await pod.copyTo(localPath, remotePath);

  const remoteHash = (await pod.exec`md5sum ${remotePath}`.text()).split(' ')[0];

  if (localHash !== remoteHash) {
    throw new Error(`Integrity check failed: ${localHash} != ${remoteHash}`);
  }
}
```

## Izin Akses {#permissions}

`copyTo`/`copyFrom` tidak mempertahankan metadata izin akses selain yang
dilakukan oleh `kubectl cp` itu sendiri — atur izin akses secara eksplisit
setelahnya jika diperlukan:

```typescript
const configFile = './config.json';
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo(configFile, '/tmp/new-config.json');
await pod.exec`chown app:app /tmp/new-config.json && chmod 600 /tmp/new-config.json`;
await pod.exec`mv /tmp/new-config.json /app/config/secure-config.json`;
```

## Catatan Performa {#performance-notes}

- Banyak berkas berukuran kecil lambat disalin melalui `kubectl cp` (satu
  stream tar per pemanggilan). Arsipkan secara lokal, salin satu arsip tunggal
  tersebut, lalu ekstrak di dalam pod sebagai gantinya:

  ```typescript
  const localDir = './assets';
  const remoteDir = '/app/assets';
  const pod = $.k8s({ namespace: 'production' }).pod('web-server');
  await $`tar -czf /tmp/transfer.tar.gz -C ${localDir} .`;
  await pod.copyTo('/tmp/transfer.tar.gz', '/tmp/transfer.tar.gz');
  await pod.exec`mkdir -p ${remoteDir} && tar -xzf /tmp/transfer.tar.gz -C ${remoteDir}`;
  ```

- Lewati penyalinan yang tidak diperlukan dengan membandingkan checksum terlebih
  dahulu (seperti pada Verifikasi Integritas di atas) alih-alih menimpa secara
  tanpa syarat.
- Untuk berkas yang sangat besar, utamakan volume mount atau object storage
  dibandingkan `kubectl cp`.
