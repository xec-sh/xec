---
title: "Dateioperationen"
description: "Dateiübertragung und -verarbeitung über verschiedene Ausführungsumgebungen hinweg"
slug: "/de/docs/core/execution-engine/features/file-operations"
locale: "de"
canonicalId: "core/execution-engine/features/file-operations"
canonicalSha256: "e9cf087811160697"
---

# Dateioperationen {#file-operations}

Die Xec-Execution-Engine bietet Dateioperationen für lokale Umgebungen, SSH und Docker sowie pod-bezogenes Kopieren von Dateien für Kubernetes – alles auf derselben Shell-Befehlsbasis wie der Rest der Engine.

## Übersicht {#overview}

Dateioperationen (`packages/core/src/utils/transfer.ts`) bieten:

- **Umgebungsübergreifende Dateiübertragung** zwischen lokal, SSH und Docker (in beliebiger Kombination, einschließlich Remote-zu-Remote)
- **Rekursive Verzeichnisübertragung**
- **SSH-spezifische Hilfsfunktionen** für Upload und Download
- **Pod-bezogenes Kopieren** für Kubernetes über ein spezifisches Pod-Handle
- **Einfaches Lesen/Schreiben/Löschen** für unkomplizierten lokalen Dateizugriff, ohne selbst Shell-Befehle zu bauen

## Lokale Dateioperationen {#local-file-operations}

### Grundlegende Dateioperationen {#basic-file-operations}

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

`$.readFile`, `$.writeFile` und `$.deleteFile` sind Methoden der Engine und keine Dateisystembibliothek – sie führen Shell-Befehle aus (`cat` sowie `rm -f` zum Löschen), anstatt direkt `node:fs` zu verwenden, und laufen daher auf dem Ziel, auf das `$` gerade zeigt. Für alles, was über Lesen/Schreiben/Löschen hinausgeht (Existenzprüfung, Verzeichnisse erstellen, `stat`), gibt es keinen Xec-Wrapper; verwenden Sie reines `node:fs/promises` für lokale Pfade oder einen Shell-Befehl über `$` für ein entferntes Ziel.

### Verzeichnisoperationen {#directory-operations}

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

## SSH-Dateiübertragung {#ssh-file-transfer}

### Dateien hochladen {#upload-files}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

// Upload a single file
await remote.uploadFile('/local/file.txt', '/remote/file.txt');

// Upload a directory (always recursive — there is no filter option)
await remote.uploadDirectory('/local/project', '/remote/project');
```

`uploadFile` und `uploadDirectory` akzeptieren jeweils genau den lokalen und den entfernten Pfad – es gibt kein drittes Optionsargument und somit bei diesen beiden Aufrufen weder einen integrierten Fortschritts-Callback noch eine Pfadfilterung. Um etwas wie `node_modules` herauszufiltern, erstellen Sie zunächst lokal eine gefilterte Arbeitskopie (oder nutzen Sie `rsync` über `$`, siehe [Dateisynchronisation](#file-synchronization) unten).

### Dateien herunterladen {#download-files}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
await remote.downloadFile('/srv/app/data.csv', './data.csv');
```

