---
sidebar_position: 5
title: "Integración con Docker Compose"
description: "Trabajo con Docker Compose en Xec"
slug: "/es/docs/targets/docker/compose-integration"
locale: "es"
canonicalId: "targets/docker/compose-integration"
canonicalSha256: "0057409f76ec7dc7"
---

# Integración con Docker Compose {#docker-compose-integration}

## Descripción general {#overview}

Xec se integra con Docker Compose mediante la API fluida de Docker: `$.docker().compose(file?)` devuelve un manejador de Compose vinculado a un archivo Compose opcional (cuando no se indica ningún archivo, se aplica la detección propia de la CLI `docker compose`). Todas las operaciones delegan en `docker compose`, por lo que todo lo que la CLI admite está disponible.

## Obtención de un manejador de Compose {#getting-a-compose-handle}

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

`withEnv` aplica variables de entorno a cada comando de Compose. Los manejadores con valores distintos pueden ejecutarse de forma concurrente, y se conserva el entorno del proceso invocador.

El constructor acepta un único archivo Compose. Para superposiciones de tipo `-f file1 -f file2`, recurre directamente al adaptador, que acepta un array:

```typescript
const compose = $.docker().compose();

const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.composeUp({ file: ['docker-compose.yml', 'docker-compose.override.yml'] });
```

## Inicio y detención de servicios {#starting-and-stopping-services}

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

## Ejecución de comandos en servicios {#executing-commands-in-services}

```typescript
const compose = $.docker().compose();

// Execute in a running service container
const result = await compose.exec('web', 'npm test');
console.log(result.stdout);

await compose.exec('api', 'python manage.py migrate');
```

Para sesiones interactivas o mayor control (usuario, directorio de trabajo, transmisión), apunta directamente al contenedor subyacente con el adaptador de Docker:

```typescript
// Compose containers are named <project>-<service>-<index>
await $.docker({ container: 'myapp-web-1', user: 'node' })`npm run repl`.interactive();
```

## Registros y estado {#logs-and-status}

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

Para seguir los registros en vivo, itera sobre la salida del comando:

```typescript
for await (const line of $`docker compose logs -f --tail 100 web`) {
  console.log(`[web] ${line}`);
}
```

## Escalado {#scaling}

No hay un método de escalado dedicado; usa la forma de la CLI:

```typescript
await $`docker compose up -d --scale worker=5 --no-recreate`;
```

## Configuración mediante destinos de Xec {#configuration-via-xec-targets}

Los contenedores gestionados por Compose son contenedores Docker ordinarios, por lo que pueden tratarse como destinos de Xec una vez en ejecución:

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

## Ejemplo de CI/CD {#cicd-example}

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

## Documentación relacionada {#related-documentation}

- [Descripción general del destino Docker](./overview.md) - Conceptos básicos de ejecución en Docker
- [Ciclo de vida del contenedor](./container-lifecycle.md) - Gestión de contenedores
- [Gestión de volúmenes](./volume-management.md) - Operaciones con volúmenes
- [Redes](./networking.md) - Redes en Docker
