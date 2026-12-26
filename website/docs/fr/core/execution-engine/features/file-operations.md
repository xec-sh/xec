---
title: "Opérations sur les fichiers"
description: "Transfert et manipulation de fichiers dans tous les environnements d'exécution"
slug: "/fr/docs/core/execution-engine/features/file-operations"
locale: "fr"
canonicalId: "core/execution-engine/features/file-operations"
canonicalSha256: "e9cf087811160697"
---

# Opérations sur les fichiers {#file-operations}

Le moteur d'exécution Xec fournit des opérations sur les fichiers pour les environnements locaux, SSH et Docker, ainsi qu'une copie de fichiers limitée aux pods pour Kubernetes, le tout reposant sur la même base de commandes shell que le reste du moteur.

## Aperçu {#overview}

Les opérations sur les fichiers (`packages/core/src/utils/transfer.ts`) offrent :

- **Le transfert de fichiers inter-environnements** entre local, SSH et Docker (toute combinaison, y compris de distant à distant)
- **Le transfert récursif de répertoires**
- **Des assistants de téléversement/téléchargement spécifiques à SSH**
- **La copie limitée au pod** pour Kubernetes, via un descripteur de pod spécifique
- **La lecture/écriture/suppression simple** pour un accès local basique aux fichiers, sans exécuter manuellement de commande shell

## Opérations sur les fichiers locaux {#local-file-operations}

### Opérations de base sur les fichiers {#basic-file-operations}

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

`$.readFile`, `$.writeFile` et `$.deleteFile` sont des méthodes du moteur, et non une
bibliothèque de système de fichiers — elles exécutent des commandes shell (`cat`, et `rm -f` pour la suppression) plutôt
que d'utiliser directement `node:fs`, elles s'exécutent donc sur la cible actuelle de `$`.
Pour toute opération au-delà de lire/écrire/supprimer (vérifier l'existence,
créer des répertoires, obtenir les métadonnées), il n'existe pas d'enveloppe Xec ; utilisez simplement
`node:fs/promises` pour les chemins locaux, ou une commande shell via `$` pour une
cible distante.

### Opérations sur les répertoires {#directory-operations}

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

## Transfert de fichiers SSH {#ssh-file-transfer}

### Téléverser des fichiers {#upload-files}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

// Upload a single file
await remote.uploadFile('/local/file.txt', '/remote/file.txt');

// Upload a directory (always recursive — there is no filter option)
await remote.uploadDirectory('/local/project', '/remote/project');
```

`uploadFile` et `uploadDirectory` acceptent chacun exactement le chemin local et le chemin distant
— il n'y a pas de troisième argument d'options, donc pas de rappel de progression intégré
ni de filtrage de chemin sur ces deux appels. Pour exclure un élément tel que
`node_modules`, préparez d'abord une copie filtrée localement (ou utilisez `rsync`
via `$`, voir [Synchronisation de fichiers](#file-synchronization) ci-dessous).

### Télécharger des fichiers {#download-files}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
await remote.downloadFile('/srv/app/data.csv', './data.csv');
```

