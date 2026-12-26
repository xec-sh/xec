---
title: "Операції з файлами"
description: "Передавання файлів і робота з ними в різних середовищах виконання"
slug: "/uk/docs/core/execution-engine/features/file-operations"
locale: "uk"
canonicalId: "core/execution-engine/features/file-operations"
canonicalSha256: "e9cf087811160697"
---

# Операції з файлами {#file-operations}

Рушій виконання Xec забезпечує операції з файлами в локальному середовищі, SSH та Docker, а також копіювання файлів на рівні подів для Kubernetes — усе це побудовано на тій самій основі команд оболонки, що й решта рушія.

## Огляд {#overview}

Операції з файлами (`packages/core/src/utils/transfer.ts`) надають:

- **Міжсередовищне передавання файлів** між локальною машиною, SSH та Docker (у будь-якій комбінації, включно з передаванням між віддаленими вузлами)
- **Рекурсивне передавання каталогів**
- **Спеціалізовані для SSH допоміжні методи** завантаження й вивантаження
- **Копіювання на рівні поду** для Kubernetes через дескриптор конкретного поду
- **Просте читання, запис і видалення** для базового доступу до файлів без ручного виклику команд оболонки

## Локальні операції з файлами {#local-file-operations}

### Базові операції з файлами {#basic-file-operations}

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

`$.readFile`, `$.writeFile` і `$.deleteFile` — це методи рушія, а не бібліотека файлової системи: вони запускають команди оболонки (`cat`, а для видалення `rm -f`), замість прямого використання `node:fs`, тому працюють із тією ціллю, на яку зараз налаштований `$`. Для всього, що виходить за межі читання, запису й видалення (перевірка існування, створення каталогів, `stat`), обгортки в Xec немає; використовуйте звичайний `node:fs/promises` для локальних шляхів або команду оболонки через `$` для віддаленої цілі.

### Операції з каталогами {#directory-operations}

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

## Передавання файлів через SSH {#ssh-file-transfer}

### Завантаження файлів на сервер {#upload-files}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

// Upload a single file
await remote.uploadFile('/local/file.txt', '/remote/file.txt');

// Upload a directory (always recursive — there is no filter option)
await remote.uploadDirectory('/local/project', '/remote/project');
```

`uploadFile` і `uploadDirectory` приймають рівно два аргументи — локальний і віддалений шлях; третього аргументу з параметрами немає, тому в цих двох викликах немає вбудованого зворотного виклику прогресу чи фільтрації шляхів. Щоб відфільтрувати щось на кшталт `node_modules`, спочатку підготуйте відфільтровану копію локально (або скористайтеся `rsync` через `$`, див. [Синхронізація файлів](#file-synchronization) нижче).

### Завантаження файлів із сервера {#download-files}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
await remote.downloadFile('/srv/app/data.csv', './data.csv');
```

