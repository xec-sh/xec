---
sidebar_position: 3
title: "Solución de problemas del objetivo local"
description: "Problemas comunes y soluciones para la ejecución local de comandos"
slug: "/es/docs/targets/local/troubleshooting"
locale: "es"
canonicalId: "targets/local/troubleshooting"
canonicalSha256: "be030a803a13e634"
---

# Solución de problemas del objetivo local {#local-target-troubleshooting}

## Comando no encontrado {#command-not-found}

Con el shell predeterminado (`shell: true`), un comando faltante no es una excepción de JavaScript: el shell se ejecuta, no encuentra el comando y sale con código 127:

```typescript
import { CommandError } from '@xec-sh/core';

try {
  await $`does-not-exist`;
} catch (error) {
  if (error instanceof CommandError) {
    error.exitCode; // 127
    error.stderr;   // "...: does-not-exist: command not found" (wording varies by shell)
    error.message;  // already includes "127 (command not found)"
  }
}
```

`CommandError` busca los códigos de salida comunes y añade su significado al mensaje, de modo que no necesitas tu propia tabla de consulta para los más frecuentes (127, 126, 137, 139, ...; la lista completa está [más abajo](#exit-codes)).

```typescript
const path = await $.which('command-name');       // null if not found
await $.env({ PATH: `/usr/local/bin:${process.env.PATH}` })`command-name`;
await $`/usr/local/bin/command-name`;              // full path
```

En macOS, los binarios de Homebrew bajo `/opt/homebrew/bin` son un caso común del mismo problema si ese directorio aún no está en `PATH`. Un script descargado también puede requerir que se elimine su atributo de cuarentena antes de ejecutarse: `` await $`xattr -d com.apple.quarantine ./script.sh` ``.

## Permiso denegado {#permission-denied}

El código de salida 126 significa que el archivo existe pero no es ejecutable:

```typescript
await $`chmod +x ./script.sh`;
await $`./script.sh`;

// Or invoke the interpreter directly, which doesn't need +x
await $`bash script.sh`;
```

## El directorio de trabajo no existe {#working-directory-does-not-exist}

```typescript
import { existsSync, mkdirSync } from 'node:fs';

if (!existsSync('/project')) mkdirSync('/project', { recursive: true });
await $.cd('/project')`npm install`;
```

Un `cwd` que no existe falla cuando se lanza el proceso, no antes: el error aparece como un fallo al crear el proceso en lugar de un error específico de "directorio incorrecto".

## Errores de sintaxis del shell {#shell-syntax-errors}

La sintaxis exclusiva de Bash (`[[ ]]`, arrays) falla bajo `/bin/sh`. Consulta [Portabilidad](./shell-config.md#portability) para ver los equivalentes compatibles con POSIX.

## Variables de entorno {#environment-variables}

Los comandos siempre heredan `process.env`; `env` superpone claves adicionales encima —no hay forma de iniciar un comando con un entorno completamente vacío—.

```typescript
await $`echo $HOME`;                            // inherited
await $.env({ MY_VAR: 'value' })`echo $MY_VAR`;  // added
```

Si falta una variable que esperabas, comprueba que sobreviva al inicio del shell; consulta [Archivos de inicio](./shell-config.md#startup-files).

## Búfer y codificación {#buffer-and-encoding}

Configura `maxBuffer` a nivel de proceso, o en un motor derivado para los comandos que necesiten un límite distinto:

```typescript
import { $, configure } from '@xec-sh/core';

configure({ maxBuffer: 100 * 1024 * 1024 });   // every command after this

const generous = $.with({ maxBuffer: 500 * 1024 * 1024 });
await generous`pg_dump mydb`;                   // only this one
```

`encoding` sigue siendo a nivel de motor: configúralo mediante `configure()`.

Superar `maxBuffer` (por defecto 10MB) mata el proceso y rechaza la promesa con `MaxBufferExceededError`, conservando todo lo que se recopiló antes del corte:

```typescript
import { MaxBufferExceededError } from '@xec-sh/core';

try {
  await $`cat huge-file`;
} catch (error) {
  if (error instanceof MaxBufferExceededError) {
    error.limit;          // bytes
    error.partialStdout;  // output collected before the kill
  }
}
```

`result.stdout` siempre es texto decodificado, lo que implica pérdida de datos para bytes arbitrarios. Para salida binaria, lee `.buffer()` sobre el resultado esperado en su lugar: devuelve los bytes exactos escritos:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

## Tiempos de espera {#timeouts}

Los comandos agotan el tiempo de espera tras 30 segundos por defecto:

```typescript
await $`slow-command`.timeout(0);      // disable
await $`slow-command`.timeout('5m');   // duration string
await $`slow-command`.timeout(300000); // same, in milliseconds

import { TimeoutError } from '@xec-sh/core';

try {
  await $`potentially-slow-command`.timeout(5000);
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
}
```

Un tiempo de espera agotado mata todo el árbol de procesos (ver más abajo), utilizando la `killSignal` del adaptador —configurada una sola vez al crear el motor (por defecto `SIGTERM`)—, no el segundo argumento de `.timeout(duration, signal)`, que la ejecución local no consulta.

## Matar un comando y sus hijos {#killing-a-command-and-its-children}

Los comandos locales se ejecutan en su propio grupo de procesos por defecto. `.kill()` —ya sea llamado directamente, por un tiempo de espera agotado o por desbordamiento de `maxBuffer`— envía la señal a todo ese grupo más cualquier descendiente que haya escapado de él, de modo que un envoltorio de shell (`sh -c 'node server.js'`) no puede dejar huérfano lo que inició:

```typescript
const p = $`long-running-build`;
process.on('SIGINT', () => p.kill('SIGTERM'));
```

## Códigos de salida {#exit-codes}

`CommandError.exitCode` es el código de salida sin procesar; el mensaje de error ya explica los más comunes:

| Código | Significado |
|------|---------|
| 2 | uso incorrecto de comandos internos del shell |
| 126 | encontrado pero no ejecutable |
| 127 | comando no encontrado |
| 130 | SIGINT (Ctrl-C) |
| 134 | SIGABRT |
| 137 | SIGKILL, a menudo una terminación por falta de memoria (OOM) |
| 139 | fallo de segmentación |
| 141 | SIGPIPE, el lector cerró antes de tiempo |
| 143 | SIGTERM |

## Tipos de error {#error-types}

| Clase | Se lanza cuando |
|-------|-------------|
| `CommandError` | código de salida distinto de cero — tiene `.exitCode`, `.signal`, `.stdout`, `.stderr`, `.command`, `.duration` |
| `TimeoutError` | transcurrió `.timeout()` |
| `MaxBufferExceededError` | stdout/stderr superó `maxBuffer` |
| `AdapterError` | el proceso no pudo iniciarse en absoluto (`cwd` incorrecto, ruta de shell incorrecta, ...) |

Todos ellos extienden `ExecutionError`, que lleva una propiedad estable `.kind` (p. ej. `'command-failed'`, `'timeout'`) para ramificaciones que no dependan de la redacción del mensaje, y una bandera `.recoverable`.

```typescript
import { CommandError, TimeoutError } from '@xec-sh/core';

try {
  await $`deploy.sh`;
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
  else if (error instanceof CommandError) { /* ... */ }
  else throw error;
}
```

Omite las excepciones por completo con `.nothrow()`:

```typescript
const result = await $`deploy.sh`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## Depuración de un comando {#debugging-a-command}

Muestra cada comando mientras se ejecuta:

```typescript
$.verbose = true; // writes "$ <command>" to stderr, credentials masked
```

`result.stdall` entrega stdout y stderr combinados en el orden en que llegaron realmente —útil cuando lo que importa es qué paso registró una línea determinada, algo que las cadenas separadas `stdout`/`stderr` pierden—:

```typescript
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

Escucha eventos del ciclo de vida del comando, por ejemplo para registrar todo lo que ejecuta un script:

```typescript
$.on('command:start', ({ command, cwd }) => console.log('>', command, cwd));
$.on('command:complete', ({ command, exitCode, duration }) =>
  console.log('<', command, exitCode, `${duration}ms`));
$.on('command:error', ({ command, error }) => console.error('!', command, error));
```

El mensaje de error de un comando fallido ya indica dónde se llamó (`at file.ts:42`), por lo que no hace falta construir tu propio seguimiento de la pila de llamadas.

Para un comando que necesites observar mientras se ejecuta en lugar de después de que termine, consulta [acceso en vivo al proceso](./overview.md#live-process-access): `.spawned`, `.child` y `.pid` ofrecen flujos reales de stdout/stderr y un pid sin esperar a que finalice.

## Documentación relacionada {#related-documentation}

- [Descripción general local](./overview.md) - fundamentos de ejecución local
- [Configuración del shell](./shell-config.md) - configuración del shell y comillas
- [Manejo de errores](../../scripting/patterns/error-handling.md) - patrones de manejo de errores
- [Guía de depuración](../../guides/development/debugging.md) - depuración avanzada
