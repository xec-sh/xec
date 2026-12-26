---
title: "Creación de comandos personalizados"
description: "Cómo añadir comandos específicos del proyecto en .xec/commands"
slug: "/es/docs/commands/custom/creating-commands"
locale: "es"
canonicalId: "commands/custom/creating-commands"
canonicalSha256: "714b83351ff4258b"
---

# Creación de comandos personalizados {#creating-custom-commands}

Utilice un comando de proyecto cuando una operación necesite sus propios argumentos, validación y ayuda. Colóquelo en `.xec/commands/` e invóquelo como `xec <name>`. Utilice una tarea para una secuencia configurada, o un script en TypeScript para un programa reutilizable; un comando personalizado no requiere un segundo ejecutor de CLI.

## Estructura del comando {#command-structure}

Un archivo de comando exporta una función que recibe el programa [Commander](https://github.com/tj/commander.js) de la CLI y se registra en él:

```typescript
// .xec/commands/greet.ts
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('greet [name]')
    .description('Print a greeting')
    .allowUnknownOption(false)
    .allowExcessArguments(false)
    .option('-u, --uppercase', 'Shout it')
    .action(async (name = 'World', options: { uppercase?: boolean }) => {
      const greeting = `Hello, ${name}!`;
      log.success(options.uppercase ? greeting.toUpperCase() : greeting);
    });
}
```

```bash
xec greet Alice --uppercase
# HELLO, ALICE!
```

La exportación puede llamarse `command`, `setup` o ser la exportación por defecto; el cargador acepta las tres opciones. El nombre registrado debe coincidir con el nombre del archivo descubierto (o con su nombre anidado). TypeScript se transforma bajo demanda; al importar un comando solo debe registrarse su esquema. Coloque los efectos dentro de su acción para que la ayuda y el descubrimiento sigan siendo seguros. Instale `commander` como dependencia de desarrollo para el tipo `Command` utilizado en estos ejemplos.

El cargador de la versión 0.13.0 conserva el directorio original para las importaciones anidadas de TypeScript, incluidas las importaciones realizadas posteriormente por una acción. Requiere los hooks de módulos síncronos de Node (Node 22.15 o posterior con esa API; la CLI requiere Node 22.18). En cambio, la versión 0.12.0 de npm reubica una entrada transformada en `.xec/.tmp/`, por lo que las importaciones relativas e `import.meta.url` pueden apuntar a una ubicación incorrecta. Esta corrección está disponible en la versión 0.13.0.

## Qué puede utilizar un comando {#what-a-command-can-use}

### Globales de script — sin importaciones {#script-globals--no-imports}

Todas las variables globales disponibles para los scripts de `xec run` están disponibles dentro de un comando: `$`, `kit`, `log`, `prism`, `glob`, `fs`, `retry`, `sleep`, `within`, `yaml` y el resto. Consulte [Contexto de ejecución](../../scripting/basics/execution-context.md) para ver la lista completa.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program.command('source-count')
    .description('Count project TypeScript source files')
    .allowExcessArguments(false)
    .action(async () => {
      const files = await glob(['src/**/*.ts']);
      log.info(`${files.length} TypeScript files`);
    });
}
```

### Importaciones tipadas — incluso en un proyecto vacío {#typed-imports--even-in-a-bare-project}

Para disponer de IntelliSense y dependencias explícitas, importe los paquetes de forma estática. En la CLI de Node compatible, `@xec-sh/core`, `@xec-sh/ops`, `@xec-sh/kit` y `@xec-sh/loader` son dependencias incluidas y se proporcionan a su comando cuando el proyecto no las ha instalado. Un proyecto que *sí* haya instalado una —para fijar una versión— conserva su propia copia: la resolución habitual siempre prevalece. Instale los paquetes en el proyecto cuando necesite tipos para el editor o una versión de tiempo de ejecución fijada. Otras importaciones de terceros deben estar declaradas e instaladas por el proyecto.

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';
import type { ExecutionResult } from '@xec-sh/core';

export function command(program: Command) {
  program
    .command('status')
    .description('Show git status, typed')
    .action(async () => {
      const result: ExecutionResult = await $`git status --short`;
      log.info(`${result.lines().length} changed files`);
    });
}
```

### Destinos {#targets}

El motor controla la ejecución remota y su política de transporte. Realice una vista previa antes de crear el motor o ejecutar cualquier comando; un indicador por sí solo no hace que una acción sea segura para previsualizar. Este ejemplo de solo lectura requiere una huella digital de clave de host verificada de forma independiente y un agente SSH:

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';

export function command(program: Command) {
  program.command('check-host <host>')
    .description('Read uptime from a verified SSH host')
    .requiredOption('--host-key <fingerprint>', 'Verified SHA256 host fingerprint')
    .option('--username <name>', 'Remote account', 'deploy')
    .option('--dry-run', 'Print the target without connecting')
    .allowExcessArguments(false)
    .action(async (host: string, options: { hostKey: string; username: string; dryRun?: boolean }) => {
      if (options.dryRun) {
        log.info(`Would read uptime from ${options.username}@${host}`);
        return;
      }
      const remote = $.ssh({ host, username: options.username,
        expectedHostFingerprint: options.hostKey, agent: process.env.SSH_AUTH_SOCK });
      const result = await remote`uptime`.timeout(10_000);
      log.info(result.stdout.trim());
    });
}
```

Un despliegue necesita además el contrato de artefactos, propiedad y recuperación de la aplicación. Subir un directorio y reiniciar un proceso no constituye un despliegue transaccional. Reutilice la API de despliegue propietaria en lugar de incrustar un protocolo de publicación independiente en una acción de la CLI.

### Configuración del proyecto {#project-configuration}

La configuración que utiliza el resto de la CLI está a una importación de distancia:

```typescript
import type { Command } from 'commander';
import { ConfigurationManager } from '@xec-sh/ops';

