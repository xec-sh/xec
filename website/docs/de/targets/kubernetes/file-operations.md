---
sidebar_position: 6
title: "Dateioperationen"
description: "Dateiübertragung zwischen dem lokalen Dateisystem und Kubernetes-Pods mit kubectl cp"
slug: "/de/docs/targets/kubernetes/file-operations"
locale: "de"
canonicalId: "targets/kubernetes/file-operations"
canonicalSha256: "f3f29551bc5b9802"
---

# Dateioperationen {#file-operations}

Die Dateiübertragung erfolgt über `kubectl cp` in beide Richtungen mithilfe eines Pod-Handles.

## In einen Pod / aus einem Pod kopieren {#copy-to--from-a-pod}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-server');

await pod.copyTo('./config.json', '/app/config.json');
await pod.copyFrom('/app/logs/application.log', './app-logs.log');
```

Beide akzeptieren auch einen Verzeichnispfad – `kubectl cp` kopiert rekursiv, sofern `tar` im Zielcontainer verfügbar ist (es kopiert durch Streamen eines Tar-Archivs über `kubectl exec`):

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo('./assets/', '/app/assets/');
await pod.copyFrom('/app/generated-reports/', './reports/');
```

Die einheitliche zielübergreifende Oberfläche erreicht dasselbe `kubectl cp` ohne Pod-Handle: `$.k8s(pod).transfer.upload(local, remote)` und `.download(remote, local)` übernehmen Namespace, Container und Cluster-Kontext des Ziels – dieselben Aufrufe funktionieren auch mit `$.ssh(...)`- und `$.docker(...)`-Engines. Siehe die Seite [K8s-Adapter](../../core/execution-engine/adapters/k8s-adapter.md).

## In einen bestimmten Container kopieren {#copying-to-a-specific-container}

`copyTo`/`copyFrom` akzeptieren ein drittes `container`-Argument. Xec übergibt es als separate Option `kubectl cp -c`; es wird niemals Teil eines Dateinamens. Das Pod-Handle bewahrt den konfigurierten Namespace, Kontext und die Kubeconfig für beide Richtungen.

```typescript
const pod = $.k8s({
  namespace: 'production', context: 'production-cluster',
  kubeconfig: '/etc/kubernetes/production.yaml',
}).pod('multi-container-pod');
await pod.copyTo('./nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
await pod.copyFrom('/var/log/nginx/access.log', './access.log', 'nginx');
```

Der unterliegende Adapter stellt dieselbe Operation bereit, wenn kein Pod-Handle benötigt wird:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.copyFiles('./nginx.conf', 'multi-container-pod:/etc/nginx/nginx.conf', {
  namespace: 'production',
  container: 'nginx',
  direction: 'to',
});
```

## Konfigurations-Deployment {#configuration-deployment}

Eine typische Sequenz aus Sichern, Bereitstellen und Validieren, die ausschließlich `copyTo`/`copyFrom`/`exec`/`nothrow` verwendet:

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

## Log- und Backup-Erfassung {#log-and-backup-collection}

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

## Fehlerbehandlung und Wiederholungsversuche {#error-handling-and-retries}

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

## Integritätsprüfung {#integrity-verification}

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

## Berechtigungen {#permissions}

`copyTo`/`copyFrom` bewahren keine Berechtigungs-Metadaten über das hinaus, was `kubectl cp` selbst tut – setzen Sie Berechtigungen danach explizit, falls sie wichtig sind:

```typescript
const configFile = './config.json';
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo(configFile, '/tmp/new-config.json');
await pod.exec`chown app:app /tmp/new-config.json && chmod 600 /tmp/new-config.json`;
await pod.exec`mv /tmp/new-config.json /app/config/secure-config.json`;
```

## Leistungshinweise {#performance-notes}

- Viele kleine Dateien sind über `kubectl cp` langsam (ein Tar-Stream pro Aufruf). Archivieren Sie lokal, kopieren Sie das einzelne Archiv und entpacken Sie es stattdessen im Pod:

  ```typescript
  const localDir = './assets';
  const remoteDir = '/app/assets';
  const pod = $.k8s({ namespace: 'production' }).pod('web-server');
  await $`tar -czf /tmp/transfer.tar.gz -C ${localDir} .`;
  await pod.copyTo('/tmp/transfer.tar.gz', '/tmp/transfer.tar.gz');
  await pod.exec`mkdir -p ${remoteDir} && tar -xzf /tmp/transfer.tar.gz -C ${remoteDir}`;
  ```

- Überspringen Sie nicht benötigte Kopiervorgänge, indem Sie zuerst Prüfsummen vergleichen (wie oben unter Integritätsprüfung), anstatt bedingungslos zu überschreiben.
- Bevorzugen Sie für sehr große Dateien ein Volume-Mount oder Object Storage gegenüber `kubectl cp`.
