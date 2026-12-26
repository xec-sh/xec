---
title: "Dosya İşlemleri"
description: "Yürütme ortamları arasında dosya aktarımı ve işleme"
slug: "/tr/docs/core/execution-engine/features/file-operations"
locale: "tr"
canonicalId: "core/execution-engine/features/file-operations"
canonicalSha256: "e9cf087811160697"
---

# Dosya İşlemleri {#file-operations}

Xec yürütme motoru, yerel, SSH ve Docker ortamları arasında dosya işlemleri ile Kubernetes için pod kapsamlı dosya kopyalama sağlar; bunların tümü motordaki diğer her şeyle aynı kabuk komutu temeli üzerine kuruludur.

## Genel Bakış {#overview}

Dosya işlemleri (`packages/core/src/utils/transfer.ts`) şunları sağlar:

- Yerel, SSH ve Docker arasında **ortamlar arası dosya aktarımı** (uzaktan uzağa dahil her türlü kombinasyon)
- **Özyinelemeli dizin aktarımı**
- **SSH'ye özgü yükleme/indirme** yardımcıları
- Belirli bir pod tutamacı aracılığıyla Kubernetes için **pod kapsamlı kopyalama**
- Kendi kabuk çağrınızı yazmadan basit yerel dosya erişimi için **düz okuma/yazma/silme**

## Yerel Dosya İşlemleri {#local-file-operations}

### Temel Dosya İşlemleri {#basic-file-operations}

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

`$.readFile`, `$.writeFile` ve `$.deleteFile` bir dosya sistemi kütüphanesi değil, motor metotlarıdır — doğrudan `node:fs` kullanmak yerine kabuk komutları (`cat` ve silme için `rm -f`) çalıştırırlar, dolayısıyla `$` o anda nereyi hedefliyorsa ona karşı çalışırlar. Okuma/yazma/silme dışındaki işlemler için (varlık kontrolü, dizin oluşturma, stat) Xec sarmalayıcısı yoktur; yerel yollar için düz `node:fs/promises`, uzak bir hedef için ise `$` üzerinden bir kabuk komutu kullanın.

### Dizin İşlemleri {#directory-operations}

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

## SSH Dosya Aktarımı {#ssh-file-transfer}

### Dosya Yükleme {#upload-files}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

// Upload a single file
await remote.uploadFile('/local/file.txt', '/remote/file.txt');

// Upload a directory (always recursive — there is no filter option)
await remote.uploadDirectory('/local/project', '/remote/project');
```

`uploadFile` ve `uploadDirectory` yalnızca yerel ve uzak yolu alır — üçüncü bir seçenek argümanı yoktur, bu nedenle bu iki çağrıda yerleşik bir ilerleme geri çağrısı veya yol filtrelemesi bulunmaz. `node_modules` gibi bir şeyi filtrelemek için önce yerel olarak filtrelenmiş bir kopya hazırlayın (veya `$` üzerinden `rsync` kullanın, aşağıdaki [Dosya Senkronizasyonu](#file-synchronization) bölümüne bakın).

### Dosya İndirme {#download-files}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
await remote.downloadFile('/srv/app/data.csv', './data.csv');
```

