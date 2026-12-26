---
title: "Операции с файлами"
description: "Передача и обработка файлов в различных средах выполнения"
slug: "/ru/docs/core/execution-engine/features/file-operations"
locale: "ru"
canonicalId: "core/execution-engine/features/file-operations"
canonicalSha256: "e9cf087811160697"
---

# Операции с файлами {#file-operations}

Движок выполнения Xec предоставляет операции с файлами в локальной среде, по SSH и в Docker, а также копирование файлов на уровне подов для Kubernetes — всё это построено на той же основе команд оболочки, что и остальной функционал движка.

## Обзор {#overview}

Операции с файлами (`packages/core/src/utils/transfer.ts`) обеспечивают:

- **Кросс-средовую передачу файлов** между локальной машиной, SSH и Docker (в любой комбинации, включая передачу между удалёнными средами)
- **Рекурсивную передачу каталогов**
- **Специализированные помощники для загрузки и скачивания по SSH**
- **Копирование на уровне пода** для Kubernetes через дескриптор конкретного пода
- **Простое чтение, запись и удаление** для базового доступа к файлам без ручного вызова команд оболочки

## Локальные операции с файлами {#local-file-operations}

### Базовые операции с файлами {#basic-file-operations}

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

`$.readFile`, `$.writeFile` и `$.deleteFile` — это методы движка, а не библиотека для работы с файловой системой: они вызывают команды оболочки (`cat` и `rm -f` для удаления), а не используют `node:fs` напрямую, поэтому выполняются в той целевой среде, на которую сейчас настроен `$`. Для всего, что выходит за рамки чтения, записи и удаления (проверка существования, создание каталогов, получение метаданных), обёрток в Xec нет; используйте обычный `node:fs/promises` для локальных путей или команду оболочки через `$` для удалённой цели.

### Операции с каталогами {#directory-operations}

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

## Передача файлов по SSH {#ssh-file-transfer}

### Загрузка файлов на сервер {#upload-files}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

// Upload a single file
await remote.uploadFile('/local/file.txt', '/remote/file.txt');

// Upload a directory (always recursive — there is no filter option)
await remote.uploadDirectory('/local/project', '/remote/project');
```

`uploadFile` и `uploadDirectory` принимают ровно локальный и удалённый пути — третьего аргумента с опциями нет, поэтому в этих двух вызовах нет встроенного колбэка прогресса или фильтрации путей. Чтобы исключить что-то вроде `node_modules`, сначала подготовьте отфильтрованную копию локально (или используйте `rsync` через `$`, см. [Синхронизация файлов](#file-synchronization) ниже).

### Скачивание файлов {#download-files}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
await remote.downloadFile('/srv/app/data.csv', './data.csv');
```

