---
title: "API de ejecución"
description: "La interfaz principal para ejecutar comandos"
slug: "/es/docs/core/execution-engine/api/execution-api"
locale: "es"
canonicalId: "core/execution-engine/api/execution-api"
canonicalSha256: "b173ab6b3b32d512"
---

# API de ejecución {#execution-api}

La API de ejecución principal proporciona la interfaz fundamental para ejecutar comandos en todos los entornos con una sintaxis coherente y potente.

## Descripción general {#overview}

La API de ejecución (`packages/core/src/core/execution-engine.ts`) proporciona:

- **Sintaxis de literales de plantilla** para una ejecución natural de comandos
- **Encadenamiento de métodos** para operaciones componibles
- **Cambio de entorno** entre adaptadores
- **Fusión de configuración** con valores predeterminados
- **Emisión de eventos** para monitoreo
- **Manejo de resultados** con seguridad de tipos

## API principal {#core-api}

### Ejecución con literales de plantilla {#template-literal-execution}

```typescript
import { $ } from '@xec-sh/core';

// Basic execution
const listing = await $`ls -la`.text();
console.log(listing);

// With variables
const file = 'document.txt';
await $`cat ${file}`;

// Multi-line commands
await $`
  cd /app
  npm install
  npm run build
`;
```

### Clase ExecutionEngine {#executionengine-class}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Create custom instance
const engine = new ExecutionEngine({
  shell: '/bin/zsh',
  cwd: '/home/user',
  env: {
    NODE_ENV: 'production'
  }
});

// A raw ExecutionEngine instance isn't callable as a template tag itself —
// only $ and the contexts it returns (from .local(), .ssh(), ...) are.
// Use .run() directly:
await engine.run`command`;
```

Aquí, `shell` decide dos cosas a la vez: qué shell ejecuta el comando y para
qué dialecto se entrecomillan los valores interpolados. Indicar `cmd.exe` desde
Linux, o `bash` desde Windows, aplica un escape que coincide con el shell que
lo analizará — nunca se permite que ambos discrepen.

:::caution Cambiado en 0.11.0
Anteriormente, pasar `shell` al constructor no configuraba nada: solo tenían
efecto `$.defaults({ shell })` y el método por comando `.shell(...)`. Si lo
establecías en la construcción y lo compensabas en otro lugar, elimina esa
solución alternativa.
:::

### Selección de adaptador {#adapter-selection}

```typescript
// Local execution (default)
await $`local-command`;
await $.local()`explicit-local`;

// SSH execution
await $.ssh({ host: 'server', username: 'user' })`remote-command`;

// Docker execution
await $.docker({ container: 'app' })`container-command`;

// Kubernetes execution
await $.k8s({ pod: 'worker', namespace: 'default' })`pod-command`;
```

## Construcción de comandos {#command-building}

### Interpolación de cadenas {#string-interpolation}

```typescript
// Safe interpolation
const userInput = "'; rm -rf /";
await $`echo ${userInput}`;  // Automatically escaped

// Array expansion
const files = ['file1.txt', 'file2.txt', 'file3.txt'];
await $`cat ${files}`;  // Expands to: cat file1.txt file2.txt file3.txt
```

No existe conversión de objetos a banderas — interpolar un objeto lo convierte
en una cadena JSON, que rara vez es lo que buscas. Construye tú mismo la lista
de banderas:

```typescript
const options = { verbose: true, recursive: true };
const flags = [
  options.verbose && '--verbose',
  options.recursive && '--recursive',
].filter(Boolean);
await $`rsync ${flags} source/ dest/`;
```

### Opciones de comando {#command-options}

No hay una única llamada `.options()` — cada opción es su propio método
encadenable en `ProcessPromise` o, para las opciones que no están expuestas como
método (como `maxBuffer`), un campo que se pasa a `.with()` en el motor antes
de que se ejecute la etiqueta de plantilla:

```typescript
// Chainable per-command options
const result = await $`command`
  .timeout(5000)
  .shell('/bin/bash')
  .env({ CUSTOM_VAR: 'value' });

