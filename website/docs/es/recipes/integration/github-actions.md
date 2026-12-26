---
title: "Integración con GitHub Actions"
description: "Inicialice un proyecto Xec fijado en un ejecutor de GitHub y llame a la misma tarea de verificación usada localmente."
slug: "/es/docs/recipes/integration/github-actions"
locale: "es"
canonicalId: "recipes/integration/github-actions"
canonicalSha256: "e07200996bef6dec"
source_files:
  - .github/actions/setup-pnpm/action.yml
  - .github/actions/setup-pnpm/setup.mjs
  - .github/workflows/test.yml
  - .xec/commands/verify.ts
  - apps/xec/src/commands/run.ts
---

# Integración con GitHub Actions {#github-actions-integration}

## Problema {#problem}

Una prueba agregada al comando local de un desarrollador puede desaparecer de CI si un
flujo de trabajo mantiene una segunda lista de comprobaciones. Dé al trabajo un único punto de
entrada del proyecto y mantenga la configuración del ejecutor en GitHub Actions.

## Solución {#solution}

Use un archivo `.xec/config.yaml` confirmado en el repositorio para las comprobaciones y una dependencia de
desarrollo fijada en `@xec-sh/cli`. De este modo, una solicitud de incorporación (pull request) puede ejecutar el mismo código
con acceso de solo lectura al repositorio y sin credenciales de publicación.

## Ejemplo rápido {#quick-example}

Comience con la [tarea `ci`](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline).
Después de descargar el código y realizar una instalación congelada, invóquela en un solo paso.

```yaml
- name: Verify the checkout
  run: pnpm exec xec run ci
```

`ci` es el nombre de la tarea del proyecto. En un repositorio con un comando de verificación
tipado, use su interfaz declarada en su lugar. Por ejemplo, el repositorio de Xec
usa `pnpm exec xec verify --ci` para sus comprobaciones de automatización.

## Recetas completas de GitHub Actions {#complete-github-actions-recipes}

### Configuración de la acción de Xec {#xec-action-setup}

