---
title: "檔案操作"
description: "跨執行環境的檔案傳輸與操作"
slug: "/zh-tw/docs/core/execution-engine/features/file-operations"
locale: "zh-tw"
canonicalId: "core/execution-engine/features/file-operations"
canonicalSha256: "e9cf087811160697"
---

# 檔案操作 {#file-operations}

Xec 執行引擎提供橫跨本地端、SSH 與 Docker 環境的檔案操作能力，並針對 Kubernetes 提供以 Pod 為作用域的檔案複製功能；所有功能皆建立在與引擎其他部分相同的 shell 命令基礎之上。

## 概觀 {#overview}

檔案操作（`packages/core/src/utils/transfer.ts`）提供：

- 在本地端、SSH 與 Docker 之間進行**跨環境檔案傳輸**（任意組合，包含遠端對遠端）
- **遞迴目錄傳輸**
- **SSH 專用上傳／下載**輔助方法
- 透過特定 Pod 控制代碼（handle）進行 Kubernetes 的**Pod 作用域複製**
- **一般讀／寫／刪除**操作，無須自行呼叫 shell 即可存取簡單檔案

## 本地端檔案操作 {#local-file-operations}

### 基本檔案操作 {#basic-file-operations}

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

`$.readFile`、`$.writeFile` 與 `$.deleteFile` 屬於執行引擎的方法，而非檔案系統函式庫——它們會實際呼叫 shell 命令（`cat`，刪除則為 `rm -f`）而非直接使用 `node:fs`，因此會針對 `$` 目前鎖定的目標執行。若需要讀／寫／刪除以外的操作（例如檢查是否存在、建立目錄、取得檔案狀態 `stat`），Xec 並未提供額外包裝；本地路徑請直接使用 `node:fs/promises`，遠端目標則透過 `$` 執行 shell 命令。

### 目錄操作 {#directory-operations}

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

## SSH 檔案傳輸 {#ssh-file-transfer}

### 上傳檔案 {#upload-files}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

// Upload a single file
await remote.uploadFile('/local/file.txt', '/remote/file.txt');

// Upload a directory (always recursive — there is no filter option)
await remote.uploadDirectory('/local/project', '/remote/project');
```

`uploadFile` 與 `uploadDirectory` 各自都只接受本地端與遠端兩個路徑參數——沒有第三個選項參數，因此這兩個呼叫皆不內建進度回呼（progress callback）或路徑過濾功能。若要排除例如 `node_modules` 的內容，請先在本地端準備好過濾後的暫存複本（或透過 `$` 使用 `rsync`，請參閱下方[檔案同步](#file-synchronization)）。

### 下載檔案 {#download-files}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
await remote.downloadFile('/srv/app/data.csv', './data.csv');
```

