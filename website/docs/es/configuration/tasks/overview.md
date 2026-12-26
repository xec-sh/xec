---
title: "Descripción general de tareas"
description: "Comandos con nombre y pipelines acotados, con contratos explícitos de ejecución y fallo"
slug: "/es/docs/configuration/tasks/overview"
locale: "es"
canonicalId: "configuration/tasks/overview"
canonicalSha256: "49d6f595813e39bb"
---

# Descripción general de tareas {#tasks-overview}

Usa una tarea cuando una operación deba contar con un comando de proyecto estable: `xec run check`, `xec run build` o `xec run report --format json`. Una tarea nombra herramientas existentes y coordina su ejecución. No reemplaza su grafo de compilación, caché, reglas de migración de esquemas ni el ciclo de vida de los servicios.

Por ejemplo, Xec gestiona este repositorio mediante comandos y tareas de `.xec`; Turbo sigue siendo el dueño del grafo de compilación/pruebas de paquetes y la caché. Omnitron es dueño de las aplicaciones que gestiona. Mantén esa separación al escribir tu propia automatización.

## Límite de versión {#version-boundary}

La CLI publicada **0.12.0** admite tareas, pero su ejecutor tiene defectos importantes: los valores de comandos YAML se insertan como texto shell sin procesar, las tareas de script ignoran el modo de prueba (`dry-run`), `fail-fast` puede omitir `alwaysRun` y los valores predeterminados del pipeline pueden perderse. No uses esa versión para aceptar parámetros de tareas no confiables ni para previsualizar una operación con efectos secundarios. Un programa TypeScript con arreglos explícitos de argumentos de Core es el límite adecuado para entradas no confiables en esa versión.

El contrato siguiente está disponible en **Xec 0.13.0**. Actualiza las instalaciones anteriores antes de confiar en estas garantías de parámetros, previsualización y limpieza.

## Estructura básica de tareas {#basic-task-structure}

Coloca las tareas en `.xec/config.yaml`:

```yaml
version: "1.0"
tasks:
  version: node --version
  check:
    description: Check types, then run the package tests
    steps:
      - name: Types
        command: pnpm typecheck
      - name: Tests
        command: pnpm test
```

```bash
pnpm exec xec inspect tasks
pnpm exec xec run version
pnpm exec xec run check
```

Estos comandos asumen que la CLI está fijada en las dependencias del proyecto y que el paquete proporciona scripts `typecheck` y `test`. Un nombre de tarea directo también está disponible a través del despachador de la CLI; `xec run <name>` resulta inequívoco cuando el nombre de una tarea podría colisionar con un comando integrado o del proyecto.

## Tipos de tareas {#task-types}

Una tarea define exactamente una forma de ejecución:

| Forma | Significado |
| --- | --- |
| `command: string` | Programa shell de confianza, con los valores configurados pasando por el límite de escape de Core |
| `script: path` | Archivo JavaScript/TypeScript local cargado a través de Xec; el valor es una ruta de archivo, no código en línea |
| `steps: [...]` | Un pipeline ordenado o paralelo acotado de comandos, tareas anidadas y archivos de script |

Usa un script TypeScript para ramificaciones, procesamiento de datos tipados, APIs externas o una operación cuyo estado deba conciliarse tras una interrupción. Usa un [comando de proyecto](../../commands/custom/creating-commands.md) dinámico para una CLI dedicada con sus propias opciones y ayuda. Las tareas YAML son intencionalmente más acotadas que esas APIs.

## Parámetros y datos {#parameters-and-data}

```yaml
version: "1.0"
tasks:
  greet:
    params:
      - name: name
        type: string
        default: World
    command: printf 'Hello, %s\n' ${params.name}
```

```bash
pnpm exec xec run greet --name Engineer
pnpm exec xec run greet -p name=Engineer
```

En el ejecutor endurecido, los parámetros, los valores de entorno, los secretos, la salida de comandos y la salida registrada de pasos permanecen como datos. Un valor que contiene `${cmd:...}` no vuelve a ejecutarse. Solo las plantillas de variables redactadas en la configuración pueden referirse recursivamente a otras variables declaradas. Esto no vuelve segura una configuración no confiable: sus comandos literales y scripts son código ejecutable.

Las sobrescrituras de entorno como `XEC_VARS_NAME` permanecen como datos literales incluso a través de referencias a variables y al guardar/recargar. No pueden introducir definiciones de tareas, perfiles o extensiones. Un archivo YAML de perfil independiente está sujeto a la misma puerta de confianza de sustitución de comandos que la configuración principal. Estas protecciones están incluidas en la versión 0.13.0.

