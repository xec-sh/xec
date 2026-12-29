---
title: "watch"
description: "Observa directorios delimitados y ejecuta comandos, tareas o scripts"
slug: "/es/docs/commands/built-in/watch"
locale: "es"
canonicalId: "commands/built-in/watch"
canonicalSha256: "6b3ef19a55d62c93"
---

# watch {#watch}

Observa archivos en un objetivo local, SSH, Docker o Kubernetes y ejecuta una acción cuando se detectan cambios. Usa un directorio de código fuente pequeño en lugar de toda una copia de trabajo cuando los archivos generados y las dependencias no sean relevantes.

## Sinopsis {#synopsis}

```bash
xec watch <target> [paths...] [options]
```

## Argumentos {#arguments}

- `<target>`: `local`, `hosts.name`, `containers.name` o `pods.name`.
- `[paths...]`: directorios que se observarán; de forma predeterminada es el directorio actual.

## Opciones {#options}

| Opción | Significado |
| --- | --- |
| `--command <command>` | Ejecuta un comando de shell en el objetivo seleccionado. |
| `--task <task>` | Ejecuta una tarea de Xec configurada. |
| `--script <script>` | Ejecuta un script de JavaScript o TypeScript a través de Xec. |
| `--pattern <pattern>` | Incluye un patrón de nombre base; puede repetirse. |
| `--exclude <pattern>` | Excluye rutas; la semántica depende del objetivo, ver más abajo. |
| `-d, --debounce <ms>` | Retrasa la acción tras una ráfaga de cambios; valor predeterminado `300`. |
| `--initial` | Se ejecuta una vez después de que el observador esté listo. |
| `--poll` | Usa sondeo del sistema de archivos para un objetivo **local**. |
| `--interval <ms>` | Intervalo de sondeo local o intervalo de respaldo remoto; valor predeterminado `1000`. |
| `-p, --profile <profile>` | Selecciona un perfil de configuración. |
| `-i, --interactive` | Solicita de forma interactiva el objetivo, las rutas y la acción. |
| `-c, --config <path>` | Selecciona un archivo de configuración. |
| `--dry-run` | Imprime el objetivo, las rutas y la acción seleccionados sin iniciarlos. |
| `--quiet`, `--verbose` | Controlan la salida de diagnóstico. |

Proporciona una acción: `--command`, `--task` o `--script`.

## Ejemplos {#examples}

```bash
xec watch local src --pattern '*.ts' --command 'pnpm test'
xec watch local src --script ./scripts/build.ts --initial
xec watch local src styles --pattern '*.ts' --pattern '*.css' --task build
xec watch local src --poll --interval 1000 --command 'pnpm build'
xec watch hosts.dev /app/src --command 'systemctl reload myapp'
xec watch containers.app /src --pattern '*.js' --command 'npm run build'
xec watch pods.frontend /app --exclude node_modules --task reload
xec watch local --interactive
```

## Sintaxis de patrones {#pattern-syntax}

`--pattern` coincide con un **nombre base**, no con una ruta relativa completa. Usa patrones simples `*` y `?`, por ejemplo `*.ts` o `config?.json`. Repite la opción para varios tipos de archivo. La expansión de llaves y los globs de ruta recursivos no forman parte del contrato de coincidencia admitido.

En el código fuente actual, todos los signos de puntuación de un patrón de nombre de archivo se interpretan literalmente, salvo `*` y `?`. Por ejemplo, `*.ts` coincide con `report.ts` y omite `reports`.

Una ruta posicional local como `src/**/*.ts` selecciona la raíz de observación `src` y coincide de forma recursiva con su segmento de nombre base final. Es preferible usar una raíz explícita y `--pattern '*.ts'`; esto también deja claro el alcance analizado.

## Patrones de exclusión {#exclude-patterns}

Para la observación local, las exclusiones son fragmentos literales de ruta. Usa `node_modules`, `.git`, `dist` o `.test.`; `**/*.test.*` no es un glob de exclusión local.

```bash
xec watch local src --exclude .test. --exclude generated --task build
```

En objetivos remotos, las exclusiones se pasan a `inotifywait --exclude`, cuyo comparador es una expresión regular. El respaldo remoto basado en `stat` no proporciona eventos de exclusión por archivo.

## Tipos de acción {#action-types}

Los comandos se ejecutan en el objetivo seleccionado. Los scripts utilizan el cargador de scripts de Xec con el objetivo seleccionado y el motor de ejecución en su contexto. Las tareas utilizan la definición de tarea configurada en el proyecto. Una acción fallida se notifica y la observación continúa.

## Antirrebote {#debouncing}

Los cambios dentro del intervalo de inactividad se combinan en una única acción programada. Un intervalo más largo reduce el trabajo mientras se guardan varios archivos:

```bash
xec watch local src --task build --debounce 1000
```

El antirrebote no es un planificador de compilaciones: un cambio posterior puede iniciar una acción mientras una acción anterior sigue ejecutándose. Los flujos de trabajo que deban serializar o coordinar compilaciones deben gestionar esa política mediante la [API de flujos de trabajo de Ops](../../ops/workflow.md).

## Sondeo frente a observadores nativos {#polling-vs-native-watchers}

