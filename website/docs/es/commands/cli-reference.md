---
title: "Referencia de la CLI"
description: "Sintaxis de los comandos instalados, alcance de opciones, entorno y contratos de fallo"
slug: "/es/docs/commands/cli-reference"
locale: "es"
canonicalId: "commands/cli-reference"
canonicalSha256: "a5f00d64443b2d45"
---

# Referencia de la CLI {#cli-reference}

Usa la CLI fijada en el proyecto, por ejemplo `pnpm exec xec`. Los ejemplos siguientes asumen esa instalación. Los nombres y alias de los comandos integrados se declaran en `apps/xec/src/utils/command-manifest.ts`; cada comando posee su propio esquema de opciones nativo.

## Sinopsis {#synopsis}

```bash
xec [root-options] <command> [command-options] [arguments]
xec [root-options] run <script-file> -- [script-arguments]
xec [root-options] run <task-name> [task-parameters]
xec [root-options] -- <executable> [arguments]
```

Una forma abreviada de tarea (`xec check`) solo está disponible cuando ningún comando registrado posee ese nombre. `deploy`, `build` y `test` son definiciones del proyecto, no flujos de trabajo integrados. Revisa su ayuda o su definición de tarea en el proyecto antes de usarlos.

## Opciones globales {#global-options}

| Opción | Significado |
| --- | --- |
| `-h, --help` | Muestra la ayuda raíz o del comando seleccionado |
| `-V, --version` | Muestra la versión instalada de la CLI |
| `--cwd <path>` | Establece el directorio de trabajo antes del descubrimiento y la ejecución |
| `-v, --verbose` | Habilita diagnósticos detallados |
| `-q, --quiet` | Suprime la presentación no esencial de Xec |
| `--no-color` | Desactiva la presentación en color |
| `-e, --eval <code>` | Evalúa código en el entorno de ejecución de scripts de Xec |
| `--repl` | Abre el entorno de ejecución interactivo de scripts |

### Alcance de las opciones {#output-control}

Coloca las opciones raíz antes de la palabra del comando. Las opciones cortas pueden tener un significado distinto dentro de un comando: `-v` en la raíz significa verbose; `logs -v` invierte su filtro. El modo silencioso no puede suprimir la salida arbitraria emitida por el código del proyecto.

```bash
xec --version
xec --cwd ./project config validate
xec -e 'console.log(process.version)'
xec -- node --version
```

Para la ejecución local explícita, `xec -- <executable> [arguments]` conserva cada argumento como dato. Los espacios, comillas, signos de dólar y operadores de shell no se reinterpretan. Solicita un shell explícitamente cuando esa sea la operación deseada, por ejemplo `xec -- sh -c 'printf "%s\\n" hello | wc -l'` en POSIX. La versión fuente actual omite el descubrimiento de comandos y configuración del proyecto para esta forma y nunca adivina un host, contenedor o pod. Usa `on` o `in` para la ejecución remota. Estas correcciones de argv y descubrimiento son posteriores a npm 0.12.0.

## Opciones de comando {#command-options}

Usa `xec <command> --help` y la ayuda de los subcomandos para consultar el esquema instalado. `--config`, `--profile`, `--dry-run` y `--output` no son opciones raíz. Su compatibilidad y alcance pertenecen a la operación seleccionada.

