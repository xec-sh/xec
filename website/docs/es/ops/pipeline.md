---
sidebar_position: 3
sidebar_label: "Pipeline"
title: "Motor de pipelines CI/CD"
description: "Ejecución de pasos secuencial y paralela con la clase Pipeline"
slug: "/es/docs/ops/pipeline"
locale: "es"
canonicalId: "ops/pipeline"
canonicalSha256: "5a4ca4271de47010"
---

# Motor de pipelines {#pipeline-engine}

Defina pipelines de CI/CD multipaso con grafo acíclico dirigido (DAG) de dependencias, compilaciones en matriz, ejecución condicional y reintentos.

## Pipeline básico {#basic-pipeline}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .env({ NODE_ENV: 'test' })
  .step('install', { run: 'pnpm install' })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['lint', 'test'] })
  .run();

console.log(result.summary); // { total: 4, passed: 4, failed: 0, skipped: 0 }
```

## Características {#features}

### Dependencias {#dependencies}
Los pasos se ejecutan únicamente cuando sus dependencias finalizan:

```typescript
import { Pipeline } from '@xec-sh/ops';

await Pipeline.create('build')
  .step('a', { run: 'echo a' })
  .step('b', { run: 'echo b', dependsOn: ['a'] })
  .step('c', { run: 'echo c', dependsOn: ['a'] })  // b and c can run in parallel
  .step('d', { run: 'echo d', dependsOn: ['b', 'c'] }) // waits for both
  .run({}, { concurrency: 2 });
```

### Compilaciones en matriz {#matrix-builds}
Ejecute el mismo paso para cada combinación de parámetros. Los valores de la matriz se convierten en variables de entorno. Seleccione explícitamente el entorno de ejecución o destino remoto correspondiente en el comando cuando una variante necesite una versión de Node o un sistema operativo distinto.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('test', {
    run: 'pnpm test',
    matrix: {
      node: ['22', '24'],
      os: ['linux', 'macos'],
    },
  })
  // Creates four parameter combinations on the current executor.
  .run();
```

### Entorno del comando {#command-environment}

Por defecto, los comandos reciben las variables declaradas en el pipeline, la ejecución, la variante de matriz, el paso y el comando, en ese orden. Utilice el `env` de un paso para pasar un valor a un destino SSH. Los comandos locales también heredan el entorno del proceso local. Las condiciones y los pasos de función se ejecutan localmente y pueden leer las variables del host mediante `ctx.env`.

La **API de 0.13.0** añade `envMode: 'replace'` a un objeto `Command` local. Solo se pasa al proceso hijo el `env` de ese comando; omitir `env` significa un mapa vacío. Se excluyen las variables de pipeline/ejecución/matriz/paso, los valores predeterminados del motor, las variables ambientales y las adiciones a PATH de `preferLocal`. Proporcione `PATH` explícitamente cuando resuelva ejecutables por nombre. Una shell o herramienta lanzada puede crear sus propias variables; esto controla la entrada del proceso, no un entorno aislado del sistema operativo. Los adaptadores remotos rechazan el reemplazo en lugar de afirmar que limpian el entorno de una sesión SSH, contenedor o pod. Esta es una opción de comando de biblioteca, no un campo de tarea YAML. El comportamiento de combinación predeterminado no cambia.

### Ejecución condicional {#conditional-execution}
Omita pasos según condiciones en tiempo de ejecución:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('deploy', {
    run: 'pnpm deploy',
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'feature' }); // skipped
```

### Reintentos {#retry}
En el código fuente actual, Xec valida todos los pasos antes de iniciar la ejecución. Indique un entero positivo dentro del rango seguro de JavaScript para el número de intentos, un entero positivo en milisegundos para el tiempo de espera del paso y un retardo mayor o igual a cero entre intentos. El valor de `run.timeout` del comando prevalece sobre el tiempo de espera del paso y admite duraciones de Core como `'1.5s'`. Si lo establece en cero, desactiva el límite de tiempo del comando. Tanto el tiempo de espera como el retardo tienen un máximo de 2 147 483 647 ms.

Reintente únicamente pasos cuyos efectos sea seguro repetir. Esta política repite un paso fallido; no reconcilia un efecto remoto anterior incierto:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('e2e', {
    run: 'pnpm test:e2e',
    retry: { maxAttempts: 3, delay: 5000 },
  })
  .run();
```

### Continuar tras error {#continue-on-error}
Utilice `continueOnError` solo cuando el fallo sea aceptable. Un paso con esta opción puede ejecutarse tras una dependencia fallida. Si sus propios intentos fallan, el pipeline registra `continued: true` junto con el error y trata el paso como exitoso para las comprobaciones de dependencias. La cancelación sigue deteniendo la ejecución.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('lint', {
    run: 'pnpm lint',
    continueOnError: true,
  })
  .run();
```

### Pasos de función {#function-steps}
Utilice funciones de TypeScript en lugar de comandos de shell:

```typescript
import * as fs from 'node:fs/promises';
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('validate', {
    run: async (ctx) => {
      const config = JSON.parse(await fs.readFile('config.json', { encoding: 'utf8', signal: ctx.signal }));
      if (!config.version) throw new Error('Missing version');
    },
  })
  .run();
```

## Contexto {#context}

El contexto del pipeline está disponible en las condiciones y los pasos de función:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('release')
  .env({ CI: 'true' })
  .step('deploy', {
    run: async (ctx) => {
      console.log(ctx.env['CI']);        // 'true'
      console.log(ctx.branch);        // from run() options
      console.log(ctx.outputs);       // step outputs
    },
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'main', commit: 'abc123' });
```

