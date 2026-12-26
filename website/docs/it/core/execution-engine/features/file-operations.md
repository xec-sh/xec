---
title: "Operazioni sui file"
description: "Trasferimento e manipolazione dei file nei diversi ambienti di esecuzione"
slug: "/it/docs/core/execution-engine/features/file-operations"
locale: "it"
canonicalId: "core/execution-engine/features/file-operations"
canonicalSha256: "e9cf087811160697"
---

# Operazioni sui file {#file-operations}

Il motore di esecuzione di Xec offre operazioni sui file per ambienti locali, SSH e Docker, oltre alla copia con ambito pod per Kubernetes, tutto costruito sulle stesse fondamenta di comandi shell di ogni altra parte del motore.

## Panoramica {#overview}

Le operazioni sui file (`packages/core/src/utils/transfer.ts`) forniscono:

- **Trasferimento file tra ambienti** tra locale, SSH e Docker (qualsiasi combinazione, incluso da remoto a remoto)
- **Trasferimento ricorsivo di directory**
- **Helper specifici per SSH** di caricamento e scaricamento
- **Copia con ambito pod** per Kubernetes, tramite un handle specifico del pod
- **Lettura, scrittura ed eliminazione semplici** per l'accesso ai file locali, senza dover invocare la shell manualmente

## Operazioni locali sui file {#local-file-operations}

### Operazioni di base sui file {#basic-file-operations}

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

