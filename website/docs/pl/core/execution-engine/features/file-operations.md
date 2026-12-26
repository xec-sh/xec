---
title: "Operacje na plikach"
description: "Transfer plików i operacje na nich w różnych środowiskach wykonawczych"
slug: "/pl/docs/core/execution-engine/features/file-operations"
locale: "pl"
canonicalId: "core/execution-engine/features/file-operations"
canonicalSha256: "e9cf087811160697"
---

# Operacje na plikach {#file-operations}

Silnik wykonawczy Xec udostępnia operacje na plikach w środowiskach lokalnych, SSH i Docker, a także kopiowanie plików w zakresie poda dla Kubernetes — wszystko oparte na tym samym fundamencie poleceń powłoki co reszta silnika.

## Przegląd {#overview}

Operacje na plikach (`packages/core/src/utils/transfer.ts`) zapewniają:

- **Międzyśrodowiskowy transfer plików** między środowiskiem lokalnym, SSH i Docker (w dowolnej kombinacji, w tym zdalny-na-zdalny)
- **Rekurencyjny transfer katalogów**
- **Dedykowane funkcje pomocnicze dla SSH** do wysyłania i pobierania
- **Kopiowanie w zakresie poda** dla Kubernetes, za pomocą uchwytu konkretnego poda
- **Prosty odczyt/zapis/usuwanie** do podstawowego dostępu do plików lokalnych bez ręcznego wywoływania powłoki

## Lokalne operacje na plikach {#local-file-operations}

### Podstawowe operacje na plikach {#basic-file-operations}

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

Metody `$.readFile`, `$.writeFile` i `$.deleteFile` to metody silnika, a nie
biblioteka systemu plików — wywołują polecenia powłoki (`cat` oraz `rm -f` do usuwania),
zamiast używać bezpośrednio `node:fs`, dzięki czemu działają na dowolnym celu, na który aktualnie wskazuje `$`.
Dla wszystkiego wykraczającego poza odczyt/zapis/usuwanie (sprawdzanie istnienia,
tworzenie katalogów, `stat`) nie ma wrappera w Xec; użyj bezpośrednio
`node:fs/promises` dla ścieżek lokalnych albo polecenia powłoki przez `$` dla celu
zdalnego.

### Operacje na katalogach {#directory-operations}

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

## Transfer plików przez SSH {#ssh-file-transfer}

### Wysyłanie plików {#upload-files}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

// Upload a single file
await remote.uploadFile('/local/file.txt', '/remote/file.txt');

// Upload a directory (always recursive — there is no filter option)
await remote.uploadDirectory('/local/project', '/remote/project');
```

Zarówno `uploadFile`, jak i `uploadDirectory` przyjmują dokładnie ścieżkę lokalną i zdalną
— nie ma trzeciego argumentu z opcjami, więc nie ma wbudowanego callbacku postępu
ani filtrowania ścieżek w tych dwóch wywołaniach. Aby odfiltrować np.
`node_modules`, przygotuj najpierw odfiltrowaną kopię lokalnie (lub użyj `rsync`
przez `$`, zobacz sekcję [Synchronizacja plików](#file-synchronization) poniżej).

### Pobieranie plików {#download-files}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
await remote.downloadFile('/srv/app/data.csv', './data.csv');
```

