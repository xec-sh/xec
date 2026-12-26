---
title: "文件操作"
description: "跨执行环境的文件传输与操作"
slug: "/zh/docs/core/execution-engine/features/file-operations"
locale: "zh"
canonicalId: "core/execution-engine/features/file-operations"
canonicalSha256: "e9cf087811160697"
---

# 文件操作 {#file-operations}

Xec 执行引擎提供了跨本地、SSH 和 Docker 环境的文件操作能力，并为 Kubernetes 提供了面向 Pod 作用域的文件复制功能；所有这些功能都构建在与引擎其余部分相同的 shell 命令基础之上。

## 概述 {#overview}

文件操作（`packages/core/src/utils/transfer.ts`）提供以下功能：

- 在本地、SSH 和 Docker 之间进行**跨环境文件传输**（任意组合，包括远程到远程）
- **递归目录传输**
- **SSH 专用上传/下载**辅助方法
- 通过指定 Pod 句柄实现 Kubernetes 的**Pod 作用域复制**
- 用于简单本地文件访问的**基础读/写/删操作**，无需自行调用 shell 命令

## 本地文件操作 {#local-file-operations}

### 基本文件操作 {#basic-file-operations}

```typescript
import { $ } from '@xec-sh/core';

// Read a file — either the dedicated method or a shell command
const content = await $.readFile('config.yaml');
const catOutput = await $`cat config.yaml`;

// Write a file — again, either form
await $.writeFile('backup.yaml', content);
await $`cp config.yaml backup.yaml`;

// Copy file
await $`cp source.txt dest.txt`;

// Move file
await $`mv old.txt new.txt`;

// Delete file
await $.deleteFile('unnecessary.txt');
await $`rm unnecessary.txt`;
```

`$.readFile`、`$.writeFile` 和 `$.deleteFile` 属于引擎方法，而非文件系统库——它们底层通过 shell 命令执行（读取用 `cat`，删除用 `rm -f`），而不是直接调用 `node:fs`，因此会作用于 `$` 当前指向的任意目标环境。对于读/写/删之外的操作（如检查是否存在、创建目录、获取文件状态 stat），Xec 没有提供封装方法；本地路径请直接使用 `node:fs/promises`，远程目标则通过 `$` 执行 shell 命令。

### 目录操作 {#directory-operations}

```typescript
// Create directory
await $`mkdir -p /path/to/directory`;

// Copy directory
await $`cp -r source-dir dest-dir`;

// List directory contents
const files = await $`ls -la /path/to/dir`;

// Find files
const found = await $`find . -name "*.js" -type f`;

// Archive directory
await $`tar czf archive.tar.gz directory/`;
```

## SSH 文件传输 {#ssh-file-transfer}

### 上传文件 {#upload-files}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

// Upload a single file
await remote.uploadFile('/local/file.txt', '/remote/file.txt');

// Upload a directory (always recursive — there is no filter option)
await remote.uploadDirectory('/local/project', '/remote/project');
```

`uploadFile` 和 `uploadDirectory` 都只接受本地路径和远程路径两个参数——没有第三个选项参数，因此这两个方法没有内置的进度回调或路径过滤功能。如果需要过滤诸如 `node_modules` 之类的目录，请先在本地暂存过滤后的副本（或者通过 `$` 使用 `rsync`，参见下文的[文件同步](#file-synchronization)）。

### 下载文件 {#download-files}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
await remote.downloadFile('/srv/app/data.csv', './data.csv');
```

