---
sidebar_position: 6
title: "Operaciones con archivos"
description: "Transferencia de archivos entre el sistema de archivos local y pods de Kubernetes mediante kubectl cp"
slug: "/es/docs/targets/kubernetes/file-operations"
locale: "es"
canonicalId: "targets/kubernetes/file-operations"
canonicalSha256: "f3f29551bc5b9802"
---

# Operaciones con archivos {#file-operations}

La transferencia de archivos se ejecuta mediante `kubectl cp`, en ambas direcciones, a través de un identificador de pod.

## Copiar hacia / desde un pod {#copy-to--from-a-pod}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-server');

await pod.copyTo('./config.json', '/app/config.json');
await pod.copyFrom('/app/logs/application.log', './app-logs.log');
```

Ambos aceptan también una ruta de directorio: `kubectl cp` copia de forma recursiva, siempre que `tar` esté disponible dentro del contenedor de destino (copia transmitiendo un archivo tar a través de `kubectl exec`):

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo('./assets/', '/app/assets/');
await pod.copyFrom('/app/generated-reports/', './reports/');
```

La superficie uniforme entre destinos accede al mismo `kubectl cp` sin necesidad de un identificador
de pod: `$.k8s(pod).transfer.upload(local, remote)` y
`.download(remote, local)` llevan el namespace, contenedor y
contexto de clúster del destino; las mismas llamadas funcionan contra motores `$.ssh(...)` y
`$.docker(...)`. Consulte la página del
[adaptador de K8s](../../core/execution-engine/adapters/k8s-adapter.md).

## Copiar a un contenedor específico {#copying-to-a-specific-container}

`copyTo`/`copyFrom` aceptan un tercer argumento `container`. Xec lo pasa como una
opción separada `kubectl cp -c`; nunca se convierte en parte de un nombre de archivo. El identificador
del pod conserva el namespace, el contexto y el kubeconfig configurados para ambas direcciones.

```typescript
const pod = $.k8s({
  namespace: 'production', context: 'production-cluster',
  kubeconfig: '/etc/kubernetes/production.yaml',
}).pod('multi-container-pod');
await pod.copyTo('./nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
await pod.copyFrom('/var/log/nginx/access.log', './access.log', 'nginx');
```

El adaptador de más bajo nivel expone la misma operación cuando no se necesita un identificador de pod:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.copyFiles('./nginx.conf', 'multi-container-pod:/etc/nginx/nginx.conf', {
  namespace: 'production',
  container: 'nginx',
  direction: 'to',
});
```

## Despliegue de configuración {#configuration-deployment}

Una secuencia habitual de respaldo, despliegue y validación, usando únicamente `copyTo`/`copyFrom`/`exec`/`nothrow`:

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

## Recopilación de registros y copias de seguridad {#log-and-backup-collection}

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

## Manejo de errores y reintentos {#error-handling-and-retries}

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

## Verificación de integridad {#integrity-verification}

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

## Permisos {#permissions}

`copyTo`/`copyFrom` no conservan metadatos de permisos más allá de lo que hace el propio `kubectl cp`: establezca los permisos explícitamente después si son importantes:

```typescript
const configFile = './config.json';
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo(configFile, '/tmp/new-config.json');
await pod.exec`chown app:app /tmp/new-config.json && chmod 600 /tmp/new-config.json`;
await pod.exec`mv /tmp/new-config.json /app/config/secure-config.json`;
```

## Notas de rendimiento {#performance-notes}

- Muchos archivos pequeños resultan lentos mediante `kubectl cp` (un flujo tar por llamada). Empaquete localmente en un archivo único, copie ese archivo y extráigalo dentro del pod en su lugar:

  ```typescript
  const localDir = './assets';
  const remoteDir = '/app/assets';
  const pod = $.k8s({ namespace: 'production' }).pod('web-server');
  await $`tar -czf /tmp/transfer.tar.gz -C ${localDir} .`;
  await pod.copyTo('/tmp/transfer.tar.gz', '/tmp/transfer.tar.gz');
  await pod.exec`mkdir -p ${remoteDir} && tar -xzf /tmp/transfer.tar.gz -C ${remoteDir}`;
  ```

- Omita copias innecesarias comparando primero las sumas de verificación (como en Verificación de integridad más arriba) en lugar de sobrescribir incondicionalmente.
- Para archivos muy grandes, prefiera un montaje de volumen o almacenamiento de objetos en lugar de `kubectl cp`.
