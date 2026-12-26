---
sidebar_label: "Concepto"
title: "Concepto de adaptadores"
description: "Ejecución, ciclo de vida y resultados compartidos en todos los entornos de Xec"
slug: "/es/docs/core/execution-engine/adapters/concept"
locale: "es"
canonicalId: "core/execution-engine/adapters/concept"
canonicalSha256: "087d05bf81a3238c"
---

# Concepto de adaptadores {#adapter-concept}

Un adaptador conecta el motor de ejecución con un entorno. Los comandos conservan un contrato común de resultados, cancelación y diagnósticos, mientras cada adaptador gestiona el transporte y el ciclo de vida del proceso que requiere su destino.

## Arquitectura del sistema de adaptadores {#adapter-system-architecture}

```mermaid
flowchart TD
    Engine["ExecutionEngine"] --> Base["Shared adapter contract"]
    Base --> Local["Local processes"]
    Base --> SSH["SSH sessions"]
    Base --> Docker["Docker workloads"]
    Base --> Kubernetes["Kubernetes workloads"]
```

## Clase base de adaptador {#base-adapter-class}

`BaseAdapter` es la implementación interna compartida por los adaptadores concretos. Combina los valores predeterminados de los comandos, crea resultados, enmascara diagnósticos y proporciona el manejo de flujos. El paquete público exporta el motor y las clases concretas de adaptadores. Configura el motor para la ejecución normal de comandos.

### Configuración del adaptador {#adapter-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  defaultTimeout: '30s',
  defaultCwd: process.cwd(),
  maxBuffer: 4 * 1024 * 1024,
});
const run = createCallableEngine(engine);
try {
  console.log(await run`node --version`.text());
} finally {
  await engine.dispose();
}
```

## Ciclo de vida de ejecución {#execution-lifecycle}

### 1. Selección del adaptador {#1-adapter-selection}

Selecciona el entorno mediante su API de destino o las opciones tipadas de adaptador del comando. Un comando `$` ordinario utiliza el adaptador local.

```typescript
import { $ } from '@xec-sh/core';

await $.ssh({ host: 'server', username: 'deploy' })`uname -s`;
await $.with({
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' },
})`uname -s`;
await $`node --version`;
```

### 2. Preparación del comando {#2-command-preparation}

Los valores por comando sobrescriben los valores predeterminados. Los métodos de configuración devuelven un destino con los ajustes solicitados y conservan los recursos compartidos del adaptador.

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd(process.cwd()).env({ NODE_ENV: 'production' }).timeout('5m');
await build`npm run build`;
```

### 3. Ejecución {#3-execution}

El motor invoca al adaptador seleccionado con el comando, los argumentos y las opciones de ejecución. Para un ejecutable local, `shell: false` conserva los argumentos como valores independientes.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec(process.execPath, {
  args: ['--version'],
  shell: false,
  timeout: '5s',
});
console.log(result.text());
```

### 4. Procesamiento del resultado {#4-result-processing}

Cada comando completado devuelve `ExecutionResult`. Su propiedad `ok` tiene en cuenta tanto el código de salida como la señal de terminación.

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return { ok: result.ok, exitCode: result.exitCode, signal: result.signal, duration: result.duration };
}
console.log(summarize(await $`node --version`));
```

## Tipos de adaptadores {#adapter-types}

### LocalAdapter {#localadapter}

El adaptador local gestiona el proceso del sistema operativo y sus flujos estándar.

```typescript
import { $ } from '@xec-sh/core';
await $.local()`node --version`;
```

### SSHAdapter {#sshadapter}

