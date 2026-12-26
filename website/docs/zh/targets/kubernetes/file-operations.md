---
sidebar_position: 6
title: "文件操作"
description: "使用 kubectl cp 在本地文件系统与 Kubernetes Pod 之间传输文件"
slug: "/zh/docs/targets/kubernetes/file-operations"
locale: "zh"
canonicalId: "targets/kubernetes/file-operations"
canonicalSha256: "f3f29551bc5b9802"
---

# 文件操作 {#file-operations}

文件传输通过 Pod 句柄经由 `kubectl cp` 在双向间执行。

## 复制到 Pod / 从 Pod 复制 {#copy-to--from-a-pod}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-server');

await pod.copyTo('./config.json', '/app/config.json');
await pod.copyFrom('/app/logs/application.log', './app-logs.log');
```

两者也同样接受目录路径——只要目标容器内有 `tar` 可用，`kubectl cp` 就会递归复制（它通过 `kubectl exec` 流式传输 tar 归档来实现复制）：

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo('./assets/', '/app/assets/');
await pod.copyFrom('/app/generated-reports/', './reports/');
```

统一的跨目标接口无需 Pod 句柄即可访问相同的 `kubectl cp`：`$.k8s(pod).transfer.upload(local, remote)` 和 `.download(remote, local)` 会携带目标的命名空间、容器和集群上下文——同样的调用也适用于 `$.ssh(...)` 和 `$.docker(...)` 引擎。参见 [K8s 适配器](../../core/execution-engine/adapters/k8s-adapter.md)页面。

## 复制到特定容器 {#copying-to-a-specific-container}

`copyTo`/`copyFrom` 接受第三个 `container` 参数。Xec 将其作为独立的 `kubectl cp -c` 选项传递；它绝不会成为文件名的一部分。Pod 句柄会在两个方向上都保留已配置的命名空间、上下文和 kubeconfig。

```typescript
const pod = $.k8s({
  namespace: 'production', context: 'production-cluster',
  kubeconfig: '/etc/kubernetes/production.yaml',
}).pod('multi-container-pod');
await pod.copyTo('./nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
await pod.copyFrom('/var/log/nginx/access.log', './access.log', 'nginx');
```

当不需要 Pod 句柄时，较底层的适配器也暴露了相同的操作：

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.copyFiles('./nginx.conf', 'multi-container-pod:/etc/nginx/nginx.conf', {
  namespace: 'production',
  container: 'nginx',
  direction: 'to',
});
```

## 配置部署 {#configuration-deployment}

一个典型的先备份、再部署、后验证流程，仅使用 `copyTo`/`copyFrom`/`exec`/`nothrow`：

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

## 日志与备份收集 {#log-and-backup-collection}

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

## 错误处理与重试 {#error-handling-and-retries}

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

## 完整性验证 {#integrity-verification}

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

## 权限 {#permissions}

除了 `kubectl cp` 自身保留的权限外，`copyTo`/`copyFrom` 不会额外保留权限元数据——如果权限很重要，请在传输后显式设置：

```typescript
const configFile = './config.json';
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo(configFile, '/tmp/new-config.json');
await pod.exec`chown app:app /tmp/new-config.json && chmod 600 /tmp/new-config.json`;
await pod.exec`mv /tmp/new-config.json /app/config/secure-config.json`;
```

## 性能说明 {#performance-notes}

- 通过 `kubectl cp` 传输大量小文件会很慢（每次调用都会开启一个 tar 流）。建议先在本地打包，复制单个归档文件，然后在 Pod 内解压：

  ```typescript
  const localDir = './assets';
  const remoteDir = '/app/assets';
  const pod = $.k8s({ namespace: 'production' }).pod('web-server');
  await $`tar -czf /tmp/transfer.tar.gz -C ${localDir} .`;
  await pod.copyTo('/tmp/transfer.tar.gz', '/tmp/transfer.tar.gz');
  await pod.exec`mkdir -p ${remoteDir} && tar -xzf /tmp/transfer.tar.gz -C ${remoteDir}`;
  ```

- 在不需要覆盖时，请先比较校验和（如上文“完整性验证”所示）以跳过不必要的复制，而不是无条件覆盖。
- 对于非常大的文件，优先使用卷挂载（volume mount）或对象存储，而不是 `kubectl cp`。
