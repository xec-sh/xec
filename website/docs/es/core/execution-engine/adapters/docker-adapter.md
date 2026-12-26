---
title: "Adaptador de Docker"
description: "Ejecución de comandos en contenedores Docker"
slug: "/es/docs/core/execution-engine/adapters/docker-adapter"
locale: "es"
canonicalId: "core/execution-engine/adapters/docker-adapter"
canonicalSha256: "401e33558fd97003"
---

# Adaptador de Docker {#docker-adapter}

El adaptador de Docker permite ejecutar comandos dentro de contenedores Docker con gestión completa del ciclo de vida y funciones avanzadas.

## Descripción general {#overview}

El adaptador de Docker (`packages/core/src/adapters/docker/index.ts`) proporciona ejecución de comandos en contenedores con:

- **Gestión del ciclo de vida de contenedores** (crear, iniciar, detener, eliminar)
- **Integración con Docker Compose** para aplicaciones multicontenedor
- **Gestión de volúmenes y redes**
- **Obtención de registros (logs)**
- **Construcción y gestión de imágenes**
- **Comprobaciones de estado (health checks)**

## Uso básico {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing container — by name (shorthand) or options object
const container = $.docker('my-app');
// same as: $.docker({ container: 'my-app' })

const files = await container`ls -la /app`.text();
console.log(files);

// Execute in a new, one-off container from an image
const ephemeral = $.docker({
  image: 'node:18-alpine',
});

await ephemeral`npm --version`;
```

`$.docker(container)` y `$.docker(options)` devuelven un `ExecutionEngine` convencional
dirigido a ese contenedor, con la misma API encadenable que cualquier otro destino. De forma predeterminada,
un contenedor de un solo uso se elimina cuando finaliza el comando;
`autoRemove: false` conserva su estado detenido para su inspección. El objeto de opciones
también acepta nombres, puertos, volúmenes, redes, etiquetas y puntos de entrada.
Usa el constructor fluido que se muestra más abajo para servicios de larga duración y límites de recursos.

## Configuración de contenedores {#container-configuration}

### Trabajo con contenedores existentes {#working-with-existing-containers}

```typescript
// Connect to a running container
const existing = $.docker('web-server');

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/nginx/access.log`) {
  console.log(line);
}

// With a specific user
const asRoot = $.docker({
  container: 'database',
  user: 'root'
});
```

### Ejecución en un contenedor que ya existe {#running-in-a-container-that-already-exists}

`$.docker({ container })` ejecuta `docker exec`, por lo que los montajes,
la red y el tiempo de vida del contenedor son los que ya tenía. Allí `volumes` se
rechaza en lugar de ignorarse: los montajes quedan fijos cuando se crea un contenedor,
y aceptarlos en silencio haría que el comando se ejecutara contra un sistema de archivos que el
invocador creía ubicado en otro lugar. Indica una `image` (o `runMode: 'run'`)
para crear un contenedor con esos montajes.

`Privileged` y el `defaultEnv` del motor se aplican en ambos modos. Antes
llegaban a `exec` pero no a `run`, por lo que una misma configuración de destino significaba dos
cosas diferentes según un modo que nadie elegía explícitamente.

### Creación de nuevos contenedores {#creating-new-containers}

La forma simple `$.docker({ image, ... })` ejecuta un único comando adjunto.
Reenvía `image`, `container` (nombre), `volumes`, `workdir`, `user`, `env`,
`ports`, `network`, `platform`, `pull`, `labels`, `entrypoint` y
`privileged`. Para un servicio gestionado de forma independiente, usa el constructor fluido
que devuelve `$.docker()` sin argumentos:

```typescript
// Create a named container from an image
const newContainer = $.docker()
  .ephemeral('ubuntu:22.04')
  .name('temp-ubuntu')
  .command(['sleep', '3600']);

await newContainer.start();

// With environment variables
const withEnv = $.docker()
  .ephemeral('postgres:15')
  .name('test-db')
  .env({
    POSTGRES_USER: 'admin',
    POSTGRES_PASSWORD: 'secret',
    POSTGRES_DB: 'testdb'
  });

await withEnv.start();

// With port mapping (host:container)
const webApp = $.docker()
  .ephemeral('nginx:alpine')
  .name('web')
  .port(8080, 80)
  .port(8443, 443);

await webApp.start();
```

