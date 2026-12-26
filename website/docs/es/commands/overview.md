---
title: "Descripción general del sistema de comandos"
description: "Elija entre comandos integrados, scripts, tareas o comandos nativos de proyecto"
slug: "/es/docs/commands/overview"
locale: "es"
canonicalId: "commands/overview"
canonicalSha256: "84c795c58d2bbd4b"
---

# Descripción general del sistema de comandos {#command-system-overview}

Xec proporciona a cada proyecto una interfaz única para la ejecución local y remota.
Comience con un comando integrado para una sola operación. Mantenga la orquestación
reutilizable en TypeScript o en la configuración, y exponga un comando nativo cuando
necesite sus propios argumentos, opciones y ayuda.

## Elegir una interfaz {#command-types}

| Necesidad | Interfaz | Ejemplo |
| --- | --- | --- |
| Inspeccionar un host SSH configurado | Comando integrado | `xec on hosts.staging node --version` |
| Reutilizar una secuencia con nombre | Tarea de configuración | `xec run check` |
| Bifurcar según resultados tipados o implementar recuperación | Script TypeScript | `xec run .xec/scripts/check.ts` |
| Ofrecer una operación de proyecto validada | Comando nativo de proyecto | `xec deploy --help`, tras definirlo |
| Integrar la ejecución en otra aplicación | Biblioteca Core/Ops | Importar la API en esa aplicación |

Los proyectos definen `deploy`, `build`, `test` y `release`. Reutilice
[`workspaceRelease`](../ops/release.md#use-the-library-in-another-workspace)
para una publicación de pnpm con opciones nativas y recuperación. Las herramientas de
compilación existentes pueden conservar su grafo de paquetes y su caché.

## Comandos integrados {#1-built-in-commands}

| Comando | Propósito |
| --- | --- |
| [run](built-in/run.md) | Ejecutar un script, una tarea, un programa en línea o un REPL |
| [on](built-in/on.md) | Ejecutar en hosts SSH |
| [in](built-in/in.md) | Ejecutar en un contenedor o pod de Kubernetes |
| [copy](built-in/copy.md) | Transferir entre rutas de origen y destino |
| [forward](built-in/forward.md) | Reenviar un puerto |
| [logs](built-in/logs.md) | Leer o seguir los registros de un destino |
| [watch](built-in/watch.md) | Ejecutar una acción declarada tras cambios en archivos |
| `docker` | Operar recursos de Docker mediante la API compartida de Docker |
| [config](built-in/config.md) | Inspeccionar y editar la configuración |
| [inspect](built-in/inspect.md) | Inspeccionar destinos, tareas y metadatos del proyecto |
| [secrets](built-in/secrets.md) | Gestionar valores mediante un proveedor de secretos |
| [new](built-in/new.md) | Crear la estructura inicial de un proyecto, script, comando, tarea o perfil |
| [doctor](built-in/doctor.md) | Inspeccionar el entorno de ejecución local |
| [completion](built-in/completion.md) | Generar autocompletado para el shell |

Use la instalación fijada, por ejemplo `pnpm exec xec`, para que la terminal local,
la CI y los agentes de IA utilicen la misma versión. La salida de `--help` del comando
instalado es la referencia de opciones para esa versión.

## Estructura de los comandos {#command-structure}

```bash
pnpm exec xec [global-options] <command> [command-options] [arguments]
pnpm exec xec --cwd ./project config validate
pnpm exec xec run .xec/scripts/check.ts -- --format json
```

Los indicadores raíz van antes del comando. `--config`, `--profile` y `--dry-run` son
específicos de cada comando, no controles raíz universales. `--` separa los argumentos
propios de un script de las opciones de Xec.

### Resolución de comandos {#command-resolution}

Una tarea también puede invocarse por su nombre (`xec check`) cuando ningún comando
registrado tiene ese nombre. `xec run check` hace explícita la intención de ejecutar una tarea.
Los comandos integrados y dinámicos tienen prioridad sobre la forma abreviada de tarea. Para
ejecutar un ejecutable local sin ambigüedades, use `xec -- <executable> [arguments]`.
La fuente actual conserva literalmente argv y omite el descubrimiento del proyecto en esta
forma; la ejecución remota requiere un destino explícito con `on`, `in` o una tarea.

## Comandos nativos de proyecto {#command-development}

Coloque archivos JavaScript o TypeScript bajo `.xec/commands/`. Exporte
`command(program)`, `setup(program)` o una función de registro predeterminada. Registre
argumentos, opciones, subcomandos y acciones con el programa Commander proporcionado.
Ese esquema proporciona el análisis sintáctico y la ayuda generada; no añada un comando de
reenvío con un segundo analizador detrás.

El código del proyecto puede usar las variables globales de scripting de Xec y las API
públicas de Core/Ops. No importe las clases base privadas de la CLI de Xec. Consulte
[comandos personalizados](custom/creating-commands.md) para el registro y el descubrimiento.

## Destinos y concurrencia {#target-selection}

```bash
pnpm exec xec on "hosts.*" node --version
pnpm exec xec on "hosts.*" node --version --parallel --max-concurrent 4
pnpm exec xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### Ejecución en paralelo {#parallel-execution}

`on` es secuencial de forma predeterminada; solicite paralelismo acotado para operaciones
independientes. Entrecomille los patrones de destino para que el shell que los invoca no
los expanda. Los nombres calificados como `hosts.staging`, `containers.worker` y `pods.api`
evitan ambigüedades. Un comando de copia toma dos extremos, no un origen, un destino y una
ruta final como tres argumentos separados.

## Planes, salida y fallos {#error-handling}

### Vista previa {#dry-run-mode}

Use el indicador `--dry-run` admitido por un comando antes de producir un efecto cuando resulte
útil. Es un contrato de vista previa propio de ese comando, no un entorno aislado para código
arbitrario. La fuente actual rechaza la evaluación de comandos en tiempo de carga durante las
ejecuciones de prueba admitidas; la versión publicada 0.12.0 no contiene todas esas protecciones.

### Salida y estado de salida {#exit-codes}

La salida legible por máquina también es específica de cada comando. Por ejemplo,
`xec config --output json validate` devuelve un único documento de validación. Un indicador de
salida genérico no puede convertir la salida estándar arbitraria de un script en un comprobante
estructurado.

Una respuesta SSH perdida o un tiempo de espera agotado local no demuestran que un efecto remoto
no haya ocurrido. Inspeccione la misma operación y el estado de su destino antes de reintentar.
Para los fallos controlados y la cancelación, consulte [códigos de salida](cli-reference.md#exit-codes).

## Véase también {#see-also}

- [Referencia de la CLI](./cli-reference.md)
- [Configuración](../configuration/overview.md)
- [Creación de comandos personalizados](./custom/creating-commands.md)
- [Scripts portables](../introduction/portable-scripts.md)
