---
title: "ファイル操作"
description: "実行環境を横断したファイル転送および操作"
slug: "/ja/docs/core/execution-engine/features/file-operations"
locale: "ja"
canonicalId: "core/execution-engine/features/file-operations"
canonicalSha256: "e9cf087811160697"
---

# ファイル操作 {#file-operations}

Xec の実行エンジンは、ローカル、SSH、および Docker 環境を横断するファイル操作に加え、Kubernetes 向けの Pod スコープのファイルコピーを提供します。これらはすべて、エンジンの他の機能と同じシェルコマンド基盤の上に構築されています。

## 概要 {#overview}

ファイル操作（`packages/core/src/utils/transfer.ts`）は以下の機能を提供します：

- ローカル、SSH、Docker 間での**環境をまたいだファイル転送**（リモート間を含む任意の組み合わせに対応）
- **再帰的なディレクトリ転送**
- **SSH 固有のアップロード / ダウンロード**用ヘルパー
- 特定の Pod ハンドルを介した、Kubernetes 向けの **Pod スコープのコピー**
- 自分でシェルを呼び出さずに簡単なローカルファイルアクセスを行うための**単純な読み取り / 書き込み / 削除**

## ローカルファイル操作 {#local-file-operations}

### 基本的なファイル操作 {#basic-file-operations}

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

`$.readFile`、`$.writeFile`、`$.deleteFile` はファイルシステムライブラリではなくエンジンのメソッドです。これらは `node:fs` を直接使うのではなくシェルコマンド（`cat`、削除には `rm -f`）を実行するため、`$` が現在ターゲットとしている任意の環境に対して動作します。読み取り / 書き込み / 削除以外の操作（存在確認、ディレクトリ作成、stat など）については Xec のラッパーは用意されていないため、ローカルパスには通常の `node:fs/promises` を、リモートターゲットには `$` を通じたシェルコマンドを使用してください。

### ディレクトリ操作 {#directory-operations}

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

## SSH ファイル転送 {#ssh-file-transfer}

### ファイルのアップロード {#upload-files}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

// Upload a single file
await remote.uploadFile('/local/file.txt', '/remote/file.txt');

// Upload a directory (always recursive — there is no filter option)
await remote.uploadDirectory('/local/project', '/remote/project');
```

`uploadFile` と `uploadDirectory` はそれぞれローカルパスとリモートパスの 2 つの引数のみを受け取ります。第 3 引数のオプションはないため、これら 2 つの呼び出しには組み込みの進捗コールバックやパスフィルタリング機能はありません。`node_modules` のようなディレクトリを除外したい場合は、あらかじめローカルでフィルタリングしたコピーをステージングするか、`$` を通じて `rsync` を使用してください（下記の[ファイル同期](#file-synchronization)を参照）。

### ファイルのダウンロード {#download-files}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
await remote.downloadFile('/srv/app/data.csv', './data.csv');
```