`$.readFile`, `$.writeFile` e `$.deleteFile` sono metodi del motore, non una
libreria per il filesystem — eseguono comandi shell (`cat` e `rm -f` per l'eliminazione) invece
di usare direttamente `node:fs`, quindi operano su qualsiasi target verso cui `$` punta
al momento. Per tutto ciò che va oltre lettura/scrittura/eliminazione (controllo di esistenza,
creazione di directory, stat), non esiste un wrapper Xec; usa normalmente
`node:fs/promises` per i percorsi locali, oppure un comando shell tramite `$` per un
target remoto.

### Operazioni sulle directory {#directory-operations}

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

## Trasferimento file tramite SSH {#ssh-file-transfer}

### Caricamento file {#upload-files}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

// Upload a single file
await remote.uploadFile('/local/file.txt', '/remote/file.txt');

// Upload a directory (always recursive — there is no filter option)
await remote.uploadDirectory('/local/project', '/remote/project');
```

`uploadFile` e `uploadDirectory` accettano ciascuno esattamente il percorso locale e quello
remoto — non esiste un terzo argomento per le opzioni, quindi non ci sono callback
di avanzamento né filtri sui percorsi integrati in queste due chiamate. Per escludere qualcosa
come `node_modules`, prepara prima una copia filtrata in locale (oppure usa `rsync`
tramite `$`, vedi [Sincronizzazione dei file](#file-synchronization) qui sotto).

### Scaricamento file {#download-files}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
await remote.downloadFile('/srv/app/data.csv', './data.csv');
```

Non esiste `downloadDirectory` — per scaricare un'intera directory remota, usa
[`$.transfer`](#cross-environment-transfer):

```typescript
await $.transfer.copy('ssh://user@server.com/remote/logs', '/local/logs', {
  recursive: true,
});
```

SFTP viene usato internamente per implementare queste chiamate, ma nessun client SFTP
(elenco directory, stat, mkdir, unlink) è esposto pubblicamente — usa un comando
shell tramite il contesto SSH per tutto ciò che va oltre caricamento e scaricamento:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
const files = await remote`ls -la /srv/app`;
const exists = (await remote`test -f /srv/app/config.json`.nothrow()).ok;
console.log(files.stdout, exists);
```

## Operazioni sui file in Docker {#docker-file-operations}

Il trasferimento di file in Docker passa attraverso [`$.transfer`](#cross-environment-transfer),
esattamente come per SSH:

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

### Operazioni sui volumi {#volume-operations}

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

Non esiste una chiamata dedicata per backup/ripristino dei volumi — una normale esecuzione di un container
fa esattamente ciò che farebbe un helper dedicato:

```typescript
await $`docker run --rm -v data-volume:/data -v /local/volume-backup:/backup busybox \
  tar czf /backup/volume-backup.tar.gz -C /data .`;
```

## Operazioni sui file in Kubernetes {#kubernetes-file-operations}

### Trasferimento file nei pod {#pod-file-transfer}

La copia dei file è un metodo su uno specifico handle del pod, raggiungibile tramite `.pod(name)`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// Copy to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs', '/local/pod-logs');

// Copy into a specific container in a multi-container pod
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Entrambi i metodi spostano file solo tra la macchina locale e il pod — non
esiste un percorso diretto da pod a pod o da pod a `$.transfer`; passa per un
passaggio intermedio locale se ti serve.

Creare ConfigMap o PersistentVolumeClaim da file locali non è una funzionalità di Xec
— esegui `kubectl` direttamente per quello scopo:

```typescript
await $`kubectl create configmap app-config -n production \
  --from-file=config.yaml=/local/config.yaml \
  --from-file=settings.json=/local/settings.json`;
```

## Trasferimento tra ambienti {#cross-environment-transfer}

`$.transfer` è un getter, non un metodo — accedivi come proprietà, poi chiama
`.copy()`, `.move()` o `.sync()` (sync è una copia con rimozione dei file in eccesso nella
destinazione). Sorgente e destinazione sono percorsi semplici per i file locali,
oppure usano una breve grammatica URL per un endpoint remoto:
`ssh://[user@]host/path` o `docker://container:/path`. Ogni combinazione di
locale, SSH e Docker è supportata, incluso da host a host e da
container a container. La grammatica URL non supporta Kubernetes; per trasferire
verso il target proprio del motore — incluso un pod Kubernetes — senza
ribadirlo come URL, usa [`upload`/`download`](#target-bound-upload-and-download).

### Da locale a remoto {#local-to-remote}

```typescript
// Local to SSH
await $.transfer.copy('/local/files', 'ssh://user@server.com/remote/files');

// Local to Docker
await $.transfer.copy('/local/data', 'docker://app:/app/data');
```

### Da remoto a remoto {#remote-to-remote}

```typescript
// SSH to SSH — routed through a local temp file when the hosts differ
await $.transfer.copy(
  'ssh://user@source.com/remote/data',
  'ssh://user@dest.com/backup/data'
);

// Docker to Docker — routed through a local temp file when the containers differ
await $.transfer.copy('docker://exporter:/export', 'docker://importer:/import');
```

### Caricamento e scaricamento legati al target {#target-bound-upload-and-download}

`copy()` legge l'ambiente solo dall'URL, quindi su un motore legato a un target due
percorsi semplici sembrano entrambi locali e il trasferimento resta sulla macchina dell'operatore.
`upload` e `download` leggono invece il target dal motore, così il target
che hai già scelto funge da lato remoto — senza dover ripetere host, container o
pod in un URL:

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

La sorgente di `upload` e la destinazione di `download` devono essere percorsi locali — l'altro
lato proviene dal target del motore. Un `$` generico non ha target, quindi entrambi lanciano
un errore in quel caso; usa `copy()` con un URL per quella situazione. I trasferimenti Kubernetes passano attraverso
`kubectl cp`, mantenendo namespace, container e contesto del cluster del target.

`.move()` ha la stessa firma di `.copy()` e, in aggiunta, elimina la
sorgente una volta che il trasferimento riesce. Entrambi restituiscono un `TransferResult`:

```typescript
interface TransferResult {
  success: boolean;
  filesTransferred: number;
  bytesTransferred: number;
  errors?: Error[];
  duration: number;
}
```

Le opzioni `recursive` e `overwrite` si applicano ovunque. `onProgress`,
`compress`, `include`/`exclude` e `chunkSize`/`concurrent` sono dichiarate su
`TransferOptions`, ma al momento non sono collegate per nessuna direzione di trasferimento
— passarle non ha alcun effetto, quindi non farci ancora affidamento.

## Operazioni avanzate {#advanced-operations}

### Operazioni atomiche sui file {#atomic-file-operations}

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

### Sincronizzazione dei file {#file-synchronization}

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

### Monitoraggio dei file {#file-watching}

```typescript
// Watch for file changes
for await (const line of $`inotifywait -m -r -e modify,create,delete /path/to/watch`) {
  const [path, events, file] = line.split(' ');
  console.log(`File ${file} ${events} in ${path}`);
}

// Watch and sync
await $`fswatch -r /local/src | while read f; do rsync -av /local/src/ /remote/dest/; done`;
```

### Compressione e archivi {#compression-and-archives}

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

## Gestione dei permessi {#permission-management}

### Permessi dei file {#file-permissions}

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

### Gestione delle ACL {#acl-management}

```typescript
// Set ACLs
await $`setfacl -m u:username:rwx file.txt`;
await $`setfacl -R -m g:groupname:rx directory/`;

// Get ACLs
const acls = await $`getfacl file.txt`.text();
console.log('ACLs:', acls);
```

## Gestione degli errori {#error-handling}

### Errori nelle operazioni sui file {#file-operation-errors}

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

### Strategie di ripristino {#recovery-strategies}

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

## Best practice {#best-practices}

### Cosa fare ✅ {#dos-}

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

### Cosa evitare ❌ {#donts-}

Usa i metodi di trasferimento per i dati binari, verifica i permessi e confronta i checksum per gli input di rilascio. I percorsi interpolati sono singoli argomenti sottoposti a escape, incluse le stringhe contenenti `*`. Usa un elenco esplicito di file quando operi su più percorsi. Evita il quoting manuale della shell attorno ai valori interpolati.

## Dettagli di implementazione {#implementation-details}

Le operazioni sui file sono implementate in:
- `packages/core/src/utils/transfer.ts` - `$.transfer` (copy/move/sync tra locale, SSH e Docker tramite URL; upload/download legati al target per SSH, Docker e Kubernetes)
- `packages/core/src/adapters/ssh/index.ts` - `uploadFile`/`downloadFile`/`uploadDirectory` per SSH
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` - `K8sPod.copyTo`/`copyFrom` per Kubernetes
- `packages/core/src/core/execution-engine.ts` - `$.readFile`/`$.writeFile`/`$.deleteFile`

## Vedi anche {#see-also}

- [Adattatore SSH](/it/docs/core/execution-engine/adapters/ssh-adapter)
- [Adattatore Docker](/it/docs/core/execution-engine/adapters/docker-adapter)
- [Adattatore Kubernetes](/it/docs/core/execution-engine/adapters/k8s-adapter)
- [Streaming](/it/docs/core/execution-engine/features/streaming)
