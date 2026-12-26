---
sidebar_label: "Resumen"
title: "Motor de ejecución universal"
description: "Arquitectura y principios del motor de ejecución universal de comandos de Xec"
slug: "/es/docs/core/execution-engine/overview"
locale: "es"
canonicalId: "core/execution-engine/overview"
canonicalSha256: "838ffb2270b8891d"
---

# Motor de ejecución universal {#universal-execution-engine}

El motor de ejecución (`ExecutionEngine`) es el núcleo del sistema Xec y proporciona una ejecución unificada de comandos en diversos entornos. Ofrece una API universal para trabajar con procesos locales, conexiones SSH, contenedores Docker y pods de Kubernetes.

## Conceptos fundamentales {#core-concepts}

### Ejecución universal {#universal-execution}

El motor abstrae los detalles específicos de cada entorno, permitiendo que el mismo código funcione en distintos sistemas de destino:

```typescript
import { $ } from '@xec-sh/core';

// Local execution
await $`ls -la`;

// SSH execution — string shorthand or options object
const remote = $.ssh('user@server.com');           // [user@]host[:port]
// const remote = $.ssh({ host: 'server.com', username: 'user' });
await remote`ls -la`;

// Docker execution
const container = $.docker({ container: 'my-app' });
await container`ls -la`;

// Kubernetes execution — string shorthand or options object
const pod = $.k8s('my-pod');                       // [namespace/]pod[:container]
// const pod = $.k8s({ pod: 'my-pod', namespace: 'default' });
await pod`ls -la`;

// The pod object API: $.k8s().pod(name) returns a K8sPod whose
// commands run via .exec (the pod object itself is not callable)
await $.k8s().pod('my-pod').exec`ls -la`;
```

### Arquitectura del motor {#engine-architecture}

El motor analiza el literal de plantilla, construye y escapa el comando, y luego lo dirige al adaptador correspondiente al entorno de destino:

```mermaid
flowchart TD
    Engine["ExecutionEngine<br/>template literal API · escaping ·<br/>configuration · events"]

    subgraph Adapters["Adapters"]
        Local["Local"]
        SSH["SSH"]
        Docker["Docker"]
        K8s["Kubernetes"]
    end

    Engine --> Local
    Engine --> SSH
    Engine --> Docker
    Engine --> K8s
```

## Ciclo de vida del comando {#command-lifecycle}

### 1. Construcción del comando {#1-command-building}

Los comandos se construyen mediante literales de plantilla con escape automático:

```typescript
const file = "file with spaces.txt";
const dangerous = "'; rm -rf /";

// Safe escaping — each value becomes one POSIX-quoted argument
await $`cat ${file}`;        // cat 'file with spaces.txt'
await $`echo ${dangerous}`;  // echo ''\''; rm -rf /'
```

### 2. Configuración del contexto {#2-context-configuration}

Los comandos se enriquecen con el contexto de ejecución:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  defaultTimeout: 30_000,
  defaultCwd: '/app',
  defaultEnv: { NODE_ENV: 'production' },
}));
await run`pnpm build`.cwd('/projects/app').env({ DEBUG: 'true' }).timeout(60_000);
```

### 3. Selección del adaptador {#3-adapter-selection}

El motor selecciona automáticamente el adaptador adecuado:

```typescript
// Explicit selection via method
const ssh = $.ssh({ host: 'server', username: 'deploy' });

// Automatic selection via options — adapterOptions.type must match adapter
await $.execute({
  command: 'ls',
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' }
});
```

### 4. Ejecución y procesamiento de resultados {#4-execution-and-result-processing}

```typescript
const result = await $`ls -la`;

// Result contains:
result.stdout;      // Standard output
result.stderr;      // Error output
result.exitCode;    // Exit code
result.ok;          // true when exitCode === 0
result.duration;    // Execution time (ms)
result.startedAt;   // Start time
result.finishedAt;  // Finish time
```

## API de ProcessPromise {#processpromise-api}

`ProcessPromise` es una `Promise` extendida con métodos adicionales para el control de la ejecución:

### Gestión de flujos {#stream-management}

```typescript
// Output redirection
await $`ls -la`
  .stdout(process.stdout)
  .stderr(process.stderr);

