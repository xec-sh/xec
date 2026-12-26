---
title: "Operasi Berkas"
description: "Transfer dan manipulasi berkas di berbagai lingkungan eksekusi"
slug: "/id/docs/core/execution-engine/features/file-operations"
locale: "id"
canonicalId: "core/execution-engine/features/file-operations"
canonicalSha256: "e9cf087811160697"
---

# Operasi Berkas {#file-operations}

Mesin eksekusi Xec menyediakan operasi berkas di lingkungan lokal, SSH, dan Docker, ditambah penyalinan berkas cakupan pod untuk Kubernetes, semuanya dibangun di atas fondasi perintah shell yang sama seperti bagian lain di dalam mesin.

## Ikhtisar {#overview}

Operasi berkas (`packages/core/src/utils/transfer.ts`) menyediakan:

- **Transfer berkas lintas lingkungan** antara lokal, SSH, dan Docker (kombinasi apa pun, termasuk antar-remote)
- **Transfer direktori rekursif**
- **Pembantu unggah/unduh khusus SSH**
- **Penyalinan cakupan pod** untuk Kubernetes, melalui handle pod tertentu
- **Baca/tulis/hapus langsung** untuk akses berkas lokal sederhana, tanpa menjalankan shell sendiri

## Operasi Berkas Lokal {#local-file-operations}

### Operasi Berkas Dasar {#basic-file-operations}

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

`$.readFile`, `$.writeFile`, dan `$.deleteFile` adalah metode mesin eksekusi, bukan pustaka sistem berkas — metode tersebut menjalankan perintah shell (`cat`, dan `rm -f` untuk hapus) alih-alih menggunakan `node:fs` secara langsung, sehingga berjalan pada target apa pun yang sedang dituju `$`. Untuk hal lain di luar baca/tulis/hapus (memeriksa keberadaan berkas, membuat direktori, stat), tidak ada pembungkus khusus di Xec; gunakan `node:fs/promises` biasa untuk path lokal, atau perintah shell melalui `$` untuk target jarak jauh.

### Operasi Direktori {#directory-operations}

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

## Transfer Berkas SSH {#ssh-file-transfer}

### Mengunggah Berkas {#upload-files}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

// Upload a single file
await remote.uploadFile('/local/file.txt', '/remote/file.txt');

// Upload a directory (always recursive — there is no filter option)
await remote.uploadDirectory('/local/project', '/remote/project');
```

`uploadFile` dan `uploadDirectory` masing-masing hanya menerima path lokal dan path jarak jauh — tidak ada argumen opsi ketiga, sehingga tidak ada callback progres bawaan atau penyaringan path pada kedua pemanggilan tersebut. Untuk mengecualikan sesuatu seperti `node_modules`, siapkan salinan yang telah disaring secara lokal terlebih dahulu (atau gunakan `rsync` melalui `$`, lihat [Sinkronisasi Berkas](#file-synchronization) di bawah).

### Mengunduh Berkas {#download-files}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
await remote.downloadFile('/srv/app/data.csv', './data.csv');
```

