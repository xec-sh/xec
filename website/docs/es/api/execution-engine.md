---
title: "API del motor de ejecución"
description: "Referencia de la API del motor de ejecución principal"
slug: "/es/docs/api/execution-engine"
locale: "es"
canonicalId: "api/execution-engine"
canonicalSha256: "582ba6f24a78bca2"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/core/process-context.ts
  - packages/core/src/adapters/base-adapter.ts
---

# API del motor de ejecución {#execution-engine-api}

## Referencia de implementación {#implementation-reference}

**Archivos fuente:**
- `packages/core/src/core/execution-engine.ts` - Implementación principal del motor
- `packages/core/src/core/process-context.ts` - Construcción y estado de `ProcessPromise`
- `packages/core/src/adapters/base-adapter.ts` - Interfaz base de adaptadores (interna; no se exporta)

## Clase: ExecutionEngine {#class-executionengine}

El motor de ejecución ejecuta comandos a través de adaptadores locales, SSH, Docker y Kubernetes. `$` es un motor invocable. `new ExecutionEngine(config)` proporciona `.run` como etiqueta de plantilla y `.execute()` para objetos de comando. `createCallableEngine()` expone la misma instancia como una etiqueta invocable.

### Constructor {#constructor}

```typescript
import { createCallableEngine, ExecutionEngine, type ExecutionEngineConfig } from '@xec-sh/core';

const config = {
  defaultCwd: process.cwd(),
  defaultTimeout: '30s',
  defaultEnv: { NODE_ENV: 'development' },
  captureCallSite: true,
  maxBuffer: 4 * 1024 * 1024,
} satisfies ExecutionEngineConfig;

const engine = createCallableEngine(new ExecutionEngine(config));
try {
  console.log(await engine`node --version`.text());
} finally {
  await engine.dispose();
}
```

El segundo argumento del constructor permite que un motor derivado reutilice un mapa existente
de adaptadores (y sus pools de conexiones activos) en lugar de crear otros nuevos;
así es como `.with()`, `.cd()`, `.env()` y métodos similares se mantienen ligeros y
conservan vivas las conexiones SSH a lo largo de una cadena de llamadas.

### Actualizaciones de configuración {#configuration-updates}

El constructor y `engine.config.set()` aceptan los mismos alias: `env` / `defaultEnv`, `cwd` / `defaultCwd`, `shell` / `defaultShell` y `timeout` / `defaultTimeout`. Las duraciones se normalizan a milisegundos. Cuando se proporcionan ambas variantes, el valor `default*` tiene prioridad; los mapas de entorno se combinan dando preferencia a `defaultEnv` en las claves duplicadas.