Los arreglos se expanden en argumentos separados y deben aparecer fuera de comillas literales. Se admiten valores escalares con comillas normales de POSIX/PowerShell. Las expansiones complejas de shell, los documentos incrustados (`here-documents`) y las posiciones de interpolación escapadas fallan explícitamente; mueve esa lógica a un script y usa un arreglo explícito de argumentos.

## Alcance de ejecución {#execution-scope}

Un pipeline propaga su `target`, `workdir`, `env` y `timeout` de comando a sus pasos y tareas anidadas. Un objetivo explícito en un paso sobrescribe el objetivo heredado; las opciones del invocador sobrescriben los valores predeterminados de la tarea. El reenvío de entorno incluye únicamente la configuración explícita de objetivo/tarea/paso/invocador. Los comandos locales siguen heredando el entorno del proceso local en el adaptador local.

Una tarea de comando puede proporcionar distintos `targets` para distribución paralela (*fan-out*). Cada objetivo se resuelve antes de que inicien los comandos; el límite de concurrencia predeterminado es 8. Configura `maxConcurrent` cuando convenga un límite menor o mayor. `target` y `targets` son mutuamente excluyentes. Se rechazan múltiples objetivos en definiciones de script o pipeline; llama en su lugar a tareas explícitas por objetivo.

Un script se ejecuta localmente. Los valores predeterminados heredados del comando configuran su identificador `$target`; no cambian `process.cwd()`, no mutan `process.env`, no mueven JavaScript al host remoto ni imponen un plazo límite a JavaScript arbitrario. Los pasos de script en proceso, incluidas las tareas de script anidadas, no pueden ejecutarse en un pipeline paralelo.

## Finalización y fallo {#completion-and-failure}

La CLI finaliza con código distinto de cero ante una tarea fallida. La API `TaskManager` devuelve un `TaskResult`; los invocadores deben inspeccionar `success` en lugar de asumir que una promesa resuelta demuestra éxito.

```typescript
import { ConfigurationManager, TaskManager } from '@xec-sh/ops';

const manager = new TaskManager({ configManager: new ConfigurationManager() });
const result = await manager.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project checks failed');
}
```

Los resultados del pipeline conservan el orden de origen y los índices, incluso cuando los nombres se repiten o los pasos terminan de forma concurrente. Los pasos omitidos incluyen un motivo. `alwaysRun` realiza la limpieza tras un fallo; en un pipeline paralelo espera a cada paso que ya haya comenzado. Una limpieza exitosa no convierte una operación fallida en un éxito.

`failFast` detiene el trabajo en cola; no cancela el trabajo que ya está en ejecución. El reintento automático está restringido a un único comando con una salida distinta de cero confirmada. Un tiempo de espera agotado o una respuesta perdida no son prueba de que un efecto no haya ocurrido. La recuperación para operaciones críticas requiere un contrato de estado/propiedad específico de la operación; un pipeline genérico de tareas no proporciona transacciones duraderas ni reversión automática.

## Previsualización {#preview}

En Xec 0.13.0, `xec run <task> --dry-run` valida la forma de la tarea y muestra las operaciones definidas sin cargar scripts, resolver objetivos, evaluar condiciones ni ejecutar proveedores de valores ejecutables. Los valores que requieren evaluación de comandos o de proveedores de secretos durante la carga de configuración provocan un rechazo explícito: son desconocidos, no se reemplazan por valores inventados.

El éxito de una previsualización significa que la previsualización se completó. No es un comprobante de ejecución ni prueba de que un objetivo sea accesible. Usa la versión 0.13.0 o posterior para este contrato de previsualización.

## Límites deliberados {#deliberate-limits}

El ejecutor de tareas no implementa `hooks`, `emits`, suscripciones a eventos mediante `on`, `cache`, `schedule`, `template` ni `dependsOn`. Xec 0.13.0 rechaza estas claves en lugar de ignorarlas en silencio, y el tipo público `TaskDefinition` no las expone (`@xec-sh/ops/config/types`). `TaskStep.parallel` también se rechaza; la concurrencia pertenece a la tarea contenedora. Siguen disponibles `register`, el manejador de paso `onSuccess` y los manejadores de tarea `onSuccess`/`onError`. Usa pasos explícitos, la API de la operación propietaria, un planificador externo y la caché de la herramienta de compilación cuando corresponda.

`private` oculta una tarea del listado ordinario. No es un mecanismo de autorización: un invocador que conozca el nombre puede seguir ejecutándola.

## Véase también {#see-also}

- [Tareas de comando y script](./simple-tasks.md)
- [Ejecución de pipelines y recuperación](./multi-step-tasks.md)
- [Comando `run`](../../commands/built-in/run.md)
- [Cómo elegir entre CLI, scripts, tareas o APIs de biblioteca](../../introduction/when-to-use.md)
