---
title: "Diseñar un flujo de trabajo de proyecto"
description: "Elija una tarea o comando, verifique un sitio generado con Ops y reutilice el grafo de compilación del espacio de trabajo."
slug: "/es/docs/guides/automation/workflow-design"
locale: "es"
canonicalId: "guides/automation/workflow-design"
canonicalSha256: "3848dddc093ddd44"
source_files:
  - packages/ops/src/site.ts
  - .xec/commands/docs.ts
  - .xec/tests/first-automation.test.js
---

# Diseñar un flujo de trabajo de proyecto {#design-a-project-workflow}

Comience por el resultado que necesita un desarrollador. Para la
[verificación del catálogo](./first-automation.md), bastan una prueba y una tarea.
Cuando una tienda crece hasta convertirse en un espacio de trabajo, mantenga `xec run check` como
punto de entrada y deje que las herramientas del espacio de trabajo decidan qué paquetes probar.

## Elegir un punto de entrada {#choose-an-entry-point}

| Lo que necesita el proyecto | Dónde corresponde |
| --- | --- |
| Un comando con nombre y un plazo límite | Una tarea en [`.xec/config.yaml`](../../configuration/overview.md) |
| Un proceso hijo dentro de una aplicación o prueba existente | [`@xec-sh/core`](../../core/execution-engine/overview.md) |
| TypeScript que calcula la siguiente acción a partir de un resultado | Un script ejecutado con [`xec run`](../../commands/built-in/run.md) |
| Opciones y ayuda específicas del proyecto | Un [comando personalizado](../../commands/custom/creating-commands.md) en `.xec/commands/` |
| Varias operaciones con dependencias explícitas | Un [pipeline](../../ops/pipeline.md) o [workflow](../../ops/workflow.md) |
| Entrada de terminal e indicadores de progreso | [`@xec-sh/kit`](../../kit/index.md) |
| Publicación de paquetes y recuperación | El [flujo de publicación](../../ops/release.md) |

Elija un único punto de entrada para cada trabajo. Si una tarea puede llamar directamente a la herramienta,
un script que reenvíe los argumentos añade otro lugar que mantener.

## Dar a una operación existente un comando de proyecto {#give-an-existing-operation-a-project-command}

