---
title: "API de ProcessPromise"
description: "Interfaz de promesa encadenable para la ejecución de comandos"
slug: "/es/docs/api/process-promise"
locale: "es"
canonicalId: "api/process-promise"
canonicalSha256: "01d047582c9d279c"
source_files:
  - packages/core/src/core/process-context.ts
  - packages/core/src/core/result.ts
  - packages/core/src/types/process.ts
---

# API de ProcessPromise {#processpromise-api}

## Referencia de implementación {#implementation-reference}

**Archivos fuente:**
- `packages/core/src/core/process-context.ts` - Construye y adjunta cada método de `ProcessPromise`
- `packages/core/src/core/result.ts` - El `ExecutionResult` con el que se resuelve una `ProcessPromise`
- `packages/core/src/types/process.ts` - Los tipos `ProcessPromise` y `ProcessHandle`

## Clase: ProcessPromise {#class-processpromise}

Una promesa encadenable y diferida que representa un comando. No se ejecuta nada hasta que se espera con `await`, se itera con `for await` o se lee uno de `.start()` / `.spawned` / `.child` / `.pid`. Implementa la interfaz `Promise<ExecutionResult>`. Crea comandos con `` $`cmd` `` o `$.exec()` y espera el resultado con `await`.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

const command: ProcessPromise = $`node --version`;
const result = await command;
console.log(result.text());
```

### Propiedades {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
```

`stdout` y `stderr` **no** son propiedades de flujo en `ProcessPromise`: esos nombres corresponden a los métodos de configuración descritos más abajo. Para leer la salida a medida que llega, usa `.child.stdout` / `.child.stderr` (disponibles una vez que `.spawned` se resuelve), o bien itera la propia promesa con `for await`.

## Métodos de encadenamiento {#chaining-methods}

### pipe() {#pipe}

Redirige la salida del comando a otro destino.

`pipe(target: PipeTarget, ...values: unknown[]): ProcessPromise`

**Parámetros:**
- `target` - Una cadena de comando, otra `ProcessPromise`, un objeto `Command`, un flujo `Transform`/`Writable`, una función procesadora de líneas `(line: string) => void`, una función condicional `(result: ExecutionResult) => Command | string | null` o una plantilla literal (llamando a `.pipe` como etiqueta)

**Devuelve:** Nueva `ProcessPromise` para el comando encadenado

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

// Simple pipe
await $`cat file.txt`.pipe('grep pattern');

// Multiple pipes
await $`printf 'b\na\nb\n'`
  .pipe('sort')
  .pipe('uniq');

// With template literals — .pipe itself is a tag
const pattern = 'error';
await $`journalctl -u app`.pipe`grep ${pattern}`;
```

Los valores interpolados se escapan para la shell de destino, exactamente igual que en la etiqueta principal: en el ejemplo anterior, `pattern` llega a `grep` como un único argumento sin importar lo que contenga. Usa una cadena simple cuando quieras pasar sintaxis que la shell deba interpretar.

:::caution Cambiado en 0.11.0
Antes de la versión 0.11.0, la forma etiquetada **no** escapaba sus interpolaciones —las concatenaba—, de modo que un valor que contenía `;` o `|` se interpretaba como sintaxis de shell. Si dependías de eso para construir una tubería, pasa el comando como una cadena.
:::

### nothrow() {#nothrow}

Evita que se lance una excepción cuando el código de salida es distinto de cero.

`nothrow(): ProcessPromise`

**Devuelve:** Una `ProcessPromise` que no lanzará excepción en caso de error

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

// Check if file exists without throwing
const result = await $`test -f file.txt`.nothrow();
if (result.ok) {
  console.log('File exists');
} else {
  console.log('File does not exist');
}
```

### quiet() {#quiet}

Suprime la salida de `stdout`/`stderr` en el terminal (la salida sigue capturándose en el resultado).

`quiet(): ProcessPromise`

**Devuelve:** Una `ProcessPromise` con la salida suprimida

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

No existe ningún método encadenable `.verbose()`. El equivalente es `$.verbose = true` —un setter en el `$` de nivel superior (imprime cada comando, con los secretos enmascarados, en `stderr` antes de ejecutarse)— o `.config.set({ verbose: true })` en cualquier instancia del motor.

### timeout() {#timeout}

