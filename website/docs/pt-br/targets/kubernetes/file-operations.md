---
sidebar_position: 6
title: "Operações de Arquivos"
description: "Transferência de arquivos entre o sistema de arquivos local e pods Kubernetes usando kubectl cp"
slug: "/pt-br/docs/targets/kubernetes/file-operations"
locale: "pt-br"
canonicalId: "targets/kubernetes/file-operations"
canonicalSha256: "f3f29551bc5b9802"
---

# Operações de Arquivos {#file-operations}

A transferência de arquivos ocorre por meio de `kubectl cp`, em ambas as direções, por meio de um manipulador de pod.

## Copiar Para / De um Pod {#copy-to--from-a-pod}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-server');

await pod.copyTo('./config.json', '/app/config.json');
await pod.copyFrom('/app/logs/application.log', './app-logs.log');
```

Ambos aceitam um caminho de diretório também — `kubectl cp` copia recursivamente, desde que `tar` esteja disponível dentro do contêiner de destino (ele copia transmitindo um arquivo tar via `kubectl exec`):

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo('./assets/', '/app/assets/');
await pod.copyFrom('/app/generated-reports/', './reports/');
```

A superfície uniforme entre alvos alcança o mesmo `kubectl cp` sem um manipulador de pod: `$.k8s(pod).transfer.upload(local, remote)` e `.download(remote, local)` carregam o namespace, o contêiner e o contexto do cluster do alvo — as mesmas chamadas funcionam contra motores `$.ssh(...)` e `$.docker(...)`. Consulte a página do [adaptador K8s](../../core/execution-engine/adapters/k8s-adapter.md).

## Copiando para um Contêiner Específico {#copying-to-a-specific-container}

`copyTo`/`copyFrom` aceitam um terceiro argumento `container`. O Xec o passa como uma opção separada `kubectl cp -c`; ele nunca se torna parte de um nome de arquivo. O manipulador de pod preserva o namespace, o contexto e o kubeconfig configurados para ambas as direções.

```typescript
const pod = $.k8s({
  namespace: 'production', context: 'production-cluster',
  kubeconfig: '/etc/kubernetes/production.yaml',
}).pod('multi-container-pod');
await pod.copyTo('./nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
await pod.copyFrom('/var/log/nginx/access.log', './access.log', 'nginx');
```

O adaptador de nível mais baixo expõe a mesma operação quando nenhum manipulador de pod é necessário:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.copyFiles('./nginx.conf', 'multi-container-pod:/etc/nginx/nginx.conf', {
  namespace: 'production',
  container: 'nginx',
  direction: 'to',
});
```

## Implantação de Configuração {#configuration-deployment}

Uma sequência típica de backup, implantação e validação usando apenas `copyTo`/`copyFrom`/`exec`/`nothrow`:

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

## Coleta de Logs e Backups {#log-and-backup-collection}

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

## Tratamento de Erros e Novas Tentativas {#error-handling-and-retries}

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

## Verificação de Integridade {#integrity-verification}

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

## Permissões {#permissions}

`copyTo`/`copyFrom` não preservam metadados de permissão além do que o próprio `kubectl cp` faz — defina as permissões explicitamente depois se elas forem importantes:

```typescript
const configFile = './config.json';
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo(configFile, '/tmp/new-config.json');
await pod.exec`chown app:app /tmp/new-config.json && chmod 600 /tmp/new-config.json`;
await pod.exec`mv /tmp/new-config.json /app/config/secure-config.json`;
```

## Notas de Desempenho {#performance-notes}

- Muitos arquivos pequenos são lentos via `kubectl cp` (um stream tar por chamada). Empacote localmente, copie o arquivo único e extraia dentro do pod em vez disso:

  ```typescript
  const localDir = './assets';
  const remoteDir = '/app/assets';
  const pod = $.k8s({ namespace: 'production' }).pod('web-server');
  await $`tar -czf /tmp/transfer.tar.gz -C ${localDir} .`;
  await pod.copyTo('/tmp/transfer.tar.gz', '/tmp/transfer.tar.gz');
  await pod.exec`mkdir -p ${remoteDir} && tar -xzf /tmp/transfer.tar.gz -C ${remoteDir}`;
  ```

- Evite cópias desnecessárias comparando checksums primeiro (como em Verificação de Integridade acima) em vez de sobrescrever incondicionalmente.
- Para arquivos muito grandes, prefira uma montagem de volume ou armazenamento de objetos em vez de `kubectl cp`.