`.start()` ejecuta `docker run -d` con todo lo configurado hasta ese momento, y después el
mismo constructor puede ejecutar comandos con `.exec()` dentro del contenedor en ejecución,
detenerlo con `.stop()`, reiniciarlo con `.restart()` o eliminarlo con `.remove()`. No se ejecuta nada hasta que llamas a uno de esos métodos;
las llamadas anteriores solo acumulan la configuración.

## Cancelación y propiedad {#cancellation-and-ownership}

El siguiente contrato de propiedad y reconciliación está disponible en Xec 0.13.0. No lo proporciona el paquete anterior 0.12.0.

El modo `run` crea primero el contenedor, obtiene su ID completo e inmutable y luego
lo inicia con stdout/stderr adjuntos. El manejador de proceso ordinario expone
esa identidad como `handle.resource` (`type: 'docker-container'`, `id`).
`handle.pid` sigue identificando a la CLI local de Docker, no a un proceso dentro del contenedor.

El tiempo de espera, `AbortSignal`, `handle.kill()` y la eliminación del adaptador esperan tanto
al transporte local como a que el contenedor propio finalice. Xec comprueba el estado
de Docker, solicita una detención acotada para un contenedor que sigue en ejecución y confirma
su salida antes de regresar. La detención usa la señal solicitada (SIGTERM de forma
predeterminada), con un segundo antes de que Docker escale; SIGKILL no tiene periodo de gracia.
La limpieza comparte un único presupuesto de `managementTimeout` (60 segundos por defecto, también
utilizado cuando los plazos de gestión ordinarios están deshabilitados). Una observación de estado,
detención o eliminación fallida sigue siendo un error, incluso con `nothrow`.
Un tiempo de espera agotado del comando se convierte en el código de salida 124 solo después de esa confirmación.

`autoRemove: false` conserva un contenedor detenido. Un contenedor no iniciado se
elimina cuando la admisión fue interrumpida, de modo que un inicio pendiente no pueda escapar
a la cancelación. Un `create` sin acuse de recibo nunca autoriza un inicio; su error
informa si el recurso propio no iniciado se reconcilió y eliminó,
o si la limpieza sigue sin confirmarse. Un nombre reemplazado de forma concurrente nunca es objetivo de limpieza.

La etiqueta reservada `sh.xec.execution` recibe un UUID de operación único
antes de la creación y no puede proporcionarse mediante opciones de usuario. Si la respuesta
de creación se pierde, Xec reconcilia esa etiqueta dentro del plazo de gestión,
verifica el ID completo y la etiqueta, y elimina únicamente un contenedor propio que siga sin iniciarse.
Las observaciones de inventario vacías no demuestran que una solicitud pendiente no pueda
completarse nunca. Un daemon no disponible, una identidad ambigua, un recurso en ejecución inesperado
o un plazo agotado devuelven una incertidumbre explícita con
la etiqueta necesaria para su inspección posterior; no se adopta ningún recurso vecino.

El modo `exec` se dirige a un contenedor existente cuya vida útil no pertenece a Xec.
Detener su transporte local **no** demuestra que el comando remoto se haya
detenido, y Xec nunca detiene todo el contenedor ante una cancelación de `exec`.
Para un trabajo que requiera cancelación confirmada, usa un contenedor propio en modo `run`
con el acceso necesario a red o volúmenes en lugar de un envoltorio de shell en un
servicio de larga duración. SSH y Kubernetes conservan sus propios contratos de transporte;
no adquieren la garantía de propiedad de Docker.

### Propiedad duradera {#durable-ownership}

