---
sidebar_position: 1
title: "Übersicht über Docker-Ziele"
description: "Befehlsausführung in Containern, Lebenszyklusverwaltung und Docker-Operationen"
slug: "/de/docs/targets/docker/overview"
locale: "de"
canonicalId: "targets/docker/overview"
canonicalSha256: "b63a03b9dc78fd2a"
---

# Übersicht über Docker-Ziele {#docker-target-overview}

Docker-Ziele führen Befehle innerhalb von Containern aus. Xec ruft dazu Ihre lokale `docker`-CLI auf (`packages/core/src/adapters/docker/`) – es gibt keinen mitgelieferten Docker-Engine-API-Client – und legt darüber eine Fluent-API (`$.docker()`) für Container-Lebenszyklus, Compose, Netzwerke, Volumes und Images.

```typescript
import { $ } from '@xec-sh/core';

await $.docker('my-app')`ls -la`;
```

## Zielkonfiguration {#target-configuration}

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

## Containerausführung {#container-execution}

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

Ziele in Objektform leiten ihre deklarierten Erstellungsoptionen an `docker run` weiter, einschließlich Umgebung, Ports, Netzwerk, Plattform, Image-Pull, Entrypoint und Labels. `workingDir` und `workdir` wählen das Container-Verzeichnis aus. Nur für die Erstellung gedachte Optionen, die an einen bestehenden Container übergeben werden, werden mit einer Erklärung abgelehnt.

## Die Fluent-API {#the-fluent-api}

Der Aufruf von `$.docker()` ohne Argumente gibt die Fluent-Docker-API zurück – die vollständige Builder-Oberfläche, nicht nur Exec-Abkürzungen:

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

Die vollständige Builder-Oberfläche (`.ports()`, `.healthcheck()`, `.memory()`, Lebenszyklus-Hooks sowie was bei einem persistenten im Gegensatz zu einem ephemeren Container aktiv ist – beide teilen sich nicht dieselben wirksamen Optionen) finden Sie unter [Container-Lebenszyklus](./container-lifecycle.md).

## Docker Compose {#docker-compose}

```typescript
const compose = $.docker().compose('docker-compose.yml');
await compose.up(true, true);       // detached, build first
await compose.exec('web', 'npm test');
await compose.down(true);           // also remove volumes
```

Vollständige Referenz: [Compose-Integration](./compose-integration.md).

## Volumes und Netzwerke {#volumes-and-networks}

```typescript
await $.docker().volume('app-data').create({ driver: 'local' });
await $.docker().network('app-network').create({ driver: 'bridge' });
await $.docker().network('app-network').connect('my-app', { alias: ['app', 'web'] });
```

Die Dateiübertragung in Container hinein und aus ihnen heraus läuft über `docker cp`, nicht über eine Volume-API:

```typescript
await $`docker cp ./data my-app:/app/data`;
await $`docker cp my-app:/app/logs ./logs`;
```

Details: [Volume-Verwaltung](./volume-management.md), [Netzwerke](./networking.md).

## Image-Verwaltung {#image-management}

```typescript
const docker = $.docker();

await docker.pull('node:22-alpine');
await docker.build('.', 'my-app:latest').execute();
console.log(await docker.images());
console.log(await docker.ps(true));   // true = include stopped
await docker.rm('old-container', true);
await docker.rmi('my-app:old');
```

## Adapter-Konfiguration {#adapter-configuration}

Standardwerte für den Docker-Adapter werden einmalig global über `configure()` gesetzt – nicht indem Sie `new DockerAdapter()` selbst instanziieren (diese Instanz wäre nicht mit `$` verdrahtet):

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

`defaultExecOptions.Env` dient als Fallback: Ein verkettetes `.env(...)` (oder ein direktes `env`-Feld am Befehl) überschreibt es für denselben Schlüssel immer. `autoCreate` erstellt und startet beim ersten Ansprechen eines noch nicht existierenden Containernamens transparent einen Wegwerf-Container und entfernt ihn bei `dispose()`, sofern `autoRemove` gesetzt ist.

Der Adapter ruft immer ein lokales `docker`-Binary auf – er liest weder `socketPath`, `host`, `port` noch `version` aus dieser Konfiguration, sodass diese Felder keine Wirkung haben. Um einen entfernten Daemon zu erreichen, konfigurieren Sie ihn genauso wie für jeden anderen `docker`-Aufruf (`DOCKER_HOST`, `docker context use`), nicht über xec.

### Ereignisse {#events}

```typescript
const adapter = $.getAdapter('docker');
adapter?.on('docker:run', (e) => console.log('run:', e.image, e.container));
adapter?.on('docker:exec', (e) => console.log('exec:', e.container, e.command));
adapter?.on('temp:cleanup', (e) => console.log('cleaned up:', e.path));
```

### Verfügbarkeit {#availability}

```typescript
const available = await $.getAdapter('docker')?.isAvailable();
if (!available) {
  console.error('Docker is not available');
}
```

## Fehlerbehandlung {#error-handling}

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

## Bewährte Praktiken {#best-practices}

1. **Verwenden Sie spezifische Image-Tags** statt `latest`
2. **Führen Sie Container als Nicht-Root-Benutzer aus**
3. **Setzen Sie Ressourcenlimits**, um Ressourcenerschöpfung zu vermeiden (`memory()`/`cpus()` am ephemeren Builder)
4. **Verwenden Sie Health-Checks** für Produktionscontainer (`healthcheck()` am Builder)
5. **Halten Sie Container am Laufen** und verwenden Sie Exec für wiederholte Befehle – das Ausführen in einem bestehenden Container überspringt den Containerstart vollständig, während ein ephemerer Container ihn bei jedem Aufruf bezahlt

## Weiterführende Dokumentation {#related-documentation}

- [Container-Lebenszyklus](./container-lifecycle.md) – Detaillierte Lebenszyklusverwaltung
- [Compose-Integration](./compose-integration.md) – Nutzung von Docker Compose
- [Volume-Verwaltung](./volume-management.md) – Volume-Operationen
- [Netzwerke](./networking.md) – Docker-Netzwerke
- [Docker-Adapter-API](../../core/execution-engine/adapters/docker-adapter.md) – API-Referenz