La [acción setup-pnpm](https://github.com/xec-sh/xec/tree/main/.github/actions/setup-pnpm)
se ejecuta con módulos integrados de Node antes de que Xec esté instalado. Lee la versión exacta
de `packageManager` desde el `package.json` del proyecto descargado y
requiere una entrada coincidente en el primer documento de `pnpm-lock.yaml`. La
plataforma y arquitectura del ejecutor seleccionan el archivo `@pnpm/exe.*`. La
acción lo descarga de forma anónima desde `https://registry.omnitron.dev/`,
verifica el SHA-512 antes de la extracción y comprueba la versión del ejecutable.

Ejecute `actions/setup-node` primero. Omita las credenciales del registro y ejecute la instalación
congelada en el **siguiente** paso para que vea el nuevo `PATH` y la configuración aislada
de npm. Para dependencias nativas en Linux, establezca `node-gyp: 'true'`
bajo `with` para usar el shim y los encabezados incluidos con el entorno de ejecución Node
seleccionado. Otras plataformas ignoran esta opción.

El ejemplo usa la acción desde un commit revisado de Xec. Puede reutilizarla
sin copiar ningún script en su repositorio. En el propio Xec, los flujos de trabajo
usan `./.github/actions/setup-pnpm` para probar la revisión descargada.
Configure el [acceso al registro](../../introduction/installation.md#project-installation)
y confirme el lockfile antes de habilitar el flujo de trabajo.

### Flujo de trabajo completo de CI/CD {#complete-cicd-workflow}

Guárdelo como `.github/workflows/ci.yml` en el proyecto que contiene la tarea `ci`.
Este trabajo cubre la validación. Mantenga el despliegue en un trabajo protegido que consuma
un artefacto aceptado del commit revisado.

```yaml
name: Verify project
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    strategy:
      fail-fast: false
      matrix:
        node: ['22.23.4', '24.13.0']
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version: ${{ matrix.node }}
          package-manager-cache: false
      - uses: xec-sh/xec/.github/actions/setup-pnpm@e35983cf7c5ac9a5758e99f61207b5c2121bbdf6
      - name: Install dependencies
        run: pnpm install --frozen-lockfile
      - name: Verify the checkout
        run: pnpm exec xec run ci
```

El ejemplo fija las revisiones de las acciones. Revise esas fijaciones y la matriz de Node
junto con los cambios en los entornos de ejecución compatibles con el proyecto.

### Scripts de Xec para CI/CD {#xec-scripts-for-cicd}

Cuando una tarea necesite opciones tipadas o salida estructurada, registre un comando en
`.xec/commands/`. Deje que el comando gestione la validación de argumentos, el orden de los pasos, los plazos
y la propagación de fallos. Inspeccione la ayuda generada antes de usarlo en un trabajo.
Un comando de automatización puede informar de un plan sin ejecutarlo si el proyecto
implementa esa opción.

### Pruebas en matriz {#matrix-testing}

Cada trabajo de la matriz instala el grafo fijado en su propio entorno de ejecución. Con
`fail-fast: false`, un fallo en un Node anterior permite que el trabajo en el Node más reciente termine.
Incluya el entorno de ejecución y la plataforma en los nombres de los artefactos. Mantenga un único
productor designado para el lote de lanzamiento de modo que ejecuciones separadas no puedan publicar bytes en conflicto.

### Flujos de trabajo reutilizables {#reusable-workflows}

Comparta la configuración del ejecutor mediante `workflow_call` cuando múltiples proyectos usen
el mismo contrato. Mantenga fijo el comando y pase entradas restringidas como
las versiones de entorno de ejecución compatibles. Evite aceptar texto de shell arbitrario o
reenviar todos los secretos desde quien invoca.

## Ejemplos de uso {#usage-examples}

Con la versión fijada de pnpm ya disponible, reproduzca el trabajo fallido de la matriz
desde una copia limpia en la misma versión de Node.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

La vista previa ayuda a inspeccionar la secuencia. Solo la invocación final ejecuta las
comprobaciones. Para este ejemplo, `pnpm exec xec run ci:unit` aísla las pruebas.

## Mejores prácticas {#best-practices}

Mantenga la publicación privilegiada separada de las solicitudes de incorporación (pull requests). Si la publicación
requiere un `push` exitoso en `main`, verifique el flujo de trabajo, evento, rama,
commit y conclusión antes de la primera carga. La
[API de lanzamiento](../../ops/release.md) de Ops proporciona una ruta de publicación compartida para
comandos del proyecto. Una prueba exitosa sobre una referencia de fusión de PR cubre una identidad
de origen diferente.

## Solución de problemas {#troubleshooting}

### Depuración de flujos de trabajo {#workflow-debugging}

| Síntoma | Inspeccionar |
| --- | --- |
| Discrepancia en el lockfile del gestor de paquetes | El valor exacto de `packageManager` y el primer documento YAML en el lockfile. |
| Falta `pnpm` | El paso de inicialización, su estado de salida y si la instalación comienza en un paso posterior. |
| `Task 'ci' not found` | El directorio de descarga, `.xec/config.yaml` y el nombre de la tarea. |
| El trabajo informa éxito tras una prueba fallida | El manejo de errores del paso, las condiciones omitidas y si el comando propaga el resultado fallido. |

### Problemas de permisos {#permission-issues}

Un fallo de lectura durante la instalación de dependencias requiere comprobar las URL del registro,
la configuración de ámbitos (scopes) y la versión solicitada. Los paquetes públicos de Xec
están disponibles sin token de publicador. Para un error de permisos en un artefacto o despliegue,
inspeccione el trabajo afectado y el entorno protegido por separado.

## Temas relacionados {#related-topics}

- [Pipelines de CI/CD](../../guides/automation/ci-cd-pipelines.md)
- [Comandos de proyecto](../../commands/custom/creating-commands.md)
- [Automatización de despliegues](../../guides/automation/deployment.md)