// maxBuffer is set on the engine, not on the ProcessPromise
const result2 = await $.with({ maxBuffer: 10 * 1024 * 1024 })`command`;  // 10MB
```

## Configuración del entorno {#environment-configuration}

### Directorio de trabajo {#working-directory}

```typescript
// Change working directory
await $`pwd`.cwd('/tmp');  // Outputs: /tmp

// Chain with cd()
const project = $.cd('/project');
await project`npm install`;
await project`npm test`;

// Temporary directory change
import { within } from '@xec-sh/core';

await within('/tmp', async () => {
  await $`create-temp-files`;
});  // Returns to original directory
```

`within` es una función independiente, no un método del motor — no existe
`$.within`. También acepta un objeto de configuración completo en lugar de una
simple cadena `cwd` (`within({ cwd: '/tmp', defaultEnv: {...} }, fn)`), así como
una contraparte síncrona, `withinSync`, para callbacks no asíncronos.

### Variables de entorno {#environment-variables}

```typescript
// Set environment variables
await $`node script.js`.env({
  NODE_ENV: 'production',
  API_KEY: 'secret'
});

// Merge with existing
const production = $.env({ NODE_ENV: 'production' });
await production`npm start`;
```

`.env()` solo fusiona sobre el entorno heredado — toma un único argumento
`Record<string, string>`, sin un segundo argumento de opciones y sin forma de
reemplazarlo o vaciarlo por completo.

### Configuración de shell {#shell-configuration}

```typescript
// Use specific shell
await $`echo $0`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`ls`.shell(false);
```

`.shell()` solo acepta una cadena (una ruta o nombre de shell) o un booleano —
no existe una forma de objeto para pasar banderas adicionales del shell. En su
lugar, inclúyelas en el propio comando: `` await $`set -eo pipefail; complex-script` ``.

## Control de procesos {#process-control}

### Señales y terminación {#signals-and-termination}

```typescript
// Handle signals
const longRunning = $`sleep 100`;

// Send signal
setTimeout(() => longRunning.kill('SIGTERM'), 5000);

// Graceful shutdown
const server = $`node server.js`;
process.on('SIGINT', async () => {
  await server.kill('SIGTERM');
  await new Promise(resolve => setTimeout(resolve, 5000));
  await server.kill('SIGKILL');
});
```

### Abort Controller {#abort-controller}

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 10_000);
try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof Error && controller.signal.aborted) {
    console.log('Task cancelled');
  } else {
    throw error;
  }
} finally {
  clearTimeout(timer);
}
```

## Control de entrada/salida {#inputoutput-control}

### Entrada estándar {#standard-input}

`stdin` es una propiedad — un flujo escribible en vivo — no un método. Hay
dos formas de suministrar entrada a un comando, según si ya tienes los datos o
quieres transmitirlos en flujo.

Pásala como parte de la configuración del comando, antes de que se ejecute la
etiqueta de plantilla, cuando ya tengas los datos:

```typescript
// String input
await $.with({ stdin: 'Hello, World!' })`cat`;

// Buffer input
const data = Buffer.from([0x00, 0x01, 0x02]);
await $.with({ stdin: data })`process-binary`;

// Readable stream input
import { createReadStream } from 'fs';
await $.with({ stdin: createReadStream('input.txt') })`sort`;
```

O escribe directamente en `.stdin` — las escrituras se almacenan en búfer y se
reenvían una vez que el comando arranca, por lo que no hace falta ningún paso
de inicio por separado:

```typescript
const proc = $`cat`;
proc.stdin.write('Hello, ');
proc.stdin.write('World!');
proc.stdin.end();
await proc;

// Pipe from another command
await $`generate-data`.pipe($`process-data`);
```

### Salida estándar {#standard-output}

```typescript
// Capture output
const result = await $`echo "test"`;
console.log(result.stdout);  // "test\n"

// Stream to file
import { createWriteStream } from 'fs';
const output = createWriteStream('output.txt');
await $`ls -la`.stdout(output);

// Inherit parent process streams — .interactive() sets stdout, stderr and
// stdin to 'inherit' together; stdin specifically isn't settable through
// .stdout()/.stderr()-style chaining since it's a property, not a method
await $`interactive-command`.interactive();

// The same as an engine: $.interactive() returns a configured engine, so a
// command that owns the terminal — npm login, vim, an ssh session — runs
// attached to it. Output goes to the user, not into result.stdout, and a
// human flow deserves no deadline:
await $.interactive()`npm login`.timeout(0);

// Ignore output
await $`noisy-command`
  .stdout('ignore')
  .stderr('ignore');
```

