---
sidebar_position: 2
title: "Ciclo de vida de contenedores Docker"
description: "Gestión del ciclo de vida de contenedores Docker con Xec"
slug: "/es/docs/targets/docker/container-lifecycle"
locale: "es"
canonicalId: "targets/docker/container-lifecycle"
canonicalSha256: "7e49876a89e9b021"
---

# Ciclo de vida de contenedores Docker {#docker-container-lifecycle}

Dos constructores fluidos cubren el ciclo de vida de los contenedores: `$.docker().container(name)` para un contenedor que ya existe (o existirá) y `$.docker().ephemeral(image)` para uno creado desde cero a partir de una imagen. Ambos provienen de `$.docker()` sin argumentos y ambos implementan la misma interfaz `start`/`stop`/`restart`/`remove`/`status`/`exec`/`info`/`isRunning`/`logs`/`waitForReady`, aunque las opciones que cada uno respeta realmente difieren, como se explica a continuación.

```typescript
import { $ } from '@xec-sh/core';

const app = $.docker().container('my-app');
await app.start();
await app.exec`npm run migrate`;
await app.stop();
```

## Contenedores persistentes {#persistent-containers}

`.container(name)` apunta a un contenedor por su nombre. Los métodos de configuración que realmente afectan a sus llamadas `exec`/`run` son `.workdir()`, `.user()`, `.env()`/`.addEnv()` y `.lifecycle()`:

```typescript
const app = $.docker()
  .container('my-app')
  .workdir('/app')
  .user('node')
  .env({ NODE_ENV: 'production' })
  .lifecycle({
    beforeStart: () => console.log('starting...'),
    afterStart: () => console.log('started'),
    beforeStop: () => console.log('stopping...'),
  });

await app.start();          // docker start (no-ops if already running)
await app.exec`npm test`;   // workdir/user/env above are applied here
await app.restart();
await app.stop();
await app.remove();         // stops first unless already stopped
```

`.labels()`, `.addLabel()`, `.command()` y `.entrypoint()` también están presentes en este constructor (heredados de una clase base compartida con el constructor efímero), pero no tienen efecto en un contenedor persistente: nada en `.exec()`/`.start()`/`.stop()` los lee. Solo importan para `.ephemeral()`.

## Contenedores efímeros {#ephemeral-containers}

`.ephemeral(image)` construye una invocación `docker run`. Cada método de configuración siguiente llega al comando real:

```typescript
const worker = $.docker()
  .ephemeral('node:22-alpine')
  .name('build-worker')
  .env({ NODE_ENV: 'test' })
  .volume('./app', '/app')            // single bind mount, host, container, mode?
  .volumes(['npm-cache:/root/.npm'])  // more volumes, appended
  .ports(['3000:3000'])
  .network('app-network')
  .workdir('/app')
  .user('node')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost:3000/health'], {
    interval: '30s', timeout: '5s', retries: 3,
  })
  .pull();                            // pull the image before running

await worker.start();
```

`.name()` influye en cómo se comporta `.exec()`. Si se le asigna nombre **y** se inicia, `.exec()`/`.run` ejecuta dentro de ese mismo contenedor en ejecución, igual que el constructor persistente:

```typescript
const cache = $.docker().ephemeral('redis:alpine').name('cache').autoRemove();
await cache.start();
await cache.exec`redis-cli ping`;   // execs into the running `cache` container
await cache.exec`redis-cli ping`;   // same container again
await cache.stop();                 // also removes it (autoRemove)
```

Antes de que `.start()` asigne un nombre, el método `.exec()` de un constructor sin nombre ejecuta un `docker run --rm ... sh -c '<command>'` nuevo y puntual: un contenedor nuevo por llamada:

```typescript
const run = $.docker().ephemeral('node:22-alpine').volume('./app', '/app').workdir('/app');
await run.exec`npm test`;   // its own container, removed when it exits
await run.exec`npm test`;   // a *different* container, not the same one
```

Para comandos repetidos, llame a `.start()` una vez. Un servicio sin nombre recibe un nombre generado disponible mediante `.build().name`. La ejecución posterior y la limpieza se dirigen a ese servicio. Llamar a `.start()` sobre un servicio existente detenido inicia su identidad de Docker registrada. Un constructor con nombre requiere que su destino exista antes de que pueda ejecutarse `.exec()`.

