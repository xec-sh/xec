---
sidebar_position: 1
title: "Resumen del destino local"
description: "Ejecución local de comandos y gestión del entorno de shell"
slug: "/es/docs/targets/local/overview"
locale: "es"
canonicalId: "targets/local/overview"
canonicalSha256: "5dce1d8c754fe0a2"
---

# Resumen del destino local {#local-target-overview}

Los destinos locales ejecutan comandos directamente en la máquina que ejecuta el script, a través de la API `node:child_process` compatible con Node, Bun y Deno. Es el destino predeterminado: no se requiere ninguna configuración para utilizarlo.

```typescript
import { $ } from '@xec-sh/core';

const greeting = await $`echo "Hello, World!"`.text();
console.log(greeting); // "Hello, World!"
```

## Configuración del destino {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash   # optional: path to a shell binary, or false to skip the shell
    env:
      NODE_ENV: development
    cwd: /project
```

Todos los campos son opcionales; `local` también acepta `timeout`, `encoding`, `maxBuffer` y `throwOnNonZeroExit`. `shell` admite un booleano o la ruta a un único ejecutable — no puede llevar argumentos adicionales (consulte [Configuración de shell](./shell-config.md)).

## Modelo de ejecución {#execution-model}

`LocalAdapter` utiliza una única implementación de procesos en Node, Bun y Deno. Seleccione el entorno de ejecución iniciando el script con ese ejecutable. Xec 0.12 elimina `preferBun` y `forceImplementation`; la ruta separada de Bun no implementaba el contrato completo de cancelación y salida.

Las opciones a nivel de sistema operativo se configuran al crear el motor:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,
      gid: 1000,
      killSignal: 'SIGTERM',
      forceKillAfterDelay: 1000,
    },
  },
});
```

`uid` y `gid` aplican en Unix. La cancelación, la terminación del árbol de procesos, los límites de salida y la finalización siguen el mismo ciclo de vida en todos los entornos de ejecución admitidos. Una cancelación local completada informa `aborted: true`, independientemente del código de salida o señal nativos.

## Variables de entorno {#environment-variables}

Los comandos heredan `process.env`; cualquier valor pasado en `env` se superpone por clave: no hay forma de ejecutar un comando con un entorno completamente vacío.

```typescript
await $`echo $HOME`; // current HOME

await $.env({ NODE_ENV: 'production' })`npm run build`; // persists on the returned engine

await $.with({ env: { DEBUG: 'app:*' } })`node app.js`; // this command only
```

## Directorio de trabajo {#working-directory}

```typescript
$.pwd();                       // directory the engine currently uses
const proj = $.cd('/project'); // returns a new engine rooted there
await proj`npm install`;

await $`pwd`.cwd('/tmp'); // override for a single command -> /tmp

import { within } from '@xec-sh/core';
await within('/project', async () => {
  await $`npm install`;
  await $`npm test`;
}); // reverts afterward
```

## Lectura de la salida {#reading-output}

```typescript
const result = await $`ls -la`;
result.stdout;  // string
result.stderr;  // string
result.stdall;  // stdout and stderr merged in the order they arrived
result.exitCode;
result.ok;      // exitCode === 0 && no signal
```

Lectores de conveniencia, disponibles directamente en el comando pendiente:

```typescript
await $`echo hi`.text();          // trimmed stdout
await $`echo '{"a":1}'`.json();
await $`printf 'a\nb\n'`.lines(); // ['a', 'b']
```

La salida binaria necesita el método `.buffer()` del resultado esperado, que devuelve los bytes exactos escritos en lugar de una cadena recodificada:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

Transmita un comando de larga duración línea por línea mientras se ejecuta:

```typescript
for await (const line of $`tail -f app.log`) {
  console.log(line);
}
```

Redirija la salida hacia otro comando o hacia un flujo:

```typescript
await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`npm install`.pipe(process.stdout);

import { createWriteStream } from 'node:fs';
await $`echo content`.pipe(createWriteStream('output.txt'));
```

Proporcione entrada:

```typescript
await $.with({ stdin: 'hello\n' })`cat`;

import { createReadStream } from 'node:fs';
await $.with({ stdin: createReadStream('input.txt') })`wc -l`;
```

## Acceso al proceso en vivo {#live-process-access}

`` $`cmd` `` es perezoso: nada se ejecuta hasta que se espera con `await`, se inicia o se lee alguno de los accesores en vivo siguientes.

```typescript
const p = $`sleep 100`;
p.start(); // begins running, without awaiting

const handle = await p.spawned; // resolves once the process exists
p.pid;     // process id (starts the command if it hasn't already)
p.child;   // ProcessHandle: pid, stdin, stdout, stderr, kill()

p.stdin.write('input\n'); // writable immediately; buffered until the process exists
p.stdin.end();

p.kill('SIGTERM'); // signals the whole process tree, not just the direct child
await p.nothrow();
```

En POSIX, un comando se ejecuta en su propio grupo de procesos de forma predeterminada (`detached: true` salvo que se anule), y `.kill()` envía la señal a ese grupo más cualquier descendiente que haya escapado de él: un envoltorio de shell como `sh -c 'node server.js'` no puede dejar huérfano lo que inició.

## Tiempos límite {#timeouts}

```typescript
await $`npm install`.timeout(60000);
await $`npm install`.timeout('60s');
```

Los comandos agotan su tiempo límite tras 30 segundos de forma predeterminada. Un tiempo límite agotado rechaza con `TimeoutError` y termina el árbol de procesos usando `killSignal` del adaptador (`SIGTERM` por defecto, configurado al construir el motor como se muestra arriba).

## Errores {#errors}

Un código de salida distinto de cero lanza `CommandError` (`exitCode`, `signal`, `stdout`, `stderr`, `command`, `duration`) de forma predeterminada. Desactive este comportamiento por comando con `.nothrow()`:

```typescript
const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

Consulte [Solución de problemas](./troubleshooting.md) para ver significados de códigos de salida y fallos comunes.

## Documentación relacionada {#related-documentation}

- [Configuración de shell](./shell-config.md) - selección de shell, entrecomillado y dialectos
- [Solución de problemas locales](./troubleshooting.md) - problemas comunes y soluciones
- [Motor de ejecución](../../core/execution-engine/overview.md) - arquitectura principal de ejecución
- [API del adaptador local](../../core/execution-engine/adapters/local-adapter.md) - referencia de API