`downloadDirectory` yoktur — tüm bir uzak dizini indirmek için [`$.transfer`](#cross-environment-transfer) kullanın:

```typescript
await $.transfer.copy('ssh://user@server.com/remote/logs', '/local/logs', {
  recursive: true,
});
```

Bu çağrıları gerçekleştirmek için dahili olarak SFTP kullanılır, ancak herkese açık bir SFTP istemcisi (dizin listeleme, stat, mkdir, unlink) sunulmaz — yükleme/indirme dışındaki her şey için SSH bağlamı üzerinden bir kabuk komutu kullanın:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
const files = await remote`ls -la /srv/app`;
const exists = (await remote`test -f /srv/app/config.json`.nothrow()).ok;
console.log(files.stdout, exists);
```

## Docker Dosya İşlemleri {#docker-file-operations}

Docker dosya aktarımı da tıpkı SSH gibi [`$.transfer`](#cross-environment-transfer) üzerinden gider:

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

### Birim (Volume) İşlemleri {#volume-operations}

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

Özel bir birim yedekleme/geri yükleme çağrısı yoktur — düz bir konteyner çalıştırması, amaca yönelik bir yardımcının yapacağı işlemin aynısını yapar:

```typescript
await $`docker run --rm -v data-volume:/data -v /local/volume-backup:/backup busybox \
  tar czf /backup/volume-backup.tar.gz -C /data .`;
```

## Kubernetes Dosya İşlemleri {#kubernetes-file-operations}

### Pod Dosya Aktarımı {#pod-file-transfer}

Dosya kopyalama, `.pod(name)` ile erişilen belirli bir pod tutamacı üzerindeki bir metottur:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// Copy to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs', '/local/pod-logs');

// Copy into a specific container in a multi-container pod
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Her iki metot da yalnızca yerel makine ile pod arasında dosya taşır — doğrudan pod'dan pod'a veya pod'dan `$.transfer`'e bir yol yoktur; buna ihtiyacınız varsa yerel bir ara adım üzerinden geçin.

Yerel dosyalardan ConfigMap veya PersistentVolumeClaim oluşturmak bir Xec özelliği değildir — bunun için doğrudan `kubectl` çalıştırın:

```typescript
await $`kubectl create configmap app-config -n production \
  --from-file=config.yaml=/local/config.yaml \
  --from-file=settings.json=/local/settings.json`;
```

## Ortamlar Arası Aktarım {#cross-environment-transfer}

`$.transfer` bir metot değil bir getter'dır — ona bir özellik olarak erişin, ardından `.copy()`, `.move()` veya `.sync()` çağırın (sync, hedefteki fazladan dosyaların kaldırıldığı kopyalamadır). Kaynak ve hedef, yerel dosyalar için düz yollardır veya uzak bir uç nokta için küçük bir URL dilbilgisi kullanır: `ssh://[user@]host/path` veya `docker://container:/path`. Konaktan konağa ve konteynerden konteynere dahil olmak üzere yerel, SSH ve Docker'ın her kombinasyonu desteklenir. URL dilbilgisinde Kubernetes ayağı yoktur; onu URL olarak yeniden belirtmeden — bir Kubernetes pod'u dahil — motorun kendi hedefine karşı aktarım yapmak için [`upload`/`download`](#target-bound-upload-and-download) kullanın.

### Yerelden Uzağa {#local-to-remote}

```typescript
// Local to SSH
await $.transfer.copy('/local/files', 'ssh://user@server.com/remote/files');

// Local to Docker
await $.transfer.copy('/local/data', 'docker://app:/app/data');
```

### Uzaktan Uzağa {#remote-to-remote}

```typescript
// SSH to SSH — routed through a local temp file when the hosts differ
await $.transfer.copy(
  'ssh://user@source.com/remote/data',
  'ssh://user@dest.com/backup/data'
);

// Docker to Docker — routed through a local temp file when the containers differ
await $.transfer.copy('docker://exporter:/export', 'docker://importer:/import');
```

### Hedefe Bağlı Yükleme ve İndirme {#target-bound-upload-and-download}

`copy()` ortamı yalnızca URL'den okur; bu nedenle hedeflenmiş bir motorda iki düz yolun her ikisi de yerel görünür ve aktarım operatörün makinesinde kalır. `upload` ve `download` ise hedefi motordan okur, böylece zaten seçmiş olduğunuz hedef uzak taraf olur — konağı, konteyneri veya pod'u yeniden belirteceğiniz bir URL gerekmez:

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

`upload`'un kaynağı ve `download`'un hedefi yerel yollar olmalıdır — diğer taraf motorun hedefinden gelir. Yalın bir `$`'ın hedefi yoktur, bu yüzden ikisi de orada hata fırlatır; bu durumda bir URL ile `copy()` kullanın. Kubernetes aktarımları, hedefin ad alanını, konteynerini ve küme bağlamını taşıyarak `kubectl cp` üzerinden çalışır.

`.move()` da `.copy()` ile aynı yapıdadır ve ek olarak aktarım başarılı olduğunda kaynağı siler. Her ikisi de bir `TransferResult` ile çözümlenir:

```typescript
interface TransferResult {
  success: boolean;
  filesTransferred: number;
  bytesTransferred: number;
  errors?: Error[];
  duration: number;
}
```

`recursive` ve `overwrite` seçenekleri her yerde geçerlidir. `onProgress`, `compress`, `include`/`exclude` ve `chunkSize`/`concurrent` seçenekleri `TransferOptions` üzerinde tanımlanmıştır ancak şu anda herhangi bir aktarım yönü için bağlı değildir — bunları iletmek hiçbir etki yaratmaz, bu yüzden henüz bunlara güvenmeyin.

## Gelişmiş İşlemler {#advanced-operations}

### Atomik Dosya İşlemleri {#atomic-file-operations}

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

### Dosya Senkronizasyonu {#file-synchronization}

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

### Dosya İzleme {#file-watching}

```typescript
// Watch for file changes
for await (const line of $`inotifywait -m -r -e modify,create,delete /path/to/watch`) {
  const [path, events, file] = line.split(' ');
  console.log(`File ${file} ${events} in ${path}`);
}

// Watch and sync
await $`fswatch -r /local/src | while read f; do rsync -av /local/src/ /remote/dest/; done`;
```

### Sıkıştırma ve Arşivler {#compression-and-archives}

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

## İzin Yönetimi {#permission-management}

### Dosya İzinleri {#file-permissions}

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

### ACL Yönetimi {#acl-management}

```typescript
// Set ACLs
await $`setfacl -m u:username:rwx file.txt`;
await $`setfacl -R -m g:groupname:rx directory/`;

// Get ACLs
const acls = await $`getfacl file.txt`.text();
console.log('ACLs:', acls);
```

## Hata Yönetimi {#error-handling}

### Dosya İşlemi Hataları {#file-operation-errors}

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

### Kurtarma Stratejileri {#recovery-strategies}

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

## En İyi Uygulamalar {#best-practices}

### Yapılması Gerekenler ✅ {#dos-}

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

### Yapılmaması Gerekenler ❌ {#donts-}

İkili (binary) veriler için aktarım metotlarını kullanın, izinleri kontrol edin ve sürüm girdileri için sağlama toplamlarını (checksum) karşılaştırın. Enterpole edilen yollar, `*` içeren dizeler dahil olmak üzere tek bir kaçışlanmış argümandır. Birden fazla yol üzerinde işlem yaparken açık bir dosya listesi kullanın. Enterpole edilen değerlerin etrafında elle kabuk tırnaklaması yapmaktan kaçının.

## Uygulama Ayrıntıları {#implementation-details}

Dosya işlemleri şuralarda uygulanmıştır:
- `packages/core/src/utils/transfer.ts` - `$.transfer` (URL ile yerel, SSH ve Docker arasında kopyalama/taşıma/senkronizasyon; SSH, Docker ve Kubernetes için hedefe bağlı yükleme/indirme)
- `packages/core/src/adapters/ssh/index.ts` - SSH `uploadFile`/`downloadFile`/`uploadDirectory`
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` - Kubernetes `K8sPod.copyTo`/`copyFrom`
- `packages/core/src/core/execution-engine.ts` - `$.readFile`/`$.writeFile`/`$.deleteFile`

## Ayrıca Bakınız {#see-also}

- [SSH Bağdaştırıcısı](/tr/docs/core/execution-engine/adapters/ssh-adapter)
- [Docker Bağdaştırıcısı](/tr/docs/core/execution-engine/adapters/docker-adapter)
- [Kubernetes Bağdaştırıcısı](/tr/docs/core/execution-engine/adapters/k8s-adapter)
- [Akış](/tr/docs/core/execution-engine/features/streaming)
