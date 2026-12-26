---
title: "Operaciones con archivos"
description: "Transferencia y manipulación de archivos en distintos entornos de ejecución"
slug: "/es/docs/core/execution-engine/features/file-operations"
locale: "es"
canonicalId: "core/execution-engine/features/file-operations"
canonicalSha256: "e9cf087811160697"
---

# Operaciones con archivos {#file-operations}

El motor de ejecución de Xec proporciona operaciones con archivos en entornos locales, SSH y Docker, además de copia de archivos con alcance de pod para Kubernetes, todo construido sobre la misma base de comandos de shell que el resto del motor.

## Resumen {#overview}

Las operaciones con archivos (`packages/core/src/utils/transfer.ts`) ofrecen:

- **Transferencia de archivos entre entornos** entre local, SSH y Docker (cualquier combinación, incluida remoto a remoto)
- **Transferencia recursiva de directorios**
- **Asistentes de carga y descarga específicos de SSH**
- **Copia con alcance de pod** para Kubernetes, mediante un identificador de pod específico
- **Lectura, escritura y eliminación simples** para acceso local básico a archivos, sin tener que invocar el shell manualmente

## Operaciones locales con archivos {#local-file-operations}

### Operaciones básicas con archivos {#basic-file-operations}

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

`$.readFile`, `$.writeFile` y `$.deleteFile` son métodos del motor, no una
biblioteca de sistema de archivos — ejecutan comandos de shell (`cat`, y `rm -f` para eliminar) en lugar
de usar `node:fs` directamente, por lo que actúan sobre el destino al que `$` apunte en ese
momento. Para cualquier tarea más allá de leer, escribir o eliminar (comprobar existencia,
crear directorios, obtener metadatos `stat`), no existe un envoltorio de Xec; use simplemente
`node:fs/promises` para rutas locales, o un comando de shell a través de `$` para un
destino remoto.

### Operaciones con directorios {#directory-operations}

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

## Transferencia de archivos por SSH {#ssh-file-transfer}

### Cargar archivos {#upload-files}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

// Upload a single file
await remote.uploadFile('/local/file.txt', '/remote/file.txt');

// Upload a directory (always recursive — there is no filter option)
await remote.uploadDirectory('/local/project', '/remote/project');
```

`uploadFile` y `uploadDirectory` reciben exactamente la ruta local y la remota
— no hay un tercer argumento de opciones, por lo que no existe una función de retorno de progreso
ni filtrado de rutas integrado en estas dos llamadas. Para excluir elementos como
`node_modules`, prepare primero una copia filtrada localmente (o use `rsync`
a través de `$`; consulte [Sincronización de archivos](#file-synchronization) más adelante).

### Descargar archivos {#download-files}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
await remote.downloadFile('/srv/app/data.csv', './data.csv');
```

