---
sidebar_position: 6
title: "Dosya İşlemleri"
description: "kubectl cp kullanarak yerel dosya sistemi ile Kubernetes podları arasında dosya aktarımı"
slug: "/tr/docs/targets/kubernetes/file-operations"
locale: "tr"
canonicalId: "targets/kubernetes/file-operations"
canonicalSha256: "f3f29551bc5b9802"
---

# Dosya İşlemleri {#file-operations}

Dosya aktarımı bir pod tutamacı (handle) aracılığıyla her iki yönde de `kubectl cp` üzerinden çalışır.

## Poda / Poddan Kopyalama {#copy-to--from-a-pod}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-server');

await pod.copyTo('./config.json', '/app/config.json');
await pod.copyFrom('/app/logs/application.log', './app-logs.log');
```

Her ikisi de bir dizin yolu da kabul eder — hedef kapsayıcı içinde `tar` kullanılabilir olması koşuluyla `kubectl cp` özyinelemeli olarak kopyalar (`kubectl exec` üzerinden bir tar arşivi akıtarak kopyalar):

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo('./assets/', '/app/assets/');
await pod.copyFrom('/app/generated-reports/', './reports/');
```

Tekdüze hedefler arası yüzey, bir pod tutamacı olmadan aynı `kubectl cp` komutuna ulaşır: `$.k8s(pod).transfer.upload(local, remote)` ve `.download(remote, local)` hedefin ad alanını, kapsayıcısını ve küme bağlamını taşır — aynı çağrılar `$.ssh(...)` ve `$.docker(...)` motorlarına karşı da çalışır. Bkz. [K8s bağdaştırıcısı](../../core/execution-engine/adapters/k8s-adapter.md) sayfası.

## Belirli Bir Kapsayıcıya Kopyalama {#copying-to-a-specific-container}

`copyTo`/`copyFrom` üçüncü bir `container` argümanı kabul eder. Xec bunu ayrı bir `kubectl cp -c` seçeneği olarak geçirir; asla bir dosya adının parçası olmaz. Pod tutamacı her iki yön için de yapılandırılmış ad alanını, bağlamı ve kubeconfig'i korur.

```typescript
const pod = $.k8s({
  namespace: 'production', context: 'production-cluster',
  kubeconfig: '/etc/kubernetes/production.yaml',
}).pod('multi-container-pod');
await pod.copyTo('./nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
await pod.copyFrom('/var/log/nginx/access.log', './access.log', 'nginx');
```

Alt düzey bağdaştırıcı, bir pod tutamacına ihtiyaç duyulmadığında aynı işlemi sunar:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.copyFiles('./nginx.conf', 'multi-container-pod:/etc/nginx/nginx.conf', {
  namespace: 'production',
  container: 'nginx',
  direction: 'to',
});
```

## Yapılandırma Dağıtımı {#configuration-deployment}

Yalnızca `copyTo`/`copyFrom`/`exec`/`nothrow` kullanan tipik bir yedekle-dağıt-doğrula dizisi:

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

## Günlük ve Yedek Toplama {#log-and-backup-collection}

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

## Hata Yönetimi ve Yeniden Denemeler {#error-handling-and-retries}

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

## Bütünlük Doğrulaması {#integrity-verification}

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

## İzinler {#permissions}

`copyTo`/`copyFrom`, `kubectl cp` aracının kendisinin koruduğu dışında hiçbir izin meta verisini korumaz — önemliyse izinleri sonrasında açıkça ayarlayın:

```typescript
const configFile = './config.json';
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo(configFile, '/tmp/new-config.json');
await pod.exec`chown app:app /tmp/new-config.json && chmod 600 /tmp/new-config.json`;
await pod.exec`mv /tmp/new-config.json /app/config/secure-config.json`;
```

## Performans Notları {#performance-notes}

- Çok sayıda küçük dosya `kubectl cp` üzerinde yavaştır (çağrı başına bir tar akışı). Bunun yerine yerel olarak arşivleyin, tek arşivi kopyalayın ve podun içinde çıkarın:

  ```typescript
  const localDir = './assets';
  const remoteDir = '/app/assets';
  const pod = $.k8s({ namespace: 'production' }).pod('web-server');
  await $`tar -czf /tmp/transfer.tar.gz -C ${localDir} .`;
  await pod.copyTo('/tmp/transfer.tar.gz', '/tmp/transfer.tar.gz');
  await pod.exec`mkdir -p ${remoteDir} && tar -xzf /tmp/transfer.tar.gz -C ${remoteDir}`;
  ```

- Koşulsuz olarak üzerine yazmak yerine önce sağlama toplamlarını (yukarıdaki Bütünlük Doğrulaması bölümünde olduğu gibi) karşılaştırarak gerekmeyen kopyalamaları atlayın.
- Çok büyük dosyalar için `kubectl cp` yerine bir birim bağlaması (volume mount) veya nesne depolaması tercih edin.
