---
sidebar_position: 4
sidebar_label: "Flujo de trabajo"
title: "Motor de flujo de trabajo DAG"
description: "Tareas asíncronas con dependencias validadas, paso de datos y cancelación"
slug: "/es/docs/ops/workflow"
locale: "es"
canonicalId: "ops/workflow"
canonicalSha256: "af01201b244c79c0"
---

# Motor de flujo de trabajo {#workflow-engine}

`Workflow` ejecuta tareas asíncronas, pasa sus valores de retorno a las tareas dependientes e informa del resultado de cada tarea. Valida nombres duplicados, dependencias desconocidas, ciclos, tiempos de espera y políticas de reintento antes de invocar cualquier tarea.

## Flujo de trabajo básico {#basic-workflow}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => {
    await ctx.exec`pnpm build`;
    return { artifact: 'dist/' };
  })
  .task('test', async ctx => {
    await ctx.exec('pnpm test');
  }, { dependsOn: ['build'] })
  .task('deliver', async ctx => {
    const { artifact } = ctx.taskOutput('build') as { artifact: string };
    await ctx.exec`rsync -az -- ${artifact} deploy@example.com:/srv/app/`;
  }, { dependsOn: ['test'] })
  .run({ env: { NODE_ENV: 'production' } });

console.log(result.success, result.tasks);
```

`ctx.exec` utiliza el motor de ejecución principal. Una plantilla escapa los valores sustituidos; una cadena es código shell de confianza. Ambas formas son asíncronas. Una salida distinta de cero hace fallar la tarea. En 0.12.0, reemplaza lecturas síncronas como `ctx.exec(command).stdout` por `(await ctx.exec(command)).stdout`.

Para inspeccionar una salida distinta de cero esperada, pasa un `Command` normal de Core con `throwOnNonZeroExit: false`:

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('check')
  .task('revision', async ctx => {
    const answer = await ctx.exec({
      command: 'git', args: ['rev-parse', '--verify', 'HEAD'], shell: false,
      throwOnNonZeroExit: false,
    });
    return { initialized: answer.exitCode === 0 };
  }).run();
console.log(result.tasks);
```

Todos los comandos iniciados con `ctx.exec` pertenecen al intento de la tarea. La finalización espera por ellos, incluido un comando cuya promesa no se haya esperado (`await`) por accidente. Un fallo inesperado de un comando invalida ese intento; usa un comando explícito sin lanzamiento de excepciones cuando el fallo sea un resultado esperado.

## Paso de datos {#data-passing}

`ctx.taskOutput(name)` devuelve el valor de una tarea exitosa como `unknown`. Acótalo al contrato compartido por esas tareas. `ctx.vars` es el estado compartido de la aplicación para la ejecución; `ctx.env` expone el entorno y las sobrescrituras declaradas. Estos mecanismos no sustituyen a las declaraciones de dependencias.

Una tarea fallida bloquea a sus descendientes. Una rama independiente aún puede terminar. Una condición `when` falsa produce una tarea omitida sin tratarla como un fallo.

## Ejecución paralela {#parallel-execution}

Las tareas listas con `parallel: true` se ejecutan de forma concurrente; otras tareas listas se ejecutan de forma secuencial. Declarar una dependencia impide que una tarea comience antes de que sus entradas se hayan estabilizado.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('checks')
  .task('install', async ctx => { await ctx.exec`pnpm install --frozen-lockfile`; })
  .task('tests', async ctx => { await ctx.exec`pnpm test`; }, { dependsOn: ['install'], parallel: true })
  .task('types', async ctx => { await ctx.exec`pnpm typecheck`; }, { dependsOn: ['install'], parallel: true })
  .task('build', async ctx => { await ctx.exec`pnpm build`; }, { dependsOn: ['tests', 'types'] })
  .run();
console.log(result.summary);
```

## Ejecución condicional {#conditional-execution}

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('preview')
  .task('inspect', async ctx => { await ctx.exec`git status --short`; }, {
    when: ctx => ctx.env['INSPECT'] === 'true',
  }).run({ env: { INSPECT: 'true' } });
```

## Manejo de errores {#error-handling}

### Manejador global de fallos {#global-failure-handler}

Un manejador `onFailure` configurado se ejecuta una vez después de que las tareas finalicen. Tiene un ámbito de limpieza acotado e independiente, por lo que la cancelación de la ejecución original no impide la limpieza solicitada. Un fallo en este manejador se registra como `failureHandlerError`; no reemplaza el error original de la tarea.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => { await ctx.exec`pnpm build`; })
  .onFailure(async (ctx, error) => {
    ctx.log(`Build failed: ${error.message}`);
  }).run();
console.log(result.failureHandlerError);
```

### Continuar tras error {#continue-on-error}

`continueOnError: true` permite que los dependientes avancen después de una tarea fallida. Su resultado sigue siendo `status: 'failed'` con `continued: true`; el resumen sigue contando el fallo. Una ejecución puede tener éxito con estos fallos explícitamente tolerados. La cancelación nunca se trata como un fallo tolerado.

### Reintentos {#retry}

`retry` es el número máximo de intentos, incluido el primero. Un reintento comienza solo después de que la función callback anterior y sus comandos hayan terminado. Configúralo únicamente para operaciones que sea seguro repetir.

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('network-check')
  .task('probe', async ctx => {
    const response = await fetch('https://example.com/health', { signal: ctx.signal });
    await response.body?.cancel();
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  }, { timeout: 5000, retry: 3 })
  .run();
```

## Cancelación {#cancellation}

Pasa `signal` a `run`. Los comandos de Core heredan esa señal y el plazo límite del intento. Las tareas de función deben pasar `ctx.signal` a su propio trabajo asíncrono y finalizar su limpieza antes de retornar. Un tiempo de espera agotado no hace desaparecer el código JavaScript sin terminar: el ejecutor espera a la función callback y no inicia un reintento mientras siga ejecutándose.
