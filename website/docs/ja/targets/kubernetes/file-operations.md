---
sidebar_position: 6
title: "ファイル操作"
description: "kubectl cp を使用したローカルファイルシステムと Kubernetes Pod 間のファイル転送"
slug: "/ja/docs/targets/kubernetes/file-operations"
locale: "ja"
canonicalId: "targets/kubernetes/file-operations"
canonicalSha256: "f3f29551bc5b9802"
---

# ファイル操作 {#file-operations}

ファイル転送は、Pod ハンドルを介して双方向とも `kubectl cp` 経由で実行されます。

## Pod へのコピー / Pod からのコピー {#copy-to--from-a-pod}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-server');

await pod.copyTo('./config.json', '/app/config.json');
await pod.copyFrom('/app/logs/application.log', './app-logs.log');
```

どちらもディレクトリパスを受け付けます。対象のコンテナ内で `tar` が利用可能であれば、`kubectl cp` は再帰的にコピーします（`kubectl exec` 経由で tar アーカイブをストリーミングすることでコピーを行います）。

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo('./assets/', '/app/assets/');
await pod.copyFrom('/app/generated-reports/', './reports/');
```

クロスターゲットの統一インターフェースを使うと、Pod ハンドルなしで同じ `kubectl cp` にアクセスできます。`$.k8s(pod).transfer.upload(local, remote)` および `.download(remote, local)` はターゲットのネームスペース、コンテナ、およびクラスターコンテキストを引き継ぎます。同じ呼び出しは `$.ssh(...)` や `$.docker(...)` エンジンに対しても動作します。[K8s アダプター](../../core/execution-engine/adapters/k8s-adapter.md)のページを参照してください。

## 特定のコンテナへのコピー {#copying-to-a-specific-container}

`copyTo` / `copyFrom` は第 3 引数として `container` を受け付けます。Xec はこれを独立した `kubectl cp -c` オプションとして渡すため、ファイル名の一部になることはありません。Pod ハンドルは双方向とも設定されたネームスペース、コンテキスト、および kubeconfig を保持します。

```typescript
const pod = $.k8s({
  namespace: 'production', context: 'production-cluster',
  kubeconfig: '/etc/kubernetes/production.yaml',
}).pod('multi-container-pod');
await pod.copyTo('./nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
await pod.copyFrom('/var/log/nginx/access.log', './access.log', 'nginx');
```

Pod ハンドルが不要な場合は、より低レベルなアダプターが同じ操作を公開しています:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.copyFiles('./nginx.conf', 'multi-container-pod:/etc/nginx/nginx.conf', {
  namespace: 'production',
  container: 'nginx',
  direction: 'to',
});
```

## 設定のデプロイ {#configuration-deployment}

`copyTo` / `copyFrom` / `exec` / `nothrow` のみを使用した、典型的なバックアップ → デプロイ → 検証のシーケンスです:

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

## ログとバックアップの収集 {#log-and-backup-collection}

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

## エラーハンドリングとリトライ {#error-handling-and-retries}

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

## 整合性の検証 {#integrity-verification}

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

## パーミッション {#permissions}

`copyTo` / `copyFrom` は、`kubectl cp` 自体が保持する以上のパーミッションメタデータを保持しません。パーミッションが重要な場合は、後から明示的に設定してください:

```typescript
const configFile = './config.json';
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo(configFile, '/tmp/new-config.json');
await pod.exec`chown app:app /tmp/new-config.json && chmod 600 /tmp/new-config.json`;
await pod.exec`mv /tmp/new-config.json /app/config/secure-config.json`;
```

## パフォーマンスに関する注意 {#performance-notes}

- 多数の小さなファイルを `kubectl cp` で転送すると低速になります（呼び出しごとに 1 つの tar ストリームが発生するため）。代わりにローカルでアーカイブを作成し、単一のアーカイブをコピーして Pod 内で展開してください:

  ```typescript
  const localDir = './assets';
  const remoteDir = '/app/assets';
  const pod = $.k8s({ namespace: 'production' }).pod('web-server');
  await $`tar -czf /tmp/transfer.tar.gz -C ${localDir} .`;
  await pod.copyTo('/tmp/transfer.tar.gz', '/tmp/transfer.tar.gz');
  await pod.exec`mkdir -p ${remoteDir} && tar -xzf /tmp/transfer.tar.gz -C ${remoteDir}`;
  ```

- 無条件に上書きするのではなく、まずチェックサムを比較して（上記の整合性の検証を参照）、不要なコピーをスキップしてください。
- 非常に大きなファイルの場合は、`kubectl cp` よりもボリュームマウントやオブジェクトストレージを優先してください。