Hace que el comando falle después de una duración determinada.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Parámetros:**
- `duration` - Milisegundos, o una cadena de duración como `'30s'`, `'5m'`
- `timeoutSignal` - Señal que se enviará al agotarse el tiempo (por defecto: `'SIGTERM'`)

**Devuelve:** Una `ProcessPromise` con tiempo límite configurado

Cuando se agota el tiempo límite, el comando rechaza la promesa. Consulta `ExecutionError.kind` para manejar la causa clasificada en los distintos adaptadores. El adaptador local de Node conserva `TimeoutError`. No poder confirmar la terminación del proceso tiene su propio error.


```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`slow-command`.timeout('5s');
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out');
  }
}
```

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

// Timeout after 5 seconds
await $`slow-command`.timeout('5s');

// Custom signal on timeout
await $`server`.timeout('10s', 'SIGKILL');
```

## Métodos de entorno {#environment-methods}

### cwd() {#cwd}

Establece el directorio de trabajo.

`cwd(path: string): ProcessPromise`

**Parámetros:**
- `path` - Ruta del directorio de trabajo

**Devuelve:** Una `ProcessPromise` con el directorio de trabajo configurado

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

// Run in specific directory
await $`npm run build`.cwd('/project');

// Chain with other methods
await $`git pull`
  .cwd('/repo')
  .quiet()
  .timeout('30s');
```

### env() {#env}

Establece variables de entorno.

`env(variables: Record<string, string>): ProcessPromise`

**Parámetros:**
- `variables` - Objeto con las variables de entorno

**Devuelve:** Una `ProcessPromise` con las variables de entorno configuradas

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

// Set environment variables
await $`npm start`.env({
  NODE_ENV: 'production',
  PORT: '3000'
});

// Add a required value to the inherited process environment
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
await $`deploy`.env({ API_KEY: apiKey });
```

### shell() {#shell}

Establece la shell para la ejecución.

`shell(shell: string | boolean): ProcessPromise`

**Parámetros:**
- `shell` - Ruta de la shell, o `false` para ejecutar sin shell

**Devuelve:** Una `ProcessPromise` con la configuración de shell

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

// Use specific shell
await $`echo $SHELL`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`node script.js`.shell(false);
```

## Métodos de entrada y salida {#inputoutput-methods}

### stdin {#stdin}

No es un método, sino una propiedad de flujo de escritura disponible de inmediato. Las escrituras se almacenan en búfer y se reenvían una vez que el proceso se inicia realmente, por lo que no hace falta llamar primero a `.start()`.

`readonly stdin: NodeJS.WritableStream`

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// String input
const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
await p;

// Stream input
const sorted = $`sort`;
fs.createReadStream('input.txt').pipe(sorted.stdin);
console.log((await sorted).stdout);
```

Si prefieres proporcionar toda la entrada de antemano, pásala como parte del `Command` mediante `.exec()` / `execute()`, o escribe y cierra el flujo como en el ejemplo anterior; no existe ningún método encadenable `.stdin(input)` que reciba un valor como argumento.

### kill() {#kill}

Termina el proceso y todo lo que haya iniciado. En entornos locales, Docker y Kubernetes, envía la señal a todo el árbol de procesos, no solo al hijo directo, de modo que `sh -c 'node server.js'` no deja el servidor huérfano.

`kill(signal?: NodeJS.Signals): void`

**Parámetros:**
- `signal` - Señal a enviar (por defecto: `'SIGTERM'`)

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

const proc = $`node -e 'setInterval(() => {}, 1000)'`.nothrow().start();
await proc.spawned;
proc.kill('SIGTERM');
const result = await proc;
console.log(result.signal, result.exitCode);
```

### start() / spawned / child / pid {#start--spawned--child--pid}

Los comandos son diferidos: nada se ejecuta hasta que la promesa se espera, se itera o se accede a alguno de estos miembros.

`start(): ProcessPromise`

`readonly spawned: Promise<ProcessHandle>`

`readonly child?: ProcessHandle`

`readonly pid?: number`

`start()` inicia la ejecución sin esperar el resultado. `.spawned` se resuelve una vez que el comando está realmente en ejecución (lanzar un proceso es asíncrono: un «proceso» SSH necesita primero una conexión). `.child` y `.pid` son lecturas síncronas que llaman implícitamente a `.start()`, por lo que acceder a cualquiera de las dos inicia la ejecución como efecto secundario.