Persiste la intención de la operación antes de ejecutarla. Establece `operationId` con su UUID y
`retry: { maxRetries: 0 }`. Se espera con `await` a `onResource(resource, signal)` antes de crear
con la identidad del daemon y de nuevo antes de iniciar con el ID completo del contenedor. Persiste
cada valor en el mismo registro diario (journal). El rechazo de la función de retorno impide el siguiente efecto;
la señal suministrada aplica el plazo límite del comando.

`ExecutionResource` contiene únicamente `type`, `operationId`, `daemonId` y el campo opcional
`id`. Usa `assertExecutionResource` para validar los valores persistidos.
`inspectExecution(resource)` es de solo lectura. `terminateExecution(resource)` detiene
y elimina únicamente el recurso propio verificado. Ambos verifican el ID nativo del daemon;
un contexto modificado o un daemon inaccesible no pueden demostrar la ausencia. Un `create`
sin acuse de recibo y sin ID completo sigue siendo desconocido incluso cuando el inventario está vacío.

`ExecutionOutcomeUnknownError` incluye `code: 'EXECUTION_OUTCOME_UNKNOWN'`,
`kind: 'outcome-unknown'` y evidencia tipada del recurso. Conserva la barrera del ciclo de vida
de la operación hasta la reconciliación. Un retorno ordinario en modo `run` confirma
la limpieza; con `autoRemove: true` el ID completo registrado está ausente, sin otra
solicitud de inspección.

Un ID de operación identifica un intento. La admisión y la reproducción idempotente pertenecen
al registro duradero del invocador, no a una caché en memoria. Los reintentos automáticos con
un ID de operación explícito son rechazados; otro intento requiere un nuevo ID y un
resultado previo confirmado. Ejecutar `exec` dentro de un contenedor existente no puede proporcionar
este contrato de propiedad.

Para un trabajo restringido, usa un ID de imagen local inmutable, `pull: 'never'` y
`resources: { cpus: 0.5, memoryBytes: 268435456, pidsLimit: 32 }`. Estas configuraciones
las aplica el adaptador `run` ordinario, sin un comando de Docker independiente.

## Gestión de volúmenes {#volume-management}

### Montaje de volúmenes {#mounting-volumes}

```typescript
// Bind mount
const withBindMount = $.docker()
  .ephemeral('node:18')
  .volume('/local/path', '/container/path')
  .volume('/host/data', '/data', 'ro'); // read-only

// Named volume
const withNamedVolume = $.docker()
  .ephemeral('mysql:8')
  .volumes([
    'mysql-data:/var/lib/mysql',
    'mysql-config:/etc/mysql/conf.d'
  ]);
```

### Operaciones con volúmenes {#volume-operations}

```typescript
// Copy files to/from a container, via $.transfer's docker:// URLs
await $.transfer.copy('/local/config.json', 'docker://app:/app/config.json');
await $.transfer.copy('docker://app:/app/logs', '/local/backup/logs', { recursive: true });

// Create a named volume
await $.docker().volume('app-data').create();

// Check it exists / inspect it
const exists = await $.docker().volume('app-data').exists();
const info = await $.docker().volume('app-data').inspect();

// Remove a volume
await $.docker().volume('old-data').remove();
```

## Configuración de red {#network-configuration}

### Modos de red {#network-modes}

```typescript
// Host network
const hostNetwork = $.docker().ephemeral('nginx').network('host');

// Custom network
const customNetwork = $.docker().ephemeral('api').network('my-app-network');

// No network
const isolated = $.docker().ephemeral('tool').network('none');
```

### Gestión de redes {#network-management}

```typescript
// Create a network
await $.docker().network('app-network').create({
  driver: 'bridge',
  subnet: '172.20.0.0/16',
  gateway: '172.20.0.1'
});

// Connect a running container to it
await $.docker().network('app-network').connect('web', {
  alias: ['web-service']
});

// Disconnect
await $.docker().network('app-network').disconnect('web');
```

## Integración con Docker Compose {#docker-compose-integration}

### Trabajo con proyectos de Compose {#working-with-compose-projects}