Метода `downloadDirectory` нет — чтобы скачать целый удалённый каталог, используйте [`$.transfer`](#cross-environment-transfer):

```typescript
await $.transfer.copy('ssh://user@server.com/remote/logs', '/local/logs', {
  recursive: true,
});
```

Внутри этих вызовов используется SFTP, однако сам клиент SFTP (получение списка файлов, `stat`, `mkdir`, `unlink`) публично не экспортируется — для всего, что выходит за пределы загрузки и скачивания, используйте команду оболочки через SSH-контекст:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
const files = await remote`ls -la /srv/app`;
const exists = (await remote`test -f /srv/app/config.json`.nothrow()).ok;
console.log(files.stdout, exists);
```

## Операции с файлами в Docker {#docker-file-operations}

Передача файлов в Docker работает через [`$.transfer`](#cross-environment-transfer), так же как и в SSH:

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

### Операции с томами {#volume-operations}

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

Специального метода для резервного копирования и восстановления томов нет — обычный запуск контейнера решает ту же задачу, которую выполнял бы специализированный помощник:

```typescript
await $`docker run --rm -v data-volume:/data -v /local/volume-backup:/backup busybox \
  tar czf /backup/volume-backup.tar.gz -C /data .`;
```

## Операции с файлами в Kubernetes {#kubernetes-file-operations}

### Передача файлов в под и из пода {#pod-file-transfer}

Копирование файлов — это метод конкретного дескриптора пода, доступного через `.pod(name)`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// Copy to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs', '/local/pod-logs');

// Copy into a specific container in a multi-container pod
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Оба метода передают файлы только между локальной машиной и подом — прямого пути pod-to-pod или pod-to-`$.transfer` нет; при необходимости используйте локальное промежуточное хранилище.

Создание ConfigMap или PersistentVolumeClaim из локальных файлов не является функцией Xec — для этого запускайте `kubectl` напрямую:

```typescript
await $`kubectl create configmap app-config -n production \
  --from-file=config.yaml=/local/config.yaml \
  --from-file=settings.json=/local/settings.json`;
```

## Кросс-средовая передача файлов {#cross-environment-transfer}

`$.transfer` — это геттер, а не метод: обращайтесь к нему как к свойству, а затем вызывайте `.copy()`, `.move()` или `.sync()` (`sync` выполняет копирование с удалением лишних файлов в месте назначения). Источник и назначение задаются обычными путями для локальных файлов или краткой URL-нотацией для удалённой конечной точки: `ssh://[user@]host/path` или `docker://container:/path`. Поддерживается любая комбинация локальной среды, SSH и Docker, включая передачу между узлами SSH и между контейнерами Docker. В URL-нотации нет варианта для Kubernetes; чтобы передать файл на текущую целевую среду движка — включая под Kubernetes — без повторного указания её в виде URL, используйте [`upload`/`download`](#target-bound-upload-and-download).

### Локальная машина → удалённая среда {#local-to-remote}

```typescript
// Local to SSH
await $.transfer.copy('/local/files', 'ssh://user@server.com/remote/files');

// Local to Docker
await $.transfer.copy('/local/data', 'docker://app:/app/data');
```

### Удалённая среда → удалённая среда {#remote-to-remote}

```typescript
// SSH to SSH — routed through a local temp file when the hosts differ
await $.transfer.copy(
  'ssh://user@source.com/remote/data',
  'ssh://user@dest.com/backup/data'
);

// Docker to Docker — routed through a local temp file when the containers differ
await $.transfer.copy('docker://exporter:/export', 'docker://importer:/import');
```

### Привязанные к цели загрузка и скачивание {#target-bound-upload-and-download}

`copy()` определяет среду только по URL, поэтому в движке с уже выбранной целью два обычных пути выглядят как локальные, и передача остаётся на машине оператора. `upload` и `download`, напротив, берут цель из самого движка, поэтому удалённой стороной выступает уже выбранная вами цель — без необходимости заново указывать узел, контейнер или под в URL:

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

Источник `upload` и назначение `download` должны быть локальными путями — вторая сторона определяется целью движка. У чистого `$` нет цели, поэтому там оба метода выбрасывают исключение; для таких случаев используйте `copy()` с URL. Передачи в Kubernetes выполняются через `kubectl cp`, сохраняя пространство имён, контейнер и контекст кластера целевой среды.

`.move()` имеет ту же сигнатуру, что и `.copy()`, и дополнительно удаляет источник после успешной передачи. Оба метода возвращают `TransferResult`:

```typescript
interface TransferResult {
  success: boolean;
  filesTransferred: number;
  bytesTransferred: number;
  errors?: Error[];
  duration: number;
}
```

Опции `recursive` и `overwrite` действуют везде. Поля `onProgress`, `compress`, `include`/`exclude` и `chunkSize`/`concurrent` объявлены в `TransferOptions`, но в данный момент не подключены ни для одного направления передачи — их передача ни на что не влияет, поэтому пока не полагайтесь на них.

## Расширенные операции {#advanced-operations}

### Атомарные операции с файлами {#atomic-file-operations}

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

### Синхронизация файлов {#file-synchronization}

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

### Отслеживание изменений файлов {#file-watching}

```typescript
// Watch for file changes
for await (const line of $`inotifywait -m -r -e modify,create,delete /path/to/watch`) {
  const [path, events, file] = line.split(' ');
  console.log(`File ${file} ${events} in ${path}`);
}

// Watch and sync
await $`fswatch -r /local/src | while read f; do rsync -av /local/src/ /remote/dest/; done`;
```

### Сжатие и архивы {#compression-and-archives}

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

## Управление правами доступа {#permission-management}

### Права доступа к файлам {#file-permissions}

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

### Управление ACL {#acl-management}

```typescript
// Set ACLs
await $`setfacl -m u:username:rwx file.txt`;
await $`setfacl -R -m g:groupname:rx directory/`;

// Get ACLs
const acls = await $`getfacl file.txt`.text();
console.log('ACLs:', acls);
```

## Обработка ошибок {#error-handling}

### Ошибки файловых операций {#file-operation-errors}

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

### Стратегии восстановления {#recovery-strategies}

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

## Рекомендации {#best-practices}

### Что делать рекомендуется ✅ {#dos-}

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

### Чего делать не следует ❌ {#donts-}

Используйте методы передачи для бинарных данных, проверяйте права доступа и сравнивайте контрольные суммы для артефактов релиза. Интерполированные пути передаются как единый экранированный аргумент, включая строки, содержащие `*`. При работе с несколькими путями используйте явный список файлов. Избегайте ручного экранирования оболочки вокруг интерполированных значений.

## Детали реализации {#implementation-details}

Операции с файлами реализованы в следующих файлах:
- `packages/core/src/utils/transfer.ts` — `$.transfer` (`copy`/`move`/`sync` между локальной средой, SSH и Docker по URL; привязанные к цели `upload`/`download` для SSH, Docker и Kubernetes)
- `packages/core/src/adapters/ssh/index.ts` — SSH `uploadFile`/`downloadFile`/`uploadDirectory`
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` — Kubernetes `K8sPod.copyTo`/`copyFrom`
- `packages/core/src/core/execution-engine.ts` — `$.readFile`/`$.writeFile`/`$.deleteFile`

## Смотрите также {#see-also}

- [Адаптер SSH](/ru/docs/core/execution-engine/adapters/ssh-adapter)
- [Адаптер Docker](/ru/docs/core/execution-engine/adapters/docker-adapter)
- [Адаптер Kubernetes](/ru/docs/core/execution-engine/adapters/k8s-adapter)
- [Потоковая обработка](/ru/docs/core/execution-engine/features/streaming)