// Interactive mode
await $`npm init`.interactive();

// Quiet mode (no output)
await $`npm install`.quiet();
```

### Manejo de errores {#error-handling}

```typescript
// Don't throw on error
const result = await $`may-fail`.nothrow();
if (result.exitCode !== 0) {
  console.log('Command failed:', result.stderr);
}

// Retry on failure (engine-level: $.retry() returns a derived engine)
await $.retry({
  maxRetries: 3,
  initialDelay: 1000
})`flaky-command`;
```

### Control de ejecución {#execution-control}

```typescript
// Timeout
await $`long-running`.timeout(5000);

// Cancellation via AbortSignal
const controller = new AbortController();
const promise = $`sleep 100`.signal(controller.signal);
setTimeout(() => controller.abort(), 1000);

// Force termination
const proc = $`server`;
setTimeout(() => proc.kill(), 5000);
```

### Transformación de resultados {#result-transformation}

```typescript
// Get trimmed text
const text = await $`cat file.txt`.text();

// Parse JSON
const data = await $`cat config.json`.json();

// Array of lines
const lines = await $`ls`.lines();

// Buffer
const buffer = await $`cat binary.dat`.buffer();
```

## Encadenamiento con tuberías {#piping}

El motor admite tuberías al estilo Unix:

```typescript
import { $ } from '@xec-sh/core';

await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`ls -la`.pipe((line: string) => {
  if (line.includes('.txt')) console.log(line);
});
```

## Ejecución en paralelo {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const commands = ['pnpm test:unit', 'pnpm test:integration', 'pnpm test:e2e'];
const outcomes = await $.batch(commands, {
  concurrency: 2,
  onProgress: (completed, total) => console.log(`${completed}/${total}`),
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test batch failed');
```

## Eventos y monitoreo {#events-and-monitoring}

El motor proporciona un sistema de eventos para el monitoreo:

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