## Ejecución observable y cancelable {#observable-cancellable-execution}

Los comandos utilizan el motor asíncrono de Xec. Establezca `concurrency` explícitamente para ejecutar grupos de pasos independientes en paralelo; su valor predeterminado es uno. Las variantes de matriz comparten el espacio de su grupo y se ejecutan secuencialmente. El grafo completo se valida antes de la ejecución: los nombres duplicados, las dependencias desconocidas y los ciclos son errores.

```typescript
import { Pipeline } from '@xec-sh/ops';

const controller = new AbortController();
const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck' })
  .step('tests', { run: 'pnpm test' })
  .run({}, {
    concurrency: 2,
    signal: controller.signal,
    outputLimit: 64 * 1024,
    onEvent: async (event) => {
      // step-start, step-output and step-complete, with timestamps and attempts.
      // Await your journal here: observer failures cancel and reject the run.
      console.log(event);
    },
  });
console.log(result.status); // success | failed | cancelled
```

Cada paso conserva una cola de salida UTF-8 acotada por flujo; `outputTruncated` indica si se omitió contenido. Los observadores de flujo reciben todos los fragmentos con contrapresión. Un comando verboso no falla simplemente porque su registro retenido esté lleno. Persista o censure la salida en el host según su propia política.

**En el código fuente actual**, un paso fallido propaga omisiones a través de los dependientes declarados antes que él. La cola retenida contiene solo caracteres completos y puede quedar vacía cuando el carácter final supera el límite de bytes. Los dos flujos de salida pueden notificar a los observadores simultáneamente. La finalización del paso espera a ambos flujos y a sus devoluciones de llamada pendientes, incluso si un flujo se cierra prematuramente. El primer error de observador rechaza la ejecución.

El observador de finalización recibe una instantánea. Modificarla no altera la salida registrada ni las comprobaciones de dependencias. Si se solicita la cancelación mediante el contexto o las opciones de ejecución mientras Xec espera a que termine el observador de `step-start`, ese intento no se inicia.

Los comandos de cadena utilizan una shell. Un objeto `Command` usa de forma predeterminada la ejecución directa, por lo que debe usar `{ command: process.execPath, args: ['script.mjs', userInput] }` cuando los valores deban permanecer como datos. `execute` puede proporcionar el motor Xec existente del host.

Cuando el host devuelve un resultado completo de Core, el código fuente actual comprueba `ok`, `signal` y `aborted` además del código de salida. El paso conserva la señal de terminación incluso si un flujo de salida se cierra antes de tiempo. Si un comando informa de una cancelación, el pipeline no reintenta el paso ni continúa como si hubiera tenido éxito. El campo `signal` del propio objeto `Command` se aplica antes de iniciar el comando, durante su ejecución y durante toda la espera entre intentos. Solicitar la cancelación mediante esa señal cancela el paso y permite que se sigan ejecutando los pasos independientes.

La cancelación detiene la admisión de nuevos pasos y espera a los ejecutores activos. Los pasos de función deben cooperar con `ctx.signal`; una función JavaScript no puede terminarse de forma forzada y segura dentro de su host. Para scripts escritos por el usuario, utilice la API de proceso separado descrita más abajo. La cancelación remota envía una señal al canal SSH; no puede garantizar que un trabajo remoto que se haya convertido en demonio o ignore señales se haya detenido. Verifique su estado antes de reintentar efectos. Los reintentos requieren pasos idempotentes. `cache` sigue siendo un campo reservado y no almacena en caché la ejecución.

## Scripts de TypeScript en un proceso separado {#typescript-scripts-in-a-separate-process}

```typescript
import { Pipeline, prepareScript } from '@xec-sh/ops';

const script = await prepareScript(
  'const result = await $target`uname -s`; console.log(result.stdout);',
  { cwd: process.cwd(), params: { environment: 'staging' } },
);
try {
  const result = await Pipeline.create('inspect')
    .step('script', { run: script.command, timeout: 30_000 })
    .run();
  if (!result.success) throw new Error(result.steps[0]?.stderr);
} finally {
  await script.dispose();
}
```

`prepareScript` compila TypeScript mediante el cargador existente y proporciona un comando para Xec, sin evaluar el código fuente en el invocador. Los scripts reciben `$`, `$target`, `params`, `args`, `argv`, `__filename` y `__dirname`. `$` se dirige al host local. Con `target: { type: 'ssh', host, username, hostKeyChecking: 'strict' }`, `$target` se dirige a ese host SSH, mientras que la orquestación del script y las operaciones en el sistema de archivos JavaScript permanecen locales.

El código fuente se guarda en un directorio temporal privado bajo `cwd`, lo que permite la resolución habitual de módulos del proyecto. Las dependencias ya deben estar instaladas. Llame siempre a `dispose()` después de que el comando finalice, incluida la cancelación; un fallo del host puede dejar su directorio temporal para limpieza administrativa. Los parámetros y las credenciales SSH viajan a través de stdin, no como argumentos de comando. No se crea ningún archivo de credenciales. Esto es aislamiento de procesos, **no un entorno aislado de seguridad**: el script tiene la autoridad del usuario del sistema operativo que lo invoca. El código escrito por agentes o no confiable requiere un entorno aislado externo y un límite de ejecución autorizado por separado.
