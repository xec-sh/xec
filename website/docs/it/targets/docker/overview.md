---
sidebar_position: 1
title: "Panoramica del target Docker"
description: "Esecuzione di comandi in container, gestione del ciclo di vita e operazioni Docker"
slug: "/it/docs/targets/docker/overview"
locale: "it"
canonicalId: "targets/docker/overview"
canonicalSha256: "b63a03b9dc78fd2a"
---

# Panoramica del target Docker {#docker-target-overview}

I target Docker eseguono comandi all'interno dei container. Xec invoca direttamente la CLI locale `docker` (`packages/core/src/adapters/docker/`) — non esiste un client integrato per le API Docker Engine — e aggiunge un'API fluente (`$.docker()`) per ciclo di vita dei container, Compose, reti, volumi e immagini.

```typescript
import { $ } from '@xec-sh/core';

await $.docker('my-app')`ls -la`;
```

## Configurazione del target {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  containers:
    app:
      container: my-app  # Container name or ID

    database:
      container: postgres-db
      user: postgres      # Execute as specific user

    web-app:
      container: web-app
      user: www-data
      workdir: /app
      env:
        NODE_ENV: production
        PORT: "3000"
      tty: true

      # Ephemeral: run in a fresh container from an image instead of
      # execing into an existing one
      # image: node:22-alpine
      # runMode: run
      # volumes:
      #   - ./app:/app
      # autoRemove: true
```

## Esecuzione nel container {#container-execution}

```typescript
// Execute in an existing container — string shorthand
await $.docker('my-app')`ls -la`;

// Same, with options
await $.docker({ container: 'my-app', user: 'node', workdir: '/app' })`npm install`;

// Ephemeral container from an image, removed automatically after the command
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./app:/app'],
  workdir: '/app'
})`npm test`;

// Per-command environment overrides values declared on the target.
await $.docker('my-app').env({ NODE_ENV: 'production', DEBUG: 'app:*' })`npm start`;

// Interactive execution (on the process, not the engine)
await $.docker('my-app')`/bin/bash`.interactive();

// Stream output line by line
for await (const line of $.docker('my-app')`cat /data/large-file.csv`) {
  console.log(line);
}

// Pipe between containers
await $.docker('source')`cat data.sql`
  .pipe($.docker('postgres')`psql -U postgres`);
```

I target in forma di oggetto inoltrano le opzioni di creazione dichiarate a `docker run`, inclusi ambiente, porte, rete, piattaforma, pull dell'immagine, entrypoint ed etichette. `workingDir` e `workdir` selezionano la directory nel container. Le opzioni valide solo in creazione passate a un container esistente vengono rifiutate con una spiegazione.

## L'API fluente {#the-fluent-api}

Chiamare `$.docker()` senza argomenti restituisce l'API fluente Docker — l'intera superficie builder, non solo scorciatoie per `exec`:

```typescript
const docker = $.docker();

// Ephemeral container builder — every setter here actually reaches `docker run`
await docker
  .ephemeral('node:22-alpine')
  .env({ NODE_ENV: 'test' })
  .volume('./app', '/app')
  .workdir('/app')
  .autoRemove()
  .run`npm test`;

// Persistent container management
const app = docker.container('my-app');
await app.start();
await app.exec`npm run migrate`;
const logs = await app.logs({ tail: 100 });
await app.restart();
await app.stop();

if (await app.isRunning()) {
  console.log('Container state:', await app.info());
}
```

Consulta [Ciclo di vita dei container](./container-lifecycle.md) per la superficie completa del builder (`.ports()`, `.healthcheck()`, `.memory()`, hook del ciclo di vita e quali opzioni sono attive su un container persistente rispetto a uno effimero — non condividono le stesse opzioni effettive).

## Docker Compose {#docker-compose}

```typescript
const compose = $.docker().compose('docker-compose.yml');
await compose.up(true, true);       // detached, build first
await compose.exec('web', 'npm test');
await compose.down(true);           // also remove volumes
```

Riferimento completo: [Integrazione Compose](./compose-integration.md).

## Volumi e reti {#volumes-and-networks}

```typescript
await $.docker().volume('app-data').create({ driver: 'local' });
await $.docker().network('app-network').create({ driver: 'bridge' });
await $.docker().network('app-network').connect('my-app', { alias: ['app', 'web'] });
```

Il trasferimento di file in entrata e in uscita dai container passa attraverso `docker cp`, non tramite un'API per i volumi:

```typescript
await $`docker cp ./data my-app:/app/data`;
await $`docker cp my-app:/app/logs ./logs`;
```

Dettagli: [Gestione dei volumi](./volume-management.md), [Networking](./networking.md).

## Gestione delle immagini {#image-management}

```typescript
const docker = $.docker();