`status()` informa del estado observado de Docker. El constructor efímero deriva `running`, `healthy` y los `endpoints` publicados a partir de la misma inspección, incluidas las comprobaciones de estado definidas en la imagen y los puertos asignados dinámicamente. Una devolución de llamada opcional `lifecycle({ healthCheck })` proporciona el estado de disponibilidad de la aplicación. Las lecturas de inventario fallidas y las respuestas malformadas se rechazan. La ausencia confirmada produce `info() === null` y `isRunning() === false`.

## Ejecución de comandos {#executing-commands}

Ambos constructores exponen las mismas dos convenciones de llamada:

```typescript
const app = $.docker().container('my-app');

// Tagged template — returns a ProcessPromise (streaming, .pipe(), .nothrow(), ...)
await app.exec`npm run build`;
await app.run`npm run build`;        // .run is an alias for .exec

// String or argv array — returns Promise<ExecutionResult> directly
const result = await app.exec('npm run build');
const result2 = await app.exec(['npm', 'run', 'build']);
```

## Espera de disponibilidad {#waiting-for-readiness}

`.waitForReady(timeout?)` usa 30000ms por defecto. El constructor efímero observa el estado de ejecución y la comprobación de estado del contenedor, incluidas las comprobaciones heredadas de su imagen. Una devolución de llamada de ciclo de vida `healthCheck` proporcionada indica la disponibilidad de la aplicación. Un contenedor sin comprobación de estado queda listo en cuanto está en ejecución. El constructor persistente espera al estado en ejecución.

El método de más bajo nivel `DockerAdapter.waitForHealthy(container, timeout?)` es más estricto: sondea directamente `State.Health.Status` de `docker inspect` y solo se resuelve cuando vale `"healthy"`. Si el contenedor no tiene un `HEALTHCHECK` (definido en la imagen o pasado a `runContainer`), nunca se informa ningún estado de salud y esta llamada simplemente agota el tiempo y lanza una excepción.

```typescript
const worker = $.docker().ephemeral('node:24-alpine').name('build-worker');
await worker.waitForReady(60000);

// Or, against the adapter directly, when you need the stricter check
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.waitForHealthy('my-app', 60000);
```

## El adaptador subyacente {#the-adapter-underneath}

Las llamadas `.exec()` con nombre utilizan `DockerAdapter`, accesible directamente mediante `$.getAdapter('docker')`. Los comandos de ciclo de vida utilizan el motor de ejecución de host configurado y el mismo analizador de identidad de contenedores que el adaptador. Es de más bajo nivel —nombres de contenedor simples y objetos de opciones, sin encadenamiento— pero ofrece un par de funciones que los constructores no tienen: `getStats()` y creación/inicio en dos pasos en lugar de solo el `run` combinado.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createContainer({ name: 'db', image: 'postgres:16-alpine' });
await docker.startContainer('db');
// or in one call:
await docker.runContainer({ name: 'db', image: 'postgres:16-alpine', ports: ['5432:5432'] });

const names = await docker.listContainers(true);      // string[], true = include stopped
const info = await docker.inspectContainer('db');     // raw `docker inspect` JSON
await docker.stopContainer('db');
await docker.removeContainer('db', true);              // true = force
```

`getStats(container)` devuelve el JSON analizado de `docker stats --no-stream --format json <container>`: la línea plana por contenedor de la CLI (`CPUPerc`, `MemUsage`, `MemPerc`, `NetIO`, `BlockIO`, `PIDs`, más `Container`/`ID`/`Name`), ya formateada como cadenas legibles para humanos. No corresponde a la estructura anidada `cpu_stats`/`memory_stats`/`precpu_stats` de la API HTTP de Docker Engine; no hay cálculos por bytes que hacer sobre el resultado, basta con leer los campos.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
const stats = await docker.getStats('db');
console.log(stats.CPUPerc, stats.MemUsage);
```

## Creación automática y limpieza {#auto-creation-and-cleanup}

