---
title: "run"
description: "Ejecuta una tarea del proyecto, un programa local de JavaScript o TypeScript o una evaluación interactiva"
slug: "/es/docs/commands/built-in/run"
locale: "es"
canonicalId: "commands/built-in/run"
canonicalSha256: "de555a7a4f405345"
source_files:
  - apps/xec/src/commands/run.ts
  - apps/xec/src/utils/task-params.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
  - packages/ops/src/adapters/loader-adapter.ts
---

# run {#run}

`xec run` selecciona una tarea nombrada o carga un archivo local de JavaScript/TypeScript. Usa un
[comando de proyecto](../custom/creating-commands.md) cuando una operación necesite sus propias opciones,
ayuda y una interfaz CLI reutilizable.

## Sinopsis {#synopsis}

```bash
xec run [fileOrTask] [args...] [options]
xec r [fileOrTask] [args...] [options]
xec run -e 'console.log("hello")'
xec run --repl
```

Usa `pnpm exec xec` para una CLI fijada al proyecto actual. `run` se ejecuta bajo
el entorno de ejecución que inició Xec; no selecciona Node, Bun o Deno mediante una
bandera de entorno de ejecución por comando.

## Selección de un archivo o tarea {#choosing-a-file-or-task}

Un nombre que contenga `.`, `/` o `\` se trata como una ruta de archivo. De lo contrario, Xec busca
una tarea configurada y, después, un archivo existente sin extensión. Usa `./script` para
seleccionar un archivo explícitamente. Los archivos JavaScript y TypeScript pasan por el cargador
de scripts; esto no es un ejecutor genérico de shebang ni de binarios arbitrarios.

```bash
pnpm exec xec run .xec/scripts/report.ts
pnpm exec xec run check
```

Un campo `script:` en la configuración de tareas también es una ruta de archivo, no código fuente en línea.

## Opciones {#options}

| Opción | Comportamiento |
| --- | --- |
| `-e, --eval <code>` | Evalúa JavaScript local con el contexto de script de Xec |
| `--typescript` | Habilita la transformación de TypeScript para evaluación en línea/REPL; los archivos `.ts` los gestiona el cargador |
| `--repl` | Inicia el evaluador interactivo |
| `--watch` | Observa un archivo de script y lo vuelve a ejecutar en un proceso nuevo al cambiar |
| `-p, --param <key=value>` | Parámetro nombrado de tarea; repítelo para múltiples parámetros |
| `-c, --config <path>` | Selecciona un archivo explícito de configuración de tareas en lugar del descubrimiento de archivos del proyecto |
| `--dry-run` | `main` endurecido: vista previa sin cargar ni evaluar programas ni valores ejecutables de configuración |
| `--verbose`, `--quiet` | Controla los diagnósticos del comando |

El modo de observación se aplica a la ejecución de archivos, no a tareas nombradas ni a `--eval`. Vuelve a ejecutar el
programa; no proporciona propiedad de la aplicación, comprobaciones de estado ni reversión.
Usa el propietario del entorno de ejecución de la aplicación cuando esas garantías importen.

Las banderas genéricas de formato de salida no convierten la salida arbitraria de `console.log` de un script
en JSON estructurado. Un programa destinado a la automatización debe emitir su propio
resultado estable legible por máquina y usar una salida distinta de cero o un error lanzado en caso de fallo.

## Argumentos de script {#script-arguments}

```bash
pnpm exec xec run .xec/scripts/report.ts -- --format json --limit 20
```

El separador `--` evita que Xec consuma las banderas específicas del script. El
script recibe las cadenas restantes a través de `args` y su contexto de script;
Xec no infiere un esquema de argumentos de aplicación.

```typescript
// .xec/scripts/report.ts — run through xec, which supplies args.
console.log(JSON.stringify({ arguments: args }));
```

Los scripts se ejecutan localmente incluso cuando seleccionan un destino de comando SSH/contenedor/pod.
Solo los comandos invocados a través de ese destino se ejecutan allí. Las operaciones arbitrarias del sistema de archivos y
HTTP permanecen en el proceso local de JavaScript.

## Parámetros de tarea {#task-parameters}

```bash
pnpm exec xec run report --format json --limit 20
pnpm exec xec run report -p format=json -p limit=20
pnpm exec xec run report -p 'tags=["api","worker"]'
```

Los valores reconocen booleanos, números y JSON válido. Siguen aplicándose las reglas de comillas del shell;
las cadenas JSON necesitan comillas dobles dentro del argumento entrecomillado para el shell. Los nombres con puntos
permanecen como claves literales en lugar de crear objetos anidados. Los pares `-p` explícitos tienen
precedencia sobre los parámetros analizados de los tokens finales de la tarea. Se rechazan los argumentos
de tarea sin nombre.

La definición de parámetros de la tarea controla los valores requeridos, valores predeterminados, tipos y
límites. Un parámetro pasado no es permiso para tratar su contenido como código fuente de shell.
Consulta [parámetros de tareas](../../configuration/tasks/simple-tasks.md#parameters).

## Límites de vista previa y versión {#preview-and-release-boundary}

La versión publicada **0.12.0** no respeta dry-run para la ejecución de scripts/eval y presenta una
interpolación insegura de comandos YAML sin procesar. No uses el dry-run de esa versión como garantía
de ausencia de efectos ni pases entradas no confiables a sus comandos YAML.

En **Xec 0.13.0**, `--dry-run` no carga scripts, no evalúa código en línea,
no inicia el REPL, no resuelve destinos de tareas, no ejecuta condiciones ni inicializa proveedores de secretos.
Si la configuración necesita `${cmd:...}` o un valor de proveedor de secretos, la vista previa falla con
un motivo explícito de valor desconocido, incluso cuando esa configuración era confiable anteriormente.
Las vistas previas de tareas muestran operaciones redactadas con los valores sin evaluar. No son
comprobantes de ejecución, comprobaciones de disponibilidad de destinos ni una reversión simulada.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run .xec/scripts/report.ts --dry-run
```

Confirma que la versión que contiene esas correcciones esté instalada antes de depender
del nuevo comportamiento.

## Errores y resultados {#errors-and-results}

Una tarea fallida hace que la CLI falle. Se conserva el código de salida distinto de cero de un comando
completado. La cancelación o la pérdida de acuse de recibo pueden dejar un resultado desconocido;
inspecciona la operación subyacente antes de reintentar un efecto secundario.

Quienes llaman desde biblioteca usan `TaskManager.run()` e inspeccionan `TaskResult.success`. El fallo
de una tarea puede devolverse como un resultado en lugar de rechazarse como una Promise. Un script
que captura un fallo y sale normalmente ha declarado éxito ante su invocador.

`run` está implementado por `RunCommand`, `TaskManager`, `TaskExecutor` y el adaptador compartido
`ScriptLoader`. La configuración y las tareas viven en `@xec-sh/ops`; no existe ningún
`ScriptRunner` separado ni un motor de configuración duplicado específico de la CLI.

## Véase también {#see-also}

- [Tareas](../../configuration/tasks/overview.md)
- [CLI, scripts y APIs de biblioteca](../../introduction/when-to-use.md)
- [Comandos de proyecto](../custom/creating-commands.md)
- [Referencia de comandos](../cli-reference.md)
