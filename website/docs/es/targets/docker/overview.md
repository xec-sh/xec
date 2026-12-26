---
sidebar_position: 1
title: "Descripción general del destino Docker"
description: "Ejecución de comandos en contenedores, gestión del ciclo de vida y operaciones de Docker"
slug: "/es/docs/targets/docker/overview"
locale: "es"
canonicalId: "targets/docker/overview"
canonicalSha256: "b63a03b9dc78fd2a"
---

# Descripción general del destino Docker {#docker-target-overview}

Los destinos Docker ejecutan comandos dentro de contenedores. Xec invoca su CLI local de `docker` (`packages/core/src/adapters/docker/`) —no hay ningún cliente integrado de la API de Docker Engine— y superpone una API fluida (`$.docker()`) para el ciclo de vida de contenedores, Compose, redes, volúmenes e imágenes.

```typescript
import { $ } from '@xec-sh/core';

await $.docker('my-app')`ls -la`;
```

## Configuración del destino {#target-configuration}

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

## Ejecución en contenedores {#container-execution}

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

Los destinos en forma de objeto reenvían sus opciones de creación declaradas a `docker run`, incluidos entorno, puertos, red, plataforma, descarga de imágenes, punto de entrada y etiquetas. `workingDir` y `workdir` seleccionan el directorio del contenedor. Las opciones exclusivas de creación pasadas a un contenedor existente se rechazan con una explicación.

## La API fluida {#the-fluent-api}

Llamar a `$.docker()` sin argumentos devuelve la API fluida de Docker: la superficie completa de constructor, no solo atajos de `exec`:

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

Consulte [Ciclo de vida de contenedores](./container-lifecycle.md) para conocer toda la superficie del constructor (`.ports()`, `.healthcheck()`, `.memory()`, hooks de ciclo de vida y qué está activo en un contenedor persistente frente a uno efímero; no comparten las mismas opciones efectivas).

## Docker Compose {#docker-compose}

```typescript
const compose = $.docker().compose('docker-compose.yml');
await compose.up(true, true);       // detached, build first
await compose.exec('web', 'npm test');
await compose.down(true);           // also remove volumes
```

Referencia completa: [Integración con Compose](./compose-integration.md).

## Volúmenes y redes {#volumes-and-networks}

```typescript
await $.docker().volume('app-data').create({ driver: 'local' });
await $.docker().network('app-network').create({ driver: 'bridge' });
await $.docker().network('app-network').connect('my-app', { alias: ['app', 'web'] });
```

La transferencia de archivos hacia y desde los contenedores se realiza mediante `docker cp`, no mediante una API de volúmenes:

```typescript
await $`docker cp ./data my-app:/app/data`;
await $`docker cp my-app:/app/logs ./logs`;
```

Detalles: [Gestión de volúmenes](./volume-management.md), [Redes](./networking.md).

## Gestión de imágenes {#image-management}

```typescript
const docker = $.docker();

await docker.pull('node:22-alpine');
await docker.build('.', 'my-app:latest').execute();
console.log(await docker.images());
console.log(await docker.ps(true));   // true = include stopped
await docker.rm('old-container', true);
await docker.rmi('my-app:old');
```

## Configuración del adaptador {#adapter-configuration}

Los valores predeterminados del adaptador Docker se establecen una sola vez, de forma global, mediante `configure()`, no construyendo `new DockerAdapter()` usted mismo (esa instancia no estaría conectada a `$`):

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

`defaultExecOptions.Env` es un respaldo: una llamada encadenada `.env(...)` (o un campo `env` directo en el comando) siempre la sobrescribe para la misma clave. `autoCreate` crea e inicia de forma transparente un contenedor desechable la primera vez que apunta a un nombre de contenedor que aún no existe, y lo elimina en `dispose()` si `autoRemove` está activado.

El adaptador siempre invoca un binario `docker` local; no lee `socketPath`, `host`, `port` ni `version` de esta configuración, por lo que esos campos no tienen efecto. Para conectarse a un demonio remoto, configúrelo del mismo modo que lo haría para cualquier otra invocación de `docker` (`DOCKER_HOST`, `docker context use`), no a través de xec.

### Eventos {#events}

```typescript
const adapter = $.getAdapter('docker');
adapter?.on('docker:run', (e) => console.log('run:', e.image, e.container));
adapter?.on('docker:exec', (e) => console.log('exec:', e.container, e.command));
adapter?.on('temp:cleanup', (e) => console.log('cleaned up:', e.path));
```

### Disponibilidad {#availability}

```typescript
const available = await $.getAdapter('docker')?.isAvailable();
if (!available) {
  console.error('Docker is not available');
}
```

## Manejo de errores {#error-handling}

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

## Mejores prácticas {#best-practices}

1. **Use etiquetas de imagen específicas** en lugar de `latest`
2. **Ejecute contenedores como usuarios sin privilegios de root**
3. **Establezca límites de recursos** para evitar el agotamiento de recursos (`memory()`/`cpus()` en el constructor efímero)
4. **Use comprobaciones de estado (`healthcheck`)** para contenedores de producción (`healthcheck()` en el constructor)
5. **Mantenga los contenedores en ejecución** y utilice `exec` para comandos repetidos: ejecutar en un contenedor existente omite por completo el arranque del contenedor, mientras que un contenedor efímero asume ese coste en cada llamada

## Documentación relacionada {#related-documentation}

- [Ciclo de vida de contenedores](./container-lifecycle.md) - Gestión detallada del ciclo de vida
- [Integración con Compose](./compose-integration.md) - Uso de Docker Compose
- [Gestión de volúmenes](./volume-management.md) - Operaciones con volúmenes
- [Redes](./networking.md) - Redes en Docker
- [API del adaptador Docker](../../core/execution-engine/adapters/docker-adapter.md) - Referencia de la API
