---
title: "Thao tác tệp"
description: "Truyền tải và thao tác tệp xuyên suốt các môi trường thực thi"
slug: "/vi/docs/core/execution-engine/features/file-operations"
locale: "vi"
canonicalId: "core/execution-engine/features/file-operations"
canonicalSha256: "e9cf087811160697"
---

# Thao tác tệp {#file-operations}

Công cụ thực thi Xec cung cấp các thao tác tệp trên các môi trường cục bộ, SSH và Docker, cùng với sao chép tệp theo phạm vi pod cho Kubernetes, tất cả đều được xây dựng trên cùng một nền tảng lệnh shell như mọi thành phần khác trong công cụ.

## Tổng quan {#overview}

Các thao tác tệp (`packages/core/src/utils/transfer.ts`) cung cấp:

- **Truyền tải tệp xuyên môi trường** giữa cục bộ, SSH và Docker (bất kỳ tổ hợp nào, bao gồm cả từ xa sang từ xa)
- **Truyền tải thư mục đệ quy**
- **Các hàm hỗ trợ tải lên/tải xuống** dành riêng cho SSH
- **Sao chép theo phạm vi pod** cho Kubernetes, thông qua một handle pod cụ thể
- **Đọc/ghi/xóa đơn giản** để truy cập tệp cục bộ dễ dàng mà không cần tự gọi lệnh shell

## Thao tác tệp cục bộ {#local-file-operations}

### Thao tác tệp cơ bản {#basic-file-operations}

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

`$.readFile`, `$.writeFile` và `$.deleteFile` là các phương thức của công cụ thực thi, không phải thư viện hệ thống tệp — chúng gọi lệnh shell (`cat`, và `rm -f` để xóa) thay vì
dùng trực tiếp `node:fs`, do đó chúng chạy trên bất kỳ đích nào mà `$` hiện đang
nhắm tới. Đối với bất kỳ tác vụ nào ngoài đọc/ghi/xóa (kiểm tra tồn tại,
tạo thư mục, lấy thông tin stat), Xec không có hàm bọc riêng; hãy dùng trực tiếp
`node:fs/promises` cho đường dẫn cục bộ, hoặc một lệnh shell thông qua `$` cho
đích từ xa.

### Thao tác thư mục {#directory-operations}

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

## Truyền tệp qua SSH {#ssh-file-transfer}

### Tải tệp lên {#upload-files}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

// Upload a single file
await remote.uploadFile('/local/file.txt', '/remote/file.txt');

// Upload a directory (always recursive — there is no filter option)
await remote.uploadDirectory('/local/project', '/remote/project');
```

`uploadFile` và `uploadDirectory` mỗi hàm chỉ nhận chính xác đường dẫn cục bộ và đường dẫn
từ xa — không có tham số tùy chọn thứ ba, vì vậy không có callback theo dõi tiến trình tích hợp
hay bộ lọc đường dẫn nào trên hai lời gọi này. Để lọc bỏ những thư mục như
`node_modules`, hãy chuẩn bị một bản sao đã lọc ở máy cục bộ trước (hoặc dùng `rsync`
thông qua `$`, xem [Đồng bộ hóa tệp](#file-synchronization) bên dưới).

### Tải tệp xuống {#download-files}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
await remote.downloadFile('/srv/app/data.csv', './data.csv');
```