await docker.pull('node:22-alpine');
await docker.build('.', 'my-app:latest').execute();
console.log(await docker.images());
console.log(await docker.ps(true));   // true = include stopped
await docker.rm('old-container', true);
await docker.rmi('my-app:old');
```

## Configurazione dell'adapter {#adapter-configuration}

I valori predefiniti dell'adapter Docker vengono impostati una sola volta, globalmente, tramite `configure()` — non costruendo direttamente `new DockerAdapter()` (quell'istanza non sarebbe collegata a `$`):

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    docker: {
      managementTimeout: 30_000,     // inspect/ps/start/stop/cp — default 60s
      transferTimeout: 20 * 60_000,  // pull/push/build/compose up — default 10min
      defaultExecOptions: {
        User: '1000:1000',
        WorkingDir: '/workspace',
        Env: ['NODE_ENV=production'],
      },
      autoCreate: {
        enabled: true,
        image: 'alpine:latest',
        autoRemove: true,
      },
    },
  },
});
```

`defaultExecOptions.Env` è un valore di fallback: un `.env(...)` concatenato (o un campo `env` diretto sul comando) lo sovrascrive sempre per la stessa chiave. `autoCreate` crea e avvia in modo trasparente un container temporaneo la prima volta che selezioni il nome di un container non ancora esistente, e lo rimuove su `dispose()` se `autoRemove` è impostato.

L'adapter invoca sempre un binario `docker` locale — non legge `socketPath`, `host`, `port` o `version` da questa configurazione, quindi tali campi non hanno alcun effetto. Per raggiungere un daemon remoto, configuralo nello stesso modo in cui faresti per qualsiasi altra invocazione di `docker` (`DOCKER_HOST`, `docker context use`), non tramite xec.

### Eventi {#events}

```typescript
const adapter = $.getAdapter('docker');
adapter?.on('docker:run', (e) => console.log('run:', e.image, e.container));
adapter?.on('docker:exec', (e) => console.log('exec:', e.container, e.command));
adapter?.on('temp:cleanup', (e) => console.log('cleaned up:', e.path));
```

### Disponibilità {#availability}

```typescript
const available = await $.getAdapter('docker')?.isAvailable();
if (!available) {
  console.error('Docker is not available');
}
```

## Gestione degli errori {#error-handling}

```typescript
import { DockerError } from '@xec-sh/core';

try {
  await $.docker('my-app')`command`;
} catch (error) {
  if (error instanceof DockerError) {
    console.error(error.container, error.operation, error.message);
  }
}

// Or without exceptions
const result = await $.docker('my-app')`command`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

## Best practice {#best-practices}

1. **Usa tag di immagine specifici** invece di `latest`
2. **Esegui i container con utenti non-root**
3. **Imposta limiti di risorse** per prevenire l'esaurimento delle risorse (`memory()`/`cpus()` sul builder effimero)
4. **Usa gli health check** per i container di produzione (`healthcheck()` sul builder)
5. **Mantieni i container in esecuzione** e usa `exec` per comandi ripetuti — l'esecuzione in un container esistente salta del tutto l'avvio del container, mentre un container effimero paga quel costo a ogni chiamata

## Documentazione correlata {#related-documentation}

- [Ciclo di vita dei container](./container-lifecycle.md) - Gestione dettagliata del ciclo di vita
- [Integrazione Compose](./compose-integration.md) - Utilizzo di Docker Compose
- [Gestione dei volumi](./volume-management.md) - Operazioni sui volumi
- [Networking](./networking.md) - Reti Docker
- [API Docker Adapter](../../core/execution-engine/adapters/docker-adapter.md) - Riferimento API