Configurado una sola vez mediante `configure({ adapters: { docker: { autoCreate: {...} } } })` (véase [Configuración del adaptador](./overview.md#adapter-configuration)): el primer exec sobre un nombre de contenedor que aún no existe crea e inicia uno de forma transparente a partir de `autoCreate.image`, y `dispose()` elimina cada contenedor creado de este modo si `autoCreate.autoRemove` está activado.

```typescript
// Dispose the adapter when its work is complete. Engine disposal also releases its adapters.
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.dispose();
```

## Manejo de errores {#error-handling}

Una detención o eliminación rechazada falla y mantiene su error disponible para el llamador. `afterStop` se ejecuta únicamente tras una detención reconocida o una ausencia confirmada. La eliminación resuelve el ID inmutable del contenedor antes de la mutación y verifica su ausencia después. Un reemplazo con el mismo nombre se notifica explícitamente.

```typescript
import { DockerError } from '@xec-sh/core';

try {
  await $.docker('missing-container')`echo hi`;
} catch (error) {
  if (error instanceof DockerError) {
    console.error(error.container, error.operation, error.message);
  }
}
```

En modo exec sin `autoCreate`, un contenedor ausente se rechaza antes de la ejecución del comando. `.nothrow()` solo cambia el manejo de un comando completado con código distinto de cero; no convierte los fallos de resolución de destino ni de transporte en un resultado sintético.

## Eliminación confirmada {#confirmed-removal}

`DockerAdapter.removeContainer(nameOrId, force)` resuelve la referencia frente a un inventario exitoso de Docker, elimina ese ID inmutable y confirma la ausencia antes de resolverse. Un contenedor ya ausente constituye un éxito idempotente. Un demonio no disponible o un error de permisos no pueden interpretarse como ausencia. Si un contenedor distinto reemplaza el nombre original durante la eliminación, la operación se rechaza y deja intacto el reemplazo. Los llamadores deben actualizar su inventario antes de reintentar una operación en conflicto.

En `main`, las comprobaciones de identidad leen únicamente nombres de contenedores e ID completos. Docker puede resolver el destino mientras se está eliminando la capa grabable de otro contenedor.

Para un apagado ordenado antes de la eliminación, utilice
`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds: 30 })`.
Ambos pasos apuntan al mismo ID inmutable. Una detención fallida impide la eliminación. El tiempo de espera configurado para comandos de gestión sigue aplicándose; el período de gracia no permite un comando sin límite de tiempo. El comportamiento por defecto sigue siendo la eliminación directa, con eliminación forzada solo cuando el segundo argumento es `true`.

## Propiedad duradera durante la cancelación {#durable-ownership-during-cancellation}

Para una ejecución puntual en Docker, proporcione un UUID de operación estable y persista cada devolución de llamada `onResource(resource, signal)` antes de retornar. Xec registra el demonio de Docker y la identidad de la operación antes de la creación, y luego el ID inmutable del contenedor antes de la ejecución. La recuperación utiliza esa misma identidad mediante `inspectExecution` y `terminateExecution`; no repite el comando original.

**Cambio en el código fuente aún no publicado:** cuando Docker crea un contenedor pero su respuesta se pierde, Xec también espera el registro del ID recuperado antes de eliminar el contenedor no iniciado. Las escrituras de identidad posteriores a la creación utilizan una señal de recuperación acotada independiente, de modo que la cancelación del comando no borra la evidencia necesaria para verificar la limpieza. Respete la señal de la devolución de llamada en lugar de sustituirla por la señal abortada del comando.

Si la escritura de identidad falla o supera su plazo límite, la ejecución permanece como un resultado desconocido y el contenedor no iniciado se conserva para su reconciliación. No se inicia ni se elimina silenciosamente. Un inventario vacío sin un ID registrado previamente sigue sin poder demostrar que una solicitud de creación retrasada nunca se completará. Estos cambios evitan nuevos recibos con identidad perdida; no pueden reconstruir pruebas ausentes en un recibo creado por una versión anterior.

## Temas relacionados {#related-topics}

- [Descripción general de Docker](./overview.md): conceptos básicos de destinos Docker
- [Integración con Compose](./compose-integration.md): soporte para Docker Compose
- [Gestión de volúmenes](./volume-management.md): gestión de volúmenes
- [Redes](./networking.md): redes de contenedores