`config.set()` valida toda la actualización antes de modificar el estado, fusiona las claves de entorno y deja intacto el objeto del llamador. `config.get()` devuelve una instantánea con datos de configuración planos. Los comandos posteriores reciben sus propios valores predeterminados resueltos, incluidos `encoding`, `maxBuffer` y la política de salida distinta de cero. Un comando en ejecución conserva su instantánea original, y los motores derivados conservan sus propios valores predeterminados mientras comparten conexiones.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ timeout: '30s', env: { APP_ENV: 'development' } });
try {
  engine.config.set({ timeout: '10s', encoding: 'utf8', maxBuffer: 1024 * 1024 });
  const result = await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

La configuración de adaptadores queda fijada cuando se construye el motor. `config.set({ adapters: ... })` se rechaza antes de aplicar cualquier parte de la actualización. Cree un motor con la configuración de adaptadores requerida para cambiar pools de conexiones, identidad de clúster o política de transporte; `config.set()` no reconfigura silenciosamente conexiones compartidas. Los ajustes por comando siguen disponibles mediante `.with()` y `execute()`.

### Cargas útiles exactas de API {#exact-api-payloads}

La salida capturada se redacta de forma predeterminada. Para datos estructurados de API, utilice una instantánea por comando con `redactOutput: false`. Esto conserva los valores exactos de `stdout`, `stderr`, `stdall` y del JSON decodificado. Los objetos de error, los eventos de diagnóstico y los mensajes de progreso mantienen el enmascaramiento de credenciales. El motor padre conserva sus valores predeterminados actuales. Los flujos nativos del proceso y los destinos grabables proporcionados por el llamador transportan sus bytes originales.

```typescript
import { $ } from '@xec-sh/core';

const response = await $.with({ redactOutput: false })`docker inspect my-app`;
const containers = response.json<unknown[]>();
console.log(containers.length);
```

La redacción es una transformación de diagnóstico, no un validador de esquemas. Por ejemplo, un
campo JSON llamado `token` puede ser una credencial o un dato de la aplicación; Xec no puede
inferir su significado. Utilice el modo de carga útil exacta para decisiones automáticas, valide el
valor decodificado en la frontera de su API y registre únicamente los campos necesarios para el diagnóstico.
No imprima una inspección completa de Docker sin redactar: puede incluir credenciales en
variables de entorno.

### Métodos {#methods}

#### execute() {#execute}

Ejecuta directamente un objeto `Command` completamente especificado; es el punto de entrada
de más bajo nivel y el que termina invocando cualquier otro método de ejecución.

`execute(command: Command): Promise<ExecutionResult>`

**Parámetros:**
- `command` - Un objeto `Command` (consulte [Tipos](./types.md)). Como mínimo requiere `command: string`.

**Devuelve:** `Promise<ExecutionResult>` — una promesa simple, no un `ProcessPromise`. Aquí no existe encadenamiento con `.nothrow()`/`.pipe()`/`.timeout()`; esos métodos pertenecen a las formas con plantilla etiquetada y `.exec()` descritas más abajo.

**Ejemplo:**
```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
const result = await engine.execute({ command: 'ls -la' });
console.log(result.stdout);
```

Pasar una cadena simple en lugar de un objeto `Command` no funciona: el
adaptador lee `command.command`, que es `undefined` para una cadena, y la
llamada falla. Para un comando que ya tenga como cadena, utilice `$.exec(command,
options)` en su lugar, que devuelve un `ProcessPromise` completo:

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec('ls -la').nothrow();
```

#### ssh() {#ssh}

Apunta a un host SSH. Devuelve un `SSHExecutionContext`, no un
`ExecutionEngine` básico; además de la superficie completa del motor indicada abajo, incluye
miembros exclusivos de SSH (`.tunnel()`, `.reverseTunnel()`, `.uploadFile()`,
`.downloadFile()`, `.uploadDirectory()`).

`ssh(target: string | Omit<SSHAdapterOptions, 'type'>): SSHExecutionContext`

**Parámetros:**
- `target` - Forma abreviada `[user@]host[:port]` o un objeto de opciones (tenga en cuenta que el campo es `username`, no `user`)

**Devuelve:** `SSHExecutionContext`

**Ejemplo:**
```typescript
import { $ as engine } from '@xec-sh/core';

const sshEngine = engine.ssh('deploy@server.example.com');
await sshEngine`uptime`;

// With detailed target
const sshEngine2 = engine.ssh({
  host: 'server.example.com',
  username: 'deploy',
  port: 2222,
  privateKey: '/path/to/key'
});
```

#### docker() {#docker}

Apunta a un contenedor Docker o construye uno mediante la API fluida.

`docker(container: string): ExecutionEngine;`

`docker(options: Omit<DockerAdapterOptions, 'type'>): ExecutionEngine;`

`docker(): DockerFluentAPI;`

**Parámetros:**
- `container` - Nombre o ID del contenedor, o un objeto de opciones. Omítalo por completo para usar la API fluida (`.compose()`, `.network()`, `.volume()`, `.swarm()`, `.pull()`, `.ps()`, …).

**Devuelve:** `ExecutionEngine` cuando se especifica un contenedor; `DockerFluentAPI` cuando se llama sin argumentos.

**Ejemplo:**
```typescript
import { $ as engine } from '@xec-sh/core';

const dockerEngine = engine.docker('my-app');
await dockerEngine`npm test`;

// With detailed target (field is `workdir`, not `workingDir`)
const dockerEngine2 = engine.docker({
  container: 'my-app',
  user: 'node',
  workdir: '/app'
});
```

#### k8s() {#k8s}

Apunta a un pod de Kubernetes o construye uno mediante `.pod(name)`. No existe ningún
alias `kubernetes()`; `k8s()` es la única forma válida.

`k8s(target?: string | Omit<KubernetesAdapterOptions, 'type'>): K8sExecutionContext`

**Parámetros:**
- `target` - Forma abreviada `[namespace/]pod[:container]`, un objeto de opciones o se omite para construir el destino de forma fluida mediante `.pod(name)`

**Devuelve:** `K8sExecutionContext`

**Ejemplo:**
```typescript
import { $ as engine } from '@xec-sh/core';

const k8sEngine = engine.k8s('app-pod');
await k8sEngine`ls /app`;

// With detailed target
const k8sEngine2 = engine.k8s({
  pod: 'app-pod',
  container: 'main',
  namespace: 'production',
  context: 'prod-cluster'
});

// Or reach a pod's extras (portForward, logs, copyTo/copyFrom) explicitly:
const pod = engine.k8s({ pod: 'app-pod', namespace: 'production', context: 'prod-cluster' }).pod('app-pod');
```

#### local() {#local}

Crea un contexto de ejecución local.

`local(): ExecutionEngine`

**Devuelve:** `ExecutionEngine` - Nuevo motor con contexto local

**Ejemplo:**
```typescript
import { $ as engine } from '@xec-sh/core';

const localEngine = engine.local();
await localEngine`npm install`;
```

#### cd() {#cd}

Deriva un motor con un nuevo directorio de trabajo. Resuelve `~` y las rutas
relativas respecto al directorio actual; no muta `engine`.

`cd(path: string): ExecutionEngine`

**Parámetros:**
- `path` - Ruta de directorio: absoluta, relativa o con prefijo `~`

**Devuelve:** `ExecutionEngine` - Nuevo motor con el directorio de trabajo resuelto

**Ejemplo:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine.cd('/project')`npm run build`;
```

#### env() {#env}

Establece variables de entorno.

`env(variables: Record<string, string>): ExecutionEngine`

**Parámetros:**
- `variables` - Objeto con variables de entorno

**Devuelve:** `ExecutionEngine` - Motor con variables de entorno

**Ejemplo:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .env({ NODE_ENV: 'production' })`npm start`;
```

#### timeout() {#timeout}

Establece el tiempo límite de ejecución.

`timeout(duration: number | string): ExecutionEngine`

**Parámetros:**
- `duration` - Milisegundos o una cadena de duración como `'30s'`, `'5m'`

**Devuelve:** `ExecutionEngine` - Motor con tiempo límite

**Ejemplo:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .timeout('60s')`long-running-task`;
```

#### parallel {#parallel}

Ejecuta múltiples comandos con un límite de concurrencia. Es una **propiedad**, no un
método invocable — `engine.parallel(...)` lanza un error; en su lugar, llame a uno de sus métodos.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
type ParallelOptions = Parameters<typeof engine.parallel.settled>[1];
const options = { maxConcurrent: 2 } satisfies ParallelOptions;
const results = await engine.parallel.settled(['npm test', 'npm run lint'], options);
console.log(results.succeeded.length, results.failed.length);
```

| Método | Resultado |
| --- | --- |
| `all(commands, options?)` | Resultados exitosos; rechaza si falla algún comando |
| `settled(commands, options?)` | Resultados agrupados en `succeeded` y `failed` |
| `race(commands)` | Primer comando finalizado |
| `map(items, fn, options?)` | Resultados agrupados a partir de comandos mapeados |
| `filter(items, fn, options?)` | Elementos cuyo comando tiene éxito |
| `some(commands, options?)` | Indica si al menos un comando tiene éxito |
| `every(commands, options?)` | Indica si todos los comandos tienen éxito |

`ParallelOptions.maxConcurrent` limita cuántos se ejecutan a la vez (si no se especifica,
no hay límite). `ParallelResult` clasifica los comandos en `succeeded` y `failed` según el
código de salida: un comando con `.nothrow()` que salió con código distinto de cero termina en `failed`
conteniendo un `ExecutionResult`, en lugar de lanzarse como excepción.

**Ejemplo:**
```typescript
import { $ as engine } from '@xec-sh/core';

const { succeeded, failed } = await engine.parallel.settled(
  ['npm test', 'npm run lint', 'npm run type-check'],
  { maxConcurrent: 2 }
);
```

Para el caso común de ejecutar un lote de comandos contra el motor `$`
predeterminado, la exportación independiente `parallel()` resulta más concisa:

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel(['npm test', 'npm run lint'], { maxConcurrent: 2 });
```

### Búsqueda de ejecutables {#executable-lookup}

`await $.which(name)` devuelve la primera ruta ejecutable en el destino seleccionado,
o `null` cuando su búsqueda confirma la ausencia. `await $.isCommandAvailable(name)`
utiliza la misma observación y devuelve un booleano. Ambos propagan cancelaciones,
tiempos límite agotados, fallos de autenticación y transportes no disponibles; un destino
no disponible no es prueba de que falte su comando. En Windows local se utiliza
`where.exe`; los destinos POSIX reconocen el resultado de `which` a través de su shell.
En ambos casos el nombre se pasa como argumento literal; un transporte remoto fallido
no puede convertirse en un ejecutable ausente.

## API de ProcessPromise {#processpromise-api}

La promesa encadenable y perezosa devuelta por `` $`cmd` `` y `.exec()`. No se
ejecuta nada hasta que se espera con `await`, se itera o se lee alguna de las propiedades `.start()`/`.spawned`/`.child`/`.pid`.

### Propiedades {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
type ProcessHandle = Awaited<ProcessPromise['spawned']>;
```

`stdout`/`stderr` **no** son propiedades aquí: son métodos configuradores
(`.stdout(stream)`, consulte más abajo) que definen adónde va la salida. Para leer los flujos
en vivo de un comando en ejecución, utilice `.child.stdout` / `.child.stderr` o
espere primero a `.spawned`.

### Cargas útiles exactas de API {#exact-api-payloads-1}

Utilice la misma [política de carga útil por comando](#exact-api-payloads) al esperar un
`ProcessPromise`. Su resultado resuelto es propietario de los bytes capturados; la promesa perezosa
configura la ejecución y los destinos de flujo.

### Métodos {#methods-1}

#### pipe() {#pipe}

Redirige la salida del comando a otro destino: otro comando, un flujo o una
función.

`pipe(target: PipeTarget, ...args: unknown[]): ProcessPromise`

`PipeTarget` acepta un literal de plantilla, una cadena de comando, un objeto `Command`,
otro `ProcessPromise`, un flujo `Transform` o `Writable`, una función
procesadora de líneas `(line: string) => void` o una función condicional
`(result: ExecutionResult) => Command | string | null`.

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

await $`cat file.txt`.pipe($`grep pattern`);
await $`cat file.txt`.pipe(fs.createWriteStream('out.txt'));
```

#### nothrow() {#nothrow}

Evita lanzar una excepción cuando el código de salida es distinto de cero.

`nothrow(): ProcessPromise`

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.log('File does not exist');
}
```

#### quiet() {#quiet}

Suprime la salida.

`quiet(): ProcessPromise`

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

#### timeout() {#timeout-1}

Hace fallar el comando tras transcurrir una duración.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

await $`slow-command`.timeout('5s');
```