`downloadDirectory` は存在しません。リモートディレクトリ全体を取得するには、[`$.transfer`](#cross-environment-transfer) を使用してください：

```typescript
await $.transfer.copy('ssh://user@server.com/remote/logs', '/local/logs', {
  recursive: true,
});
```

これらの呼び出しの内部では SFTP が使用されていますが、SFTP クライアント（ディレクトリ一覧、stat、mkdir、unlink）自体は公開されていません。アップロード / ダウンロード以外の操作には、SSH コンテキストを通じてシェルコマンドを実行してください：

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
const files = await remote`ls -la /srv/app`;
const exists = (await remote`test -f /srv/app/config.json`.nothrow()).ok;
console.log(files.stdout, exists);
```

## Docker ファイル操作 {#docker-file-operations}

Docker のファイル転送は、SSH と同様に [`$.transfer`](#cross-environment-transfer) を通じて行います：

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

### ボリューム操作 {#volume-operations}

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

専用のボリュームバックアップ / リストア API はありません。目的別のヘルパーと同じことを通常のコンテナ実行で行えます：

```typescript
await $`docker run --rm -v data-volume:/data -v /local/volume-backup:/backup busybox \
  tar czf /backup/volume-backup.tar.gz -C /data .`;
```

## Kubernetes ファイル操作 {#kubernetes-file-operations}

### Pod ファイル転送 {#pod-file-transfer}

ファイルコピーは、`.pod(name)` を通じて取得する特定の Pod ハンドル上のメソッドです：

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// Copy to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs', '/local/pod-logs');

// Copy into a specific container in a multi-container pod
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

どちらのメソッドもローカルマシンと Pod の間でのみファイルを移動します。Pod から別の Pod への直接転送や、Pod と `$.transfer` を組み合わせたパスはないため、必要な場合はローカルを仲介してください。

ローカルファイルから ConfigMap や PersistentVolumeClaim を作成する機能は Xec にはないため、その場合は `kubectl` を直接実行してください：

```typescript
await $`kubectl create configmap app-config -n production \
  --from-file=config.yaml=/local/config.yaml \
  --from-file=settings.json=/local/settings.json`;
```

## 環境をまたいだ転送 {#cross-environment-transfer}

`$.transfer` はメソッドではなくゲッターです。プロパティとしてアクセスし、`.copy()`、`.move()`、または `.sync()`（sync はコピーに加えて宛先側の余分なファイルを削除します）を呼び出します。転送元と転送先にはローカルファイル用の通常パスを指定するか、リモートエンドポイント用のシンプルな URL 構文（`ssh://[user@]host/path` または `docker://container:/path`）を指定します。ホスト間やコンテナ間を含め、ローカル、SSH、Docker のあらゆる組み合わせがサポートされています。URL 構文に Kubernetes 用の指定はないため、URL として書き直すことなく、Kubernetes Pod を含むエンジン自身のターゲットに対して転送を行う場合は、[`upload`/`download`](#target-bound-upload-and-download) を使用してください。

### ローカルからリモートへ {#local-to-remote}

```typescript
// Local to SSH
await $.transfer.copy('/local/files', 'ssh://user@server.com/remote/files');

// Local to Docker
await $.transfer.copy('/local/data', 'docker://app:/app/data');
```

### リモートからリモートへ {#remote-to-remote}

```typescript
// SSH to SSH — routed through a local temp file when the hosts differ
await $.transfer.copy(
  'ssh://user@source.com/remote/data',
  'ssh://user@dest.com/backup/data'
);

// Docker to Docker — routed through a local temp file when the containers differ
await $.transfer.copy('docker://exporter:/export', 'docker://importer:/import');
```

### ターゲットに紐づいたアップロードとダウンロード {#target-bound-upload-and-download}

`copy()` は URL のみから環境を判別するため、ターゲット設定済みのエンジン上で 2 つの通常パスを渡すと両方ともローカルとみなされ、転送は操作者のマシン内で完結してしまいます。これに対して `upload` と `download` はエンジンからターゲットを読み取るため、すでに選択しているターゲットがそのままリモート側になり、URL でホスト、コンテナ、Pod を改めて指定する必要がありません：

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

`upload` の転送元と `download` の転送先はローカルパスである必要があり、もう一方はエンジンのターゲットから決まります。素の `$` にはターゲットがないため、そこで呼び出すとどちらもエラーになります。その場合は URL を指定して `copy()` を使用してください。Kubernetes の転送は `kubectl cp` を通じて実行され、ターゲットの namespace、コンテナ、クラスターコンテキストが引き継がれます。

`.move()` は `.copy()` と同じ引数の形式を取り、さらに転送が成功した後に転送元を削除します。どちらも `TransferResult` を返します：

```typescript
interface TransferResult {
  success: boolean;
  filesTransferred: number;
  bytesTransferred: number;
  errors?: Error[];
  duration: number;
}
```

`recursive` と `overwrite` オプションはすべての転送方向で機能します。`onProgress`、`compress`、`include`/`exclude`、`chunkSize`/`concurrent` は `TransferOptions` に宣言されていますが、現時点ではどの転送方向でも実装が配線されていないため、指定しても効果はありません。まだこれらに依存しないようにしてください。

## 高度な操作 {#advanced-operations}

### アトミックなファイル操作 {#atomic-file-operations}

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

### ファイル同期 {#file-synchronization}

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

### ファイル監視 {#file-watching}

```typescript
// Watch for file changes
for await (const line of $`inotifywait -m -r -e modify,create,delete /path/to/watch`) {
  const [path, events, file] = line.split(' ');
  console.log(`File ${file} ${events} in ${path}`);
}

// Watch and sync
await $`fswatch -r /local/src | while read f; do rsync -av /local/src/ /remote/dest/; done`;
```

### 圧縮とアーカイブ {#compression-and-archives}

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

## パーミッション管理 {#permission-management}

### ファイルパーミッション {#file-permissions}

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

## エラーハンドリング {#error-handling}

### ファイル操作のエラー {#file-operation-errors}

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

### リカバリ戦略 {#recovery-strategies}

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

## ベストプラクティス {#best-practices}

### 推奨事項 ✅ {#dos-}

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

### 禁止事項 ❌ {#donts-}

バイナリデータには転送メソッドを使用し、パーミッションを確認し、リリース入力ファイルについてはチェックサムを比較してください。テンプレート内で展開されたパスは、`*` を含む文字列であっても単一のエスケープ済み引数として扱われます。複数のパスを操作する場合は明示的なファイルリストを使用してください。展開された値の周囲を手動でシェル引用符で囲むことは避けてください。

## 実装の詳細 {#implementation-details}

ファイル操作は以下で実装されています：
- `packages/core/src/utils/transfer.ts` - `$.transfer`（URL によるローカル、SSH、Docker 間の copy / move / sync、および SSH、Docker、Kubernetes 向けのターゲット紐づき upload / download）
- `packages/core/src/adapters/ssh/index.ts` - SSH の `uploadFile` / `downloadFile` / `uploadDirectory`
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` - Kubernetes の `K8sPod.copyTo` / `copyFrom`
- `packages/core/src/core/execution-engine.ts` - `$.readFile` / `$.writeFile` / `$.deleteFile`

## 関連項目 {#see-also}

- [SSH アダプター](/ja/docs/core/execution-engine/adapters/ssh-adapter)
- [Docker アダプター](/ja/docs/core/execution-engine/adapters/docker-adapter)
- [Kubernetes アダプター](/ja/docs/core/execution-engine/adapters/k8s-adapter)
- [ストリーミング](/ja/docs/core/execution-engine/features/streaming)