export function command(program: Command) {
  program
    .command('hosts')
    .description('List configured SSH targets')
    .action(async () => {
      const config = await new ConfigurationManager().load();
      const hosts = config.targets?.hosts ?? {};
      for (const name of Object.keys(hosts)) {
        log.info(name);
      }
    });
}
```

## Descubrimiento {#discovery}

Xec busca archivos de comandos en:

1. `.xec/commands/` y `.xec/cli/` en el directorio actual
2. `.xec/commands/` en directorios superiores, hasta tres niveles
3. Directorios en `XEC_COMMANDS_PATH`, separados por el delimitador de rutas de la plataforma (`:` en Unix, `;` en Windows en el código fuente actual; npm 0.12.0 divide por `:`)

Se registran los archivos con extensiones `.js`, `.mjs`, `.ts` y `.tsx`; se omiten los archivos `.test.*`, `.spec.*` y los archivos que comienzan por punto. Un comando dinámico con el mismo nombre que uno integrado lo reemplaza.

### Comandos anidados {#nested-commands}

Los subdirectorios se convierten en nombres separados por dos puntos:

:::filetree{title=".xec/commands/"}
- `db/`
  - `migrate.ts` — xec db:migrate
  - `backup.ts` — xec db:backup
- `cache/`
  - `clear.ts` — xec cache:clear
:::
## Descripciones y alias sin ejecución {#descriptions-and-aliases-without-execution}

`xec --help` debe imprimir una línea por comando sin ejecutar cada archivo de comando; cargarlos todos ejecutaría una transformación de TypeScript y todo lo que importe cada archivo solo para imprimir una frase. Por ello, el descubrimiento *lee* el archivo y toma:

1. El primer argumento literal `.description('...')`, o una propiedad literal `description: '...'`
2. En su defecto, la primera línea de un comentario `/** ... */` que abre el archivo
3. En su defecto, un comentario de línea `// Description: ...`

Los alias funcionan del mismo modo: las cadenas literales de `.alias('...')` y `.aliases([...])` se respetan antes de que el archivo llegue a cargarse, por lo que `xec dep` encuentra su comando `deploy`. Una descripción o un alias *calculados* en tiempo de ejecución son invisibles hasta que el comando se invoca realmente: manténgalos literales.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('deploy')
    .alias('dep')                       // found without executing the file
    .description('Deploy the app')      // ditto
    .action(async () => { /* ... */ });
}
```

El comando que realmente se invoca siempre se carga por completo, por lo que sus propias opciones y su `--help` son reales.

## Errores y códigos de salida {#errors-and-exit-codes}

Lanzar un error desde una acción se informa y sale con un código distinto de cero; en CI ese es el resultado observable. Un comando que falló puede haber aplicado ya cambios; conserve su causa e inspeccione el destino antes de reintentar:

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('migrate')
    .description('Run database migrations')
    .action(async () => {
      // The normal execution error retains status, bounded output and cause.
      // Do not retry a migration until its effects have been inspected.
      await $`./bin/migrate`;
    });
}
```

## Pruebas de comandos {#testing-commands}

Un archivo de comando es un módulo; pruébelo como tal:

Importe la función `command` exportada desde su archivo de comando real en una suite de Vitest y regístrela después en un `Command` nuevo de Commander. Compruebe el nombre, las opciones y la descripción registrados, e invoque la CLI real para verificar su comportamiento observable de ejecución. La [guía de pruebas de comandos](./command-testing.md#output-capture) contiene una prueba completa contra la CLI instalada.

De extremo a extremo, la propia CLI es el banco de pruebas:

```bash
xec greet Alice --uppercase
xec --help | grep greet
```

## Solución de problemas {#troubleshooting}

```bash
# See discovery: which directories were scanned, what was found, load errors
XEC_DEBUG=1 xec --help

# A command that fails to load reports its real error here too —
# a syntax error is a syntax error, not "command not found"
XEC_DEBUG=1 xec your-command
```

En el cargador de 0.13.0 no se escribe código fuente TypeScript reubicado. `import.meta.url` conserva la URL del archivo original con una consulta de grafo privada; utilice `fileURLToPath(import.meta.url)` para obtener su ruta o `new URL('./asset', import.meta.url)` para datos relativos. Cada carga obtiene un estado ESM local independiente; los paquetes sin ruta y CommonJS conservan la caché normal de Node. La CLI retiene el grafo durante la acción y la limpieza, y luego anula el registro de sus hooks. Se trata de código local de confianza, no de un entorno aislado.

Los responsables de bibliotecas pueden usar `ModuleGraph` de `@xec-sh/loader` en 0.13.0. Manténgalo activo durante las devoluciones de llamada diferidas y elimínelo con `dispose` cuando finalicen. La eliminación no deshace los efectos secundarios ni expulsa el registro ESM de Node; utilice un proceso nuevo para ciclos ilimitados de observación y recarga. La versión 0.12.0 de npm sigue escribiendo la entrada temporal y la conserva cuando `XEC_DEBUG` está habilitado.

## Compartir comandos {#sharing-commands}

- `XEC_COMMANDS_PATH=/path/to/shared/commands` añade un directorio al descubrimiento
- El directorio `.xec/commands/` de un directorio superior da servicio a todos los proyectos situados debajo; la raíz de un monorepo es el lugar natural para los comandos compartidos