#### signal() {#signal}

Adjunta un `AbortSignal`. Al abortar se termina el proceso; la llamada esperada
rechaza con un `CommandError` (salida por señal), no con un `AbortError` genérico.

`signal(signal: AbortSignal): ProcessPromise`

**Ejemplo:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

#### cwd() {#cwd}

Establece el directorio de trabajo para esta ejecución.

`cwd(path: string): ProcessPromise`

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm build`.cwd('/project');
```

#### env() {#env-1}

Establece variables de entorno para esta ejecución.

`env(variables: Record<string, string>): ProcessPromise`

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm start`.env({ PORT: '3000' });
```

#### start() {#start}

Inicia la ejecución sin esperar su término. Resulta útil cuando necesita `.child`/`.spawned`/`.pid`
antes de que el comando finalice.

`start(): ProcessPromise`

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
```

#### cache() {#cache}

Almacena en caché el resultado de este único comando. Se indexa por comando + cwd + env +
destino, de modo que el mismo comando contra distintos hosts o contenedores nunca
colisiona.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

#### kill() {#kill}

Termina el proceso y todo lo que haya lanzado (todo el árbol de procesos,
no solo el hijo inmediato).

`kill(signal?: NodeJS.Signals): void`

#### stdin {#stdin}

No es un método, sino una propiedad de flujo grabable. Las escrituras se almacenan en búfer y
se reenvían una vez que el proceso se inicia, por lo que no hace falta llamar primero a `.start()`.

`readonly stdin: NodeJS.WritableStream`

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
const result = await p;
```