No existe `downloadDirectory` — para descargar un directorio remoto completo, use
[`$.transfer`](#cross-environment-transfer):

```typescript
await $.transfer.copy('ssh://user@server.com/remote/logs', '/local/logs', {
  recursive: true,
});
```

SFTP se usa internamente para implementar estas llamadas, pero no se expone
públicamente ningún cliente SFTP (listado de directorios, `stat`, `mkdir`, `unlink`) — use un comando
de shell a través del contexto SSH para cualquier operación más allá de cargar o descargar:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
const files = await remote`ls -la /srv/app`;
const exists = (await remote`test -f /srv/app/config.json`.nothrow()).ok;
console.log(files.stdout, exists);
```

## Operaciones con archivos en Docker {#docker-file-operations}

La transferencia de archivos en Docker pasa por [`$.transfer`](#cross-environment-transfer),
igual que en SSH:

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

### Operaciones con volúmenes {#volume-operations}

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

No existe una llamada dedicada de respaldo o restauración de volúmenes — ejecutar un contenedor simple
hace lo mismo que haría un asistente específico:

```typescript
await $`docker run --rm -v data-volume:/data -v /local/volume-backup:/backup busybox \
  tar czf /backup/volume-backup.tar.gz -C /data .`;
```

## Operaciones con archivos en Kubernetes {#kubernetes-file-operations}

### Transferencia de archivos en pods {#pod-file-transfer}

La copia de archivos es un método en un identificador de pod específico, al que se accede mediante `.pod(name)`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// Copy to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs', '/local/pod-logs');

// Copy into a specific container in a multi-container pod
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Ambos métodos solo mueven archivos entre la máquina local y el pod — no
existe una ruta directa de pod a pod ni de pod a `$.transfer`; pase por un archivo local
intermedio si necesita hacerlo.

Crear ConfigMaps o PersistentVolumeClaims a partir de archivos locales no es una funcionalidad
de Xec — ejecute `kubectl` directamente para ello:

```typescript
await $`kubectl create configmap app-config -n production \
  --from-file=config.yaml=/local/config.yaml \
  --from-file=settings.json=/local/settings.json`;
```

## Transferencia entre entornos {#cross-environment-transfer}

`$.transfer` es un getter, no un método — acceda a él como propiedad y luego llame a
`.copy()`, `.move()` o `.sync()` (`sync` es una copia que elimina los archivos sobrantes en el
destino). El origen y el destino son rutas simples para archivos locales,
o usan una pequeña gramática de URL para un punto final remoto:
`ssh://[user@]host/path` o `docker://container:/path`. Se admite cualquier combinación de
local, SSH y Docker, incluidas transferencias de host a host y de
contenedor a contenedor. La gramática de URL no tiene tramo de Kubernetes; para transferir
hacia o desde el destino propio del motor — incluido un pod de Kubernetes — sin
volver a expresarlo como URL, use [`upload`/`download`](#target-bound-upload-and-download).

### Local a remoto {#local-to-remote}

```typescript
// Local to SSH
await $.transfer.copy('/local/files', 'ssh://user@server.com/remote/files');

// Local to Docker
await $.transfer.copy('/local/data', 'docker://app:/app/data');
```

### Remoto a remoto {#remote-to-remote}

```typescript
// SSH to SSH — routed through a local temp file when the hosts differ
await $.transfer.copy(
  'ssh://user@source.com/remote/data',
  'ssh://user@dest.com/backup/data'
);

// Docker to Docker — routed through a local temp file when the containers differ
await $.transfer.copy('docker://exporter:/export', 'docker://importer:/import');
```

### Carga y descarga vinculadas al destino {#target-bound-upload-and-download}

`copy()` lee el entorno únicamente desde la URL, por lo que en un motor con destino asignado dos
rutas planas parecen ambas locales y la transferencia permanece en la máquina del operador.
En cambio, `upload` y `download` leen el destino directamente desde el motor, de modo que el destino
que ya eligió es el lado remoto — sin URL en la que repetir el host, el contenedor o
el pod:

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

El origen de `upload` y el destino de `download` deben ser rutas locales — el otro
extremo proviene del destino del motor. Un `$` sin destino asignado carece de destino, por lo que ambos lanzan
un error en ese caso; use `copy()` con una URL para esa situación. Las transferencias de Kubernetes se ejecutan mediante
`kubectl cp`, llevando consigo el espacio de nombres, el contenedor y el contexto de clúster del destino.

`.move()` tiene la misma forma que `.copy()`, y además elimina el
origen una vez que la transferencia tiene éxito. Ambos devuelven un `TransferResult`:

```typescript
interface TransferResult {
  success: boolean;
  filesTransferred: number;
  bytesTransferred: number;
  errors?: Error[];
  duration: number;
}
```

Las opciones `recursive` y `overwrite` se aplican en todas partes. `onProgress`,
`compress`, `include`/`exclude` y `chunkSize`/`concurrent` están declaradas en
`TransferOptions`, pero actualmente no están conectadas en ninguna dirección de transferencia
— pasarlas no tiene ningún efecto, así que no confíe en ellas todavía.

## Operaciones avanzadas {#advanced-operations}

### Operaciones atómicas con archivos {#atomic-file-operations}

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

### Sincronización de archivos {#file-synchronization}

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

### Vigilancia de archivos {#file-watching}

```typescript
// Watch for file changes
for await (const line of $`inotifywait -m -r -e modify,create,delete /path/to/watch`) {
  const [path, events, file] = line.split(' ');
  console.log(`File ${file} ${events} in ${path}`);
}

// Watch and sync
await $`fswatch -r /local/src | while read f; do rsync -av /local/src/ /remote/dest/; done`;
```

### Compresión y archivos comprimidos {#compression-and-archives}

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

## Gestión de permisos {#permission-management}

### Permisos de archivos {#file-permissions}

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

### Gestión de ACL {#acl-management}

```typescript
// Set ACLs
await $`setfacl -m u:username:rwx file.txt`;
await $`setfacl -R -m g:groupname:rx directory/`;

// Get ACLs
const acls = await $`getfacl file.txt`.text();
console.log('ACLs:', acls);
```

## Manejo de errores {#error-handling}

### Errores en operaciones con archivos {#file-operation-errors}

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

### Estrategias de recuperación {#recovery-strategies}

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

## Mejores prácticas {#best-practices}

### Qué hacer ✅ {#dos-}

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

### Qué evitar ❌ {#donts-}

Use los métodos de transferencia para datos binarios, verifique los permisos y compare las sumas de verificación para los insumos de publicación. Las rutas interpoladas son argumentos individuales escapados, incluidas las cadenas que contienen `*`. Use una lista explícita de archivos al operar sobre varias rutas. Evite el entrecomillado manual de shell alrededor de los valores interpolados.

## Detalles de implementación {#implementation-details}

Las operaciones con archivos están implementadas en:
- `packages/core/src/utils/transfer.ts` - `$.transfer` (`copy`/`move`/`sync` entre local, SSH y Docker por URL; `upload`/`download` vinculados al destino para SSH, Docker y Kubernetes)
- `packages/core/src/adapters/ssh/index.ts` - `uploadFile`/`downloadFile`/`uploadDirectory` de SSH
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` - `K8sPod.copyTo`/`copyFrom` de Kubernetes
- `packages/core/src/core/execution-engine.ts` - `$.readFile`/`$.writeFile`/`$.deleteFile`

## Véase también {#see-also}

- [Adaptador SSH](/es/docs/core/execution-engine/adapters/ssh-adapter)
- [Adaptador Docker](/es/docs/core/execution-engine/adapters/docker-adapter)
- [Adaptador de Kubernetes](/es/docs/core/execution-engine/adapters/k8s-adapter)
- [Streaming](/es/docs/core/execution-engine/features/streaming)
