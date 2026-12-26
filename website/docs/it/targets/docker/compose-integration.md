---
sidebar_position: 5
title: "Integrazione con Docker Compose"
description: "Lavorare con Docker Compose in Xec"
slug: "/it/docs/targets/docker/compose-integration"
locale: "it"
canonicalId: "targets/docker/compose-integration"
canonicalSha256: "0057409f76ec7dc7"
---

# Integrazione con Docker Compose {#docker-compose-integration}

## Panoramica {#overview}

Xec si integra con Docker Compose tramite l'API fluente di Docker:
`$.docker().compose(file?)` restituisce un handle Compose associato a un file
Compose opzionale (quando non viene passato alcun file, si applica la normale
ricerca automatica della CLI `docker compose`). Tutte le operazioni invocano
`docker compose`, quindi tutto ciò che la CLI supporta è disponibile.

## Ottenere un handle Compose {#getting-a-compose-handle}

```typescript
import { $ } from '@xec-sh/core';

// Default compose file discovery (docker-compose.yml, compose.yaml, ...)
const compose = $.docker().compose();

// Explicit file
const prod = $.docker().compose('docker-compose.prod.yml');

// Builder options
const staged = $.docker()
  .compose('docker-compose.yml')
  .withProject('myapp-staging')       // -p project name
  .withProfiles('frontend', 'debug')  // --profile ...
  .withEnv({ TAG: 'v1.2.3' });        // environment for the compose process
```

`withEnv` applica variabili d'ambiente a ogni comando Compose. Handle con valori
diversi possono essere eseguiti in parallelo e l'ambiente del processo invocante
viene preservato.

Il builder accetta un singolo file Compose. Per overlay del tipo
`-f file1 -f file2`, scendi direttamente al livello dell'adattatore, che accetta
un array:

```typescript
const compose = $.docker().compose();

const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.composeUp({ file: ['docker-compose.yml', 'docker-compose.override.yml'] });
```

## Avvio e arresto dei servizi {#starting-and-stopping-services}

```typescript
const compose = $.docker().compose();

// Start all services, detached (default). Second argument builds first.
await compose.up();            // docker compose up -d
await compose.up(true, true);  // docker compose up -d --build

// Start / stop / restart specific services
await compose.start('web', 'api');
await compose.stop('web');
await compose.restart('web', 'worker');

// Build services
await compose.build();          // all
await compose.build('web');     // specific

// Tear down. First argument removes volumes, second removes images.
await compose.down();           // docker compose down
await compose.down(true);       // docker compose down -v
```

## Esecuzione di comandi nei servizi {#executing-commands-in-services}

```typescript
const compose = $.docker().compose();

// Execute in a running service container
const result = await compose.exec('web', 'npm test');
console.log(result.stdout);

await compose.exec('api', 'python manage.py migrate');
```

Per sessioni interattive o maggiore controllo (utente, directory di lavoro,
streaming), indirizza direttamente il container sottostante con l'adattatore
Docker:

```typescript
// Compose containers are named <project>-<service>-<index>
await $.docker({ container: 'myapp-web-1', user: 'node' })`npm run repl`.interactive();
```

## Log e stato {#logs-and-status}

```typescript
const compose = $.docker().compose();

// All service logs
const logs = await compose.logs();

// One service, last 100 lines
const webLogs = await compose.logs('web', false, 100);

// List service containers
const status = await compose.ps();   // docker compose ps output
console.log(status);
```

Per seguire i log in tempo reale, itera sull'output del comando:

```typescript
for await (const line of $`docker compose logs -f --tail 100 web`) {
  console.log(`[web] ${line}`);
}
```

## Scalabilità {#scaling}

Non esiste un metodo dedicato per lo scaling: usa la forma CLI:

```typescript
await $`docker compose up -d --scale worker=5 --no-recreate`;
```

## Configurazione tramite target Xec {#configuration-via-xec-targets}

I container gestiti da Compose sono normali container Docker, quindi possono
essere indirizzati come target Xec una volta in esecuzione:

```yaml
# .xec/config.yaml
targets:
  containers:
    web:
      container: myapp-web-1
    db:
      container: myapp-db-1
```

```bash
xec in containers.web "npm test"
xec logs containers.web --follow
```

## Esempio CI/CD {#cicd-example}

```typescript
import { $ } from '@xec-sh/core';

async function integrationTests() {
  const compose = $.docker().compose('docker-compose.test.yml');

  try {
    await compose.up(true, true);          // build and start
    await compose.exec('web', 'npm run wait-for-db');
    const tests = await compose.exec('web', 'npm test');
    console.log(tests.stdout);
  } finally {
    await compose.down(true);              // clean up incl. volumes
  }
}
```

## Documentazione correlata {#related-documentation}

- [Panoramica target Docker](./overview.md) - Basi dell'esecuzione Docker
- [Ciclo di vita dei container](./container-lifecycle.md) - Gestione dei container
- [Gestione dei volumi](./volume-management.md) - Operazioni sui volumi
- [Networking](./networking.md) - Reti in Docker