Методу `downloadDirectory` немає — щоб завантажити весь віддалений каталог, скористайтеся [`$.transfer`](#cross-environment-transfer):

```typescript
await $.transfer.copy('ssh://user@server.com/remote/logs', '/local/logs', {
  recursive: true,
});
```

Сам протокол SFTP використовується всередині для реалізації цих викликів, проте публічний SFTP-клієнт (перелік каталогів, `stat`, `mkdir`, `unlink`) не відкривається — для будь-яких дій поза завантаженням і вивантаженням виконуйте команди оболонки через SSH-контекст:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
const files = await remote`ls -la /srv/app`;
const exists = (await remote`test -f /srv/app/config.json`.nothrow()).ok;
console.log(files.stdout, exists);
```

## Операції з файлами в Docker {#docker-file-operations}

Передавання файлів у Docker відбувається через [`$.transfer`](#cross-environment-transfer), так само як і в SSH:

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

### Операції з томами {#volume-operations}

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

Окремого методу для резервного копіювання чи відновлення томів немає — звичайний запуск контейнера виконує те саме, що робив би спеціалізований помічник:

```typescript
await $`docker run --rm -v data-volume:/data -v /local/volume-backup:/backup busybox \
  tar czf /backup/volume-backup.tar.gz -C /data .`;
```

## Операції з файлами в Kubernetes {#kubernetes-file-operations}

### Передавання файлів у под {#pod-file-transfer}

Копіювання файлів — це метод конкретного дескриптора поду, доступного через `.pod(name)`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// Copy to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs', '/local/pod-logs');

// Copy into a specific container in a multi-container pod
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Обидва методи переміщують файли лише між локальною машиною та подом — прямого передавання з поду в под або через `$.transfer` немає; за потреби використовуйте проміжний локальний шлях.

Створення ConfigMap або PersistentVolumeClaim із локальних файлів не є функцією Xec — для цього запускайте `kubectl` напряму:

```typescript
await $`kubectl create configmap app-config -n production \
  --from-file=config.yaml=/local/config.yaml \
  --from-file=settings.json=/local/settings.json`;
```

## Міжсередовищне передавання {#cross-environment-transfer}

`$.transfer` — це геттер, а не метод: звертайтеся до нього як до властивості, а потім викликайте `.copy()`, `.move()` або `.sync()` (`sync` — це копіювання з видаленням зайвих файлів у місці призначення). Джерело та призначення — це звичайні шляхи для локальних файлів або короткий URL-синтаксис для віддалених кінцевих точок: `ssh://[user@]host/path` чи `docker://container:/path`. Підтримуються всі комбінації локального середовища, SSH і Docker, включно з передаванням між хостами та між контейнерами. У цьому URL-синтаксисі немає варіанту для Kubernetes; щоб передавати файли до поточної цілі рушія — включно з подом Kubernetes — без повторного зазначення її у вигляді URL, використовуйте [`upload`/`download`](#target-bound-upload-and-download).

### З локальної машини на віддалену ціль {#local-to-remote}

```typescript
// Local to SSH
await $.transfer.copy('/local/files', 'ssh://user@server.com/remote/files');

// Local to Docker
await $.transfer.copy('/local/data', 'docker://app:/app/data');
```

### Між віддаленими цілями {#remote-to-remote}

```typescript
// SSH to SSH — routed through a local temp file when the hosts differ
await $.transfer.copy(
  'ssh://user@source.com/remote/data',
  'ssh://user@dest.com/backup/data'
);

// Docker to Docker — routed through a local temp file when the containers differ
await $.transfer.copy('docker://exporter:/export', 'docker://importer:/import');
```

### Завантаження та вивантаження з прив'язкою до цілі {#target-bound-upload-and-download}

`copy()` визначає середовище лише за URL, тому в налаштованого на певну ціль рушія два звичайні шляхи виглядають як локальні, і передавання залишається на машині оператора. Натомість `upload` і `download` зчитують ціль із самого рушія, тож віддаленою стороною стає вже обрана ціль — без необхідності повторно вказувати хост, контейнер чи под в URL:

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

Джерело в `upload` і призначення в `download` повинні бути локальними шляхами — інша сторона береться з цілі рушія. Звичайний `$` без прив'язки не має цілі, тому в ньому обидва методи викидають помилку; у цьому випадку використовуйте `copy()` з URL. Передавання для Kubernetes виконується через `kubectl cp`, зберігаючи простір імен (`namespace`), контейнер і контекст `kubeconfig` цілі.

`.move()` має ту саму сигнатуру, що й `.copy()`, і додатково видаляє джерело після успішного передавання. Обидва методи повертають Promise, який завершується об'єктом `TransferResult`:

```typescript
interface TransferResult {
  success: boolean;
  filesTransferred: number;
  bytesTransferred: number;
  errors?: Error[];
  duration: number;
}
```

Параметри `recursive` і `overwrite` діють скрізь. Властивості `onProgress`, `compress`, `include`/`exclude` та `chunkSize`/`concurrent` оголошені в `TransferOptions`, але наразі не підключені для жодного напрямку передавання — їх передавання не дає жодного ефекту, тому поки що не покладайтеся на них.

## Розширені операції {#advanced-operations}

### Атомарні операції з файлами {#atomic-file-operations}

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

### Синхронізація файлів {#file-synchronization}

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

### Відстеження змін файлів {#file-watching}

```typescript
// Watch for file changes
for await (const line of $`inotifywait -m -r -e modify,create,delete /path/to/watch`) {
  const [path, events, file] = line.split(' ');
  console.log(`File ${file} ${events} in ${path}`);
}

// Watch and sync
await $`fswatch -r /local/src | while read f; do rsync -av /local/src/ /remote/dest/; done`;
```

### Стиснення та архіви {#compression-and-archives}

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

## Керування правами доступу {#permission-management}

### Права доступу до файлів {#file-permissions}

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

### Керування ACL {#acl-management}

```typescript
// Set ACLs
await $`setfacl -m u:username:rwx file.txt`;
await $`setfacl -R -m g:groupname:rx directory/`;

// Get ACLs
const acls = await $`getfacl file.txt`.text();
console.log('ACLs:', acls);
```

## Обробка помилок {#error-handling}

### Помилки операцій із файлами {#file-operation-errors}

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

### Стратегії відновлення {#recovery-strategies}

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

## Найкращі практики {#best-practices}

### Що варто робити ✅ {#dos-}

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

### Чого варто уникати ❌ {#donts-}

Використовуйте методи передавання для двійкових даних, перевіряйте права доступу та звіряйте контрольні суми для вхідних артефактів релізу. Інтерпольовані шляхи передаються як один екранований аргумент, включно з рядками, що містять `*`. Для роботи з кількома шляхами використовуйте явний список файлів. Уникайте ручного обгортання інтерпольованих значень у лапки оболонки.

## Деталі реалізації {#implementation-details}

Операції з файлами реалізовані в таких модулях:
- `packages/core/src/utils/transfer.ts` — `$.transfer` (`copy`/`move`/`sync` між локальною машиною, SSH і Docker за URL; прив'язані до цілі `upload`/`download` для SSH, Docker і Kubernetes)
- `packages/core/src/adapters/ssh/index.ts` — методи SSH `uploadFile`/`downloadFile`/`uploadDirectory`
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` — методи Kubernetes `K8sPod.copyTo`/`copyFrom`
- `packages/core/src/core/execution-engine.ts` — `$.readFile`/`$.writeFile`/`$.deleteFile`

## Дивіться також {#see-also}

- [Адаптер SSH](/uk/docs/core/execution-engine/adapters/ssh-adapter)
- [Адаптер Docker](/uk/docs/core/execution-engine/adapters/docker-adapter)
- [Адаптер Kubernetes](/uk/docs/core/execution-engine/adapters/k8s-adapter)
- [Потокове передавання](/uk/docs/core/execution-engine/features/streaming)