`ProcessHandle` (el tipo de `.child` y el valor con el que se resuelve `.spawned`) es uniforme en todos los entornos:

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessHandle = Awaited<ProcessPromise['spawned']>;

function reportHandle(handle: ProcessHandle) {
  console.log(handle.pid);
  handle.stdout?.on('data', chunk => console.log(chunk.toString()));
}
```

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
handle.stdout?.on('data', chunk => console.log(chunk.toString()));
```

## Métodos de salida {#output-methods}

### lines() {#lines}

Obtiene la salida como un array de líneas una vez que finaliza el comando. Es una promesa simple, no un iterable asíncrono: `for await` no funciona directamente sobre su valor de retorno.

`lines(): Promise<string[]>`

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

Una línea termina con `\n` o `\r\n`, y el terminador nunca forma parte de la línea: un comando ejecutado en Windows, o una herramienta de Windows invocada desde cualquier lugar, devuelve el mismo array que su equivalente POSIX. Un `\r` aislado se conserva intacto, ya que es lo que escribe una barra de progreso para volver al principio de la línea, no un salto de línea.

Para procesar líneas a medida que llegan en lugar de esperar a que termine el comando, itera la propia `ProcessPromise` — consulta [Iteración asíncrona](#async-iteration) más abajo.

### json() {#json}

Analiza la salida recortada como JSON.

`json<T = any>(): Promise<T>`

**Parámetros de tipo:**
- `T` - Tipo JSON esperado

**Devuelve:** Promesa que se resuelve con el JSON analizado

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

// Parse JSON output
const data = await $`cat package.json`.json();
console.log(data.name, data.version);

// With type
interface Config {
  host: string;
  port: number;
}
const config = await $`cat config.json`.json<Config>();
```

### text() {#text}

Obtiene la salida recortada como una cadena.

`text(): Promise<string>`

**Devuelve:** Promesa que se resuelve con el texto de salida

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
console.log(content);
```

### buffer() {#buffer}

Obtiene la salida como un `Buffer`. Llamado de esta manera —directamente sobre la `ProcessPromise`, antes de esperarla— vuelve a codificar la cadena `stdout` ya decodificada, por lo que **no** es seguro para datos binarios.

`buffer(): Promise<Buffer>`

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

const lossy = await $`cat image.png`.buffer();          // corrupts binary output
const exact = (await $`cat image.png`).buffer();        // the awaited result's buffer() — binary-safe
fs.writeFileSync('copy.png', exact);
```

### cache() {#cache}

Almacena en caché el resultado de este único comando. La clave se genera a partir de comando + directorio de trabajo + entorno + destino (host/contenedor/pod), por lo que comandos idénticos en máquinas distintas nunca colisionan.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Parámetros:**
- `options.key` - Sobrescribe la clave de caché calculada
- `options.ttl` - Tiempo de vida en milisegundos (por defecto: 60000)
- `options.invalidateOn` - Patrones estilo glob evaluados frente a otras claves de caché, invalidados tras una ejecución exitosa

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

## Métodos avanzados {#advanced-methods}

### retry {#retry}

No existe ningún método `.retry()` en `ProcessPromise`. En su lugar existen dos alternativas reales, ambas con el mismo `RetryOptions`:

```typescript
import type { RetryOptions } from '@xec-sh/core';

const options = {
  maxRetries: 3,
  initialDelay: 100,
  maxDelay: 30_000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => result.exitCode === 75,
  onRetry: (attempt, result, nextDelay) => console.log(attempt, result.exitCode, nextDelay),
} satisfies RetryOptions;
```

La exportación independiente `retry()` envuelve una sola llamada y la reintenta mientras lance un `CommandError` (cualquier lanzamiento distinto de `CommandError` se trata como un error de programación y se propaga de inmediato). Al agotarse los intentos se lanza `RetryError`, con el resultado de cada intento:

```typescript
import { $ } from '@xec-sh/core';

import { retry } from '@xec-sh/core';

const result = await retry(() => $`flaky-command`, { maxRetries: 5, initialDelay: 1000 });
```

`$.retry(options)` es un método de encadenamiento del **motor**: devuelve un nuevo motor que aplica el reintento a todos los comandos ejecutados a través de él, no un método de `ProcessPromise`:

```typescript
import { $ } from '@xec-sh/core';

await $.retry({ maxRetries: 5 })`network-request`;
```

### signal() {#signal}

Proporciona una señal de cancelación (`AbortSignal`).

`signal(signal: AbortSignal): ProcessPromise`

**Parámetros:**
- `signal` - `AbortSignal` para la cancelación

**Ejemplo:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after timeout
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  // Aborting kills the process, so this is a CommandError carrying the
  // signal it died from — not a generic AbortError.
  if (error instanceof CommandError && error.signal) {
    console.log('Cancelled:', error.signal);
  }
}
```

## Iteración asíncrona {#async-iteration}

Una `ProcessPromise` es en sí misma iterable de forma asíncrona, transmitiendo líneas a medida que llegan en lugar de esperar a que finalice el comando; esto es lo que permite usarla para comandos en modo seguimiento:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f log.txt`) {
  console.log('Log:', line);
}
```

`.stdout(customWritable)` redirige la salida a ese flujo de escritura. Usa una función de retorno de llamada cuando consumas fragmentos de texto, o `.pipe(writable)` cuando conectes el proceso a un destino escribible. Configura el comportamiento del flujo antes de iniciar el comando. El resultado del comando refleja la política de captura de ese destino.

## Propiedades del resultado {#result-properties}

### ExecutionResult {#executionresult}

El objeto con el que se resuelve una `ProcessPromise` esperada:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const result: ExecutionResult = await $`node --version`;
console.log(result.text(), result.duration, result.startedAt, result.finishedAt);
const bytes: Buffer = result.buffer();
```

**Ejemplo:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`echo hello`.nothrow();

console.log(result.stdout);    // "hello\n"
console.log(result.stderr);    // ""
console.log(result.exitCode);  // 0
console.log(result.ok);        // true
console.log(result.duration);  // e.g. 15
```

`ExecutionResult` es el contrato público de salida completada. Su método `.buffer()` expone los bytes originales capturados, mientras que `.text()`, `.json()` y `.lines()` ofrecen vistas decodificadas.

## Manejo de errores {#error-handling}

### CommandError {#commanderror}

Se lanza cuando un comando termina con un código distinto de cero (a menos que se use `nothrow()`). No existe la clase `ProcessError`: el nombre real es `CommandError`, y extiende la clase base `ExecutionError`:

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
    console.log('Error output:', error.stderr);
    console.log('Duration:', error.duration, 'ms');
  }
}
```

## Características de rendimiento {#performance-characteristics}

La construcción diferida permite configurar un comando antes de ejecutarlo. Mide el rendimiento y el consumo de memoria con los adaptadores y la política de captura que utilice tu carga de trabajo. El límite predeterminado `maxBuffer` no está establecido en el nivel de `Command` (sin truncamiento) salvo que se configure; cuando se establece, superarlo lanza `MaxBufferExceededError` en lugar de truncar silenciosamente.

## Patrones de uso {#usage-patterns}

### Ejecución secuencial {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

// Chain commands sequentially
await $`npm install`;
await $`npm test`;
await $`npm run build`;
```

### Ejecución en paralelo {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

// Install before starting independent checks
await $`npm install`.quiet();
const [build, lint, test] = await Promise.all([
  $`npm run build`.quiet(),
  $`npm run lint`.nothrow(),
  $`npm test`.timeout('60s')
]);
```

### Recuperación ante errores {#error-recovery}

```typescript
import { $ } from '@xec-sh/core';

// Try primary, fallback to secondary
const result = await $`primary-command`.nothrow();
if (!result.ok) {
  await $`fallback-command`;
}
```

### Procesamiento de flujos {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// Process a live stream of filenames as they're found
for await (const file of $`find . -name "*.log"`) {
  const { size } = await fs.promises.stat(file);
  console.log(`${file}: ${size} bytes`);
}
```

## Documentación relacionada {#related-documentation}

- [Motor de ejecución](./execution-engine.md) - Motor que crea `ProcessPromise`
- [Tipos](./types.md) - Definiciones de tipos de TypeScript
- [Manejo de errores](../guides/advanced/error-handling.md) - Patrones de manejo de errores
- [Procesamiento de flujos](../scripting/patterns/streaming.md) - Patrones de flujos