Suponga que la tienda publica una guía de productos. Los editores previsualizan una compilación local
y CI comprueba un directorio de salida distinto. El proyecto aporta su dominio,
los archivos requeridos y las secciones documentadas. El
[verificador de sitios de Ops](../../ops/index.md#modules) compartido ya sabe analizar HTML
y seguir enlaces locales.

Con el [registro del proyecto](../../introduction/installation.md#project-installation)
configurado, añada `@xec-sh/ops@0.13.10` como dependencia de desarrollo exacta.
Mantenga `@xec-sh/cli` en la misma versión. Declare `commander` para la importación
de tipos si realiza comprobación de tipos sobre comandos del proyecto. Guarde esto como
`.xec/commands/check-site.ts`.

```typescript
import type { Command } from 'commander';
import { verifyStaticSite } from '@xec-sh/ops/site';

export function command(program: Command) {
  program
    .command('check-site')
    .description('Verify links and sections in the published guide')
    .requiredOption('--output <directory>', 'Directory containing the generated HTML')
    .allowExcessArguments(false)
    .action(({ output }: { output: string }) => {
      const { routes, anchors, links } = verifyStaticSite({
        output,
        origin: 'https://shop.example',
        baseline: [{ route: '/', anchors: ['prices'] }],
        requiredFiles: ['/guide.css'],
      });
      console.log(JSON.stringify({ pages: routes.length, anchors, links }));
    });
}
```

Para hacer una pequeña prueba, cree un archivo vacío `preview/guide.css` y guarde esto como
`preview/index.html`.

```html
<!doctype html>
<link rel="stylesheet" href="/guide.css">
<h1 id="prices">Prices</h1>
<a href="#prices">Price guide</a>
```

```bash
pnpm exec xec check-site --help
pnpm exec xec check-site --output preview
```

Espere `{"pages":1,"anchors":1,"links":2}`. Cambie únicamente el enlace a
`#missing`. El comando debe fallar e identificar esa referencia. Restaure el
enlace y luego apunte `--output` hacia la compilación real. La línea base cuenta las
secciones preservadas. La verificación de enlaces cubre cada página renderizada, incluidas las páginas nuevas.
Las URL absolutas en un origen diferente se omiten. Conserve el origen y las
rutas requeridas en el comando para que se aplique la misma política en CI.

Registrar un comando no debería tener más efectos que declarar su interfaz.
Lea las entradas y ejecute las comprobaciones dentro de la acción. De ese modo, `--help` funciona en
un checkout limpio. Si un trabajo necesita varias comprobaciones fijas, llame al comando desde
una [tarea](./ci-cd-pipelines.md#simple-build-pipeline) con
`command: xec check-site --output build` después del paso de compilación.

## Separar la ejecución del destino {#separate-execution-from-destination}

La CLI ejecuta un script TypeScript de forma local. El destino selecciona dónde se ejecuta
un comando de Xec. Una lectura de archivo local sigue utilizando el sistema de archivos del host de la CLI.

| Destino | Comprobar antes de ejecutar |
| --- | --- |
| Local | Directorio de trabajo, permisos y ejecutables disponibles |
| SSH | Identidad del host, credenciales y ruta a las entradas remotas |
| Docker | Acceso al demonio, contenido de la imagen y archivos montados |
| Kubernetes | Contexto, namespace, pod, contenedor y permisos |

Por ejemplo, una prueba dentro de un contenedor necesita una copia o montaje del mismo
catálogo utilizado por la comprobación local. Compare la revisión de entrada antes de
investigar resultados de prueba distintos.

## Mantener el grafo de compilación donde corresponde {#keep-the-build-graph-where-it-belongs}

Suponga que la tienda ya utiliza Turbo. Su archivo `turbo.json` define `build`
y `test`, incluyendo qué pruebas necesitan dependencias compiladas. Reemplace
la tarea de proyecto único en `.xec/config.yaml` por esta tarea de espacio de trabajo.

```yaml
version: '1.0'
tasks:
  check:
    description: Build and test the workspace
    command: pnpm exec turbo run build test
```

Instale primero desde el archivo de bloqueo (`lockfile`). Después, los desarrolladores y CI ejecutan
`pnpm exec xec run check`. Turbo planifica el trabajo de los paquetes y reutiliza
salidas basándose en sus entradas declaradas. Mantenga los scripts de paquete como
`test` enfocados en el paquete individual. Llamar a la verificación raíz desde la prueba
de un paquete volvería a iniciar todo el grafo.

## Las matrices y las cachés tienen funciones distintas {#matrices-and-caches-have-different-jobs}

Una matriz nombra las combinaciones que deben probarse. Una fila etiquetada como `node: 24` necesita
un ejecutor o imagen que realmente proporcione Node 24. Haga que CI seleccione cada
entorno de ejecución y registre `node --version` junto con el resultado.

Una caché de compilación restaura artefactos. Incluya las entradas que cambian la salida,
como la versión del compilador. Un resultado de proceso en caché por sí solo no puede restaurar
un directorio `dist/` faltante.

## Diseñar el manejo de fallos antes del despliegue {#design-failure-before-deployment}

1. Haga que una prueba falle y verifique que el despliegue nunca comience.
2. Asigne un límite al trabajo concurrente. Espere a que los trabajos iniciados terminen o se detengan
   antes de limpiar su directorio compartido.
3. Si un comando remoto agota el tiempo límite, inspeccione el destino. La operación
   puede haberse completado después de cerrarse la conexión.
4. Haga coincidir el artefacto desplegado con la revisión auditada antes de reintentar
   o revertir. Si no puede determinar qué revisión está activa,
   deténgase e informe el resultado incierto.