Los destinos SSH admiten reutilización de conexiones, identidades de host verificadas, transferencias y túneles. Una aplicación debe vincular las credenciales y la política de verificación de host a su destino configurado.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh({ host: 'server.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote`uname -s`;
```

### DockerAdapter {#dockeradapter}

Un destino de contenedor ejecuta comandos dentro de un contenedor existente. La API fluida de Docker también expone operaciones de ciclo de vida de servicios y construcción de imágenes.

```typescript
import { $ } from '@xec-sh/core';
await $.docker('app')`node --version`;
console.log(await $.docker().container('app').status());
```

### KubernetesAdapter {#kubernetesadapter}

Fija el contexto del clúster y el espacio de nombres junto con el pod. Las operaciones sobre el pod comparten ese destino entre comandos, registros, copias de archivos y reenvío de puertos.

```typescript
import { $ } from '@xec-sh/core';
const target = $.k8s({ pod: 'app-0', namespace: 'staging', context: 'staging' });
await target`node --version`;
console.log(await target.pod('app-0').logs({ tail: 20 }));
```

### Docker remoto (mediante composición SSH) {#remote-docker-via-ssh-composition}

Ejecuta comandos Docker en el host remoto a través de su destino SSH.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh('deploy@server.example.com');
await remote`docker exec app node --version`;
```

## Capacidades comunes de los adaptadores {#common-adapter-capabilities}

### Procesamiento de flujos {#stream-processing}

Adjunta funciones de retorno de llamada de salida antes de iniciar el comando. La promesa sigue siendo esperable con `await` y conserva el resultado final de la ejecución.

```typescript
import { $ } from '@xec-sh/core';
await $`npm run build`.stdout(chunk => { process.stdout.write(chunk); });
```

### Enmascaramiento de datos sensibles {#sensitive-data-masking}

Registra las credenciales que puedan aparecer en salidas sin etiquetar. El límite compartido utiliza los valores registrados y los patrones de credenciales reconocidos en los diagnósticos.

```typescript
import { registerSecret } from '@xec-sh/core';
const secret = process.env.SERVICE_TOKEN;
if (!secret || !registerSecret(secret)) throw new Error('A valid SERVICE_TOKEN is required');
```

### Manejo de tiempos límite {#timeout-handling}

El adaptador gestiona el plazo del comando, su cancelación y el informe de terminación.

```typescript
import { $, ExecutionError } from '@xec-sh/core';
try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Eventos de adaptador {#adapter-events}

Suscríbete a eventos tipados en el motor.

```typescript
import { $ } from '@xec-sh/core';
$.on('command:complete', event => {
  console.log(event.adapter, event.exitCode, event.duration);
});
$.on('ssh:disconnect', event => {
  console.error(event.host, event.reason);
});
await $`node --version`;
```

## Creación de tu propio adaptador {#creating-your-own-adapter}

El método público `registerAdapter` acepta el contrato de adaptador del motor. `BaseAdapter` sigue siendo interno por el momento, por lo que las implementaciones de terceros necesitan un contrato público de extensión antes de poder heredar su comportamiento protegido. Para un destino con cliente de línea de comandos, utiliza la ruta de ejecución local o SSH existente. Los nuevos adaptadores dentro del paquete deben preservar la cancelación, los resultados exactos de los comandos, el enmascaramiento de credenciales y la limpieza de recursos propios a través de la implementación común.

## Gestión de recursos {#resource-management}

### Grupos de conexiones {#connection-pools}

Un único adaptador SSH administra su grupo de conexiones. Los comandos dirigidos a configuraciones compatibles de host, cuenta y credenciales reutilizan ese grupo. Configura sus límites al crear el motor.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const engine = new ExecutionEngine({
  adapters: { ssh: { connectionPool: {
    enabled: true, maxConnections: 10, idleTimeout: 60_000, keepAlive: true,
  } } },
});
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

### Inicialización diferida {#lazy-initialization}

Crear un contexto de destino describe el destino de una operación. Su conexión se adquiere cuando comienza un comando o una operación sobre el destino. Espera a que finalice todo el trabajo y luego libera el motor propietario para que sus recursos de transporte puedan cerrarse.

## Manejo de errores {#error-handling}

### Tipos de error {#error-types}

Usa las clases de error exportadas y `ExecutionError.kind` en las decisiones de recuperación. Una operación remota puede tener un resultado desconocido cuando se pierde una conexión después de iniciarse la ejecución.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';
try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode, error.stderr);
  else if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Estrategias de manejo {#handling-strategies}

Los comandos de comprobación de disponibilidad de solo lectura pueden usar la API compartida de reintentos acotados. Verifica el resultado duradero de una operación que modifica estado antes de decidir otro intento.

```typescript
import { $, retry } from '@xec-sh/core';
await retry(() => $`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`, {
  maxRetries: 3,
  isRetryable: result => [7, 22, 28].includes(result.exitCode),
});
```

## Rendimiento {#performance}

### Métricas del adaptador {#adapter-metrics}

Recopila mediciones de comandos desde los eventos del motor y mediciones del grupo de conexiones desde el evento de métricas SSH.

```typescript
import { $ } from '@xec-sh/core';
let completed = 0;
let totalDuration = 0;
$.on('command:complete', event => {
  completed++;
  totalDuration += event.duration;
  console.log({ completed, meanDuration: totalDuration / completed });
});
$.on('ssh:pool-metrics', event => { console.log(event.metrics); });
await $`node --version`;
```

### Optimizaciones {#optimizations}

Reutiliza el motor, acota el paralelismo a los recursos disponibles y mantén la salida dentro del límite de búfer declarado. Almacena en caché solo las observaciones cuya reutilización sea válida para los requisitos de estado y actualidad de la aplicación.

## Conclusión {#conclusion}

El contrato común de ejecución permite a las aplicaciones seleccionar su entorno manteniendo resultados tipados, propiedad del ciclo de vida y diagnósticos. Compone operaciones mediante ese contrato y mantén la recuperación específica de la aplicación en el límite de la aplicación.