### Error estándar {#standard-error}

```typescript
// Capture stderr
const result = await $`command 2>&1`;
console.log('Errors:', result.stderr);

// Redirect stderr to stdout
await $`command 2>&1`.stdout(process.stdout);
```

`.stdout()`/`.stderr()` aceptan `'pipe' | 'ignore' | 'inherit'` o un `Writable`
— no una función callback por línea. Para procesar stdout y stderr por separado
a medida que llegan las líneas, lee los flujos en vivo desde el identificador del
proceso en ejecución:

```typescript
const proc = $`test-command`;
const handle = await proc.spawned;
handle.stdout?.on('data', (chunk) => console.log('OUT:', chunk.toString()));
handle.stderr?.on('data', (chunk) => console.error('ERR:', chunk.toString()));
await proc;
```

Solo para stdout, la opción más sencilla es el iterador asíncrono:
`for await (const line of $\`test-command\`)` — transmite líneas conforme
llegan, aunque solo cubre stdout.

## Manejo de resultados {#result-handling}

### Objeto de resultado {#result-object}

```typescript
// Result structure
interface ExecutionResult {
  stdout: string;
  stderr: string;
  stdall: string;       // stdout and stderr merged in arrival order
  exitCode: number;
  signal?: string;
  ok: boolean;          // exitCode === 0 && !signal
  cause?: string;        // set when !ok: 'signal: SIGTERM' or 'exitCode: 1'
  command: string;
  duration: number;
  startedAt: Date;
  finishedAt: Date;
  adapter: string;
  host?: string;         // set for SSH
  container?: string;    // set for Docker/Kubernetes
  text(): string;
  json<T = any>(): T;
  lines(): string[];
  buffer(): Buffer;      // exact bytes, binary-safe
  toMetadata(): object;
  throwIfFailed(): void;
}

const result = await $`echo "test"`;
console.log({
  output: result.stdout,
  errors: result.stderr,
  success: result.ok,
  time: result.duration
});
```

No existe el campo `killed` — un proceso terminado por señal se distingue
mediante `signal` y `ok` (`ok` es `false` siempre que se haya enviado una señal,
incluso si `exitCode` resulta ser `0`).

### Manejo de errores {#error-handling}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error('Command failed:', error.exitCode);
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.error('Configuration file is unavailable');

const checked = await $`test -s config.json`.nothrow();
switch (checked.exitCode) {
  case 0: console.log('Configuration contains data'); break;
  case 1: console.log('Configuration is missing or empty'); break;
  default: throw new Error(`Unexpected check status ${checked.exitCode}`);
}
```

## Sistema de eventos {#event-system}

### Eventos de comando {#command-events}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

// Listen for execution events
$.on('command:start', ({ command, adapter }) => {
  console.log(`Starting: ${command} (${adapter})`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed in ${duration}ms with code ${exitCode}`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

No existe el evento `command:output`, y `command:start` no incluye `id` — solo
`command`, `args`, `cwd`, `shell`, `envKeys` (*únicamente* los nombres de las
variables de entorno, nunca sus valores) junto con `timestamp`/`adapter` que
incluye cada evento.

### Eventos personalizados {#custom-events}

```typescript
import { EventEmitter } from 'node:events';
import { $ } from '@xec-sh/core';

const workflow = new EventEmitter<{ progress: [event: { phase: string }] }>();
const report = (event: { phase: string }) => console.log(event.phase);
workflow.on('progress', report);
try {
  workflow.emit('progress', { phase: 'build' });
  await $`pnpm build`;
  workflow.emit('progress', { phase: 'complete' });
} finally {
  workflow.off('progress', report);
}
```

## Métodos de utilidad {#utility-methods}

### Procesamiento de texto {#text-processing}