Es gibt kein `downloadDirectory` – um ein ganzes entferntes Verzeichnis herunterzuladen, verwenden Sie [`$.transfer`](#cross-environment-transfer):

```typescript
await $.transfer.copy('ssh://user@server.com/remote/logs', '/local/logs', {
  recursive: true,
});
```

Intern wird für diese Aufrufe SFTP verwendet, jedoch wird kein SFTP-Client (Verzeichnisauflistung, `stat`, `mkdir`, `unlink`) öffentlich bereitgestellt – verwenden Sie für alles über Upload/Download hinaus einen Shell-Befehl über den SSH-Kontext:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
const files = await remote`ls -la /srv/app`;
const exists = (await remote`test -f /srv/app/config.json`.nothrow()).ok;
console.log(files.stdout, exists);
```

## Docker-Dateioperationen {#docker-file-operations}

Die Dateiübertragung für Docker läuft genau wie bei SSH über [`$.transfer`](#cross-environment-transfer):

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

### Volume-Operationen {#volume-operations}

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

Es gibt keinen dedizierten Aufruf zum Sichern/Wiederherstellen von Volumes – ein einfacher Container-Lauf erledigt genau dasselbe, was eine spezialisierte Hilfsfunktion tun würde:

```typescript
await $`docker run --rm -v data-volume:/data -v /local/volume-backup:/backup busybox \
  tar czf /backup/volume-backup.tar.gz -C /data .`;
```

## Kubernetes-Dateioperationen {#kubernetes-file-operations}

### Dateiübertragung mit Pods {#pod-file-transfer}

Das Kopieren von Dateien ist eine Methode auf einem spezifischen Pod-Handle, das über `.pod(name)` erreicht wird:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// Copy to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs', '/local/pod-logs');

// Copy into a specific container in a multi-container pod
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Beide Methoden übertragen Dateien nur zwischen der lokalen Maschine und dem Pod – es gibt keinen direkten Pfad von Pod zu Pod oder über `$.transfer`; gehen Sie bei Bedarf über einen lokalen Zwischenschritt.

Das Erstellen von ConfigMaps oder PersistentVolumeClaims aus lokalen Dateien ist keine Funktion von Xec – führen Sie dafür `kubectl` direkt aus:

```typescript
await $`kubectl create configmap app-config -n production \
  --from-file=config.yaml=/local/config.yaml \
  --from-file=settings.json=/local/settings.json`;
```

## Umgebungsübergreifende Übertragung {#cross-environment-transfer}

`$.transfer` ist ein Getter, keine Methode – greifen Sie als Eigenschaft darauf zu und rufen Sie dann `.copy()`, `.move()` oder `.sync()` auf (`sync` entspricht `copy`, entfernt aber zusätzlich überschüssige Dateien am Ziel). Quelle und Ziel sind einfache Pfade für lokale Dateien oder nutzen eine kompakte URL-Syntax für entfernte Endpunkte: `ssh://[user@]host/path` oder `docker://container:/path`. Jede Kombination aus lokal, SSH und Docker wird unterstützt, einschließlich Host-zu-Host und Container-zu-Container. Die URL-Syntax hat keine Kubernetes-Variante; um gegen das eigene Ziel der Engine – einschließlich eines Kubernetes-Pods – zu übertragen, ohne es erneut als URL anzugeben, verwenden Sie [`upload`/`download`](#target-bound-upload-and-download).

### Lokal nach Remote {#local-to-remote}

```typescript
// Local to SSH
await $.transfer.copy('/local/files', 'ssh://user@server.com/remote/files');

// Local to Docker
await $.transfer.copy('/local/data', 'docker://app:/app/data');
```

### Remote nach Remote {#remote-to-remote}

```typescript
// SSH to SSH — routed through a local temp file when the hosts differ
await $.transfer.copy(
  'ssh://user@source.com/remote/data',
  'ssh://user@dest.com/backup/data'
);

// Docker to Docker — routed through a local temp file when the containers differ
await $.transfer.copy('docker://exporter:/export', 'docker://importer:/import');
```

### Zielgebundener Upload und Download {#target-bound-upload-and-download}

`copy()` liest die Umgebung ausschließlich aus der URL, sodass auf einer zielgebundenen Engine zwei einfache Pfade beide lokal aussehen und die Übertragung auf der Maschine des Operators bleibt. `upload` und `download` lesen das Ziel stattdessen aus der Engine, sodass das bereits gewählte Ziel die entfernte Seite ist – ohne URL, in der Host, Container oder Pod wiederholt werden müssten:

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

Die Quelle von `upload` und das Ziel von `download` müssen lokale Pfade sein – die andere Seite stammt vom Ziel der Engine. Ein ungebundenes `$` hat kein Ziel, sodass beide Aufrufe dort einen Fehler werfen; verwenden Sie in diesem Fall `copy()` mit einer URL. Kubernetes-Übertragungen laufen über `kubectl cp` und übernehmen Namespace, Container und Cluster-Kontext des Ziels.

`.move()` hat dieselbe Signatur wie `.copy()` und löscht zusätzlich die Quelle, sobald die Übertragung erfolgreich war. Beide geben ein `TransferResult` zurück:

```typescript
interface TransferResult {
  success: boolean;
  filesTransferred: number;
  bytesTransferred: number;
  errors?: Error[];
  duration: number;
}
```

Die Optionen `recursive` und `overwrite` gelten überall. `onProgress`, `compress`, `include`/`exclude` und `chunkSize`/`concurrent` sind zwar in `TransferOptions` deklariert, derzeit aber für keine Übertragungsrichtung verdrahtet – ihre Übergabe hat keine Wirkung, verlassen Sie sich also noch nicht darauf.

## Erweiterte Operationen {#advanced-operations}

### Atomare Dateioperationen {#atomic-file-operations}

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

### Dateisynchronisation {#file-synchronization}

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

### Dateiüberwachung {#file-watching}

```typescript
// Watch for file changes
for await (const line of $`inotifywait -m -r -e modify,create,delete /path/to/watch`) {
  const [path, events, file] = line.split(' ');
  console.log(`File ${file} ${events} in ${path}`);
}

// Watch and sync
await $`fswatch -r /local/src | while read f; do rsync -av /local/src/ /remote/dest/; done`;
```

### Komprimierung und Archive {#compression-and-archives}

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

## Berechtigungsverwaltung {#permission-management}

### Dateiberechtigungen {#file-permissions}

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

### ACL-Verwaltung {#acl-management}

```typescript
// Set ACLs
await $`setfacl -m u:username:rwx file.txt`;
await $`setfacl -R -m g:groupname:rx directory/`;

// Get ACLs
const acls = await $`getfacl file.txt`.text();
console.log('ACLs:', acls);
```

## Fehlerbehandlung {#error-handling}

### Fehler bei Dateioperationen {#file-operation-errors}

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

### Wiederherstellungsstrategien {#recovery-strategies}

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

## Bewährte Praktiken {#best-practices}

### Empfehlungen ✅ {#dos-}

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

### Zu vermeiden ❌ {#donts-}

Verwenden Sie Übertragungsmethoden für Binärdaten, prüfen Sie Berechtigungen und vergleichen Sie Prüfsummen für Release-Eingaben. Interpolierte Pfade sind einzelne maskierte Argumente, einschließlich Zeichenketten mit `*`. Nutzen Sie eine explizite Dateiliste, wenn Sie auf mehreren Pfaden arbeiten. Vermeiden Sie manuelles Shell-Quoting rund um interpolierte Werte.

## Implementierungsdetails {#implementation-details}

Dateioperationen sind implementiert in:
- `packages/core/src/utils/transfer.ts` – `$.transfer` (Kopieren/Verschieben/Synchronisieren zwischen lokal, SSH und Docker per URL; zielgebundener Upload/Download für SSH, Docker und Kubernetes)
- `packages/core/src/adapters/ssh/index.ts` – SSH `uploadFile`/`downloadFile`/`uploadDirectory`
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` – Kubernetes `K8sPod.copyTo`/`copyFrom`
- `packages/core/src/core/execution-engine.ts` – `$.readFile`/`$.writeFile`/`$.deleteFile`

## Siehe auch {#see-also}

- [SSH-Adapter](/de/docs/core/execution-engine/adapters/ssh-adapter)
- [Docker-Adapter](/de/docs/core/execution-engine/adapters/docker-adapter)
- [Kubernetes-Adapter](/de/docs/core/execution-engine/adapters/k8s-adapter)
- [Streaming](/de/docs/core/execution-engine/features/streaming)
