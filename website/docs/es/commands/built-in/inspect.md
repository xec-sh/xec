---
title: "inspect"
description: "Inspecciona tareas, destinos, variables, scripts, comandos y el entorno de ejecución local"
slug: "/es/docs/commands/built-in/inspect"
locale: "es"
canonicalId: "commands/built-in/inspect"
canonicalSha256: "a87b764d2b2a0d3b"
---

# inspect {#inspect}

`xec inspect` lee las definiciones del proyecto a través de los gestores normales de configuración y tareas. Muestra los recursos seleccionados, los valores resueltos y los planes de ejecución.

```bash
xec inspect [type] [name] [options]
xec i [type] [name] [options]
```

## Tipos de recursos {#resource-types}

| Tipo | Contenido | Nombre opcional |
| --- | --- | --- |
| `tasks` | Definiciones de tareas y metadatos | Nombre de la tarea |
| `targets` | Hosts, contenedores, pods y destinos locales configurados | Nombre de destino calificado o simple |
| `vars` | Variables de configuración | Nombre de la variable |
| `scripts` | Archivos bajo `.xec/scripts` | Nombre del script |
| `commands` | Comandos integrados y personalizados descubiertos | Nombre del comando |
| `system` | Observaciones del entorno de ejecución y entorno local | Categoría del sistema |
| `cache` | Estadísticas de la caché de módulos | `stats` o `clear` |
| `all` | Recursos del proyecto y observaciones del sistema | Filtro por nombre de recurso |

Ejecutar `xec inspect` sin argumentos abre un menú de Kit. Requiere una terminal interactiva. La cancelación cierra la inspección actual. Para tuberías y CI, selecciona explícitamente un tipo de recurso.

## Tareas y planes de ejecución {#tasks-and-execution-plans}

```bash
xec inspect tasks
xec inspect tasks deploy --explain
xec inspect tasks deploy --explain --output json
xec inspect tasks deploy --resolve
```

`--explain` solicita al gestor de tareas el plan de ejecución de la tarea nombrada y lo incluye en los metadatos del resultado. `--resolve` incluye los valores interpolados o un error de resolución junto con la definición original.

## Destinos {#targets}

```bash
xec inspect targets
xec inspect targets hosts.staging
xec inspect targets hosts.staging --validate
```

Un identificador calificado selecciona su ámbito configurado. Un nombre simple puede mostrar entradas de varios grupos de destinos. Para el destino nombrado, `--validate` resuelve su definición e informa cualquier error de resolución. Usa un comando de ejecución o de comprobación de estado para medir la conectividad remota.

## Variables {#variables}

```bash
xec inspect vars
xec inspect vars REGION
xec inspect vars --resolve --output json
```

Los resultados de variables incluyen el valor almacenado, su tipo y si contiene interpolación. `--resolve` añade el valor resuelto o su error a los metadatos.

## Scripts y comandos {#scripts-and-commands}

```bash
xec inspect scripts
xec inspect commands
xec inspect commands deploy
```

La inspección de scripts informa rutas y metadatos de `.xec/scripts`. La inspección de comandos utiliza el descubrimiento de comandos de la CLI e informa tanto las definiciones integradas como las personalizadas, incluidos los errores de descubrimiento.

## Sistema local {#local-system}

```bash
xec inspect system
xec inspect system runtime --output json
xec inspect system hardware --explain
xec inspect system tools
```

Las categorías del sistema son `runtime`, `os`, `hardware`, `environment`, `network`, `tools` y `project`. Las versiones de las herramientas provienen de sus comandos reales de versión locales. Las herramientas ausentes se notifican como no disponibles. La misma ruta de inspección se ejecuta bajo configuraciones de entorno de desarrollo, pruebas y producción.

`--explain` muestra información detallada del sistema en modo de texto. La salida legible por máquina conserva el resultado estructurado.

## Caché de módulos {#module-cache}

```bash
xec inspect cache
xec inspect cache stats --output json
xec inspect cache clear
```

`stats` informa las entradas en memoria, las entradas en el sistema de archivos, el tamaño y el directorio de la caché. `clear` elimina explícitamente los módulos almacenados en caché mediante el cargador de módulos.

## Filtrado y salida {#filtering-and-output}

```bash
xec inspect targets --filter 'staging|worker'
xec inspect tasks --format tree
xec inspect tasks --output json
xec inspect vars --output yaml
xec inspect targets --output csv
```

`--filter` aplica una expresión regular de JavaScript que no distingue entre mayúsculas y minúsculas a cada nombre de recurso y sus datos. `--format` selecciona `table`, `tree`, `json` o `yaml`. La bandera compartida `--output` selecciona `text`, `json`, `yaml` o `csv` para automatización. Las salidas JSON y YAML contienen los registros completos de los recursos, incluidos los metadatos.

| Opción | Efecto |
| --- | --- |
| `-c, --config <path>` | Carga el archivo de configuración especificado |
| `-p, --profile <name>` | Selecciona un perfil de configuración |
| `-f, --filter <pattern>` | Filtra nombres y datos |
| `-r, --resolve` | Incluye resultados de interpolación |
| `-e, --explain` | Incluye el plan de una tarea nombrada o una vista detallada del sistema |
| `--validate` | Valida las definiciones de destinos nombrados |
| `-v, --verbose` | Incluye diagnósticos de texto adicionales |

## Guías relacionadas {#related-guides}

- [Config](./config.md)
- [Configuración de tareas](../../configuration/tasks/overview.md)
- [Comandos personalizados](../custom/creating-commands.md)
