---
title: "파일 작업"
description: "실행 환경 전반에서의 파일 전송 및 조작"
slug: "/ko/docs/core/execution-engine/features/file-operations"
locale: "ko"
canonicalId: "core/execution-engine/features/file-operations"
canonicalSha256: "e9cf087811160697"
---

# 파일 작업 {#file-operations}

Xec 실행 엔진은 로컬, SSH 및 Docker 환경 전반에 걸친 파일 작업과 Kubernetes용 파드 범위 파일 복사를 제공하며, 모두 엔진의 다른 모든 기능과 동일한 셸 명령 기반 위에서 동작합니다.

## 개요 {#overview}

파일 작업(`packages/core/src/utils/transfer.ts`)은 다음을 제공합니다:

- 로컬, SSH 및 Docker 간의 **크로스 환경 파일 전송**(원격 간 전송을 포함한 모든 조합 지원)
- **재귀적 디렉터리 전송**
- **SSH 전용 업로드/다운로드** 헬퍼
- 특정 파드 핸들을 통한 **Kubernetes용 파드 범위 복사**
- 직접 셸을 호출하지 않는 간단한 로컬 파일 접근용 **기본 읽기/쓰기/삭제**

## 로컬 파일 작업 {#local-file-operations}

### 기본 파일 작업 {#basic-file-operations}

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

`$.readFile`, `$.writeFile`, `$.deleteFile`은 파일시스템 라이브러리가 아니라 엔진 메서드입니다 — `node:fs`를 직접 사용하지 않고 셸 명령(`cat`, 삭제의 경우 `rm -f`)을 실행하므로, 현재 `$`가 대상으로 삼고 있는 환경에서 실행됩니다. 읽기/쓰기/삭제 외의 작업(존재 여부 확인, 디렉터리 생성, stat)을 위한 별도의 Xec 래퍼는 없으며, 로컬 경로에는 일반 `node:fs/promises`를 사용하고 원격 대상에는 `$`를 통해 셸 명령을 실행하세요.

### 디렉터리 작업 {#directory-operations}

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

## SSH 파일 전송 {#ssh-file-transfer}

### 파일 업로드 {#upload-files}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

// Upload a single file
await remote.uploadFile('/local/file.txt', '/remote/file.txt');

// Upload a directory (always recursive — there is no filter option)
await remote.uploadDirectory('/local/project', '/remote/project');
```

`uploadFile`과 `uploadDirectory`는 로컬 경로와 원격 경로 두 인자만 받습니다 — 세 번째 옵션 인자가 없으므로 이 두 호출에는 내장된 진행률 콜백이나 경로 필터링이 없습니다. `node_modules` 같은 항목을 걸러내려면 먼저 로컬에 필터링된 복사본을 준비하세요(또는 `$`를 통해 `rsync`를 사용하세요. 아래 [파일 동기화](#file-synchronization) 참조).

### 파일 다운로드 {#download-files}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
await remote.downloadFile('/srv/app/data.csv', './data.csv');
```