Il n'existe pas de méthode `downloadDirectory` — pour récupérer tout un répertoire distant, utilisez
[`$.transfer`](#cross-environment-transfer) :

```typescript
await $.transfer.copy('ssh://user@server.com/remote/logs', '/local/logs', {
  recursive: true,
});
```

SFTP est utilisé en interne pour implémenter ces appels, mais aucun client SFTP
(listage de répertoire, stat, mkdir, unlink) n'est exposé publiquement — utilisez une commande shell
via le contexte SSH pour tout ce qui dépasse le téléversement ou le téléchargement :

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
const files = await remote`ls -la /srv/app`;
const exists = (await remote`test -f /srv/app/config.json`.nothrow()).ok;
console.log(files.stdout, exists);
```

## Opérations sur les fichiers Docker {#docker-file-operations}

Le transfert de fichiers Docker passe par [`$.transfer`](#cross-environment-transfer),
tout comme SSH :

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

### Opérations sur les volumes {#volume-operations}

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

Il n'existe pas d'appel dédié pour sauvegarder ou restaurer un volume — l'exécution d'un simple conteneur
fait exactement la même chose qu'un assistant dédié :

```typescript
await $`docker run --rm -v data-volume:/data -v /local/volume-backup:/backup busybox \
  tar czf /backup/volume-backup.tar.gz -C /data .`;
```

## Opérations sur les fichiers Kubernetes {#kubernetes-file-operations}

### Transfert de fichiers de pod {#pod-file-transfer}

La copie de fichiers est une méthode d'un descripteur de pod spécifique, accessible via `.pod(name)` :

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// Copy to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs', '/local/pod-logs');

// Copy into a specific container in a multi-container pod
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Les deux méthodes déplacent uniquement les fichiers entre la machine locale et le pod — il
n'y a pas de transfert direct de pod à pod ni via `$.transfer` ; passez par un intermédiaire local
si vous en avez besoin.

La création de ConfigMaps ou de PersistentVolumeClaims à partir de fichiers locaux n'est pas une fonctionnalité
de Xec — exécutez `kubectl` directement pour cela :

```typescript
await $`kubectl create configmap app-config -n production \
  --from-file=config.yaml=/local/config.yaml \
  --from-file=settings.json=/local/settings.json`;
```

## Transfert inter-environnements {#cross-environment-transfer}

`$.transfer` est un accesseur (getter), pas une méthode — accédez-y comme une propriété, puis appelez
`.copy()`, `.move()` ou `.sync()` (sync correspond à une copie avec suppression des fichiers superflus à la
destination). La source et la destination sont des chemins simples pour les fichiers locaux,
ou utilisent une petite syntaxe d'URL pour un point de terminaison distant :
`ssh://[user@]host/path` ou `docker://container:/path`. Toutes les combinaisons entre
local, SSH et Docker sont prises en charge, y compris d'hôte à hôte et de
conteneur à conteneur. La grammaire d'URL ne comporte pas de volet Kubernetes ; pour transférer
vers ou depuis la cible même du moteur — y compris un pod Kubernetes — sans
la reformuler sous forme d'URL, utilisez [`upload`/`download`](#target-bound-upload-and-download).

### Local vers distant {#local-to-remote}

```typescript
// Local to SSH
await $.transfer.copy('/local/files', 'ssh://user@server.com/remote/files');

// Local to Docker
await $.transfer.copy('/local/data', 'docker://app:/app/data');
```

### Distant vers distant {#remote-to-remote}

```typescript
// SSH to SSH — routed through a local temp file when the hosts differ
await $.transfer.copy(
  'ssh://user@source.com/remote/data',
  'ssh://user@dest.com/backup/data'
);

// Docker to Docker — routed through a local temp file when the containers differ
await $.transfer.copy('docker://exporter:/export', 'docker://importer:/import');
```

### Téléversement et téléchargement liés à une cible {#target-bound-upload-and-download}

`copy()` lit l'environnement uniquement depuis l'URL, donc sur un moteur ciblé, deux
chemins simples paraissent tous deux locaux et le transfert reste sur la machine de l'opérateur.
`upload` et `download` lisent plutôt la cible depuis le moteur, si bien que la cible
que vous avez déjà choisie devient le côté distant — sans avoir à répéter l'hôte, le conteneur ou
le pod dans une URL :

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

La source de `upload` et la destination de `download` doivent être des chemins locaux — l'autre
côté provient de la cible du moteur. Un `$` nu n'a pas de cible, les deux lèvent donc une erreur
dans ce cas ; utilisez `copy()` avec une URL pour ce scénario. Les transferts Kubernetes passent par
`kubectl cp`, en conservant l'espace de noms, le conteneur et le contexte de cluster de la cible.

`.move()` a la même forme que `.copy()`, et supprime en plus la
source une fois le transfert réussi. Les deux retournent une promesse résolue en `TransferResult` :

```typescript
interface TransferResult {
  success: boolean;
  filesTransferred: number;
  bytesTransferred: number;
  errors?: Error[];
  duration: number;
}
```

Les options `recursive` et `overwrite` s'appliquent partout. `onProgress`,
`compress`, `include`/`exclude` et `chunkSize`/`concurrent` sont déclarées dans
`TransferOptions` mais ne sont actuellement branchées sur aucune direction de transfert
— les passer n'a aucun effet, ne comptez donc pas encore dessus.

## Opérations avancées {#advanced-operations}

### Opérations atomiques sur les fichiers {#atomic-file-operations}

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

### Synchronisation de fichiers {#file-synchronization}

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

### Surveillance de fichiers {#file-watching}

```typescript
// Watch for file changes
for await (const line of $`inotifywait -m -r -e modify,create,delete /path/to/watch`) {
  const [path, events, file] = line.split(' ');
  console.log(`File ${file} ${events} in ${path}`);
}

// Watch and sync
await $`fswatch -r /local/src | while read f; do rsync -av /local/src/ /remote/dest/; done`;
```

### Compression et archives {#compression-and-archives}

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

## Gestion des permissions {#permission-management}

### Permissions de fichiers {#file-permissions}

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

### Gestion des ACL {#acl-management}

```typescript
// Set ACLs
await $`setfacl -m u:username:rwx file.txt`;
await $`setfacl -R -m g:groupname:rx directory/`;

// Get ACLs
const acls = await $`getfacl file.txt`.text();
console.log('ACLs:', acls);
```

## Gestion des erreurs {#error-handling}

### Erreurs d'opérations sur les fichiers {#file-operation-errors}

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

### Stratégies de récupération {#recovery-strategies}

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

## Bonnes pratiques {#best-practices}

### À faire ✅ {#dos-}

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

### À éviter ❌ {#donts-}

Utilisez les méthodes de transfert pour les données binaires, vérifiez les permissions et comparez les sommes de contrôle pour les entrées de publication. Les chemins interpolés sont des arguments uniques échappés, y compris les chaînes contenant `*`. Utilisez une liste explicite de fichiers lorsque vous opérez sur plusieurs chemins. Évitez d'ajouter manuellement des guillemets shell autour des valeurs interpolées.

## Détails d'implémentation {#implementation-details}

Les opérations sur les fichiers sont implémentées dans :
- `packages/core/src/utils/transfer.ts` - `$.transfer` (copy/move/sync entre local, SSH et Docker par URL ; upload/download liés à la cible pour SSH, Docker et Kubernetes)
- `packages/core/src/adapters/ssh/index.ts` - `uploadFile`/`downloadFile`/`uploadDirectory` pour SSH
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` - `K8sPod.copyTo`/`copyFrom` pour Kubernetes
- `packages/core/src/core/execution-engine.ts` - `$.readFile`/`$.writeFile`/`$.deleteFile`

## Voir aussi {#see-also}

- [Adaptateur SSH](/fr/docs/core/execution-engine/adapters/ssh-adapter)
- [Adaptateur Docker](/fr/docs/core/execution-engine/adapters/docker-adapter)
- [Adaptateur Kubernetes](/fr/docs/core/execution-engine/adapters/k8s-adapter)
- [Streaming](/fr/docs/core/execution-engine/features/streaming)
