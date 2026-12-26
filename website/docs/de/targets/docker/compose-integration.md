---
sidebar_position: 5
title: "Docker-Compose-Integration"
description: "Arbeiten mit Docker Compose in Xec"
slug: "/de/docs/targets/docker/compose-integration"
locale: "de"
canonicalId: "targets/docker/compose-integration"
canonicalSha256: "0057409f76ec7dc7"
---

# Docker-Compose-Integration {#docker-compose-integration}

## Überblick {#overview}

Xec integriert sich über die Fluent-Docker-API mit Docker Compose: `$.docker().compose(file?)` gibt ein an eine optionale Compose-Datei gebundenes Compose-Handle zurück (wird keine Datei angegeben, gilt die eigene Erkennung der `docker compose`-CLI). Alle Operationen delegieren an `docker compose`, sodass alles, was die CLI unterstützt, zur Verfügung steht.

## Ein Compose-Handle abrufen {#getting-a-compose-handle}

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

`withEnv` wendet Umgebungsvariablen auf jeden Compose-Befehl an. Handles mit unterschiedlichen Werten können nebenläufig ausgeführt werden, und die Umgebung des aufrufenden Prozesses bleibt erhalten.

Der Builder akzeptiert eine einzelne Compose-Datei. Für `-f file1 -f file2`-Overlays wechseln Sie direkt auf den Adapter, der ein Array akzeptiert:

```typescript
const compose = $.docker().compose();

const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.composeUp({ file: ['docker-compose.yml', 'docker-compose.override.yml'] });
```

## Dienste starten und stoppen {#starting-and-stopping-services}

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

## Befehle in Diensten ausführen {#executing-commands-in-services}

```typescript
const compose = $.docker().compose();

// Execute in a running service container
const result = await compose.exec('web', 'npm test');
console.log(result.stdout);

await compose.exec('api', 'python manage.py migrate');
```

Für interaktive Sitzungen oder mehr Kontrolle (Benutzer, Arbeitsverzeichnis, Streaming) sprechen Sie den zugrunde liegenden Container direkt über den Docker-Adapter an:

```typescript
// Compose containers are named <project>-<service>-<index>
await $.docker({ container: 'myapp-web-1', user: 'node' })`npm run repl`.interactive();
```

## Logs und Status {#logs-and-status}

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

Um Logs live zu verfolgen, iterieren Sie über die Befehlsausgabe:

```typescript
for await (const line of $`docker compose logs -f --tail 100 web`) {
  console.log(`[web] ${line}`);
}
```

## Skalierung {#scaling}

Es gibt keine eigene Scale-Methode – verwenden Sie die CLI-Form:

```typescript
await $`docker compose up -d --scale worker=5 --no-recreate`;
```

## Konfiguration über Xec-Targets {#configuration-via-xec-targets}

Von Compose verwaltete Container sind reguläre Docker-Container und können daher nach dem Start als Xec-Targets adressiert werden:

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

## CI/CD-Beispiel {#cicd-example}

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

## Verwandte Dokumentation {#related-documentation}

- [Docker-Target-Überblick](./overview.md) - Grundlagen der Docker-Ausführung
- [Container-Lifecycle](./container-lifecycle.md) - Containerverwaltung
- [Volume-Verwaltung](./volume-management.md) - Volume-Operationen
- [Netzwerk](./networking.md) - Docker-Netzwerk
