---
sidebar_position: 6
title: "Операции с файлами"
description: "Передача файлов между локальной файловой системой и подами Kubernetes с помощью kubectl cp"
slug: "/ru/docs/targets/kubernetes/file-operations"
locale: "ru"
canonicalId: "targets/kubernetes/file-operations"
canonicalSha256: "f3f29551bc5b9802"
---

# Операции с файлами {#file-operations}

Передача файлов выполняется через `kubectl cp` в обоих направлениях посредством дескриптора пода.

## Копирование в под и из пода {#copy-to--from-a-pod}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-server');

await pod.copyTo('./config.json', '/app/config.json');
await pod.copyFrom('/app/logs/application.log', './app-logs.log');
```

Оба метода принимают и путь к каталогу — `kubectl cp` копирует рекурсивно при условии, что внутри целевого контейнера доступен `tar` (копирование происходит путём потоковой передачи tar-архива через `kubectl exec`):

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo('./assets/', '/app/assets/');
await pod.copyFrom('/app/generated-reports/', './reports/');
```

Единый кросс-таргетный интерфейс обращается к тому же `kubectl cp` без дескриптора пода: `$.k8s(pod).transfer.upload(local, remote)` и `.download(remote, local)` передают пространство имён, контейнер и контекст кластера цели — точно такие же вызовы работают и с движками `$.ssh(...)` и `$.docker(...)`. См. страницу [адаптера K8s](../../core/execution-engine/adapters/k8s-adapter.md).

## Копирование в конкретный контейнер {#copying-to-a-specific-container}

`copyTo`/`copyFrom` принимают третий аргумент `container`. Xec передаёт его как отдельный параметр `kubectl cp -c`; он никогда не становится частью имени файла. Дескриптор пода сохраняет настроенные пространство имён, контекст и kubeconfig для обоих направлений.

```typescript
const pod = $.k8s({
  namespace: 'production', context: 'production-cluster',
  kubeconfig: '/etc/kubernetes/production.yaml',
}).pod('multi-container-pod');
await pod.copyTo('./nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
await pod.copyFrom('/var/log/nginx/access.log', './access.log', 'nginx');
```

Более низкоуровневый адаптер предоставляет ту же операцию, когда дескриптор пода не нужен:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.copyFiles('./nginx.conf', 'multi-container-pod:/etc/nginx/nginx.conf', {
  namespace: 'production',
  container: 'nginx',
  direction: 'to',
});
```

## Развёртывание конфигурации {#configuration-deployment}

Типичная последовательность «резервное копирование — развёртывание — валидация», использующая только `copyTo`/`copyFrom`/`exec`/`nothrow`:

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

## Сбор логов и резервных копий {#log-and-backup-collection}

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

## Обработка ошибок и повторы {#error-handling-and-retries}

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

## Проверка целостности {#integrity-verification}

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

## Права доступа {#permissions}

`copyTo`/`copyFrom` не сохраняют метаданные прав доступа сверх того, что делает сам `kubectl cp` — при необходимости установите права явно после копирования:

```typescript
const configFile = './config.json';
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo(configFile, '/tmp/new-config.json');
await pod.exec`chown app:app /tmp/new-config.json && chmod 600 /tmp/new-config.json`;
await pod.exec`mv /tmp/new-config.json /app/config/secure-config.json`;
```

## Замечания по производительности {#performance-notes}

- Множество мелких файлов передаются через `kubectl cp` медленно (один tar-поток на каждый вызов). Упакуйте их локально, скопируйте один архив и распакуйте внутри пода:

  ```typescript
  const localDir = './assets';
  const remoteDir = '/app/assets';
  const pod = $.k8s({ namespace: 'production' }).pod('web-server');
  await $`tar -czf /tmp/transfer.tar.gz -C ${localDir} .`;
  await pod.copyTo('/tmp/transfer.tar.gz', '/tmp/transfer.tar.gz');
  await pod.exec`mkdir -p ${remoteDir} && tar -xzf /tmp/transfer.tar.gz -C ${remoteDir}`;
  ```

- Пропускайте ненужное копирование, предварительно сравнивая контрольные суммы (как в разделе «Проверка целостности» выше), вместо безусловной перезаписи.
- Для очень больших файлов предпочтительнее использовать монтирование тома или объектное хранилище вместо `kubectl cp`.
