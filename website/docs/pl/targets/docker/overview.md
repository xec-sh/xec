---
sidebar_position: 1
title: "Przegląd celu Docker"
description: "Wykonywanie poleceń w kontenerach, zarządzanie cyklem życia i operacje Docker"
slug: "/pl/docs/targets/docker/overview"
locale: "pl"
canonicalId: "targets/docker/overview"
canonicalSha256: "b63a03b9dc78fd2a"
---

# Przegląd celu Docker {#docker-target-overview}

Cele Docker uruchamiają polecenia wewnątrz kontenerów. Xec wywołuje lokalny program
CLI `docker` (`packages/core/src/adapters/docker/`) — nie zawiera wbudowanego klienta
Docker Engine API — i nakłada na niego płynne API (`$.docker()`) do zarządzania
cyklem życia kontenerów, Compose, sieciami, wolumenami i obrazami.

```typescript
import { $ } from '@xec-sh/core';

await $.docker('my-app')`ls -la`;
```

## Konfiguracja celu {#target-configuration}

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

## Wykonywanie w kontenerze {#container-execution}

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

Cele w postaci obiektowej przekazują zadeklarowane opcje tworzenia do `docker run`,
w tym środowisko, porty, sieć, platformę, pobieranie obrazu, entrypoint oraz etykiety.
Opcje `workingDir` i `workdir` wybierają katalog w kontenerze. Opcje dotyczące
wyłącznie tworzenia przekazane do istniejącego kontenera są odrzucane z wyjaśnieniem.

## Płynne API {#the-fluent-api}

Wywołanie `$.docker()` bez argumentów zwraca płynne API Docker — pełną powierzchnię
buildera, a nie tylko skróty do `exec`:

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

Zobacz [Cykl życia kontenera](./container-lifecycle.md), aby poznać pełny interfejs
buildera (`.ports()`, `.healthcheck()`, `.memory()`, hooki cyklu życia oraz to, jakie
opcje są aktywne dla kontenera trwałego w porównaniu do efemerycznego — nie współdzielą
one tych samych efektywnych opcji).

## Docker Compose {#docker-compose}

```typescript
const compose = $.docker().compose('docker-compose.yml');
await compose.up(true, true);       // detached, build first
await compose.exec('web', 'npm test');
await compose.down(true);           // also remove volumes
```

Pełna dokumentacja referencyjna: [Integracja z Compose](./compose-integration.md).

## Wolumeny i sieci {#volumes-and-networks}

```typescript
await $.docker().volume('app-data').create({ driver: 'local' });
await $.docker().network('app-network').create({ driver: 'bridge' });
await $.docker().network('app-network').connect('my-app', { alias: ['app', 'web'] });
```

Przesyłanie plików do kontenerów i z kontenerów odbywa się przez `docker cp`, a nie
przez API wolumenów:

```typescript
await $`docker cp ./data my-app:/app/data`;
await $`docker cp my-app:/app/logs ./logs`;
```

Szczegóły: [Zarządzanie wolumenami](./volume-management.md), [Sieci](./networking.md).

## Zarządzanie obrazami {#image-management}

```typescript
const docker = $.docker();

await docker.pull('node:22-alpine');
await docker.build('.', 'my-app:latest').execute();
console.log(await docker.images());
console.log(await docker.ps(true));   // true = include stopped
await docker.rm('old-container', true);
await docker.rmi('my-app:old');
```

## Konfiguracja adaptera {#adapter-configuration}

Domyślne ustawienia adaptera Docker konfiguruje się raz, globalnie, przez
`configure()` — a nie poprzez samodzielne tworzenie `new DockerAdapter()` (taka
instancja nie byłaby podpięta do `$`):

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

`defaultExecOptions.Env` działa jako wartość zapasowa: łańcuchowe `.env(...)` (lub
bezpośrednie pole `env` w poleceniu) zawsze nadpisuje ją dla tego samego klucza.
`autoCreate` w sposób przezroczysty tworzy i uruchamia jednorazowy kontener przy
pierwszym wskazaniu nazwy kontenera, która jeszcze nie istnieje, oraz usuwa go przy
`dispose()`, jeśli ustawiono `autoRemove`.

Adapter zawsze wywołuje lokalny plik wykonywalny `docker` — nie odczytuje pól
`socketPath`, `host`, `port` ani `version` z tej konfiguracji, więc pola te nie mają
żadnego wpływu. Aby połączyć się ze zdalnym demonem, skonfiguruj go tak samo jak dla
każdego innego wywołania `docker` (`DOCKER_HOST`, `docker context use`), a nie przez
xec.

### Zdarzenia {#events}

```typescript
const adapter = $.getAdapter('docker');
adapter?.on('docker:run', (e) => console.log('run:', e.image, e.container));
adapter?.on('docker:exec', (e) => console.log('exec:', e.container, e.command));
adapter?.on('temp:cleanup', (e) => console.log('cleaned up:', e.path));
```

### Dostępność {#availability}

```typescript
const available = await $.getAdapter('docker')?.isAvailable();
if (!available) {
  console.error('Docker is not available');
}
```

## Obsługa błędów {#error-handling}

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

## Dobre praktyki {#best-practices}

1. **Używaj konkretnych tagów obrazów** zamiast `latest`
2. **Uruchamiaj kontenery jako użytkownik inny niż root**
3. **Ustawiaj limity zasobów**, aby zapobiec wyczerpaniu zasobów (`memory()`/`cpus()` w efemerycznym builderze)
4. **Stosuj testy kondycji (health checks)** dla kontenerów produkcyjnych (`healthcheck()` w builderze)
5. **Utrzymuj kontenery uruchomione** i używaj `exec` do powtarzanych poleceń — wykonanie w istniejącym kontenerze całkowicie pomija uruchamianie kontenera, podczas gdy kontener efemeryczny ponosi ten koszt przy każdym wywołaniu

## Powiązana dokumentacja {#related-documentation}

- [Cykl życia kontenera](./container-lifecycle.md) - szczegółowe zarządzanie cyklem życia
- [Integracja z Compose](./compose-integration.md) - użycie Docker Compose
- [Zarządzanie wolumenami](./volume-management.md) - operacje na wolumenach
- [Sieci](./networking.md) - sieci Docker
- [API adaptera Docker](../../core/execution-engine/adapters/docker-adapter.md) - dokumentacja referencyjna API
