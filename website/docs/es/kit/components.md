---
title: "Componentes"
description: "Salida de registro, notas, cuadros, indicadores giratorios, barras de progreso y ejecutores de tareas"
slug: "/es/docs/kit/components"
locale: "es"
canonicalId: "kit/components"
canonicalSha256: "705830610748e213"
---

# Componentes {#components}

Los componentes de salida comparten la estética de los indicadores interactivos: una barra guía a la izquierda, símbolos temáticos y Unicode con respaldo ASCII.

## log {#log}

Salida de una sola línea por niveles.

```typescript
import { log } from '@xec-sh/kit';

log.info('Processing...');
log.success('Complete');
log.warn('Caution');
log.error('Failed');
log.step('Step 1');
log.message('Plain line');
```

Cada nivel toma su símbolo del tema (roles `info`, `success`, `warning`, `error`).

## intro / outro / cancel {#intro--outro--cancel}

Abren y cierran un flujo de indicaciones:

```typescript
import { intro, outro, cancel } from '@xec-sh/kit';

intro('create-app');       // title at the top of the flow
// ... prompts ...
outro('Done');             // closing line
// or, on cancellation:
cancel('Operation cancelled.');
```

## note / box {#note--box}

Bloques de mensajes con borde. Ambos aceptan `(message, title?, opts?)`:

```typescript
import { note, box } from '@xec-sh/kit';

note('Remember to commit', 'Reminder');   // rounded, fits content
box('Boxed content', 'Title');            // full-width box
```

## spinner {#spinner}

```typescript
import { spinner } from '@xec-sh/kit';

const s = spinner();
s.start('Loading...');
// ... work ...
s.stop('Done');
```

El objeto resultante: `start(msg)`, `stop(msg)`, `error(msg)`, `cancel(msg)`, `message(msg)` para actualizar el texto durante la ejecución, `clear()` e `isCancelled`.

Opciones:

```typescript
import { spinner } from '@xec-sh/kit';

const controller = new AbortController();
spinner({
  signal: controller.signal,
  enabled: !process.argv.includes('--json'),
  output: process.stderr,
  style: 'circle',        // braille (default) | circle | dots | line | arrow | binary | moon
  indicator: 'timer',     // 'dots' (default) animates dots; 'timer' shows elapsed time
  cancelMessage: 'Stopped',
  errorMessage: 'Failed',
  onCancel: () => controller.abort(),
});
```

`enabled: false` desactiva el renderizado, los temporizadores, la entrada y los listeners del proceso mientras conserva los métodos del indicador. Úsalo para comandos silenciosos y de salida legible por máquina.

Las animaciones personalizadas pasan `frames: string[]` y `delay: number` directamente. La salida en tuberías (pipe) y CI usa progreso de solo anexado con un latido periódico. `accessible: true` también selecciona texto plano de solo anexado para un terminal. Pasa `input`, `output` y `signal` para conectar el indicador con su operación propietaria. `stop` informa de éxito, `error` informa de fallo y `cancel` informa de cancelación. Cada finalización restaura el terminal y elimina sus listeners.

## progress {#progress}

Una barra de progreso con el ciclo de vida del spinner más `advance`:

```typescript
import { progress } from '@xec-sh/kit';

const bar = progress({ max: 100, size: 40, style: 'heavy' });  // light | heavy | block
bar.start('Downloading');
bar.advance(30);                  // +30 of max
bar.advance(20, 'Still going');   // step and new message
bar.stop('Downloaded');
```

## tasks {#tasks}

Ejecuta una lista de funciones, cada una detrás de su propio spinner:

```typescript
import { tasks } from '@xec-sh/kit';

await tasks([
  {
    title: 'Installing dependencies',
    task: async (message) => {
      // message('...') updates the spinner line
      await $`pnpm install --frozen-lockfile`.quiet();
      return 'Installed';          // becomes the completion message
    },
  },
  {
    title: 'Optional verification',
    enabled: false,
    task: async () => { await $`pnpm typecheck`.quiet(); },
  },
]);
```

## taskLog {#tasklog}

Un bloque de registro en vivo bajo un título que se contrae cuando la tarea termina: la salida se muestra mientras se ejecuta y se conserva un resumen al finalizar:

```typescript
import { taskLog } from '@xec-sh/kit';

const t = taskLog({ title: 'Running tests', limit: 10 });  // show last 10 lines
t.message('test one passed');
t.message('test two passed');
t.success('Tests passed');       // collapses the log; pass { showLog: true } to keep it
// t.error('Tests failed');      // failure keeps the log visible by default
```

En CI, en una tubería o en modo accesible, cada mensaje se emite inmediatamente y la finalización añade su resultado una vez. `limit` acota la ventana gráfica en vivo del terminal. `retainLog` conserva las líneas anteriores de la ventana gráfica para el informe final del terminal.

```typescript
import { taskLog } from '@xec-sh/kit';

const task = taskLog({ title: 'Build', output: process.stderr });
const compile = task.group('TypeScript');
compile.message('Compil', { raw: true });
compile.message('ed 12 modules\n', { raw: true });
compile.success('Types checked');
task.success('Build complete');
```

Los fragmentos sin procesar se unen dentro de su grupo. Los comandos de terminal en títulos y datos se eliminan mientras se conserva el estilo de visualización. La salida accesible también elimina el estilo.

## stream {#stream}

Escribe un iterable asíncrono en el terminal como salida con el estilo de los indicadores interactivos — útil para canalizar la salida de un proceso con el aspecto del kit:

```typescript
import { stream } from '@xec-sh/kit';

async function* lines() {
  yield 'Build started\n';
  yield 'Build finished\n';
}

await stream.info(lines(), { output: process.stderr, withGuide: false, spacing: 0 });
```

`stream.message`, `info`, `success`, `step`, `warn`/`warning` y `error` aceptan las mismas opciones de salida, guía, espaciado y accesibilidad que `log`. Cada fragmento es texto, así que incluye caracteres de nueva línea donde se pretenda un salto de línea. La salida también se ajusta al ancho del destino preservando grafemas Unicode y el estilo dividido entre fragmentos.

La promesa devuelta espera a las escrituras en el destino y rechaza los errores de origen o destino. Una salida anticipada cierra el iterador de origen. La cancelación se comprueba entre fragmentos de entrada, así que pasa la misma `AbortSignal` a los productores que puedan esperar en E/S. Las cargas de cadenas de control se descartan de forma incremental usando memoria acotada.

## Véase también {#see-also}

- [Indicadores interactivos](./prompts.md)
- [Tablas](./table.md)
- [Colores y temas](./theming.md)