`downloadDirectory`는 제공되지 않습니다 — 원격 디렉터리 전체를 내려받으려면 [`$.transfer`](#cross-environment-transfer)를 사용하세요:

```typescript
await $.transfer.copy('ssh://user@server.com/remote/logs', '/local/logs', {
  recursive: true,
});
```

이 호출들을 구현하기 위해 내부적으로 SFTP가 사용되지만, SFTP 클라이언트(디렉터리 목록 조회, stat, mkdir, unlink)가 공개적으로 노출되지는 않습니다 — 업로드/다운로드 외의 작업은 SSH 컨텍스트를 통해 셸 명령을 사용하세요:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
const files = await remote`ls -la /srv/app`;
const exists = (await remote`test -f /srv/app/config.json`.nothrow()).ok;
console.log(files.stdout, exists);
```

## Docker 파일 작업 {#docker-file-operations}

Docker 파일 전송은 SSH와 마찬가지로 [`$.transfer`](#cross-environment-transfer)를 통해 이루어집니다:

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

### 볼륨 작업 {#volume-operations}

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

전용 볼륨 백업/복원 호출은 없습니다 — 일반 컨테이너 실행으로 전용 헬퍼와 동일한 작업을 수행할 수 있습니다:

```typescript
await $`docker run --rm -v data-volume:/data -v /local/volume-backup:/backup busybox \
  tar czf /backup/volume-backup.tar.gz -C /data .`;
```

## Kubernetes 파일 작업 {#kubernetes-file-operations}

### 파드 파일 전송 {#pod-file-transfer}

파일 복사는 `.pod(name)`으로 가져온 특정 파드 핸들의 메서드입니다:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// Copy to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs', '/local/pod-logs');

// Copy into a specific container in a multi-container pod
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

두 메서드 모두 로컬 머신과 파드 사이에서만 파일을 이동합니다 — 파드 간 직접 전송이나 파드-`$.transfer` 경로는 없으므로, 필요한 경우 로컬을 중간 경유지로 사용하세요.

로컬 파일로 ConfigMap이나 PersistentVolumeClaim을 생성하는 것은 Xec의 기능이 아닙니다 — 해당 작업에는 `kubectl`을 직접 실행하세요:

```typescript
await $`kubectl create configmap app-config -n production \
  --from-file=config.yaml=/local/config.yaml \
  --from-file=settings.json=/local/settings.json`;
```

## 크로스 환경 전송 {#cross-environment-transfer}

`$.transfer`는 메서드가 아니라 getter입니다 — 프로퍼티로 접근한 뒤 `.copy()`, `.move()`, 또는 `.sync()`(sync는 복사 후 대상에 있는 여분의 파일을 삭제함)를 호출하세요. 소스와 대상은 로컬 파일의 경우 일반 경로이며, 원격 엔드포인트는 `ssh://[user@]host/path` 또는 `docker://container:/path` 형식의 짧은 URL 문법을 사용합니다. 호스트 간 및 컨테이너 간을 포함해 로컬, SSH, Docker의 모든 조합이 지원됩니다. URL 문법에는 Kubernetes 경로가 없으며, Kubernetes 파드를 포함해 엔진 자체의 대상으로 URL을 다시 지정하지 않고 전송하려면 [`upload`/`download`](#target-bound-upload-and-download)를 사용하세요.

### 로컬에서 원격으로 {#local-to-remote}

```typescript
// Local to SSH
await $.transfer.copy('/local/files', 'ssh://user@server.com/remote/files');

// Local to Docker
await $.transfer.copy('/local/data', 'docker://app:/app/data');
```

### 원격에서 원격으로 {#remote-to-remote}

```typescript
// SSH to SSH — routed through a local temp file when the hosts differ
await $.transfer.copy(
  'ssh://user@source.com/remote/data',
  'ssh://user@dest.com/backup/data'
);

// Docker to Docker — routed through a local temp file when the containers differ
await $.transfer.copy('docker://exporter:/export', 'docker://importer:/import');
```

### 대상 바인딩 업로드 및 다운로드 {#target-bound-upload-and-download}

`copy()`는 URL에서만 환경을 읽어오므로, 대상이 지정된 엔진에서도 두 개의 일반 경로를 전달하면 둘 다 로컬로 인식되어 전송이 작업자 머신 내부에 머무르게 됩니다. 반면 `upload`와 `download`는 엔진에서 대상을 읽어오므로, 이미 선택한 대상이 원격 측이 됩니다 — 호스트, 컨테이너 또는 파드를 URL로 다시 적을 필요가 없습니다:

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

`upload`의 소스와 `download`의 대상은 반드시 로컬 경로여야 하며, 반대쪽은 엔진의 대상에서 가져옵니다. 기본 `$`에는 대상이 없으므로 둘 다 거기서는 예외를 발생시킵니다. 그 경우에는 URL과 함께 `copy()`를 사용하세요. Kubernetes 전송은 대상의 네임스페이스, 컨테이너 및 클러스터 컨텍스트를 포함하여 `kubectl cp`를 통해 실행됩니다.

`.move()`는 `.copy()`와 형태가 같으며, 전송이 성공하면 추가로 소스를 삭제합니다. 둘 다 `TransferResult`로 해결(resolve)됩니다:

```typescript
interface TransferResult {
  success: boolean;
  filesTransferred: number;
  bytesTransferred: number;
  errors?: Error[];
  duration: number;
}
```

`recursive`와 `overwrite` 옵션은 모든 곳에 적용됩니다. `onProgress`, `compress`, `include`/`exclude`, `chunkSize`/`concurrent`는 `TransferOptions`에 선언되어 있지만 현재 어떤 전송 방향에도 연결되어 있지 않습니다 — 전달해도 효과가 없으므로 아직 이에 의존하지 마세요.

## 고급 작업 {#advanced-operations}

### 원자적 파일 작업 {#atomic-file-operations}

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

### 파일 동기화 {#file-synchronization}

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

### 파일 감시 {#file-watching}

```typescript
// Watch for file changes
for await (const line of $`inotifywait -m -r -e modify,create,delete /path/to/watch`) {
  const [path, events, file] = line.split(' ');
  console.log(`File ${file} ${events} in ${path}`);
}

// Watch and sync
await $`fswatch -r /local/src | while read f; do rsync -av /local/src/ /remote/dest/; done`;
```

### 압축 및 아카이브 {#compression-and-archives}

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

## 권한 관리 {#permission-management}

### 파일 권한 {#file-permissions}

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

### ACL 관리 {#acl-management}

```typescript
// Set ACLs
await $`setfacl -m u:username:rwx file.txt`;
await $`setfacl -R -m g:groupname:rx directory/`;

// Get ACLs
const acls = await $`getfacl file.txt`.text();
console.log('ACLs:', acls);
```

## 오류 처리 {#error-handling}

### 파일 작업 오류 {#file-operation-errors}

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

### 복구 전략 {#recovery-strategies}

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

## 모범 사례 {#best-practices}

### 권장 사항 ✅ {#dos-}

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

### 지양 사항 ❌ {#donts-}

바이너리 데이터에는 전송 메서드를 사용하고, 릴리스 입력 파일에 대해서는 권한을 확인하고 체크섬을 비교하세요. `*`를 포함한 문자열을 비롯하여 보간된 경로는 단일 이스케이프 인자로 처리됩니다. 여러 경로에 대해 작업할 때는 명시적인 파일 목록을 사용하세요. 보간된 값 주변을 수동으로 셸 따옴표로 감싸지 마세요.

## 구현 세부 정보 {#implementation-details}

파일 작업은 다음 위치에 구현되어 있습니다:
- `packages/core/src/utils/transfer.ts` - `$.transfer` (URL 기반 로컬, SSH, Docker 간 복사/이동/동기화; SSH, Docker, Kubernetes용 대상 바인딩 업로드/다운로드)
- `packages/core/src/adapters/ssh/index.ts` - SSH `uploadFile`/`downloadFile`/`uploadDirectory`
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` - Kubernetes `K8sPod.copyTo`/`copyFrom`
- `packages/core/src/core/execution-engine.ts` - `$.readFile`/`$.writeFile`/`$.deleteFile`

## 참고 항목 {#see-also}

- [SSH 어댑터](/ko/docs/core/execution-engine/adapters/ssh-adapter)
- [Docker 어댑터](/ko/docs/core/execution-engine/adapters/docker-adapter)
- [Kubernetes 어댑터](/ko/docs/core/execution-engine/adapters/k8s-adapter)
- [스트리밍](/ko/docs/core/execution-engine/features/streaming)