Tidak ada `downloadDirectory` — untuk mengunduh seluruh direktori jarak jauh, gunakan [`$.transfer`](#cross-environment-transfer):

```typescript
await $.transfer.copy('ssh://user@server.com/remote/logs', '/local/logs', {
  recursive: true,
});
```

SFTP sendiri digunakan secara internal untuk mengimplementasikan pemanggilan ini, tetapi tidak ada klien SFTP (daftar direktori, stat, mkdir, unlink) yang diekspos secara publik — gunakan perintah shell melalui konteks SSH untuk hal lain di luar unggah/unduh:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
const files = await remote`ls -la /srv/app`;
const exists = (await remote`test -f /srv/app/config.json`.nothrow()).ok;
console.log(files.stdout, exists);
```

## Operasi Berkas Docker {#docker-file-operations}

Transfer berkas Docker dilakukan melalui [`$.transfer`](#cross-environment-transfer), sama seperti SSH:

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

### Operasi Volume {#volume-operations}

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

Tidak ada pemanggilan pencadangan/pemulihan volume khusus — menjalankan kontainer biasa melakukan hal yang sama seperti yang dilakukan pembantu khusus:

```typescript
await $`docker run --rm -v data-volume:/data -v /local/volume-backup:/backup busybox \
  tar czf /backup/volume-backup.tar.gz -C /data .`;
```

## Operasi Berkas Kubernetes {#kubernetes-file-operations}

### Transfer Berkas Pod {#pod-file-transfer}

Penyalinan berkas adalah metode pada handle pod tertentu, yang diakses melalui `.pod(name)`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// Copy to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs', '/local/pod-logs');

// Copy into a specific container in a multi-container pod
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Kedua metode hanya memindahkan berkas antara mesin lokal dan pod — tidak ada jalur langsung pod-ke-pod atau pod-ke-`$.transfer`; gunakan perantara lokal jika Anda memerlukannya.

Membuat ConfigMap atau PersistentVolumeClaim dari berkas lokal bukanlah fitur Xec — jalankan `kubectl` secara langsung untuk itu:

```typescript
await $`kubectl create configmap app-config -n production \
  --from-file=config.yaml=/local/config.yaml \
  --from-file=settings.json=/local/settings.json`;
```

## Transfer Lintas Lingkungan {#cross-environment-transfer}

`$.transfer` adalah sebuah getter, bukan metode — akses sebagai properti, lalu panggil `.copy()`, `.move()`, atau `.sync()` (sync adalah penyalinan dengan menghapus berkas ekstra di tujuan). Sumber dan tujuan berupa path biasa untuk berkas lokal, atau menggunakan tata bahasa URL ringkas untuk titik akhir jarak jauh: `ssh://[user@]host/path` atau `docker://container:/path`. Setiap kombinasi lokal, SSH, dan Docker didukung, termasuk antar-host dan antar-kontainer. Tata bahasa URL tidak memiliki cabang Kubernetes; untuk melakukan transfer ke target milik mesin itu sendiri — termasuk pod Kubernetes — tanpa menuliskannya ulang sebagai URL, gunakan [`upload`/`download`](#target-bound-upload-and-download).

### Lokal ke Jarak Jauh {#local-to-remote}

```typescript
// Local to SSH
await $.transfer.copy('/local/files', 'ssh://user@server.com/remote/files');

// Local to Docker
await $.transfer.copy('/local/data', 'docker://app:/app/data');
```

### Jarak Jauh ke Jarak Jauh {#remote-to-remote}

```typescript
// SSH to SSH — routed through a local temp file when the hosts differ
await $.transfer.copy(
  'ssh://user@source.com/remote/data',
  'ssh://user@dest.com/backup/data'
);

// Docker to Docker — routed through a local temp file when the containers differ
await $.transfer.copy('docker://exporter:/export', 'docker://importer:/import');
```

### Unggah dan Unduh Terikat Target {#target-bound-upload-and-download}

`copy()` hanya membaca lingkungan dari URL, sehingga pada mesin yang sudah memiliki target, dua path datar sama-sama terlihat lokal dan transfer tetap terjadi di mesin operator. Sebaliknya, `upload` dan `download` membaca target dari mesin, sehingga target yang sudah Anda pilih menjadi sisi jarak jauhnya — tanpa perlu URL untuk menyebutkan ulang host, kontainer, atau pod:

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

Sumber `upload` dan tujuan `download` harus berupa path lokal — sisi lainnya berasal dari target mesin. `$` polos tidak memiliki target, sehingga keduanya akan melempar kesalahan di sana; gunakan `copy()` dengan URL untuk kasus tersebut. Transfer Kubernetes berjalan melalui `kubectl cp`, dengan membawa namespace, kontainer, dan konteks klaster target.

`.move()` memiliki bentuk yang sama dengan `.copy()`, dan sekaligus menghapus sumber setelah transfer berhasil. Keduanya menghasilkan `TransferResult`:

```typescript
interface TransferResult {
  success: boolean;
  filesTransferred: number;
  bytesTransferred: number;
  errors?: Error[];
  duration: number;
}
```

Opsi `recursive` dan `overwrite` berlaku di mana saja. `onProgress`, `compress`, `include`/`exclude`, dan `chunkSize`/`concurrent` dideklarasikan pada `TransferOptions` tetapi saat ini belum terhubung untuk arah transfer mana pun — meneruskannya tidak memberikan efek apa pun, jadi jangan mengandalkannya dulu.

## Operasi Lanjutan {#advanced-operations}

### Operasi Berkas Atomik {#atomic-file-operations}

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

### Sinkronisasi Berkas {#file-synchronization}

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

### Pemantauan Berkas {#file-watching}

```typescript
// Watch for file changes
for await (const line of $`inotifywait -m -r -e modify,create,delete /path/to/watch`) {
  const [path, events, file] = line.split(' ');
  console.log(`File ${file} ${events} in ${path}`);
}

// Watch and sync
await $`fswatch -r /local/src | while read f; do rsync -av /local/src/ /remote/dest/; done`;
```

### Kompresi dan Arsip {#compression-and-archives}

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

## Manajemen Izin {#permission-management}

### Izin Berkas {#file-permissions}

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

### Manajemen ACL {#acl-management}

```typescript
// Set ACLs
await $`setfacl -m u:username:rwx file.txt`;
await $`setfacl -R -m g:groupname:rx directory/`;

// Get ACLs
const acls = await $`getfacl file.txt`.text();
console.log('ACLs:', acls);
```

## Penanganan Kesalahan {#error-handling}

### Kesalahan Operasi Berkas {#file-operation-errors}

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

### Strategi Pemulihan {#recovery-strategies}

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

## Praktik Terbaik {#best-practices}

### Yang Sebaiknya Dilakukan ✅ {#dos-}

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

### Yang Sebaiknya Dihindari ❌ {#donts-}

Gunakan metode transfer untuk data biner, periksa izin, dan bandingkan checksum untuk input rilis. Path yang diinterpolasi menjadi satu argumen tunggal yang di-escape, termasuk string yang berisi `*`. Gunakan daftar berkas eksplisit saat beroperasi pada beberapa path. Hindari penambahan tanda kutip shell secara manual di sekitar nilai yang diinterpolasi.

## Detail Implementasi {#implementation-details}

Operasi berkas diimplementasikan di:
- `packages/core/src/utils/transfer.ts` - `$.transfer` (copy/move/sync di lokal, SSH, dan Docker melalui URL; upload/download terikat target untuk SSH, Docker, dan Kubernetes)
- `packages/core/src/adapters/ssh/index.ts` - SSH `uploadFile`/`downloadFile`/`uploadDirectory`
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` - Kubernetes `K8sPod.copyTo`/`copyFrom`
- `packages/core/src/core/execution-engine.ts` - `$.readFile`/`$.writeFile`/`$.deleteFile`

## Lihat Juga {#see-also}

- [Adaptor SSH](/id/docs/core/execution-engine/adapters/ssh-adapter)
- [Adaptor Docker](/id/docs/core/execution-engine/adapters/docker-adapter)
- [Adaptor Kubernetes](/id/docs/core/execution-engine/adapters/k8s-adapter)
- [Streaming](/id/docs/core/execution-engine/features/streaming)
