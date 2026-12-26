---
sidebar_position: 6
title: "Operacje na plikach"
description: "Przesyłanie plików między lokalnym systemem plików a podami Kubernetes za pomocą kubectl cp"
slug: "/pl/docs/targets/kubernetes/file-operations"
locale: "pl"
canonicalId: "targets/kubernetes/file-operations"
canonicalSha256: "f3f29551bc5b9802"
---

# Operacje na plikach {#file-operations}

Przesyłanie plików odbywa się w obu kierunkach przez `kubectl cp` za pomocą uchwytu poda.

## Kopiowanie do i z poda {#copy-to--from-a-pod}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-server');

await pod.copyTo('./config.json', '/app/config.json');
await pod.copyFrom('/app/logs/application.log', './app-logs.log');
```

Obie metody akceptują również ścieżkę katalogu — `kubectl cp` kopiuje rekurencyjnie, pod warunkiem że wewnątrz docelowego kontenera dostępne jest narzędzie `tar` (kopiowanie polega na strumieniowaniu archiwum tar przez `kubectl exec`):

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo('./assets/', '/app/assets/');
await pod.copyFrom('/app/generated-reports/', './reports/');
```

Jednolity interfejs międzycelowy sięga do tego samego `kubectl cp` bez uchwytu poda: `$.k8s(pod).transfer.upload(local, remote)` oraz `.download(remote, local)` przenoszą przestrzeń nazw, kontener i kontekst klastra celu — identyczne wywołania działają także dla silników `$.ssh(...)` oraz `$.docker(...)`. Zobacz stronę [adaptera K8s](../../core/execution-engine/adapters/k8s-adapter.md).

## Kopiowanie do konkretnego kontenera {#copying-to-a-specific-container}

`copyTo`/`copyFrom` przyjmują trzeci argument `container`. Xec przekazuje go jako oddzielną opcję `kubectl cp -c`; nigdy nie staje się on częścią nazwy pliku. Uchwyt poda zachowuje skonfigurowaną przestrzeń nazw, kontekst oraz kubeconfig w obu kierunkach.

```typescript
const pod = $.k8s({
  namespace: 'production', context: 'production-cluster',
  kubeconfig: '/etc/kubernetes/production.yaml',
}).pod('multi-container-pod');
await pod.copyTo('./nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
await pod.copyFrom('/var/log/nginx/access.log', './access.log', 'nginx');
```

Niższopoziomowy adapter udostępnia tę samą operację, gdy uchwyt poda nie jest potrzebny:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.copyFiles('./nginx.conf', 'multi-container-pod:/etc/nginx/nginx.conf', {
  namespace: 'production',
  container: 'nginx',
  direction: 'to',
});
```

## Wdrażanie konfiguracji {#configuration-deployment}

Typowa sekwencja kopia zapasowa → wdrożenie → walidacja, wykorzystująca wyłącznie `copyTo`/`copyFrom`/`exec`/`nothrow`:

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

## Zbieranie logów i kopii zapasowych {#log-and-backup-collection}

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

## Obsługa błędów i ponawianie {#error-handling-and-retries}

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

## Weryfikacja integralności {#integrity-verification}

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

## Uprawnienia {#permissions}

`copyTo`/`copyFrom` nie zachowują żadnych metadanych uprawnień poza tym, co robi samo `kubectl cp` — jeśli mają znaczenie, ustaw uprawnienia jawnie po skopiowaniu:

```typescript
const configFile = './config.json';
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo(configFile, '/tmp/new-config.json');
await pod.exec`chown app:app /tmp/new-config.json && chmod 600 /tmp/new-config.json`;
await pod.exec`mv /tmp/new-config.json /app/config/secure-config.json`;
```

## Uwagi dotyczące wydajności {#performance-notes}

- Przesyłanie wielu małych plików przez `kubectl cp` jest wolne (jeden strumień tar na wywołanie). Zarchiwizuj pliki lokalnie, skopiuj pojedyncze archiwum i rozpakuj je wewnątrz poda:

  ```typescript
  const localDir = './assets';
  const remoteDir = '/app/assets';
  const pod = $.k8s({ namespace: 'production' }).pod('web-server');
  await $`tar -czf /tmp/transfer.tar.gz -C ${localDir} .`;
  await pod.copyTo('/tmp/transfer.tar.gz', '/tmp/transfer.tar.gz');
  await pod.exec`mkdir -p ${remoteDir} && tar -xzf /tmp/transfer.tar.gz -C ${remoteDir}`;
  ```

- Pomijaj zbędne kopie, porównując najpierw sumy kontrolne (jak w sekcji Weryfikacja integralności powyżej), zamiast bezwarunkowo nadpisywać pliki.
- W przypadku bardzo dużych plików preferuj zamontowany wolumen lub pamięć obiektową zamiast `kubectl cp`.
