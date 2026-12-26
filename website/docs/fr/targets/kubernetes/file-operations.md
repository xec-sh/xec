---
sidebar_position: 6
title: "Opérations sur les fichiers"
description: "Transfert de fichiers entre le système de fichiers local et les pods Kubernetes via kubectl cp"
slug: "/fr/docs/targets/kubernetes/file-operations"
locale: "fr"
canonicalId: "targets/kubernetes/file-operations"
canonicalSha256: "f3f29551bc5b9802"
---

# Opérations sur les fichiers {#file-operations}

Le transfert de fichiers s'effectue via `kubectl cp`, dans les deux sens, à
l'aide d'un handle de pod.

## Copier vers / depuis un pod {#copy-to--from-a-pod}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-server');

await pod.copyTo('./config.json', '/app/config.json');
await pod.copyFrom('/app/logs/application.log', './app-logs.log');
```

Les deux méthodes acceptent également un chemin de répertoire — `kubectl cp`
copie récursivement, à condition que `tar` soit disponible dans le conteneur
cible (il copie en diffusant une archive tar via `kubectl exec`) :

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo('./assets/', '/app/assets/');
await pod.copyFrom('/app/generated-reports/', './reports/');
```

L'interface uniforme multi-cibles accède au même `kubectl cp` sans handle de pod :
`$.k8s(pod).transfer.upload(local, remote)` et `.download(remote, local)`
transportent l'espace de noms, le conteneur et le contexte de cluster de la
cible — les mêmes appels fonctionnent avec les moteurs `$.ssh(...)` et
`$.docker(...)`. Voir la page
[Adaptateur K8s](../../core/execution-engine/adapters/k8s-adapter.md).

## Copier vers un conteneur spécifique {#copying-to-a-specific-container}

`copyTo`/`copyFrom` acceptent un troisième argument `container`. Xec le passe
comme option `kubectl cp -c` distincte ; il ne fait jamais partie d'un nom de
fichier. Le handle de pod préserve l'espace de noms, le contexte et le kubeconfig
configurés pour les deux directions.

```typescript
const pod = $.k8s({
  namespace: 'production', context: 'production-cluster',
  kubeconfig: '/etc/kubernetes/production.yaml',
}).pod('multi-container-pod');
await pod.copyTo('./nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
await pod.copyFrom('/var/log/nginx/access.log', './access.log', 'nginx');
```

L'adaptateur de plus bas niveau expose la même opération lorsqu'aucun handle de
pod n'est nécessaire :

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.copyFiles('./nginx.conf', 'multi-container-pod:/etc/nginx/nginx.conf', {
  namespace: 'production',
  container: 'nginx',
  direction: 'to',
});
```

## Déploiement de configuration {#configuration-deployment}

Une séquence classique de sauvegarde, déploiement puis validation, utilisant
uniquement `copyTo`/`copyFrom`/`exec`/`nothrow` :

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

## Collecte de journaux et de sauvegardes {#log-and-backup-collection}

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

## Gestion des erreurs et nouvelles tentatives {#error-handling-and-retries}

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

## Vérification d'intégrité {#integrity-verification}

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

## Permissions {#permissions}

`copyTo`/`copyFrom` ne préservent aucune métadonnée de permission au-delà de ce
que `kubectl cp` fait lui-même — définissez les permissions explicitement
ensuite si elles importent :

```typescript
const configFile = './config.json';
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo(configFile, '/tmp/new-config.json');
await pod.exec`chown app:app /tmp/new-config.json && chmod 600 /tmp/new-config.json`;
await pod.exec`mv /tmp/new-config.json /app/config/secure-config.json`;
```

## Notes sur les performances {#performance-notes}

- Beaucoup de petits fichiers sont lents via `kubectl cp` (un flux tar par appel). Archivez localement, copiez l'archive unique et extrayez-la dans le pod à la place :

  ```typescript
  const localDir = './assets';
  const remoteDir = '/app/assets';
  const pod = $.k8s({ namespace: 'production' }).pod('web-server');
  await $`tar -czf /tmp/transfer.tar.gz -C ${localDir} .`;
  await pod.copyTo('/tmp/transfer.tar.gz', '/tmp/transfer.tar.gz');
  await pod.exec`mkdir -p ${remoteDir} && tar -xzf /tmp/transfer.tar.gz -C ${remoteDir}`;
  ```

- Évitez les copies inutiles en comparant d'abord les sommes de contrôle (comme dans la section Vérification d'intégrité ci-dessus) plutôt que d'écraser systématiquement.
- Pour les très gros fichiers, privilégiez un montage de volume ou un stockage objet plutôt que `kubectl cp`.
