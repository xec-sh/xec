---
sidebar_position: 6
title: "Operazioni sui file"
description: "Trasferimento di file tra il filesystem locale e i pod Kubernetes tramite kubectl cp"
slug: "/it/docs/targets/kubernetes/file-operations"
locale: "it"
canonicalId: "targets/kubernetes/file-operations"
canonicalSha256: "f3f29551bc5b9802"
---

# Operazioni sui file {#file-operations}

Il trasferimento dei file avviene tramite `kubectl cp`, in entrambe le direzioni, attraverso un handle del pod.

## Copia verso / da un Pod {#copy-to--from-a-pod}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-server');

await pod.copyTo('./config.json', '/app/config.json');
await pod.copyFrom('/app/logs/application.log', './app-logs.log');
```

Entrambi accettano anche il percorso di una directory — `kubectl cp` copia ricorsivamente, a condizione che `tar` sia disponibile all'interno del container di destinazione (copia trasmettendo in streaming un archivio tar tramite `kubectl exec`):

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo('./assets/', '/app/assets/');
await pod.copyFrom('/app/generated-reports/', './reports/');
```

La superficie uniforme cross-target raggiunge lo stesso `kubectl cp` senza un handle del pod: `$.k8s(pod).transfer.upload(local, remote)` e `.download(remote, local)` mantengono namespace, container e contesto del cluster del target — le stesse chiamate funzionano sui motori `$.ssh(...)` e `$.docker(...)`. Vedi la pagina dell'[adapter K8s](../../core/execution-engine/adapters/k8s-adapter.md).

## Copia verso un container specifico {#copying-to-a-specific-container}

`copyTo`/`copyFrom` accettano un terzo argomento `container`. Xec lo passa come opzione separata `kubectl cp -c`; non diventa mai parte di un nome di file. L'handle del pod preserva il namespace, il contesto e il kubeconfig configurati in entrambe le direzioni.

```typescript
const pod = $.k8s({
  namespace: 'production', context: 'production-cluster',
  kubeconfig: '/etc/kubernetes/production.yaml',
}).pod('multi-container-pod');
await pod.copyTo('./nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
await pod.copyFrom('/var/log/nginx/access.log', './access.log', 'nginx');
```

L'adapter di livello più basso espone la stessa operazione quando non è necessario un handle del pod:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.copyFiles('./nginx.conf', 'multi-container-pod:/etc/nginx/nginx.conf', {
  namespace: 'production',
  container: 'nginx',
  direction: 'to',
});
```

## Distribuzione della configurazione {#configuration-deployment}

Una tipica sequenza backup-poi-deploy-poi-validazione, utilizzando solo `copyTo`/`copyFrom`/`exec`/`nothrow`:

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

## Raccolta di log e backup {#log-and-backup-collection}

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

## Gestione degli errori e nuovi tentativi {#error-handling-and-retries}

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

## Verifica dell'integrità {#integrity-verification}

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

## Permessi {#permissions}

`copyTo`/`copyFrom` non preservano alcun metadato sui permessi oltre a quanto fa `kubectl cp` stesso — imposta esplicitamente i permessi in seguito se sono rilevanti:

```typescript
const configFile = './config.json';
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo(configFile, '/tmp/new-config.json');
await pod.exec`chown app:app /tmp/new-config.json && chmod 600 /tmp/new-config.json`;
await pod.exec`mv /tmp/new-config.json /app/config/secure-config.json`;
```

## Note sulle prestazioni {#performance-notes}

- Molti file piccoli risultano lenti tramite `kubectl cp` (uno stream tar per chiamata). Crea l'archivio localmente, copia il singolo archivio ed estrailo all'interno del pod:

  ```typescript
  const localDir = './assets';
  const remoteDir = '/app/assets';
  const pod = $.k8s({ namespace: 'production' }).pod('web-server');
  await $`tar -czf /tmp/transfer.tar.gz -C ${localDir} .`;
  await pod.copyTo('/tmp/transfer.tar.gz', '/tmp/transfer.tar.gz');
  await pod.exec`mkdir -p ${remoteDir} && tar -xzf /tmp/transfer.tar.gz -C ${remoteDir}`;
  ```

- Salta le copie non necessarie confrontando prima i checksum (come in Verifica dell'integrità sopra) anziché sovrascrivere incondizionatamente.
- Per file molto grandi, preferisci un mount di volume o un object storage rispetto a `kubectl cp`.
