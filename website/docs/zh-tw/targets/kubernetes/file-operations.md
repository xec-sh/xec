---
sidebar_position: 6
title: "檔案操作"
description: "使用 kubectl cp 在本地檔案系統與 Kubernetes Pod 之間傳輸檔案"
slug: "/zh-tw/docs/targets/kubernetes/file-operations"
locale: "zh-tw"
canonicalId: "targets/kubernetes/file-operations"
canonicalSha256: "f3f29551bc5b9802"
---

# 檔案操作 {#file-operations}

檔案傳輸透過 Pod 控制代碼經由 `kubectl cp` 雙向執行。

## 複製檔案至 Pod / 從 Pod 複製檔案 {#copy-to--from-a-pod}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-server');

await pod.copyTo('./config.json', '/app/config.json');
await pod.copyFrom('/app/logs/application.log', './app-logs.log');
```

兩者亦皆接受目錄路徑 — 只要目標容器內有 `tar`，`kubectl cp` 就會遞迴複製（它透過 `kubectl exec` 串流 tar 封存檔來完成複製）：

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo('./assets/', '/app/assets/');
await pod.copyFrom('/app/generated-reports/', './reports/');
```

一致的跨目標介面不需 Pod 控制代碼即可使用相同的 `kubectl cp`：`$.k8s(pod).transfer.upload(local, remote)` 與 `.download(remote, local)` 會帶入目標的命名空間、容器與叢集 context — 相同的呼叫也適用於 `$.ssh(...)` 與 `$.docker(...)` 引擎。請參閱 [K8s 配接器](../../core/execution-engine/adapters/k8s-adapter.md) 頁面。

## 複製到特定容器 {#copying-to-a-specific-container}

`copyTo`/`copyFrom` 接受第三個 `container` 參數。Xec 會將其作為獨立的 `kubectl cp -c` 選項傳遞；它絕不會成為檔案名稱的一部分。Pod 控制代碼會在雙向傳輸中保留已組態的命名空間、context 與 kubeconfig。

```typescript
const pod = $.k8s({
  namespace: 'production', context: 'production-cluster',
  kubeconfig: '/etc/kubernetes/production.yaml',
}).pod('multi-container-pod');
await pod.copyTo('./nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
await pod.copyFrom('/var/log/nginx/access.log', './access.log', 'nginx');
```

當不需要 Pod 控制代碼時，較底層的配接器也公開了相同的操作：

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.copyFiles('./nginx.conf', 'multi-container-pod:/etc/nginx/nginx.conf', {
  namespace: 'production',
  container: 'nginx',
  direction: 'to',
});
```

## 組態部署 {#configuration-deployment}

僅使用 `copyTo`/`copyFrom`/`exec`/`nothrow` 的典型「備份、部署與驗證」序列：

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

## 日誌與備份收集 {#log-and-backup-collection}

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

## 錯誤處理與重試 {#error-handling-and-retries}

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

## 完整性驗證 {#integrity-verification}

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

## 權限 {#permissions}

除了 `kubectl cp` 本身所保留的資訊外，`copyTo`/`copyFrom` 不會保留其他權限中繼資料 — 若權限很重要，請於之後明確設定：

```typescript
const configFile = './config.json';
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo(configFile, '/tmp/new-config.json');
await pod.exec`chown app:app /tmp/new-config.json && chmod 600 /tmp/new-config.json`;
await pod.exec`mv /tmp/new-config.json /app/config/secure-config.json`;
```

## 效能注意事項 {#performance-notes}

- 透過 `kubectl cp` 傳輸大量小檔案會很慢（每次呼叫皆需建立一個 tar 串流）。請改為先在本地封存、複製單一封存檔，再於 Pod 內部解壓縮：

  ```typescript
  const localDir = './assets';
  const remoteDir = '/app/assets';
  const pod = $.k8s({ namespace: 'production' }).pod('web-server');
  await $`tar -czf /tmp/transfer.tar.gz -C ${localDir} .`;
  await pod.copyTo('/tmp/transfer.tar.gz', '/tmp/transfer.tar.gz');
  await pod.exec`mkdir -p ${remoteDir} && tar -xzf /tmp/transfer.tar.gz -C ${remoteDir}`;
  ```

- 請先比對總和檢查碼（如上方「完整性驗證」所示）以略過不必要的複製，而非無條件覆寫。
- 針對非常大的檔案，建議使用磁碟區掛載或物件儲存，而非 `kubectl cp`。