引擎没有提供 `downloadDirectory`——要拉取整个远程目录，请使用 [`$.transfer`](#cross-environment-transfer)：

```typescript
await $.transfer.copy('ssh://user@server.com/remote/logs', '/local/logs', {
  recursive: true,
});
```

虽然内部使用 SFTP 实现这些调用，但并未公开暴露 SFTP 客户端（如目录列表、stat、mkdir、unlink）——超出上传/下载范围的操作，请通过 SSH 上下文执行 shell 命令：

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
const files = await remote`ls -la /srv/app`;
const exists = (await remote`test -f /srv/app/config.json`.nothrow()).ok;
console.log(files.stdout, exists);
```

## Docker 文件操作 {#docker-file-operations}

Docker 文件传输与 SSH 一样，通过 [`$.transfer`](#cross-environment-transfer) 完成：

```typescript
// Copy a file to a container
await $.transfer.copy('/local/config.json', 'docker://my-app:/app/config.json');

// Copy a directory to a container
await $.transfer.copy('/local/assets', 'docker://my-app:/app/public/assets', {
  recursive: true,
});

// Copy a file out of a container
await $.transfer.copy('docker://my-app:/app/output.log', '/local/logs/output.log');
```

### 卷操作 {#volume-operations}

```typescript
// Mount a volume for file sharing with an ephemeral container
const withVolume = $.docker({
  image: 'processor:latest',
  volumes: [
    '/local/input:/data/input:ro',    // Read-only
    '/local/output:/data/output:rw'   // Read-write
  ]
});

// Process files through the volume
await withVolume`process-files.sh`;
```

Xec 没有提供专门的卷备份/恢复方法——直接运行一个临时容器即可实现与专用辅助方法相同的效果：

```typescript
await $`docker run --rm -v data-volume:/data -v /local/volume-backup:/backup busybox \
  tar czf /backup/volume-backup.tar.gz -C /data .`;
```

## Kubernetes 文件操作 {#kubernetes-file-operations}

### Pod 文件传输 {#pod-file-transfer}

文件复制是特定 Pod 句柄上的方法，通过 `.pod(name)` 获取：

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// Copy to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs', '/local/pod-logs');

// Copy into a specific container in a multi-container pod
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

这两个方法都只能在本地机器和 Pod 之间传输文件——没有直接的 Pod 到 Pod 或 Pod 到 `$.transfer` 的路径；如有需要，请通过本地中转。

从本地文件创建 ConfigMap 或 PersistentVolumeClaim 不属于 Xec 的功能——请直接运行 `kubectl`：

```typescript
await $`kubectl create configmap app-config -n production \
  --from-file=config.yaml=/local/config.yaml \
  --from-file=settings.json=/local/settings.json`;
```

## 跨环境传输 {#cross-environment-transfer}

`$.transfer` 是一个 getter 属性，而非方法——先作为属性访问它，然后调用 `.copy()`、`.move()` 或 `.sync()`（`sync` 会在复制的同时移除目标端多余的文件）。对于本地文件，源路径和目标路径直接传入普通路径；对于远程端点，则使用简洁的 URL 语法：`ssh://[user@]host/path` 或 `docker://container:/path`。支持本地、SSH 和 Docker 的任意组合，包括主机到主机以及容器到容器。该 URL 语法不包含 Kubernetes 端点；若要针对引擎自身的目标（包括 Kubernetes Pod）传输文件而无需以 URL 形式重述目标，请使用[绑定目标的上传与下载](#target-bound-upload-and-download)。

### 本地到远程 {#local-to-remote}

```typescript
// Local to SSH
await $.transfer.copy('/local/files', 'ssh://user@server.com/remote/files');

// Local to Docker
await $.transfer.copy('/local/data', 'docker://app:/app/data');
```

### 远程到远程 {#remote-to-remote}

```typescript
// SSH to SSH — routed through a local temp file when the hosts differ
await $.transfer.copy(
  'ssh://user@source.com/remote/data',
  'ssh://user@dest.com/backup/data'
);

// Docker to Docker — routed through a local temp file when the containers differ
await $.transfer.copy('docker://exporter:/export', 'docker://importer:/import');
```

### 绑定目标的上传与下载 {#target-bound-upload-and-download}

`copy()` 仅从 URL 中读取环境信息，因此在已绑定目标的引擎上，如果传入两个普通路径，它们都会被视为本地路径，传输也只会在操作机本地进行。相比之下，`upload` 和 `download` 直接从引擎读取目标，因此你预先选定的目标就是远程端——无需再用 URL 重复指定主机、容器或 Pod：

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'web-1', username: 'deploy' });
await remote.uploadFile('./config.json', '/srv/app/config.json');
await remote.downloadFile('/srv/app/status.json', './status.json');