Nie ma metody `downloadDirectory` — aby pobrać cały zdalny katalog, użyj
[`$.transfer`](#cross-environment-transfer):

```typescript
await $.transfer.copy('ssh://user@server.com/remote/logs', '/local/logs', {
  recursive: true,
});
```

Do realizacji tych wywołań wewnętrznie wykorzystywany jest SFTP, ale żaden klient SFTP
(listowanie katalogów, `stat`, `mkdir`, `unlink`) nie jest udostępniany publicznie — do wszystkiego
poza wysyłaniem i pobieraniem użyj polecenia powłoki w kontekście SSH:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
const files = await remote`ls -la /srv/app`;
const exists = (await remote`test -f /srv/app/config.json`.nothrow()).ok;
console.log(files.stdout, exists);
```

## Operacje na plikach w Dockerze {#docker-file-operations}

Transfer plików w Dockerze odbywa się przez [`$.transfer`](#cross-environment-transfer),
tak samo jak w przypadku SSH:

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

### Operacje na wolumenach {#volume-operations}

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

Nie ma dedykowanego wywołania do kopii zapasowej i przywracania wolumenów — zwykłe uruchomienie kontenera
robi dokładnie to samo, co robiłaby dedykowana funkcja pomocnicza:

```typescript
await $`docker run --rm -v data-volume:/data -v /local/volume-backup:/backup busybox \
  tar czf /backup/volume-backup.tar.gz -C /data .`;
```

## Operacje na plikach w Kubernetes {#kubernetes-file-operations}

### Transfer plików poda {#pod-file-transfer}

Kopiowanie plików to metoda na uchwycie konkretnego poda, uzyskiwanym przez `.pod(name)`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// Copy to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs', '/local/pod-logs');

// Copy into a specific container in a multi-container pod
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Obie metody przenoszą pliki wyłącznie między maszyną lokalną a podem — nie ma
bezpośredniej ścieżki pod-do-poda ani pod-do-`$.transfer`; jeśli jej potrzebujesz,
użyj lokalnego pliku pośredniego.

Tworzenie obiektów ConfigMap lub PersistentVolumeClaim z plików lokalnych nie jest funkcją Xec
— w tym celu uruchom bezpośrednio `kubectl`:

```typescript
await $`kubectl create configmap app-config -n production \
  --from-file=config.yaml=/local/config.yaml \
  --from-file=settings.json=/local/settings.json`;
```

## Transfer międzyśrodowiskowy {#cross-environment-transfer}

`$.transfer` to getter, a nie metoda — odwołuj się do niego jak do właściwości, a następnie wywołaj
`.copy()`, `.move()` lub `.sync()` (`sync` to kopiowanie z usunięciem nadmiarowych plików w miejscu
docelowym). Źródło i cel mogą być zwykłymi ścieżkami dla plików lokalnych
albo używać prostej składni URL dla zdalnego punktu końcowego:
`ssh://[user@]host/path` lub `docker://container:/path`. Obsługiwana jest każda kombinacja
środowiska lokalnego, SSH i Dockera, w tym host-do-hosta oraz
kontener-do-kontenera. Składnia URL nie obejmuje Kubernetes; aby wykonać transfer
względem własnego celu silnika — w tym poda Kubernetes — bez
ponownego podawania go jako URL, użyj [`upload`/`download`](#target-bound-upload-and-download).

### Lokalny na zdalny {#local-to-remote}

```typescript
// Local to SSH
await $.transfer.copy('/local/files', 'ssh://user@server.com/remote/files');

// Local to Docker
await $.transfer.copy('/local/data', 'docker://app:/app/data');
```

### Zdalny na zdalny {#remote-to-remote}

```typescript
// SSH to SSH — routed through a local temp file when the hosts differ
await $.transfer.copy(
  'ssh://user@source.com/remote/data',
  'ssh://user@dest.com/backup/data'
);

// Docker to Docker — routed through a local temp file when the containers differ
await $.transfer.copy('docker://exporter:/export', 'docker://importer:/import');
```

### Wysyłanie i pobieranie powiązane z celem {#target-bound-upload-and-download}

`copy()` odczytuje środowisko wyłącznie z adresu URL, więc w silniku skierowanym na cel dwie
zwykłe ścieżki wyglądają jak lokalne i transfer pozostaje na maszynie operatora.
`upload` i `download` odczytują natomiast cel z samego silnika, więc wybrany wcześniej cel
staje się stroną zdalną — bez potrzeby powtarzania hosta, kontenera ani
poda w adresie URL:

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

Źródło dla `upload` i miejsce docelowe dla `download` muszą być ścieżkami lokalnymi — druga
strona pochodzi z celu silnika. Czyste `$` nie ma przypisanego celu, więc obie metody rzucają
wówczas wyjątek; w takim przypadku użyj `copy()` z adresem URL. Transfery Kubernetes działają przez
`kubectl cp`, przenosząc przestrzeń nazw, kontener oraz kontekst klastra z celu.

`.move()` ma taką samą postać jak `.copy()`, a dodatkowo usuwa
źródło po udanym transferze. Obie metody zwracają obietnicę rozwiązującą się do `TransferResult`:

```typescript
interface TransferResult {
  success: boolean;
  filesTransferred: number;
  bytesTransferred: number;
  errors?: Error[];
  duration: number;
}
```

Opcje `recursive` oraz `overwrite` działają wszędzie. Opcje `onProgress`,
`compress`, `include`/`exclude` oraz `chunkSize`/`concurrent` są zadeklarowane w
`TransferOptions`, ale obecnie nie są podpięte dla żadnego kierunku transferu
— ich przekazanie nie wywołuje żadnego efektu, więc jeszcze na nich nie polegaj.

## Operacje zaawansowane {#advanced-operations}

### Atomowe operacje na plikach {#atomic-file-operations}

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

### Synchronizacja plików {#file-synchronization}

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

### Obserwowanie plików {#file-watching}

```typescript
// Watch for file changes
for await (const line of $`inotifywait -m -r -e modify,create,delete /path/to/watch`) {
  const [path, events, file] = line.split(' ');
  console.log(`File ${file} ${events} in ${path}`);
}

// Watch and sync
await $`fswatch -r /local/src | while read f; do rsync -av /local/src/ /remote/dest/; done`;
```

### Kompresja i archiwa {#compression-and-archives}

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

## Zarządzanie uprawnieniami {#permission-management}

### Uprawnienia plików {#file-permissions}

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

### Zarządzanie ACL {#acl-management}

```typescript
// Set ACLs
await $`setfacl -m u:username:rwx file.txt`;
await $`setfacl -R -m g:groupname:rx directory/`;

// Get ACLs
const acls = await $`getfacl file.txt`.text();
console.log('ACLs:', acls);
```

## Obsługa błędów {#error-handling}

### Błędy operacji na plikach {#file-operation-errors}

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

### Strategie odzyskiwania {#recovery-strategies}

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

## Dobre praktyki {#best-practices}

### Dobre praktyki ✅ {#dos-}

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

### Czego unikać ❌ {#donts-}

Do danych binarnych używaj metod transferu, sprawdzaj uprawnienia i porównuj sumy kontrolne dla danych wejściowych wydania. Interpolowane ścieżki są pojedynczymi argumentami z automatycznym cytowaniem (escaping), w tym ciągi zawierające `*`. Gdy operujesz na wielu ścieżkach, użyj jawnej listy plików. Unikaj ręcznego cytowania powłoki wokół interpolowanych wartości.

## Szczegóły implementacji {#implementation-details}

Operacje na plikach są zaimplementowane w:
- `packages/core/src/utils/transfer.ts` — `$.transfer` (copy/move/sync między lokalnym środowiskiem, SSH i Dockerem przez URL; upload/download powiązane z celem dla SSH, Dockera i Kubernetes)
- `packages/core/src/adapters/ssh/index.ts` — SSH `uploadFile`/`downloadFile`/`uploadDirectory`
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` — Kubernetes `K8sPod.copyTo`/`copyFrom`
- `packages/core/src/core/execution-engine.ts` — `$.readFile`/`$.writeFile`/`$.deleteFile`

## Zobacz także {#see-also}

- [Adapter SSH](/pl/docs/core/execution-engine/adapters/ssh-adapter)
- [Adapter Docker](/pl/docs/core/execution-engine/adapters/docker-adapter)
- [Adapter Kubernetes](/pl/docs/core/execution-engine/adapters/k8s-adapter)
- [Strumieniowanie](/pl/docs/core/execution-engine/features/streaming)