$.on('command:start', ({ command, cwd }) => {
  console.log(`Starting: ${command} in ${cwd}`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed: ${command} (${exitCode}) in ${duration}ms`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

## Almacenamiento en caché de resultados {#result-caching}

```typescript
// Cache command results
const data = await $`expensive-operation`.cache({
  ttl: 60000,  // 1 minute
  key: 'operation-result'
});

// Subsequent calls return cached result
const cached = await $`expensive-operation`.cache({
  key: 'operation-result'
});
```

## Ejecución contextual {#contextual-execution}

```typescript
// Create context with settings
const context = $.with({
  cwd: '/app',
  env: { NODE_ENV: 'production' },
  timeout: 30000
});

// All commands in context inherit settings
await context`npm install`;
await context`npm build`;
await context`npm test`;

// Nested contexts — within() is a standalone import, not a $ method
import { within } from '@xec-sh/core';

await within(async () => {
  // $.defaults() inside a within() scope writes to the scope instead of
  // the process-wide engine, so this cwd change doesn't leak outside the
  // callback. $.cd('/project') would not do this — it returns a new
  // engine rather than mutating $, so a bare $.cd(...) statement with a
  // discarded return value has no effect.
  $.defaults({ cwd: '/project' });
  await $`npm install`;
  await $`npm test`;
});
```

## Plantillas de comandos {#command-templates}

```typescript
// Create a template
const gitClone = $.template('git clone {{repo}} {{dir}}', {
  defaults: { dir: '.' },
  validate: (params) => {
    if (!params.repo?.startsWith('http')) {
      throw new Error('Invalid repo URL');
    }
  }
});

// Use the template
await gitClone.execute($, {
  repo: 'https://github.com/user/repo.git',
  dir: '/projects/repo'
});
```

## Utilidades y asistentes {#utilities-and-helpers}

### Archivos temporales {#temporary-files}

`$.withTempDir` crea un nuevo directorio privado (modo `0700` en POSIX)
y lo limpia cuando finaliza la función de retorno, incluso si lanza una excepción.
Use la opción `dir` para elegir su directorio padre y `prefix` para dar nombre al directorio.

```typescript
import { $ } from '@xec-sh/core';

await $.withTempFile(async path => {
  await $.writeFile(path, 'temporary data');
  console.log(await $`wc -c ${path}`.text());
});

const repository = 'https://github.com/xec-sh/xec.git';
await $.withTempDir(async directory => {
  await $`git clone --depth 1 ${repository} ${directory}`;
});
```

### Funciones auxiliares {#helper-functions}

Asistentes independientes exportados desde el paquete:

```typescript
import { echo, glob, sleep, parseDuration } from '@xec-sh/core';

const files = await glob('src/**/*.ts');
echo`Found ${files.length} TypeScript sources`;
await sleep('100ms');
console.log(parseDuration('30s'));
```

### Transferencia de archivos {#file-transfer}

```typescript
// Between environments: ssh://user@host/path, docker://container:/path
await $.transfer.copy(
  '/local/file.txt',
  'ssh://deploy@server/app/file.txt'
);

// With progress
await $.transfer.sync('/source', 'docker://app:/dest', {
  onProgress: (progress) => {
    console.log(`${progress.transferredBytes}/${progress.totalBytes} bytes`);
  }
});
```

### Indicaciones interactivas {#interactive-prompts}

Las indicaciones interactivas no forman parte de `@xec-sh/core` — residen en `@xec-sh/kit`,
el paquete independiente de componentes TUI/CLI:

```typescript
import { text, confirm, select, password } from '@xec-sh/kit';

const name = await text({ message: 'Enter name:' });
const proceed = await confirm({ message: 'Continue?' });
const option = await select({
  message: 'Choose:',
  options: [{ value: 'dev' }, { value: 'staging' }, { value: 'prod' }],
});
const secret = await password({ message: 'Password:' });
```

## Manejo de errores {#error-handling-1}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error({ exitCode: error.exitCode, stderr: error.stderr });
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.log('Configuration check failed', result.exitCode);
```

## Compatibilidad de entornos de ejecución {#runtime-support}

`@xec-sh/core` se ejecuta en Node.js 20+, Bun y Deno con la misma API. El adaptador local usa la API compartida `node:child_process` de los entornos de ejecución, con una única implementación de cancelación, transmisión por flujo y limpieza. Importar el paquete solo carga módulos integrados de Node — los adaptadores SSH, Docker y Kubernetes se cargan de forma diferida en el primer uso.

```typescript
import { RuntimeDetector } from '@xec-sh/core';

RuntimeDetector.detect(); // 'node' | 'bun' | 'deno'
```

## Rendimiento y optimizaciones {#performance-and-optimizations}

### Agrupación de conexiones {#connection-pooling}

SSH y otros adaptadores gestionan automáticamente grupos de conexiones:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'server.example.com', username: 'deploy' });
for (const file of ['/srv/app/config.json', '/srv/app/package.json']) {
  await remote`test -r ${file}`;
}
```

### Inicialización diferida {#lazy-initialization}

Los adaptadores se crean únicamente en el primer uso:

```typescript
// Docker adapter created only here
await $.docker({ container: 'app' })`ls`;
```

### Procesamiento de flujos {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

await $`generate-report`.stdout(process.stdout);
```

## Seguridad {#security}

### Escape automático {#automatic-escaping}

Todos los valores de los literales de plantilla se escapan automáticamente — cada valor
interpolado se convierte exactamente en un argumento de shell:

```typescript
const userInput = "'; DROP TABLE users; --";
const sql = `SELECT * FROM data WHERE name = ${userInput}`; // plain JS string
await $`mysql -e ${sql}`;
// Safe: the whole -e argument is one escaped token
```

No envuelva una interpolación con sus propias comillas dentro de la plantilla
(`` $`mysql -e "... ${userInput} ..."` ``). Xec escapa cada valor para una
posición sin comillas alrededor; empalmar ese valor escapado dentro de
comillas escritas por usted ya no corresponde a la posición para la que fue escapado, y
un valor que contenga `"` puede cerrar sus comillas antes de tiempo y alcanzar el shell —
construya el argumento completo como un único valor interpolado, como se muestra arriba.

### Enmascaramiento de datos sensibles {#sensitive-data-masking}

El enmascaramiento está habilitado de forma predeterminada en todos los adaptadores: las contraseñas, tokens y claves
que coinciden con los patrones integrados se reemplazan por `[REDACTED]` en los eventos y
mensajes de error. Se configura por adaptador:

Cada regla integrada declara qué debe conservar una censura, de modo que la
estructura alrededor de una credencial sobrevive — `PGPASSWORD=[REDACTED]` y
`postgres://user:[REDACTED]@host/db` en lugar de un `[REDACTED]` aislado o,
como ocurría antes, `postgres://user[REDACTED]host` con el `:` y la `@` eliminados.
Los patrones que proporcione aquí no tienen una forma declarada, por lo que lo que conservan se
infiere a partir de la coincidencia.

El que un nombre se interprete como secreto se decide por sus mayúsculas y minúsculas. Un identificador en **mayúsculas**
que contenga `PASSWORD`, `TOKEN`, `KEY`, `SECRET`, `PWD` o
`APIKEY` en cualquier parte se censura — `PGPASSWORD`, `APIKEY`, `DB_PASSWORD`,
`GOOGLE_API_KEY` — porque un identificador en mayúsculas es una variable de
entorno. Un nombre en **minúsculas** debe ser compuesto: `db_password` y
`stripe_api_key` se censuran; `monkey=banana` y `whiskey=irish`
no, porque una palabra en minúsculas que contiene «key» suele ser una palabra común.

El costo de la mitad en mayúsculas es `MONKEY=`, algo que nadie escribe. El
costo de equivocarse en cualquiera de las dos mitades es real en ambos sentidos: demasiado amplio
reescribe la salida normal de cada comando que la imprime; demasiado estricto
deja escapar el nombre más común que existe para un secreto.

La configuración se lee en cada uso, por lo que cambiar `sensitiveDataMasking`
mediante `updateConfig` surte efecto a partir de la siguiente cadena enmascarada.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine({
  adapters: {
    local: {
      sensitiveDataMasking: {
        enabled: true,
        patterns: [/password=\w+/gi],
        replacement: '[REDACTED]'
      }
    }
  }
});
```

#### Valores que ya conoce {#values-you-already-know}

Un patrón reconoce una credencial por su forma. Esa es la mejor
estimación disponible cuando no se sabe nada sobre el texto y, como cualquier estimación,
puede fallar: una contraseña en su propia línea, sin una clave al lado, se ve
exactamente igual que una salida normal.

Cuando ya dispone del propio valor — leído desde un almacén de secretos, solicitado al usuario,
descifrado — `registerSecret` lo registra y cada enmascarador del proceso
lo censura por identidad a partir de ese momento:

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops/secrets/index';

const secrets = new SecretManager();
const password = await secrets.getRequired('pg');
if (!registerSecret(password)) throw new Error('Database credential cannot be safely redacted');
await $`psql -c '\dt'`.env({ PGPASSWORD: password });
```

El registro abarca todo el proceso y es de solo anexión. La garantía es que la
cadena no aparece en nada que emita este proceso — incluido un
mensaje lanzado en lo profundo de un adaptador que jamás ha oído hablar de almacenes de secretos —
y no se elimina nada, porque una ventana en la que un valor deja de estar
censurado es una ventana en la que se filtra.

Los valores de menos de cuatro caracteres se rechazan, y `registerSecret` devuelve
`false` para que pueda indicarlo: la censura es un reemplazo literal, y
registrar `"ok"` reescribiría cada `ok` en todos los flujos. Sin ningún
secreto registrado, la comprobación cuesta una lectura de propiedad.

## Integración con async/await {#integration-with-asyncawait}

El motor es totalmente compatible con async/await y las API de Promise:

```typescript
// Promise chaining
$`npm test`
  .then(result => console.log('Tests passed'))
  .catch(error => console.error('Tests failed'));

// Promise.all
const [test, lint, build] = await Promise.all([
  $`npm test`,
  $`npm run lint`,
  $`npm run build`
]);

// Promise.race
const fastest = await Promise.race([
  $`fetch-from-cache`,
  $`fetch-from-api`
]);
```

## Extensibilidad {#extensibility}

### Registro de adaptadores {#registering-adapters}

`$.registerAdapter(name, adapter)` existe realmente, pero escribir el adaptador en sí
no es posible actualmente: cada adaptador extiende la clase abstracta `BaseAdapter`,
que no se exporta desde `@xec-sh/core` y depende de varias otras
clases internas (`StreamHandler`, `ProgressReporter`, el filtro de flujo de
enmascaramiento). Hoy no hay una forma compatible de implementar un adaptador personalizado
fuera del paquete — `registerAdapter` existe para que los cuatro adaptadores integrados
se registren a sí mismos, no como un punto de extensión público.

### Escuchas de eventos {#event-listeners}

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => console.log({ command: event.command }));
$.on('command:complete', event => console.log({ duration: event.duration, exitCode: event.exitCode }));
await $`node --version`;
```

## Ejemplos de uso {#usage-examples}

### Pipeline de CI/CD {#cicd-pipeline}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function build(projectDirectory: string) {
  const run = createCallableEngine(new ExecutionEngine({ defaultCwd: projectDirectory }));
  try {
    await run`pnpm install --frozen-lockfile`;
    await run`pnpm build`;
    await run`pnpm test`;
  } finally {
    await run.dispose();
  }
}
```