```typescript
// Get output as text (trimmed)
const text = await $`echo "  text  "`.text();
console.log(text);  // "text" (no whitespace)

// Get output lines
const lines = await $`ls -1`.lines();
lines.forEach(line => console.log(`File: ${line}`));

// Get as JSON
const json = await $`echo '{"key": "value"}'`.json();
console.log(json.key);  // "value"
```

### Comprobaciones booleanas {#boolean-checks}

No existen `.succeeds()`/`.fails()` — usa `.nothrow()` y comprueba `.ok`:

```typescript
// Check if command succeeds
if ((await $`test -f file.txt`.nothrow()).ok) {
  console.log('File exists');
}

// Check if command fails
if (!(await $`test -f missing.txt`.nothrow()).ok) {
  console.log('File does not exist');
}

// Silent check (no output)
const exists = (await $`which node`.quiet().nothrow()).ok;
```

## Opciones de rendimiento {#performance-options}

### Gestión de tiempos de espera {#timeout-management}

```typescript
// Simple timeout
await $`slow-command`.timeout(5000);  // 5 seconds

// Duration strings work too
await $`slow-command`.timeout('5s');

// Timeout with custom signal
await $`server`.timeout(10000, 'SIGTERM');
```

`.timeout()` recibe una duración (milisegundos o una cadena como `'30s'`) y una
señal opcional — no hay forma de objeto. Las mismas cadenas de duración funcionan
como una opción `timeout` normal dondequiera que se acepte una configuración de
`Command`, no solo mediante `.timeout()`: `` $.with({ timeout: '30s' })`server` ``.

### Límites de búfer {#buffer-limits}

`maxBuffer` es un campo de configuración de `Command`, no un método de
`ProcessPromise` — establécelo mediante `.with()` antes de ejecutar la etiqueta
de plantilla. Superarlo lanza `MaxBufferExceededError` en lugar de truncar la
salida silenciosamente.

```typescript
// Set max buffer size
await $.with({ maxBuffer: 100 * 1024 * 1024 })`generate-output`;  // 100MB

// Streaming avoids buffering altogether
await $`infinite-output`.stdout(process.stdout);
```

### Ejecución en paralelo {#parallel-execution}

```typescript
// Execute commands in parallel
const results = await Promise.all([
  $`command1`,
  $`command2`,
  $`command3`
]);

// With a concurrency limit — parallel() is exported by @xec-sh/core, no
// extra dependency needed
import { parallel } from '@xec-sh/core';

const commands = ['cmd1', 'cmd2', 'cmd3', 'cmd4'];
const { succeeded, failed } = await parallel(commands, { maxConcurrent: 2 });
```

## Mejores prácticas {#best-practices}

### Qué hacer ✅ {#dos-}

```typescript
// ✅ Use template literals for safety
const userInput = "dangerous';rm -rf /";
await $`echo ${userInput}`;  // Safe

// ✅ Handle errors appropriately
const result = await $`risky-command`.nothrow();
if (!result.ok) {
  // Handle failure
}

// ✅ Set timeouts for network operations
await $`curl https://api.example.com`.timeout(10000);

// ✅ Use events for monitoring
$.on('command:error', (e) => console.error(e));
```

### Qué evitar ❌ {#donts-}

Interpola valores a través de la etiqueta de plantilla, conserva las promesas de comandos hasta su finalización y acota la salida almacenada en búfer con `maxBuffer`. Cierra los recursos en `finally` y preserva la causa al informar una operación fallida.

## Detalles de implementación {#implementation-details}

La API de ejecución está implementada en:
- `packages/core/src/core/execution-engine.ts` - Motor principal, selección de adaptador y métodos de encadenamiento
- `packages/core/src/core/process-context.ts` - Construcción de `ProcessPromise` y sus métodos encadenables
- `packages/core/src/core/result.ts` - `ExecutionResult`
- `packages/core/src/utils/shell-escape.ts` - Interpolación y escape de literales de plantilla

## Véase también {#see-also}

- [Literales de plantilla](/es/docs/core/execution-engine/template-literals)
- [Encadenamiento](/es/docs/core/execution-engine/api/chaining)
- [Composición](/es/docs/core/execution-engine/api/composition)
- [Manejo de errores](/es/docs/core/execution-engine/features/error-handling)