系統並未提供 `downloadDirectory`——若要拉取整個遠端目錄，請使用 [`$.transfer`](#cross-environment-transfer)：

```typescript
await $.transfer.copy('ssh://user@server.com/remote/logs', '/local/logs', {
  recursive: true,
});
```

內部實作確實使用 SFTP 來完成這些呼叫，但並未公開任何 SFTP 用戶端介面（目錄列表、stat、mkdir、unlink）——除了上傳／下載之外的任何操作，請透過 SSH 情境（context）執行 shell 命令：

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
const files = await remote`ls -la /srv/app`;
const exists = (await remote`test -f /srv/app/config.json`.nothrow()).ok;
console.log(files.stdout, exists);
```

## Docker 檔案操作 {#docker-file-operations}

Docker 的檔案傳輸與 SSH 一樣，皆透過 [`$.transfer`](#cross-environment-transfer) 進行：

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

### 磁碟區操作 {#volume-operations}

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

系統沒有專屬的磁碟區備份／還原呼叫——直接啟動一個暫時容器來執行，就能達成與專用輔助函式相同的效果：

```typescript
await $`docker run --rm -v data-volume:/data -v /local/volume-backup:/backup busybox \
  tar czf /backup/volume-backup.tar.gz -C /data .`;
```

## Kubernetes 檔案操作 {#kubernetes-file-operations}

### Pod 檔案傳輸 {#pod-file-transfer}

檔案複製是掛載於特定 Pod 控制代碼上的方法，透過 `.pod(name)` 取得：

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// Copy to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs', '/local/pod-logs');

// Copy into a specific container in a multi-container pod
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

這兩個方法僅能在本地端機器與 Pod 之間搬移檔案——不支援直接 Pod 對 Pod 或 Pod 對 `$.transfer` 的路徑；若有需要，請透過本地端中繼暫存。

透過本地檔案建立 ConfigMap 或 PersistentVolumeClaim 並非 Xec 的功能——請直接執行 `kubectl`：

```typescript
await $`kubectl create configmap app-config -n production \
  --from-file=config.yaml=/local/config.yaml \
  --from-file=settings.json=/local/settings.json`;
```

## 跨環境傳輸 {#cross-environment-transfer}

`$.transfer` 是一個 getter 而非方法——請將它作為屬性存取，然後呼叫 `.copy()`、`.move()` 或 `.sync()`（sync 即為複製並移除目的端多餘檔案）。來源與目的端對於本地檔案而言是一般路徑，遠端端點則使用簡潔的 URL 語法：`ssh://[user@]host/path` 或 `docker://container:/path`。本地端、SSH 與 Docker 的每一種組合皆有支援，包括主機對主機以及容器對容器。此 URL 語法不包含 Kubernetes；若要針對引擎本身已鎖定的目標（包含 Kubernetes Pod）進行傳輸而不必重寫為 URL，請使用[目標綁定的上傳與下載](#target-bound-upload-and-download)。

### 本地端到遠端 {#local-to-remote}

```typescript
// Local to SSH
await $.transfer.copy('/local/files', 'ssh://user@server.com/remote/files');

// Local to Docker
await $.transfer.copy('/local/data', 'docker://app:/app/data');
```

### 遠端到遠端 {#remote-to-remote}

```typescript
// SSH to SSH — routed through a local temp file when the hosts differ
await $.transfer.copy(
  'ssh://user@source.com/remote/data',
  'ssh://user@dest.com/backup/data'
);

// Docker to Docker — routed through a local temp file when the containers differ
await $.transfer.copy('docker://exporter:/export', 'docker://importer:/import');
```

### 目標綁定的上傳與下載 {#target-bound-upload-and-download}

`copy()` 僅從 URL 判斷環境，因此在已設定目標的引擎上，兩個單純路徑看起來都會是本地端，傳輸也會只發生在操作者的機器上。相對地，`upload` 與 `download` 會改為讀取引擎上的目標，因此您先前選定的目標就會成為遠端那一側——無須再用 URL 重複指定主機、容器或 Pod：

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

`upload` 的來源與 `download` 的目的端都必須是本地路徑——另一側則取自引擎的目標。未指定目標的純 `$` 沒有目標對象，因此兩者在該情況下都會擲出錯誤；這種情況請改用帶 URL 的 `copy()`。Kubernetes 傳輸會透過 `kubectl cp` 執行，並自動帶入目標的 namespace、container 與 cluster context。

`.move()` 與 `.copy()` 具有相同的介面，並在傳輸成功後額外刪除來源端檔案。兩者都會解析為 `TransferResult`：

```typescript
interface TransferResult {
  success: boolean;
  filesTransferred: number;
  bytesTransferred: number;
  errors?: Error[];
  duration: number;
}
```

`recursive` 與 `overwrite` 選項適用於所有傳輸方向。`onProgress`、`compress`、`include`/`exclude` 與 `chunkSize`/`concurrent` 雖然已宣告於 `TransferOptions` 型別中，但目前在任何傳輸方向上都尚未接線實作——傳入這些選項不會產生任何作用，請勿依賴它們。

## 進階操作 {#advanced-operations}

### 原子性檔案操作 {#atomic-file-operations}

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

### 檔案同步 {#file-synchronization}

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

### 檔案監看 {#file-watching}

```typescript
// Watch for file changes
for await (const line of $`inotifywait -m -r -e modify,create,delete /path/to/watch`) {
  const [path, events, file] = line.split(' ');
  console.log(`File ${file} ${events} in ${path}`);
}

// Watch and sync
await $`fswatch -r /local/src | while read f; do rsync -av /local/src/ /remote/dest/; done`;
```

### 壓縮與封存 {#compression-and-archives}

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

## 權限管理 {#permission-management}

### 檔案權限 {#file-permissions}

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

## 錯誤處理 {#error-handling}

### 檔案操作錯誤 {#file-operation-errors}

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

### 復原策略 {#recovery-strategies}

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

## 最佳實務 {#best-practices}

### 建議做法 ✅ {#dos-}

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

### 應避免的做法 ❌ {#donts-}

處理二進位資料請使用傳輸方法、檢查權限，並為發佈輸入資料比對校驗碼（checksum）。插值路徑會被視為單一已跳脫參數，包含 `*` 字元的字串亦然。一次操作多個路徑時，請使用明確的檔案清單。請避免在插值周圍手動加上 shell 引號。

## 實作細節 {#implementation-details}

檔案操作實作於下列檔案：
- `packages/core/src/utils/transfer.ts` - `$.transfer`（透過 URL 跨本地端、SSH 與 Docker 進行 copy/move/sync；針對 SSH、Docker 與 Kubernetes 的目標綁定 upload/download）
- `packages/core/src/adapters/ssh/index.ts` - SSH `uploadFile`/`downloadFile`/`uploadDirectory`
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` - Kubernetes `K8sPod.copyTo`/`copyFrom`
- `packages/core/src/core/execution-engine.ts` - `$.readFile`/`$.writeFile`/`$.deleteFile`

## 延伸閱讀 {#see-also}

- [SSH 轉接器](/zh-tw/docs/core/execution-engine/adapters/ssh-adapter)
- [Docker 轉接器](/zh-tw/docs/core/execution-engine/adapters/docker-adapter)
- [Kubernetes 轉接器](/zh-tw/docs/core/execution-engine/adapters/k8s-adapter)
- [串流處理](/zh-tw/docs/core/execution-engine/features/streaming)