### Procesamiento de datos {#data-processing}

```typescript
async function processLogs() {
  // Get logs from different sources
  const [app1, app2, db] = await $.parallel.all([
    $.docker({ container: 'app1' })`tail -n 1000 /logs/app.log`,
    $.docker({ container: 'app2' })`tail -n 1000 /logs/app.log`,
    $.ssh({ host: 'db-server', username: 'deploy' })`tail -n 1000 /var/log/mysql/error.log`
  ]);
  
  // Process and aggregate
  const errors = [app1.stdout, app2.stdout, db.stdout]
    .flatMap(output => output.split('\n'))
    .filter(line => line.includes('ERROR'));
  
  // Save results
  await $`echo ${errors.join('\n')} > errors-report.txt`;
}
```

### Monitoreo del sistema {#system-monitoring}

`$.parallel.map()` construye un comando por elemento y los ejecuta con un
límite de concurrencia — su función de retorno debe devolver un `string`, `Command` o
`ProcessPromise`, no un valor calculado arbitrario, y el método en sí
resuelve un `ParallelResult` en lugar de un arreglo con los valores de retorno de
su función de retorno. Recopilar varias métricas distintas por servidor y combinarlas
en un objeto por servidor es, en cambio, un problema simple de mapeo concurrente:

```typescript
async function monitorSystem() {
  const servers = ['web1', 'web2', 'db1'];

  while (true) {
    const metrics = await Promise.all(
      servers.map(async (server) => {
        const ssh = $.ssh({ host: `${server}.local`, username: 'monitor' });

        const cpu = await ssh`top -bn1 | grep "Cpu(s)"`.text();
        const memory = await ssh`free -m | grep "Mem:"`.text();
        const disk = await ssh`df -h | grep "/dev/sda1"`.text();

        return { server, cpu, memory, disk };
      })
    );

    console.table(metrics);
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
}
```

## Conclusión {#conclusion}

El `ExecutionEngine` proporciona una API potente y flexible para la ejecución de comandos en diversos entornos. Sus principales ventajas:

- **Universalidad**: Una única API para todos los entornos
- **Seguridad**: Escape automático y enmascaramiento de datos
- **Rendimiento**: Agrupación de conexiones y almacenamiento en caché
- **Comodidad**: API intuitiva compatible con JavaScript moderno
- **Extensibilidad**: Sistemas de adaptadores y eventos

El motor sirve como base para construir sistemas complejos de automatización, pipelines de CI/CD y herramientas de gestión de infraestructura.