await $.transfer.copy('./config.json', 'docker://api:/app/config.json');

const pod = $.k8s({ namespace: 'production', context: 'production' }).pod('web-0');
await pod.copyTo('./config.json', '/app/config.json');
await pod.copyFrom('/app/status.json', './pod-status.json');
```

`upload` 的源路径和 `download` 的目标路径必须是本地路径——另一端来自引擎的目标。裸 `$` 没有绑定目标，因此在这之上调用两者都会抛出异常；这种情况下请配合 URL 使用 `copy()`。Kubernetes 传输通过 `kubectl cp` 执行，会自动携带目标的命名空间、容器和 kubeconfig 上下文。

`.move()` 的参数形态与 `.copy()` 相同，并在传输成功后额外删除源文件。两者都会解析为一个 `TransferResult`：

```typescript
interface TransferResult {
  success: boolean;
  filesTransferred: number;
  bytesTransferred: number;
  errors?: Error[];
  duration: number;
}
```

`recursive` 和 `overwrite` 选项在所有场景下均有效。`onProgress`、`compress`、`include`/`exclude` 和 `chunkSize`/`concurrent` 虽然已声明在 `TransferOptions` 中，但目前在任何传输方向上都尚未接入实现——传入这些选项不会产生任何效果，因此请勿依赖它们。

## 高级操作 {#advanced-operations}

### 原子文件操作 {#atomic-file-operations}

```typescript
// Atomic file replacement
async function atomicReplace(file: string, content: string) {
  const temp = `${file}.tmp.${Date.now()}`;
  
  try {
    // Write to temporary file
    await $.writeFile(temp, content);
    
    // Validate temporary file
    await $`test -f ${temp}`;
    
    // Atomic rename
    await $`mv ${temp} ${file}`;
  } catch (error) {
    // Clean up on failure
    await $`rm -f ${temp}`.nothrow();
    throw error;
  }
}
```

### 文件同步 {#file-synchronization}

```typescript
// Sync directories with rsync
async function syncDirectories(source: string, dest: string) {
  await $`rsync -avz --delete ${source}/ ${dest}/`;
}

// Sync to remote
const remote = $.ssh({ host: 'server.com', username: 'user' });
await remote`rsync -avz --delete /local/src/ user@server.com:/remote/dest/`;

// Bidirectional sync
await $`unison /local/path ssh://server.com//remote/path`;
```

### 文件监听 {#file-watching}

```typescript
// Watch for file changes
for await (const line of $`inotifywait -m -r -e modify,create,delete /path/to/watch`) {
  const [path, events, file] = line.split(' ');
  console.log(`File ${file} ${events} in ${path}`);
}

// Watch and sync
await $`fswatch -r /local/src | while read f; do rsync -av /local/src/ /remote/dest/; done`;
```

### 压缩与归档 {#compression-and-archives}

```typescript
// Create compressed archives
await $`tar czf archive.tar.gz --exclude=node_modules project/`;
await $`zip -r archive.zip project/ -x "*/node_modules/*"`;

// Extract archives
await $`tar xzf archive.tar.gz -C /destination`;
await $`unzip archive.zip -d /destination`;

// Stream compression
await $`cat large-file.txt | gzip > large-file.txt.gz`;
await $`gunzip -c large-file.txt.gz | process-command`;
```

## 权限管理 {#permission-management}

### 文件权限 {#file-permissions}

```typescript
// Set permissions
await $`chmod 755 script.sh`;
await $`chmod -R 644 /path/to/files`;

