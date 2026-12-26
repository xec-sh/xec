---
title: "Operações de arquivo"
description: "Transferência e manipulação de arquivos entre ambientes de execução"
slug: "/pt-br/docs/core/execution-engine/features/file-operations"
locale: "pt-br"
canonicalId: "core/execution-engine/features/file-operations"
canonicalSha256: "e9cf087811160697"
---

# Operações de arquivo {#file-operations}

O motor de execução do Xec fornece operações de arquivo em ambientes locais, SSH e Docker, além de cópia no escopo de pod para Kubernetes, tudo construído sobre a mesma base de comandos shell que o restante do motor.

## Visão geral {#overview}

As operações de arquivo (`packages/core/src/utils/transfer.ts`) fornecem:

- **Transferência de arquivos entre ambientes** entre local, SSH e Docker (qualquer combinação, incluindo remoto-para-remoto)
- **Transferência recursiva de diretórios**
- **Auxiliares de upload/download específicos para SSH**
- **Cópia no escopo de pod** para Kubernetes, por meio de um manipulador de pod específico
- **Leitura/gravação/exclusão simples** para acesso básico a arquivos locais, sem precisar invocar shell manualmente

## Operações de arquivo locais {#local-file-operations}

### Operações básicas de arquivo {#basic-file-operations}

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

`$.readFile`, `$.writeFile` e `$.deleteFile` são métodos do motor, não uma
biblioteca de sistema de arquivos — eles executam via shell (`cat` e `rm -f` para exclusão) em vez de
usar `node:fs` diretamente, portanto executam contra o alvo para o qual `$` está
apontando no momento. Para qualquer coisa além de ler/gravar/excluir (verificar existência,
criar diretórios, stat), não há wrapper do Xec; use
`node:fs/promises` diretamente para caminhos locais ou um comando shell via `$` para um
alvo remoto.

### Operações de diretório {#directory-operations}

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

## Transferência de arquivos SSH {#ssh-file-transfer}

### Enviar arquivos {#upload-files}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

// Upload a single file
await remote.uploadFile('/local/file.txt', '/remote/file.txt');

// Upload a directory (always recursive — there is no filter option)
await remote.uploadDirectory('/local/project', '/remote/project');
```

`uploadFile` e `uploadDirectory` recebem exatamente o caminho local e o caminho
remoto — não há um terceiro argumento de opções, portanto não há callback de
progresso integrado nem filtragem de caminhos nessas duas chamadas. Para filtrar algo
como `node_modules`, prepare uma cópia filtrada localmente primeiro (ou use `rsync`
via `$`, veja [Sincronização de arquivos](#file-synchronization) abaixo).

### Baixar arquivos {#download-files}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
await remote.downloadFile('/srv/app/data.csv', './data.csv');
```

Não existe `downloadDirectory` — para baixar um diretório remoto inteiro, use
[`$.transfer`](#cross-environment-transfer):

```typescript
await $.transfer.copy('ssh://user@server.com/remote/logs', '/local/logs', {
  recursive: true,
});
```

O SFTP em si é usado internamente para implementar essas chamadas, mas nenhum cliente SFTP
(listagem de diretório, stat, mkdir, unlink) é exposto publicamente — use um comando
shell por meio do contexto SSH para qualquer coisa além de upload/download:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'files.example.com', username: 'deploy' });
const files = await remote`ls -la /srv/app`;
const exists = (await remote`test -f /srv/app/config.json`.nothrow()).ok;
console.log(files.stdout, exists);
```

## Operações de arquivo Docker {#docker-file-operations}

A transferência de arquivos no Docker passa por [`$.transfer`](#cross-environment-transfer),
da mesma forma que no SSH:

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

### Operações de volume {#volume-operations}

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

Não há uma chamada dedicada para backup/restauração de volume — uma execução simples de contêiner
faz a mesma coisa que um auxiliar dedicado faria:

```typescript
await $`docker run --rm -v data-volume:/data -v /local/volume-backup:/backup busybox \
  tar czf /backup/volume-backup.tar.gz -C /data .`;
```

## Operações de arquivo Kubernetes {#kubernetes-file-operations}

### Transferência de arquivos de pod {#pod-file-transfer}

A cópia de arquivos é um método em um manipulador de pod específico, acessado por `.pod(name)`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// Copy to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs', '/local/pod-logs');

// Copy into a specific container in a multi-container pod
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Ambos os métodos apenas movem arquivos entre a máquina local e o pod — não há
caminho direto de pod para pod ou de pod para `$.transfer`; passe por um
intermediário local se precisar de um.

Criar ConfigMaps ou PersistentVolumeClaims a partir de arquivos locais não é um recurso
do Xec — execute `kubectl` diretamente para isso:

```typescript
await $`kubectl create configmap app-config -n production \
  --from-file=config.yaml=/local/config.yaml \
  --from-file=settings.json=/local/settings.json`;
