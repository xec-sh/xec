---
sidebar_position: 2
sidebar_label: "Inicio rápido"
title: "Inicio rápido"
description: "Ejecute un script, defina una tarea, inspeccione la configuración y seleccione un destino"
slug: "/es/docs/introduction/quick-start"
locale: "es"
canonicalId: "introduction/quick-start"
canonicalSha256: "1afbd2f5f3c82993"
---

# Inicio rápido {#quick-start}

Utilice Node.js 22.18.0 o posterior. Para un único comando existente, instale Xec y
vaya directamente al [ejemplo de tarea](#project-configuration). El script siguiente
muestra cómo leer un argumento y procesar la salida de un comando.

## Instalar en su proyecto {#installation}

Configure el [registro del proyecto](./installation.md#project-installation) para npm
o pnpm 12. Las instalaciones públicas no necesitan token. Ejecute los comandos de npm en el
directorio que contiene `package.json`.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
```

Confirme en el repositorio la configuración de registro del proyecto, el manifiesto y el archivo de bloqueo. Los ejemplos
siguientes usan `npx xec` para ejecutar la CLI local. Con pnpm, utilice `pnpm exec xec`.

## Ejecutar un script {#execute-a-script}

Cree `inspect.ts`:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const label = args[0] ?? 'local';
const version = await $`node --version`.text();
console.log({ label, version });
```

```bash
npx xec run inspect.ts workstation
```

Xec proporciona `$`, `args` y demás variables globales de script documentadas. La referencia de tipos
ayuda a un editor a entenderlas; no inicia Xec. Si ejecuta código dentro de
una aplicación existente en su lugar, importe `$` explícitamente desde `@xec-sh/core`.

Utilice TypeScript cuando un flujo de trabajo necesite análisis de datos, entradas tipadas, ramificaciones o
`try`/`finally`. Un archivo cargado por Xec se ejecuta con los privilegios del proceso de la CLI;
no está aislado en un sandbox.

## Dar nombre al trabajo repetido {#project-configuration}

Cree `.xec/config.yaml`:

```yaml
version: "1.0"
name: first-xec-project

tasks:
  check-node:
    description: Report the local Node.js version
    command: node --version

  greet:
    description: Greet a named operator
    params:
      - name: name
        type: string
        default: engineer
    env:
      GREETING: "Hello, ${params.name}"
    command: node -e "console.log(process.env.GREETING)"

  check:
    description: Run the project checks in order
    steps:
      - name: Node version
        task: check-node
      - name: Greeting
        task: greet
```

```bash
npx xec inspect tasks
npx xec inspect tasks check --explain
npx xec run check
npx xec run greet -p name=Ada
```

`check-node`, `greet` y `check` pertenecen a este proyecto. `xec run` es el comando integrado
que los ejecuta. El saludo viaja a través de una variable de entorno en lugar de
formar parte de un comando de shell. Xec 0.13.10 también pasa las sustituciones de comandos YAML admitidas
a través del escape de argumentos de Core. Mantenga de confianza la configuración redactada:
sus comandos literales y scripts son código ejecutable.

## Seleccionar un destino {#working-with-different-environments}

Para un servidor SSH existente, amplíe la misma configuración con:

```yaml
targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      hostKeyChecking: strict
```

Verifique y registre la clave de host del servidor mediante su procedimiento de confianza SSH antes de
usar el modo estricto. Luego ejecute:

```bash
npx xec inspect targets
npx xec on hosts.build "node --version"
```

Para un contenedor Docker o un pod de Kubernetes existentes, los comandos integrados correspondientes
son:

```bash
npx xec in containers.app "node --version"
npx xec in pods.api "node --version"
```

Esos dos últimos comandos requieren definiciones de destino coincidentes y recursos en
ejecución. Xec no crea una aplicación ni instala Node en un destino simplemente
porque su nombre aparezca en la línea de comandos.

## Manejar los resultados explícitamente {#error-handling}

En un script de Xec:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const result = await $`node -e "process.exit(3)"`.nothrow();
if (!result.ok) {
  console.error(`The check exited with ${result.exitCode}`);
}
```

Los comandos normalmente rechazan cuando salen con código distinto de cero. `.nothrow()` permite inspeccionar un
resultado de comando completado; los fallos de transporte y la finalización remota incierta
aún requieren su propio manejo. No repita un comando que cambia estado simplemente
porque el llamador perdió su respuesta.

## Hacer crecer la interfaz del proyecto {#creating-custom-commands}

Elija [comandos dinámicos](../commands/custom/creating-commands.md) cuando los operadores
necesiten opciones estructuradas, ayuda contextual o confirmación. Mantenga la implementación
en funciones reutilizables y utilice [pipelines de Ops](../ops/pipeline.md) cuando los pasos
necesiten un grafo de dependencias explícito. Ninguno requiere un ejecutor de shell alternativo.

`--dry-run` es específico del comando seleccionado. En 0.13.10, las vistas previas de scripts y tareas
no ejecutan el programa. La configuración que requiere valores ejecutables
se rechaza durante la vista previa. Una vista previa no puede demostrar conectividad, estado del servicio
ni el resultado final; consulte el [contrato de `run`](../commands/built-in/run.md).

## Véase también {#see-also}

- [Su primera automatización](../guides/automation/first-automation.md) ejecuta una prueba de catálogo desatendida.
- [Diseñar un flujo de trabajo de proyecto](../guides/automation/workflow-design.md) añade una comprobación de Ops con una opción tipada.
- [Conceptos principales](./core-concepts.md): ejecución, destinos y propiedad.
- [Configuración](../configuration/overview.md): archivos, perfiles y variables.
- [Tareas](../configuration/tasks/overview.md): comportamiento admitido y límites de las tareas.
- [Referencia de `run`](../commands/built-in/run.md): argumentos y modos de ejecución.