La observación local nativa utiliza `fs.watch` de Node y depende de las notificaciones del sistema operativo. Selecciona `--poll` para un sistema de archivos en el que esas notificaciones no sean fiables. El sondeo analiza las raíces seleccionadas en cada intervalo y observa la identidad, el tamaño y los metadatos de modificación de los archivos; puede detectar reemplazos atómicos incluso cuando un proceso de escritura conserva la marca de tiempo de modificación.

El sondeo consume trabajo del sistema de archivos proporcional a los archivos seleccionados. No observa cambios que se crean y eliminan por completo entre dos análisis. Ninguno de los dos modos es un registro duradero de eventos.

## Implementación de la observación remota {#remote-watching-implementation}

Los objetivos SSH, Docker y Kubernetes ejecutan `inotifywait` a través de la ejecución de comandos de su objetivo. Cuando esa herramienta no está disponible, el shell remoto recurre a comparar la marca de tiempo máxima de modificación de los archivos. `--interval` se redondea a segundos enteros, con un mínimo de un segundo. Se admiten tanto GNU `stat` como BSD `stat`.

Este respaldo notifica cambios a nivel de directorio, no una secuencia sin pérdidas de adiciones y eliminaciones de archivos; un cambio que deje sin modificar la marca de tiempo máxima de modificación puede no detectarse. `--poll` selecciona el backend local `FileWatcher` y no fuerza un transporte remoto diferente. No existe ninguna garantía de reconexión automática cuando falla un proceso o conexión de observación remota.

## Manejo de errores {#error-handling}

El observador local pasa a estar listo solo cuando se han admitido todas las raíces. Las raíces faltantes o ilegibles fallan antes del mensaje de disponibilidad o de la acción inicial. Un error posterior del observador o un cierre inesperado hacen fallar el comando en primer plano y liberan sus recursos de observación. Los fallos de las acciones van por separado: se registran mientras el observador sigue vigilando.

## Manejo de señales {#signal-handling}

La primera señal `SIGINT` o `SIGTERM` cancela el comando y espera a que finalicen sus acciones propias y la limpieza del observador. Xec informa del tiempo transcurrido en la limpieza. Una segunda señal de terminación fuerza explícitamente la salida; puede dejar la limpieza incompleta. No existe un manejador `SIGUSR1` para recargar la configuración.

## Códigos de salida {#exit-codes}

El estado de salida es `130` tras `SIGINT` y `143` tras `SIGTERM`. Un ensayo en seco (`--dry-run`) exitoso devuelve `0`; los errores de configuración o de ejecución del observador utilizan los [códigos de salida de la CLI](../cli-reference.md#exit-codes) compartidos, incluidos `10` para una ruta inexistente y `11` para permiso denegado.

## Configuración {#configuration}

Los valores predeterminados del comando van bajo `commands.watch` en `.xec/config.yaml`:

```yaml
commands:
  watch:
    debounce: 300
    poll: false
    interval: 1000
    initial: false
```

## Observación programática {#programmatic-watching}

El observador compartido está disponible en `@xec-sh/loader/watch`. Sus valores predeterminados difieren de los de la CLI: un antirrebote de `200` ms, solo extensiones de script y exclusiones para `node_modules`, `.git`, `dist`, `coverage` y `.turbo`. Establece `extensions: []` para observar todo tipo de archivos. `ignore` contiene fragmentos literales de ruta.

En el código fuente actual, tanto los observadores nativos como los de sondeo buscan estos fragmentos en las rutas relativas a cada raíz seleccionada. Por ejemplo, si eliges explícitamente `dist/src` como raíz, los filtros predeterminados incluyen `dist/src/index.ts` y siguen excluyendo `dist/src/dist/generated.ts`.

```typescript
import { FileWatcher } from '@xec-sh/loader/watch';

const watcher = new FileWatcher(['src', 'styles'], {
  poll: true, pollInterval: 1000, extensions: [],
});
watcher.on('change', event => console.log(event.type, event.relativePath));
watcher.on('error', error => { console.error(error); process.exitCode = 1; });
watcher.once('ready', () => console.log('All roots are watched'));
watcher.start();
// The owner later calls watcher.close().
```

Adjunta los listeners antes de `start()`. `ready` significa que se está observando cada raíz seleccionada; `error` cierra el observador y `close` notifica ese límite del ciclo de vida. Los eventos contienen un `path` absoluto y un `relativePath` relativo a la raíz de observación. `persistent` es `true` de forma predeterminada; usa `false` solo para un observador en segundo plano que no deba mantener vivo el proceso. `close()` es idempotente. Iniciar un observador ya iniciado no crea ninguna suscripción duplicada; un observador cerrado no puede reiniciarse.

El llamador es responsable de cualquier compilación inicial. El observador no sintetiza un cambio inicial de archivo ni serializa manejadores de eventos asíncronos.

## Comandos relacionados {#related-commands}

- [run](run.md): ejecuta scripts y tareas.
- [on](on.md): ejecuta comandos en hosts SSH.
- [in](in.md): ejecuta comandos en contenedores o pods.
- [logs](logs.md): inspecciona los registros de un objetivo.