Không có hàm `downloadDirectory` — để kéo toàn bộ thư mục từ xa về, hãy sử dụng
[`$.transfer`](#cross-environment-transfer):

```typescript
await $.transfer.copy('ssh://user@server.com/remote/logs', '/local/logs', {
  recursive: true,
});
```

Bản thân SFTP được dùng nội bộ để triển khai các lời gọi này, nhưng không có client SFTP nào
(liệt kê thư mục, stat, mkdir, unlink) được phơi bày ra ngoài — hãy sử dụng lệnh shell
thông qua ngữ cảnh SSH cho mọi thao tác ngoài tải lên/tải xuống:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
const files = await remote`ls -la /srv/app`;
const exists = (await remote`test -f /srv/app/config.json`.nothrow()).ok;
console.log(files.stdout, exists);
```

## Thao tác tệp trên Docker {#docker-file-operations}

Việc truyền tệp với Docker đi qua [`$.transfer`](#cross-environment-transfer),
tương tự như SSH:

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

### Thao tác Volume {#volume-operations}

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

Không có lệnh sao lưu/khôi phục volume chuyên biệt — việc chạy một container thông thường
làm được chính xác điều mà một hàm hỗ trợ chuyên dụng sẽ làm:

```typescript
await $`docker run --rm -v data-volume:/data -v /local/volume-backup:/backup busybox \
  tar czf /backup/volume-backup.tar.gz -C /data .`;
```

## Thao tác tệp trên Kubernetes {#kubernetes-file-operations}

### Truyền tệp Pod {#pod-file-transfer}

Sao chép tệp là một phương thức trên handle của một pod cụ thể, được truy cập thông qua `.pod(name)`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// Copy to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs', '/local/pod-logs');

// Copy into a specific container in a multi-container pod
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Cả hai phương thức chỉ di chuyển tệp giữa máy cục bộ và pod — không
có đường dẫn trực tiếp từ pod sang pod hoặc từ pod sang `$.transfer`; hãy đi qua một bước trung gian
cục bộ nếu bạn cần làm vậy.

Tạo ConfigMap hoặc PersistentVolumeClaim từ tệp cục bộ không phải là một tính năng của Xec
— hãy chạy trực tiếp `kubectl` cho việc đó:

```typescript
await $`kubectl create configmap app-config -n production \
  --from-file=config.yaml=/local/config.yaml \
  --from-file=settings.json=/local/settings.json`;
```

## Truyền tải xuyên môi trường {#cross-environment-transfer}

`$.transfer` là một getter, không phải phương thức — hãy truy cập nó như một thuộc tính, sau đó gọi
`.copy()`, `.move()` hoặc `.sync()` (sync là copy kèm theo việc xóa các tệp thừa ở
đích). Nguồn và đích là đường dẫn thuần túy cho tệp cục bộ,
hoặc sử dụng cú pháp URL ngắn gọn cho điểm cuối từ xa:
`ssh://[user@]host/path` hoặc `docker://container:/path`. Mọi tổ hợp giữa
cục bộ, SSH và Docker đều được hỗ trợ, bao gồm cả máy chủ sang máy chủ và
container sang container. Cú pháp URL không hỗ trợ Kubernetes; để truyền tải
với đích riêng của công cụ — bao gồm cả pod Kubernetes — mà không cần
khai báo lại dưới dạng URL, hãy dùng [`upload`/`download`](#target-bound-upload-and-download).

### Cục bộ sang từ xa {#local-to-remote}

```typescript
// Local to SSH
await $.transfer.copy('/local/files', 'ssh://user@server.com/remote/files');

// Local to Docker
await $.transfer.copy('/local/data', 'docker://app:/app/data');
```

### Từ xa sang từ xa {#remote-to-remote}

```typescript
// SSH to SSH — routed through a local temp file when the hosts differ
await $.transfer.copy(
  'ssh://user@source.com/remote/data',
  'ssh://user@dest.com/backup/data'
);

// Docker to Docker — routed through a local temp file when the containers differ
await $.transfer.copy('docker://exporter:/export', 'docker://importer:/import');
```

### Tải lên và tải xuống gắn với đích {#target-bound-upload-and-download}

`copy()` chỉ đọc thông tin môi trường từ URL, vì vậy trên một công cụ đã gắn đích, hai
đường dẫn phẳng đều có vẻ như cục bộ và việc truyền tải vẫn diễn ra ngay trên máy của người vận hành.
Thay vào đó, `upload` và `download` đọc đích từ chính công cụ, nên đích mà
bạn đã chọn sẵn chính là phía từ xa — không cần URL để nhắc lại tên máy chủ, container hay
pod:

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

Nguồn của `upload` và đích của `download` phải là đường dẫn cục bộ — phía còn lại
lấy từ đích của công cụ. Một `$` trần không có đích đi kèm, nên cả hai sẽ ném lỗi
trong trường hợp đó; hãy dùng `copy()` với URL cho trường hợp này. Việc truyền tải với Kubernetes chạy qua
`kubectl cp`, mang theo namespace, container và ngữ cảnh cluster của đích.

`.move()` có cấu trúc giống hệt `.copy()`, và sẽ xóa thêm
nguồn sau khi quá trình truyền tải thành công. Cả hai đều trả về một `TransferResult`:

```typescript
interface TransferResult {
  success: boolean;
  filesTransferred: number;
  bytesTransferred: number;
  errors?: Error[];
  duration: number;
}
```

Các tùy chọn `recursive` và `overwrite` áp dụng ở mọi nơi. `onProgress`,
`compress`, `include`/`exclude` và `chunkSize`/`concurrent` có được khai báo trên
`TransferOptions` nhưng hiện chưa được nối dây cho bất kỳ hướng truyền tải nào
— việc truyền chúng vào không có tác dụng gì, nên đừng phụ thuộc vào chúng lúc này.

## Thao tác nâng cao {#advanced-operations}

### Thao tác tệp nguyên tử {#atomic-file-operations}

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

### Đồng bộ hóa tệp {#file-synchronization}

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

### Theo dõi tệp {#file-watching}

```typescript
// Watch for file changes
for await (const line of $`inotifywait -m -r -e modify,create,delete /path/to/watch`) {
  const [path, events, file] = line.split(' ');
  console.log(`File ${file} ${events} in ${path}`);
}

// Watch and sync
await $`fswatch -r /local/src | while read f; do rsync -av /local/src/ /remote/dest/; done`;
```

### Nén và lưu trữ {#compression-and-archives}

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

## Quản lý quyền hạn {#permission-management}

### Quyền tệp {#file-permissions}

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

### Quản lý ACL {#acl-management}

```typescript
// Set ACLs
await $`setfacl -m u:username:rwx file.txt`;
await $`setfacl -R -m g:groupname:rx directory/`;

// Get ACLs
const acls = await $`getfacl file.txt`.text();
console.log('ACLs:', acls);
```

## Xử lý lỗi {#error-handling}

### Lỗi thao tác tệp {#file-operation-errors}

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

### Chiến lược khôi phục {#recovery-strategies}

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

## Thực hành tốt nhất {#best-practices}

### Nên làm ✅ {#dos-}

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

### Không nên làm ❌ {#donts-}

Hãy dùng các phương thức truyền tải cho dữ liệu nhị phân, kiểm tra quyền và đối chiếu checksum cho các đầu vào phát hành. Các đường dẫn được nội suy là một đối số đơn đã thoát ký tự, kể cả các chuỗi có chứa `*`. Hãy dùng danh sách tệp tường minh khi thao tác trên nhiều đường dẫn. Tránh tự bọc dấu ngoặc kép shell thủ công xung quanh các giá trị được nội suy.

## Chi tiết triển khai {#implementation-details}

Các thao tác tệp được triển khai trong:
- `packages/core/src/utils/transfer.ts` - `$.transfer` (copy/move/sync giữa cục bộ, SSH và Docker theo URL; upload/download gắn với đích cho SSH, Docker và Kubernetes)
- `packages/core/src/adapters/ssh/index.ts` - SSH `uploadFile`/`downloadFile`/`uploadDirectory`
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` - Kubernetes `K8sPod.copyTo`/`copyFrom`
- `packages/core/src/core/execution-engine.ts` - `$.readFile`/`$.writeFile`/`$.deleteFile`

## Xem thêm {#see-also}

- [Bộ điều hợp SSH](/vi/docs/core/execution-engine/adapters/ssh-adapter)
- [Bộ điều hợp Docker](/vi/docs/core/execution-engine/adapters/docker-adapter)
- [Bộ điều hợp Kubernetes](/vi/docs/core/execution-engine/adapters/k8s-adapter)
- [Truyền luồng](/vi/docs/core/execution-engine/features/streaming)