```bash
xec config --config .xec/preview.yaml validate
xec config --output json validate
xec on hosts.staging node --version --timeout 30s
xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### Concurrencia {#parallel-execution}

`copy` recibe exactamente dos extremos y no tiene opción `--timeout`. `on` es secuencial a menos que se proporcione `--parallel`; su límite de concurrencia predeterminado es 10. `copy` usa un límite de 4 cuando se solicita copia en paralelo. Los límites describen trabajo concurrente, no una promesa de aceleración lineal.

### Scripts {#2-script-file-execution}

```bash
xec run .xec/scripts/report.ts -- --format json
xec run hello --message 'Hello from a task'
xec run hello -p message=Hello
```

### Parámetros de tareas {#3-task-execution}

Los ejemplos de tareas requieren una tarea `hello` declarada con un parámetro `message`. Los argumentos de script desconocidos se reenvían; los parámetros de tarea deben tener nombre y se validan contra la definición de la tarea. Un parámetro de tarea llamado `profile` no es un selector de perfil. Selecciona la configuración de la tarea con `XEC_PROFILE`.

También se puede invocar directamente un archivo `.ts`, `.js` o `.mjs`. El script se ejecuta localmente con `args`, `argv`, `$` y las utilidades de scripting documentadas. Su motor de ejecución selecciona dónde se ejecutan los comandos de shell. La transformación de TypeScript utiliza el cargador de Xec; no es necesario un arranque separado con `tsx` o `ts-node`.

### Comandos dinámicos {#5-dynamic-commands}

El proyecto posee los comandos en `.xec/commands/`. Su función de registro exportada recibe el programa nativo de Commander. Coloca la validación y la ayuda en ese esquema, y llama a las API públicas de Core/Ops en la acción. Un comando dinámico es código de programa de confianza y puede tener efectos incluso durante la carga del módulo; `--help` o una opción personalizada `--dry-run` no constituyen un entorno aislado general.

## Precedencia de la configuración {#configuration-precedence}

Las capas de configuración, de menor a mayor prioridad, son: línea base integrada, archivo global, archivo del proyecto, archivo adicional `XEC_CONFIG`, valores `XEC_*`, perfil activo. Después, el comando de la CLI propietario aplica las opciones explícitas del comando. Los parámetros de tarea son un espacio de nombres de invocación separado.

### Valores predeterminados de la CLI y de comandos {#1-command-line-options}

La versión fuente actual resuelve los valores predeterminados de los comandos a partir del esquema real de ese comando: los valores explícitos de la CLI prevalecen sobre la configuración, que prevalece sobre los valores predeterminados del analizador. Conserva explícitamente `false`, `0` y las cadenas vacías, y rechaza claves desconocidas. Estas correcciones no están en npm 0.12.0; pasa los valores críticos explícitamente en esa versión. Consulta [campos de configuración](../configuration/config-file.md#commands-section).

## Variables de entorno {#environment-variables}

| Variable | Significado |
| --- | --- |
| `XEC_HOME_DIR` | Directorio de configuración global en lugar de `~/.xec` |
| `XEC_CONFIG` | Archivo de configuración adicional, por encima del archivo del proyecto |
| `XEC_PROFILE` | Perfil de configuración activo |
| `XEC_COMMANDS_PATH` | Directorios adicionales de comandos dinámicos |
| `XEC_DEBUG` | Diagnósticos adicionales en el subsistema correspondiente |
| `XEC_NO_INTERACTIVE` | Desactiva las indicaciones de generación; las ejecuciones sin terminal tampoco pueden solicitar interacción |
| `NO_COLOR`, `FORCE_COLOR=0` | Controles estándar de color |

Las sustituciones de ruta pasan a minúsculas y reemplazan cada guion bajo por un punto: `XEC_VARS_APP_NAME=web` significa `vars.app.name = 'web'`. Los valores siguen siendo cadenas de texto. No existen controles universales de ejecución llamados `XEC_TIMEOUT`, `XEC_PARALLEL`, `XEC_SHELL` ni `XEC_VERBOSE`. Usa las opciones reales del comando o los ajustes del objetivo o la tarea.

```bash
XEC_PROFILE=staging xec run check
XEC_VARS_APP_NAME=example xec config get vars.app.name
XEC_CONFIG=.xec/override.yaml xec config validate
```

Estas asignaciones utilizan la sintaxis del shell POSIX. En Windows, define las variables de entorno del proceso usando la sintaxis del shell invocador; Xec no reescribe el shell anfitrión.

## Vista previa y salida legible por máquina {#preview-and-machine-output}

Un ensayo en seco (`--dry-run`) compatible debe identificar lo que se conoce sin ejecutar el efecto. La versión fuente actual rechaza la sustitución de comandos en la configuración durante un `--dry-run`; las vistas previas de scripts y `eval` no evalúan el programa y, por lo tanto, no pueden enumerar sus efectos. `new` rechaza explícitamente las vistas previas no admitidas en lugar de escribir archivos bajo una opción `--dry-run`. Estas protecciones son posteriores a npm 0.12.0.

Usa salida estructurada solo cuando el comando defina un resultado estructurado. `xec config --output json validate` devuelve `valid`, `errors` y `warnings`. No analices texto en color como si fuera un recibo de despliegue ni asumas que una opción genérica de salida serializa todo lo que imprime un script del proyecto.

### Publicación del espacio de trabajo {#workspace-release}

Después de [registrar el comando](../ops/release.md#use-the-library-in-another-workspace), ejecuta `pnpm exec xec release --help`. Selecciona una operación por invocación.

| Operación | Efecto con confirmación |
| --- | --- |
| `--list-packages` | Imprime el inventario público en orden de dependencias. No necesita versión ni confirmación. |
| `--prepare` | Confirma versiones, compila, verifica los archivos y crea la etiqueta local. Añade `--offline` para dependencias en caché. |
| `--push` | Envía atómicamente la rama configurada y la etiqueta exacta. |
| `--ship` o `--resume` | Requiere la CI de envío configurada, concilia las cargas al registro y verifica GitHub. Añade `--managed-registry` solo para publicación en Omnitron. |
| `--github-only` | Verifica todas las cargas existentes y recupera GitHub. Solo esta operación acepta `--workspace <path>`. |

Proporciona una versión exacta sin una `v` inicial. Usa `--dry-run` para obtener un plan local y `--yes` para realizar la operación seleccionada. El plan no consulta servicios remotos. Mantén la misma [línea base de notas](../ops/release.md#changelog-and-release-notes) en los intentos de envío y recuperación.

## Códigos de salida {#exit-codes}

El manejador de errores compartido asigna los errores reconocidos de la siguiente manera. Los errores nativos del analizador, los errores lanzados simples y los códigos de salida explícitos del proyecto pueden tener otra procedencia; el código `1` por sí solo no clasifica el resultado remoto de una operación.

| Código | Significado |
| --- | --- |
| 0 | Comando completado correctamente |
| 1 | Fallo genérico o sin clasificar |
| 2 | `ValidationError` |
| 3 | `ConfigurationError` |
| 4 | `ModuleError` |
| 5 | `TaskError` |
| 6 | `RecipeError` |
| 7 | `NetworkError` |
| 8 | `FileSystemError` |
| 9 | `TimeoutError` |
| 10 | `ENOENT` |
| 11 | `EACCES` |
| 12 / 13 | `ENOTDIR` / `EISDIR` |
| 130 / 143 | Cancelación por `SIGINT` / `SIGTERM` |

Un comando hijo completado conserva su código de salida distinto de cero, incluso en modo silencioso. Para un comando directo exitoso, `stdout` y `stderr` conservan su flujo y sus espacios en blanco; el modo silencioso suprime ambos flujos capturados. Los comandos fallidos utilizan `stderr` para los diagnósticos. La versión fuente actual incluye una vista previa redactada de cada flujo capturado, limitada a 16 KiB, y marca explícitamente el truncamiento. Los errores JSON/YAML conservan `exitCode`, `signal`, `stdout`, `stderr` y `outputTruncated` cuando están disponibles; el modo de depuración no añade texto alrededor de ese documento. Las causas de comandos anidados usan la misma vista previa. Esto corrige la ausencia de salida y estado en npm 0.12.0. El límite se aplica a la visualización diagnóstica, no al contrato de captura de resultados de Core.

### Cancelación {#cancellation}

La versión fuente actual aborta el ámbito de ejecución propietario ante la primera señal de terminación y espera su limpieza. Los plazos propios de la operación siguen aplicándose. Una segunda señal fuerza la salida e informa de una limpieza incompleta. Esta ruta de cancelación coordinada es posterior a la versión publicada 0.12.0.

Es preferible devolver o lanzar un error desde un script en lugar de llamar a `process.exit()`, que omite la limpieza esperada. La cancelación local o la pérdida de transporte no demuestran que una mutación remota se haya revertido. Concilia el estado del objetivo antes de reintentarla.

## Solución de problemas {#debugging-and-troubleshooting}

```bash
xec --version
xec <command> --help
xec config validate
xec inspect tasks
XEC_DEBUG=true xec <command> --help
```

Sustituye `<command>` por el comando que estás diagnosticando. Compara la versión instalada y su ayuda con el archivo de bloqueo del proyecto. No elimines una caché compartida ni reinicies servicios solo para diagnosticar el análisis de comandos.

### Medición del rendimiento {#performance-profiling}

Para un informe de latencia, registra el comando, la versión instalada, el entorno de ejecución, la plataforma, el estado de caché fría/caliente y mediciones repetidas. No existe ninguna garantía universal de milisegundos o memoria para los handshakes SSH, la compilación de módulos o el descubrimiento de proyectos.

## Véase también {#see-also}

- [Elegir una interfaz de comandos](./overview.md)
- [Archivos de configuración](../configuration/config-file.md)
- [Run](./built-in/run.md)
- [Comandos personalizados](./custom/creating-commands.md)
- [Scripts portátiles](../introduction/portable-scripts.md)