// Set ownership
await $`chown user:group file.txt`;
await $`chown -R www-data:www-data /var/www`;

// Preserve permissions after an upload — uploadFile() itself takes no
// options, so apply them as a follow-up command
const remote = $.ssh({ host: 'server.com', username: 'user' });
await remote.uploadFile('/local/script.sh', '/remote/script.sh');
await remote`chmod 755 /remote/script.sh`;
```

### ACL 管理 {#acl-management}

```typescript
// Set ACLs
await $`setfacl -m u:username:rwx file.txt`;
await $`setfacl -R -m g:groupname:rx directory/`;

// Get ACLs
const acls = await $`getfacl file.txt`.text();
console.log('ACLs:', acls);
```

## 错误处理 {#error-handling}

### 文件操作错误 {#file-operation-errors}

```typescript
// Handle file not found
const result = await $`cat nonexistent.txt`.nothrow();
if (!result.ok && result.stderr.includes('No such file')) {
  console.error('File not found');
}

// Check before operations
if (await $`test -f file.txt`.nothrow().then(r => r.ok)) {
  await $`rm file.txt`;
}

// Retry file operations
import { retry } from '@xec-sh/core';

await retry(() => $`cp large-file.dat /network/mount/`, {
  maxRetries: 3,
  isRetryable: (result) => result.stderr.includes('Input/output error'),
});
```

### 恢复策略 {#recovery-strategies}

```typescript
// Backup before modification
async function safeModify(file: string, modifier: (content: string) => string) {
  const backup = `${file}.backup`;
  
  try {
    // Create backup
    await $`cp ${file} ${backup}`;
    
    // Read, modify, write
    const content = await $.readFile(file);
    const modified = modifier(content);
    await $.writeFile(file, modified);
    
    // Remove backup on success
    await $`rm ${backup}`;
  } catch (error) {
    // Restore from backup
    await $`mv ${backup} ${file}`;
    throw error;
  }
}
```

## 最佳实践 {#best-practices}

### 推荐做法 ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';

const source = './config.json';
const destination = '/srv/app/config.json';
const remote = $.ssh({ host: 'web-1', username: 'deploy' });
await remote.uploadFile(source, destination);
const localHash = (await $`sha256sum ${source}`.text()).split(' ')[0];
const remoteHash = (await remote`sha256sum ${destination}`.text()).split(' ')[0];
if (remoteHash !== localHash) throw new Error('Transferred configuration checksum differs');
```

### 避免做法 ❌ {#donts-}

对于二进制数据请使用传输方法；对于发布输入，请检查权限并比对校验和。插值路径始终作为单个经过转义的参数传递，即使字符串中包含 `*` 也是如此。同时操作多个路径时请使用显式文件列表。避免在插值周围手动添加 shell 引号。

## 实现细节 {#implementation-details}

文件操作的实现位于以下文件中：
- `packages/core/src/utils/transfer.ts` - `$.transfer`（通过 URL 在本地、SSH 和 Docker 之间执行 copy/move/sync；针对 SSH、Docker 和 Kubernetes 的绑定目标 upload/download）
- `packages/core/src/adapters/ssh/index.ts` - SSH `uploadFile`/`downloadFile`/`uploadDirectory`
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` - Kubernetes `K8sPod.copyTo`/`copyFrom`
- `packages/core/src/core/execution-engine.ts` - `$.readFile`/`$.writeFile`/`$.deleteFile`

## 另请参阅 {#see-also}

- [SSH 适配器](/zh/docs/core/execution-engine/adapters/ssh-adapter)
- [Docker 适配器](/zh/docs/core/execution-engine/adapters/docker-adapter)
- [Kubernetes 适配器](/zh/docs/core/execution-engine/adapters/k8s-adapter)
- [流式传输](/zh/docs/core/execution-engine/features/streaming)