```typescript
// $.docker() with no arguments returns the fluent API; .compose(file?) from there
const compose = $.docker().compose('docker-compose.yml').withProject('myapp');

// Start services
await compose.up(/* detached */ true, /* build */ true);

// Execute a command in a service
await compose.exec('web', 'npm run migrate');

// View logs
const webLogs = await compose.logs('web', /* follow */ false, /* tail */ 100);

// Stop services
await compose.down(/* removeVolumes */ true);
```

### Operaciones de Compose {#compose-operations}

```typescript
const compose = $.docker().compose('docker-compose.yml');

// Restart a service
await compose.restart('web');

// List running services
const running = await compose.ps();

// Build one or more services
await compose.build('web');
```

Actualmente no existe un subdestino `.scale(...)` ni `.service(name)` en la API fluida
de Compose; escala pasando `--scale` mediante un comando sin procesar si lo
necesitas (`` $.docker().run`compose -f docker-compose.yml up -d --scale worker=3` ``),
y accede a un único servicio del mismo modo en que accederías a cualquier contenedor, con
`$.docker('<compose-project>_web_1')` o `$.docker().container(name)` una vez que
conozcas el nombre de contenedor que Compose le asignó.

## Ciclo de vida del contenedor {#container-lifecycle}

### Gestión del ciclo de vida {#lifecycle-management}

```typescript
const container = $.docker().ephemeral('app:latest').name('my-app');

// Start container
await container.start();

// Check status
const status = await container.status();
console.log(status.running, status.healthy);

// Restart
await container.restart();

// Remove
await container.remove();
```

No hay `.pause()`/`.unpause()` en el constructor fluido; pausa un contenedor
con un comando simple si lo necesitas: `` $.docker().run`pause my-app` ``.

### Apagado ordenado {#graceful-shutdown}

`DockerAdapter.stopContainer(nameOrId, timeoutSeconds)` y
`DockerContainer.stop(timeoutSeconds)` aceptan un intervalo de gracia entero opcional
de 0 a 600 segundos. Cero le pide a Docker que detenga el contenedor de inmediato. Omitirlo conserva
el valor predeterminado configurado de Docker. El adaptador suma un intervalo de gracia explícito a su
`managementTimeout` (en milisegundos; 60 000 por defecto), de modo que su propio plazo de solicitud
no interrumpa el intervalo de apagado solicitado. Un invocador RPC debe dejar
tiempo suficiente para ambos intervalos y la sobrecarga de transporte.
Un `managementTimeout: 0` configurado explícitamente mantiene deshabilitado el plazo de solicitud;
no deshabilita el propio intervalo de gracia de Docker.

`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds })` usa el
mismo contrato de detención antes de eliminar la identidad inmutable del contenedor observada.
Un fallo de transporte sigue siendo un resultado sin confirmar: inspecciona el estado antes de reintentar.
Detener es una operación nativa del ciclo de vida; no cambia el estado deseado de un
controlador externo. Un controlador como Omnitron puede volver a iniciar el contenedor
mientras su stack siga declarado en ejecución.

### Comprobaciones de estado {#health-checks}

```typescript
const healthy = $.docker()
  .ephemeral('app')
  .name('app')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost/health'], {
    interval: '30s',
    timeout: '3s',
    retries: 3,
    startPeriod: '40s'
  });

await healthy.start();

// Wait for the container to be running and, since a healthcheck is
// configured, for it to report healthy
await healthy.waitForReady(60000);

// Check status directly
const status = await healthy.status();
if (!status.healthy) {
  console.error('Container unhealthy');
}
```

## Gestión de imágenes {#image-management}

### Construcción de imágenes {#building-images}

```typescript
// Build from a Dockerfile
await $.docker()
  .build('./app', 'myapp:latest')
  .dockerfile('Dockerfile')
  .buildArg('NODE_VERSION', '18')
  .buildArg('ENV', 'production')
  .execute();

// Multi-stage build, targeting a specific stage
await $.docker()
  .build('.', 'app:prod')
  .dockerfile('Dockerfile.multi')
  .target('production')
  .execute();

// Control Docker's own build-progress output format
await $.docker()
  .build('.', 'app:dev')
  .progress('plain')
  .execute();
```

