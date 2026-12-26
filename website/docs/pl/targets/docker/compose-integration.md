---
sidebar_position: 5
title: "Integracja z Docker Compose"
description: "Praca z Docker Compose w Xec"
slug: "/pl/docs/targets/docker/compose-integration"
locale: "pl"
canonicalId: "targets/docker/compose-integration"
canonicalSha256: "0057409f76ec7dc7"
---

# Integracja z Docker Compose {#docker-compose-integration}

## Przegląd {#overview}

Xec integruje się z Docker Compose poprzez płynne API Dockera: `$.docker().compose(file?)` zwraca uchwyt Compose powiązany z opcjonalnym plikiem Compose (gdy plik nie zostanie podany, obowiązuje własne wykrywanie CLI `docker compose`). Wszystkie operacje wywołują powłokowo `docker compose`, więc dostępne jest wszystko, co obsługuje samo CLI.

## Pobieranie uchwytu Compose {#getting-a-compose-handle}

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

`withEnv` stosuje zmienne środowiskowe do każdego polecenia Compose. Uchwyty z różnymi wartościami mogą działać współbieżnie, a środowisko procesu wywołującego pozostaje nienaruszone.

Builder przyjmuje pojedynczy plik Compose. Dla nakładek `-f file1 -f file2` zejdź bezpośrednio na poziom adaptera, który przyjmuje tablicę:

```typescript
const compose = $.docker().compose();

const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.composeUp({ file: ['docker-compose.yml', 'docker-compose.override.yml'] });
```

## Uruchamianie i zatrzymywanie usług {#starting-and-stopping-services}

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

## Wykonywanie poleceń w usługach {#executing-commands-in-services}

```typescript
const compose = $.docker().compose();

// Execute in a running service container
const result = await compose.exec('web', 'npm test');
console.log(result.stdout);

await compose.exec('api', 'python manage.py migrate');
```

W przypadku sesji interaktywnych lub większej kontroli (użytkownik, katalog roboczy, strumieniowanie) skieruj wywołanie bezpośrednio na docelowy kontener za pomocą adaptera Docker:

```typescript
// Compose containers are named <project>-<service>-<index>
await $.docker({ container: 'myapp-web-1', user: 'node' })`npm run repl`.interactive();
```

## Logi i status {#logs-and-status}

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

Aby śledzić logi na żywo, iteruj po wyjściu polecenia:

```typescript
for await (const line of $`docker compose logs -f --tail 100 web`) {
  console.log(`[web] ${line}`);
}
```

## Skalowanie {#scaling}

Nie ma dedykowanej metody skalowania — użyj formy CLI:

```typescript
await $`docker compose up -d --scale worker=5 --no-recreate`;
```

## Konfiguracja przez cele Xec {#configuration-via-xec-targets}

Kontenery zarządzane przez Compose są zwykłymi kontenerami Dockera, więc po uruchomieniu można się do nich odwoływać jako do celów Xec:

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

## Przykład CI/CD {#cicd-example}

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

## Powiązana dokumentacja {#related-documentation}

- [Przegląd celu Docker](./overview.md) - Podstawy wykonywania w Dockerze
- [Cykl życia kontenera](./container-lifecycle.md) - Zarządzanie kontenerami
- [Zarządzanie wolumenami](./volume-management.md) - Operacje na wolumenach
- [Sieci](./networking.md) - Sieci w Dockerze