#### lines() {#lines}

Obtiene la salida como un arreglo de líneas.

`lines(): Promise<string[]>`

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

#### json() {#json}

Analiza la salida recortada como JSON.

`json<T = any>(): Promise<T>`

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

const data = await $`cat package.json`.json();
console.log(data.name, data.version);
```

#### text() {#text}

Obtiene la salida recortada como una cadena.

`text(): Promise<string>`

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
```

#### buffer() {#buffer}

Obtiene la salida como un `Buffer`. Al llamarlo de esta forma —directamente sobre el
`ProcessPromise` sin esperar— vuelve a codificar la cadena `stdout` ya decodificada, por lo que
**no** es seguro para salida binaria. Para obtener los bytes exactos que escribió un comando, llame
a `.buffer()` sobre el `ExecutionResult` ya esperado en su lugar:

`buffer(): Promise<Buffer>`

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

const lossyBuffer = await $`cat image.png`.buffer();       // not binary-safe
const exactBuffer = (await $`cat image.png`).buffer();     // binary-safe
```

### Iteración asíncrona {#async-iteration}

La iteración aplica contrapresión mientras el consumidor procesa una línea. La salida
capturada del comando sigue estando sujeta a `maxBuffer`. Una salida normal distinta de cero se informa
después de entregar todas las líneas de salida, salvo que se haya solicitado `.nothrow()`.
Interrumpir el bucle detiene ese comando y espera su finalización; si no se puede
confirmar la limpieza, igualmente rechaza en lugar de informar una detención exitosa.
La cancelación local se registra como `aborted: true` en el resultado y en `CommandError`
después de confirmarse la salida del proceso y la limpieza de la salida. Esto permanece diferenciado de
un fallo ordinario en Windows, donde detener un árbol de procesos puede producir código de
salida 1 sin una señal POSIX. Los códigos de salida y las señales nativos se mantienen sin cambios;
`ok` es falso para un comando abortado, incluso si su manejador de cierre sale con cero.

Un `ProcessPromise` es iterable de forma asíncrona y transmite las líneas a medida que llegan en
lugar de esperar a que termine el comando: la herramienta adecuada para un comando de seguimiento continuo:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Line:', line);
}
```