`.execute()` ejecuta la compilación y resuelve con la etiqueta generada. No hay
una función de retorno de progreso por capa; `.progress()` solo selecciona cuál de los
estilos de salida propios de Docker (`auto`, `plain`, `tty`) imprime durante la construcción.

### Operaciones con imágenes {#image-operations}

```typescript
// Pull an image
await $.docker().pull('node:18-alpine');

// Tag and push, as plain docker commands — there's no dedicated wrapper
await $.docker().run`tag app:latest app:v1.0.0`;
await $.docker().run`push myregistry.com/app:latest`;

// Remove an image
await $.docker().rmi('old-app:v0.9.0');

// List images
const images = await $.docker().images();
```

## Registro de eventos {#logging}

```typescript
const container = $.docker().ephemeral('app').name('app');
await container.start();

// One-shot log retrieval
const logs = await container.logs({ tail: 50, timestamps: true });
console.log(logs);
```

`.logs({ follow: true })` en el constructor fluido sigue esperando toda la invocación
de `docker logs -f`, la cual nunca termina por sí sola, por lo que no encaja bien para seguir registros en vivo. Para transmitir los registros a medida que llegan, ejecuta el comando
directamente y deja que la propia transmisión de Xec lo gestione:

```typescript
const container_name = 'app';
for await (const line of $`docker logs -f ${container_name}`) {
  console.log('LOG:', line);
}
```

Para estadísticas, tampoco hay una API dedicada; ejecuta `docker stats`
de la misma manera:

```typescript
const container_name = 'app';
const stats = await $`docker stats --no-stream --format '{{json .}}' ${container_name}`.json();
console.log(stats);
```

## Opciones avanzadas de contenedor {#advanced-container-options}

El constructor efímero cubre la mayor parte de lo que expone `docker run`: límites de recursos,
política de reinicio y una serie de indicadores relevantes para la seguridad.

```typescript
const configured = $.docker()
  .ephemeral('app')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .privileged(false)
  .capAdd(['NET_ADMIN'])
  .capDrop(['ALL'])
  .labels({
    'com.example.app': 'web',
    'com.example.version': '1.0.0'
  });
```

Consulta contenedores por etiqueta con un comando simple; no hay un constructor de filtros en el lado de Xec: `` $.docker().run`ps --filter label=com.example.app=web` ``.

## Manejo de errores {#error-handling}

Los fallos de Docker lanzan `DockerError` (con `container`, `operation` y
`originalError`) o, para un comando dirigido a un `container` simple, `CommandError`;
ambos extienden `ExecutionError` y llevan un campo `kind` sobre el cual puedes bifurcar en lugar
de analizar el mensaje:

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const container = $.docker('app');

try {
  await container`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Container does not exist');
    } else if (error.kind === 'connection-refused') {
      console.error('Docker daemon not accessible');
    }
  }
}
```

## Detalles de implementación {#implementation-details}

El adaptador de Docker se implementa entre:
- `packages/core/src/adapters/docker/index.ts`: implementación principal del adaptador, además de auxiliares de bajo nivel para compose y build
- `packages/core/src/adapters/docker/docker-fluent-api/`: la API fluida mostrada en toda esta página (`ephemeral()`, `container()`, `build()`, `compose()`, `network()`, `volume()`, `swarm()`)
- `packages/core/src/adapters/docker/docker-api.ts`: `DockerContainer`, un envoltorio de ciclo de vida de menor nivel usado internamente

## Véase también {#see-also}

- [Adaptador SSH](/es/docs/core/execution-engine/adapters/ssh-adapter)
- [Adaptador de Kubernetes](/es/docs/core/execution-engine/adapters/k8s-adapter)
- [Transmisión en tiempo real](/es/docs/core/execution-engine/features/streaming)
