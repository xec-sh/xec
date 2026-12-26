---
sidebar_position: 6
title: "Файлові операції"
description: "Передача файлів між локальною файловою системою та подами Kubernetes за допомогою kubectl cp"
slug: "/uk/docs/targets/kubernetes/file-operations"
locale: "uk"
canonicalId: "targets/kubernetes/file-operations"
canonicalSha256: "f3f29551bc5b9802"
---

# Файлові операції {#file-operations}

Передача файлів виконується через `kubectl cp` в обох напрямках за допомогою дескриптора пода.

## Копіювання в под і з пода {#copy-to--from-a-pod}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-server');

await pod.copyTo('./config.json', '/app/config.json');
await pod.copyFrom('/app/logs/application.log', './app-logs.log');
```

Обидва методи приймають також шлях до каталогу — `kubectl cp` копіює рекурсивно, за умови що всередині цільового контейнера доступний `tar` (він копіює шляхом потокової передачі tar-архіву через `kubectl exec`):

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo('./assets/', '/app/assets/');
await pod.copyFrom('/app/generated-reports/', './reports/');
```

Уніфікований крос-цільовий інтерфейс звертається до того самого `kubectl cp` без дескриптора
пода: `$.k8s(pod).transfer.upload(local, remote)` та
`.download(remote, local)` переносять простір імен, контейнер і
контекст кластера цілі — ті самі виклики працюють для рушіїв `$.ssh(...)` і
`$.docker(...)`. Див. сторінку
[Адаптер K8s](../../core/execution-engine/adapters/k8s-adapter.md).

## Копіювання в конкретний контейнер {#copying-to-a-specific-container}

`copyTo`/`copyFrom` приймають третій аргумент `container`. Xec передає його як
окремий параметр `kubectl cp -c`; він ніколи не стає частиною імені файлу. Дескриптор
пода зберігає налаштований простір імен, контекст і kubeconfig для обох
напрямків.

```typescript
const pod = $.k8s({
  namespace: 'production', context: 'production-cluster',
  kubeconfig: '/etc/kubernetes/production.yaml',
}).pod('multi-container-pod');
await pod.copyTo('./nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
await pod.copyFrom('/var/log/nginx/access.log', './access.log', 'nginx');
```

Нижчорівневий адаптер надає ту саму операцію, коли дескриптор пода не потрібен:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.copyFiles('./nginx.conf', 'multi-container-pod:/etc/nginx/nginx.conf', {
  namespace: 'production',
  container: 'nginx',
  direction: 'to',
});
```

## Розгортання конфігурації {#configuration-deployment}

Типова послідовність «резервне копіювання — розгортання — перевірка» з використанням лише `copyTo`/`copyFrom`/`exec`/`nothrow`:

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

## Збирання журналів і резервних копій {#log-and-backup-collection}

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

## Обробка помилок і повторні спроби {#error-handling-and-retries}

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

## Перевірка цілісності {#integrity-verification}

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

## Дозволи {#permissions}

`copyTo`/`copyFrom` не зберігають метаданих дозволів понад те, що робить сам `kubectl cp` — встановлюйте дозволи явно після копіювання, якщо вони важливі:

```typescript
const configFile = './config.json';
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo(configFile, '/tmp/new-config.json');
await pod.exec`chown app:app /tmp/new-config.json && chmod 600 /tmp/new-config.json`;
await pod.exec`mv /tmp/new-config.json /app/config/secure-config.json`;
```

## Нотатки про продуктивність {#performance-notes}

- Багато дрібних файлів через `kubectl cp` передаються повільно (один tar-потік на кожен виклик). Натомість заархівуйте їх локально, скопіюйте один архів і розпакуйте всередині пода:

  ```typescript
  const localDir = './assets';
  const remoteDir = '/app/assets';
  const pod = $.k8s({ namespace: 'production' }).pod('web-server');
  await $`tar -czf /tmp/transfer.tar.gz -C ${localDir} .`;
  await pod.copyTo('/tmp/transfer.tar.gz', '/tmp/transfer.tar.gz');
  await pod.exec`mkdir -p ${remoteDir} && tar -xzf /tmp/transfer.tar.gz -C ${remoteDir}`;
  ```

- Пропускайте непотрібні копіювання, спершу порівнюючи контрольні суми (як у розділі «Перевірка цілісності» вище), замість безумовного перезапису.
- Для дуже великих файлів віддавайте перевагу монтуванню томів (volume mount) або об'єктному сховищу замість `kubectl cp`.