```

## Transferência entre ambientes {#cross-environment-transfer}

`$.transfer` é um getter, não um método — acesse-o como uma propriedade e depois chame
`.copy()`, `.move()` ou `.sync()` (sync é uma cópia com remoção dos arquivos extras no
destino). Origem e destino são caminhos simples para arquivos locais,
ou usam uma pequena gramática de URL para um endpoint remoto:
`ssh://[user@]host/path` ou `docker://container:/path`. Todas as combinações de
local, SSH e Docker são suportadas, incluindo host-para-host e
contêiner-para-contêiner. A gramática de URL não possui variante para Kubernetes; para transferir
contra o próprio alvo do motor — incluindo um pod Kubernetes — sem
redeclarar em forma de URL, use [`upload`/`download`](#target-bound-upload-and-download).

### Local para remoto {#local-to-remote}

```typescript
// Local to SSH
await $.transfer.copy('/local/files', 'ssh://user@server.com/remote/files');

// Local to Docker
await $.transfer.copy('/local/data', 'docker://app:/app/data');
```

### Remoto para remoto {#remote-to-remote}

```typescript
// SSH to SSH — routed through a local temp file when the hosts differ
await $.transfer.copy(
  'ssh://user@source.com/remote/data',
  'ssh://user@dest.com/backup/data'
);

// Docker to Docker — routed through a local temp file when the containers differ
await $.transfer.copy('docker://exporter:/export', 'docker://importer:/import');
```

### Upload e download vinculados ao alvo {#target-bound-upload-and-download}

`copy()` lê o ambiente apenas a partir da URL, portanto em um motor direcionado dois
caminhos simples parecem ambos locais e a transferência permanece na máquina do operador.
`upload` e `download` leem o alvo diretamente do motor, de modo que o alvo
que você já escolheu é o lado remoto — sem precisar de URL para repetir o host, contêiner ou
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

A origem de `upload` e o destino de `download` devem ser caminhos locais — o outro
lado vem do alvo do motor. Um `$` simples não tem alvo, então ambos lançam erro
nesse caso; use `copy()` com uma URL para essa situação. Transferências Kubernetes executam por meio de
`kubectl cp`, carregando o namespace, o contêiner e o contexto de cluster do alvo.

`.move()` tem o mesmo formato que `.copy()` e, além disso, exclui a
origem assim que a transferência é bem-sucedida. Ambos resolvem para um `TransferResult`:

```typescript
interface TransferResult {
  success: boolean;
  filesTransferred: number;
  bytesTransferred: number;
  errors?: Error[];
  duration: number;
}
```

As opções `recursive` e `overwrite` aplicam-se a todos os casos. `onProgress`,
`compress`, `include`/`exclude` e `chunkSize`/`concurrent` estão declaradas em
`TransferOptions`, mas atualmente não estão conectadas para nenhuma direção de transferência
— passá-las não tem efeito, portanto não dependa delas ainda.

## Operações avançadas {#advanced-operations}

### Operações atômicas de arquivo {#atomic-file-operations}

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

### Sincronização de arquivos {#file-synchronization}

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

### Monitoramento de arquivos {#file-watching}

```typescript
// Watch for file changes
for await (const line of $`inotifywait -m -r -e modify,create,delete /path/to/watch`) {
  const [path, events, file] = line.split(' ');
  console.log(`File ${file} ${events} in ${path}`);
}

// Watch and sync
await $`fswatch -r /local/src | while read f; do rsync -av /local/src/ /remote/dest/; done`;
```

### Compactação e arquivos {#compression-and-archives}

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

## Gerenciamento de permissões {#permission-management}

### Permissões de arquivo {#file-permissions}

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

### Gerenciamento de ACL {#acl-management}

```typescript
// Set ACLs
await $`setfacl -m u:username:rwx file.txt`;
await $`setfacl -R -m g:groupname:rx directory/`;

// Get ACLs
const acls = await $`getfacl file.txt`.text();
console.log('ACLs:', acls);
```

## Tratamento de erros {#error-handling}

### Erros de operação de arquivo {#file-operation-errors}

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

### Estratégias de recuperação {#recovery-strategies}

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

## Melhores práticas {#best-practices}

### O que fazer ✅ {#dos-}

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

### O que evitar ❌ {#donts-}

Use métodos de transferência para dados binários, verifique permissões e compare checksums para entradas de release. Caminhos interpolados são argumentos únicos escapados, incluindo strings que contêm `*`. Use uma lista explícita de arquivos ao operar em vários caminhos. Evite citações manuais de shell ao redor de valores interpolados.

## Detalhes de implementação {#implementation-details}

As operações de arquivo são implementadas em:
- `packages/core/src/utils/transfer.ts` - `$.transfer` (copy/move/sync entre local, SSH e Docker por URL; upload/download vinculados ao alvo para SSH, Docker e Kubernetes)
- `packages/core/src/adapters/ssh/index.ts` - `uploadFile`/`downloadFile`/`uploadDirectory` do SSH
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` - `K8sPod.copyTo`/`copyFrom` do Kubernetes
- `packages/core/src/core/execution-engine.ts` - `$.readFile`/`$.writeFile`/`$.deleteFile`

## Veja também {#see-also}

- [Adaptador SSH](/pt-br/docs/core/execution-engine/adapters/ssh-adapter)
- [Adaptador Docker](/pt-br/docs/core/execution-engine/adapters/docker-adapter)
- [Adaptador Kubernetes](/pt-br/docs/core/execution-engine/adapters/k8s-adapter)
- [Streaming](/pt-br/docs/core/execution-engine/features/streaming)
