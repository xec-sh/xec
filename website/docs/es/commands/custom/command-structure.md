---
title: "Estructura de comandos"
description: "Cómo se estructuran y despachan los comandos integrados de la CLI"
slug: "/es/docs/commands/custom/command-structure"
locale: "es"
canonicalId: "commands/custom/command-structure"
canonicalSha256: "3f78e4d86da98778"
source_files:
  - apps/xec/src/main.ts
  - apps/xec/src/utils/command-base.ts
  - apps/xec/src/utils/command-manifest.ts
  - apps/xec/src/utils/cli-command-manager.ts
---

# Estructura de comandos {#command-structure}

Cómo se ensamblan los comandos integrados de la CLI y cómo una invocación llega
a ellos. Esta es documentación interna: no se necesita nada de lo aquí descrito
para escribir comandos propios; para ello, consulte
[Creación de comandos](./creating-commands.md).

## Estructura del código fuente {#source-layout}

- `apps/xec/src/main.ts` — configuración del programa y enrutamiento de invocaciones
- `apps/xec/src/utils/command-manifest.ts` — nombres, descripciones y alias
  de los comandos integrados
- `apps/xec/src/utils/command-base.ts` — `BaseCommand`, `SubcommandBase`,
  gestión de opciones
- `apps/xec/src/commands/*.ts` — un módulo por cada comando integrado
- `apps/xec/src/utils/cli-command-manager.ts` — descubrimiento y carga de
  comandos dinámicos desde `.xec/commands/`

## El manifiesto de comandos {#the-command-manifest}

`xec --help` necesita un nombre y una línea de descripción por comando, no las
implementaciones. Un manifiesto contiene los metadatos que necesita la ayuda
sin importar de forma anticipada cada implementación ni sus dependencias. El
módulo de un comando solo se importa cuando ese comando se invoca realmente:

```typescript
// apps/xec/src/utils/command-manifest.ts
export interface CommandManifestEntry {
  name: string;         // as typed
  description: string;  // as shown in `xec --help`
  aliases: string[];    // alternative names
  module: string;       // module under ./commands/ that registers it
}

export const COMMAND_MANIFEST: readonly CommandManifestEntry[] = [
  { name: 'config', description: 'Manage Xec configuration', aliases: ['conf', 'cfg'], module: 'config' },
  { name: 'copy',   description: 'Copy files between targets', aliases: ['cp'], module: 'copy' },
  // Other built-in commands are declared by the same manifest.
];
```

Las discrepancias entre el manifiesto y los módulos reales se detectan mediante
`apps/xec/test/command-manifest.test.ts`, que carga todos los módulos y falla si
ambos no coinciden.

Al arrancar, `registerBuiltInCommands()` (en `main.ts`) importa el único módulo
al que hace referencia la palabra del comando resuelto (`findCommand()` resuelve
nombres y alias: `xec cfg` carga el módulo `config`). Todos los demás comandos
se registran como un stub con únicamente el nombre, la descripción y los alias
del manifiesto. El analizador raíz distingue los valores de opciones de la
palabra del comando: `xec --cwd /x config get` selecciona `config`, no `/x`. Si
se invoca un stub descrito, su acción registra el esquema nativo real y analiza
la invocación.

Los comandos dinámicos reciben el mismo tratamiento: su nombre, descripción y
cadenas literales de `.alias()` se leen directamente del texto fuente sin
importar el archivo, y el módulo se importa únicamente al invocarse. Por eso la
descripción y los alias de un comando dinámico aparecen en `--help` sin que el
archivo llegue a ejecutarse.

## BaseCommand {#basecommand}

Cada comando integrado es una clase que extiende `BaseCommand`
(`apps/xec/src/utils/command-base.ts`). El constructor recibe una configuración
declarativa; `create()` la convierte en un `Command` de Commander:

```typescript
import type { Command } from 'commander';

export interface CommandConfig {
  name: string;
  description: string;
  aliases?: string[];
  arguments?: string;              // commander argument spec, e.g. '[fileOrTask]'
  options?: Array<{
    flags: string;
    description: string;
    defaultValue?: any;
  }>;
  examples?: Array<{ command: string; description: string }>;
  validateOptions?: (options: any) => void;
}

export abstract class BaseCommand {
  constructor(protected config: CommandConfig) { /* ... */ }
  abstract create(): Command; // Implemented by the internal CLI base class
  abstract execute(args: any[]): Promise<void>;
}
```

`create()` añade tres opciones a cada comando — `-o, --output <format>`
(`text|json|yaml|csv`), `-c, --config <path>` y `--dry-run` — además de los
argumentos, alias y opciones personalizadas declaradas. Las formas cortas `-v`
y `-q` pertenecen al nivel raíz; las formas largas `--verbose` y `--quiet`
también se registran en el comando. Una marca declarada no es prueba de que
todos los comandos admitan todos los formatos de salida o la vista previa: la
acción propietaria valida esas combinaciones antes de producir efectos. Los
ejemplos declarados se añaden al final de la salida de `--help`.

### De argv a execute() {#from-argv-to-execute}

El manejador de acción que instala `create()` desempaqueta la firma de llamada
`(...positionals, options, command)` de Commander, combina las opciones del
comando con `verbose`/`quiet` del programa raíz, conserva la procedencia de
opciones de Commander, ejecuta el hook `validateOptions` si está declarado,
configura el formateador de salida y finalmente llama a:

`this.execute([...positionalArgs, this.options])`. Esta es una forma de llamada interna, no un script independiente.

Por lo tanto, dentro de `execute()`, el objeto de opciones combinadas es el
**último** elemento y los argumentos posicionales van antes, siguiendo el
patrón que adopta cada comando:

```typescript
// A standalone illustration of the argument shape, not a public RunCommand class.
function readArguments(args: unknown[]) {
  const fileOrTask = args[0];
  const options = args[args.length - 1];
  return { fileOrTask, options };
}
```

Cualquier excepción lanzada desde `execute()` es capturada por el manejador de
acción y redirigida a `handleError()` de `@xec-sh/ops`, que imprime el error
enriquecido y termina con el código de su mapa `getExitCode()` — la tabla se
encuentra en la [referencia de la CLI](../cli-reference.md#exit-codes).

### Registro {#registration}

Un módulo de comando exporta por defecto una función que lo registra:

La función de registro integrada construye la clase del comando y pasa
`cmd.create()` a `program.addCommand(...)`. Los comandos de proyecto utilizan
el registro público `command(program)` mostrado en
[Creación de comandos](./creating-commands.md) y no importan las clases internas
`RunCommand` ni `BaseCommand`.

### Utilidades compatibles con la configuración {#configuration-aware-helpers}

`BaseCommand` incluye la infraestructura que un comando necesita para trabajar
con la configuración del proyecto; todo ello se inicializa bajo demanda mediante
`initializeConfig()`:

- `initializeConfig(options)` — construye un `ConfigurationManager` (respetando
  `--config` y el perfil), un `TargetResolver` y un `TaskManager`.
- `getCommandDefaults()` — los valores predeterminados propios del comando desde
  la sección `commands.<name>` de la configuración; `applyDefaults()` los
  combina solo después de validar frente al esquema nativo real. Los valores
  explícitos prevalecen sobre los configurados, y la configuración anula los
  valores predeterminados del analizador. Solo participan los comandos que
  declaran compatibilidad con valores predeterminados de configuración.
- `resolveTarget(spec)` / `findTargets(pattern)` — búsqueda de destinos
  configurados (`hosts.web-1`, `containers.*`).
- `createTargetEngine(target)` — asigna un destino resuelto a un motor de
  ejecución: `local` devuelve el `$` global, mientras que
  `ssh`/`docker`/`kubernetes` devuelven `$.ssh(...)`, `$.docker(...)`,
  `$.k8s(...)` construidos a partir de la configuración del destino (incluida la
  política de claves de host SSH y `env` por destino).

### Utilidades de salida e interacción {#output-and-interaction-helpers}

La experiencia de usuario uniforme proviene de la clase base y no de cada
comando: `output()`/`table()` pasan por `OutputFormatter` y respetan
`-o text|json|yaml|csv`; `startSpinner()`/`stopSpinner()` y `log()` tienen en
cuenta el modo silencioso; las acciones interactivas usan `@xec-sh/kit` y deben
gestionar la cancelación explícitamente;
`isDryRun()`/`isVerbose()`/`isQuiet()` leen las opciones combinadas.

### SubcommandBase {#subcommandbase}

Los comandos que agrupan subcomandos (`docker` es uno de ellos) extienden
`SubcommandBase`, implementan `setupSubcommands(command)` y heredan un método
`execute()` que muestra la ayuda cuando no se indica ningún subcomando.

`ConfigAwareCommand` es un alias de retrocompatibilidad para `BaseCommand`:
algunos módulos todavía lo importan con ese nombre.

## Enrutamiento de invocaciones {#invocation-routing}

`run()` en `main.ts` enruta el código fuente actual en este orden. El límite
explícito de argv local y el alcance corregido de las opciones son posteriores a
la versión npm 0.12.0:

1. Un `--version`/`-V` en solitario imprime la versión y finaliza: no carga
   comandos ni lee la configuración.
2. Resuelve las opciones raíz y aplica `--cwd`. Un `-- <executable> [args]`
   explícito ejecuta argv local sin cargar comandos de proyecto, configuración
   ni destinos.
3. Descubre el comando nativo seleccionado. `-e` / `--eval` y `--repl` en la
   raíz se enrutan a través del comando run; las mismas opciones después de una
   palabra de comando pertenecen a ese comando o script.
4. Una palabra de comando que sea una ruta de script se ejecuta mediante el
   entorno de ejecución de scripts.
5. Un nombre de tarea configurado que no pertenezca a un comando se ejecuta
   mediante `TaskManager`, con la misma gramática de parámetros con nombre que
   `xec run <task>`.
6. Otros nombres de ejecutables se ejecutan localmente con argv literal. No
   existen formas directas con prefijo de destino; `on`, `in` y las
   definiciones de tareas controlan la selección de destino. Un probable error
   tipográfico de un comando integrado que no esté en PATH recibe una sugerencia
   y finaliza con código `127`.
7. El despacho nativo de Commander gestiona los comandos integrados y de
   proyecto por nombre o alias. Sin argumentos muestra la ayuda; opciones o
   argumentos no válidos son errores del analizador.

## Temas relacionados {#related-topics}

- [Creación de comandos](./creating-commands.md) — escritura de comandos
  dinámicos en `.xec/commands/`
- [Pruebas de comandos](./command-testing.md) — estrategias de prueba
- [Referencia de la CLI](../cli-reference.md) — marcas, variables de entorno y
  códigos de salida