## Resultado de ejecución {#execution-result}

El objeto de resultado al que resuelve un `ProcessPromise` esperado (o `execute()`).

```typescript
import type { ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return {
    succeeded: result.ok,
    exitCode: result.exitCode,
    signal: result.signal,
    output: result.stdall,
    durationMs: result.duration,
    metadata: result.toMetadata(),
  };
}
```

## Manejo de errores {#error-handling}

### ExecutionError y CommandError {#executionerror-and-commanderror}

`ExecutionError` es la clase base para los errores de ejecución y de adaptadores. Incluye
un campo estable `kind: FailureKind` y un getter `recoverable`, para
ramificar según *por qué* falló algo en lugar de inspeccionar el texto del mensaje.

```typescript
import type { ExecutionError } from '@xec-sh/core';

type FailureDetails = Pick<ExecutionError, 'kind' | 'code' | 'details' | 'recoverable'>;
```

`CommandError` es el error que realmente se lanza cuando un comando sale con código distinto de cero;
extiende `ExecutionError` y añade los campos a los que acude la mayoría de los llamadores:

```typescript
import type { CommandError } from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
```

**Ejemplo:**
```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Stderr:', error.stderr);
  }
}
```

Consulte [Tipos](./types.md) para ver la lista completa de `FailureKind` y las demás clases
de error (`TimeoutError`, `MaxBufferExceededError`, `RetryError`,
`AdapterError`, `ConnectionError`, `DockerError`, `KubernetesError`).

## Funciones avanzadas {#advanced-features}

### Agrupación de conexiones {#connection-pooling}

Las conexiones SSH se agrupan por adaptador y se reutilizan automáticamente. Para ajustar el
pool, configure el adaptador SSH directamente:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300000,     // 5 minutes
        keepAlive: true,
        autoReconnect: true
      }
    }
  }
});

// Connections are reused automatically
for (let i = 0; i < 100; i++) {
  await engine.ssh('server')`echo test`;
}
```

### Procesamiento de flujos {#stream-processing}

Procese la salida a medida que llega mediante el iterador asíncrono, no con `.lines()`,
que espera a que termine el comando y devuelve un arreglo:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

Para acceder a los flujos en vivo a un nivel más bajo, utilice `.child` una vez que el comando
haya iniciado:

```typescript
import { $ } from '@xec-sh/core';

const p = $`tail -f /var/log/app.log`.start();
const handle = await p.spawned;
handle.stdout?.on('data', chunk => console.log('Log:', chunk.toString()));
```

### Señal de cancelación {#abort-signal}

Cancele operaciones de larga duración. El comando termina debido a la señal resultante,
por lo que el rechazo es un `CommandError`, no un simple `AbortError`:

```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after 5 seconds
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

## Características de rendimiento {#performance-characteristics}

La construcción de comandos es perezosa. Los motores derivados comparten instancias de adaptadores y pools de conexiones SSH. `maxBuffer` acota la salida capturada y `parallel` proporciona un límite de concurrencia. Mida la sobrecarga de ejecución con el paquete compilado, el shell de destino y el transporte que utilice su aplicación. La latencia de conexión y la memoria del proceso hijo dependen de ese entorno.

## Documentación relacionada {#related-documentation}

- [Process Promise](./process-promise.md) - API detallada de ProcessPromise
- [Tipos](./types.md) - Definiciones de tipos TypeScript
- [Configuración](../configuration/overview.md) - Sistema de configuración
- [Comandos](../commands/overview.md) - Referencia de comandos
- [Ejemplos](../scripting/basics/command-execution.md) - Ejemplos de uso
