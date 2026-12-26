---
title: "Receta de integración con GitLab CI"
description: "Reutiliza una tarea de verificación de Xec fijada y mantén el acceso de producción en un trabajo separado de GitLab."
slug: "/es/docs/recipes/integration/gitlab-ci"
locale: "es"
canonicalId: "recipes/integration/gitlab-ci"
canonicalSha256: "d3f5575cf9148cfa"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Receta de integración con GitLab CI {#gitlab-ci-integration-recipe}

## Referencia de implementación {#implementation-reference}

El [comando run](../../commands/built-in/run.md) ejecuta la tarea del proyecto.
Para dependencias explícitas entre operaciones dentro de un trabajo, usa la
[API Pipeline](../../ops/pipeline.md).

## Descripción general {#overview}

Declara la [tarea de CI compartida](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
en `.xec/config.yaml`. Este ejemplo utiliza npm. Confirma en el repositorio la
[configuración del registro del proyecto](../../introduction/installation.md#project-installation),
`package.json` con una dependencia exacta de la CLI y `package-lock.json`. GitLab
proporciona runners, artefactos de trabajos, variables protegidas y programación de ejecuciones.

## Configuración básica de GitLab CI {#basic-gitlab-ci-configuration}

### Pipeline simple con Xec {#simple-pipeline-with-xec}

```yaml
image: node:24-bookworm-slim
stages: [verify, deploy]
variables:
  npm_config_cache: $CI_PROJECT_DIR/.npm
default:
  before_script:
    - npm ci
  cache:
    key:
      files: [package-lock.json]
    paths: [.npm/]
verify:
  stage: verify
  script:
    - npx --no-install xec run ci
```

Fija el resumen (digest) de la imagen del runner seleccionada para obtener entradas de CI inmutables. Valida los cambios de flujo de trabajo con las [herramientas de configuración de CI de GitLab](https://docs.gitlab.com/ci/yaml/).

## Configuración avanzada de pipeline {#advanced-pipeline-configuration}

### Despliegue en múltiples entornos {#multi-environment-deployment}

El ejemplo siguiente asume un comando de proyecto protegido llamado `activate`.
Regístralo únicamente cuando un productor de artefactos pueda suministrar la versión aprobada y su resumen. La tarea de verificación anterior ejecuta pruebas y no crea ninguna versión.

```yaml
# Additional job in the pipeline above.
deploy-production:
  stage: deploy
  needs: [verify]
  environment: production
  resource_group: production
  rules:
    - if: '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH'
      when: manual
  script:
    - npx --no-install xec activate
  variables:
    RELEASE_COMMIT: $CI_COMMIT_SHA
    DEPLOY_TARGET: production
```

El comando debe rechazar cualquier evidencia de lanzamiento faltante y verificar el artefacto antes de la activación. Configura las credenciales protegidas y el entorno de despliegue antes de habilitar el trabajo. El grupo de recursos (`resource_group`) serializa los trabajos dentro de este proyecto.

## Configuración de GitLab Runner {#gitlab-runner-configuration}

### Configuración del ejecutor Docker {#docker-executor-setup}

Selecciona una imagen de runner mantenida de Node 24 con las herramientas requeridas por el trabajo. Una imagen de Node no incluye automáticamente Docker, kubectl, Helm ni CLIs de nube. Aprovisiona esas herramientas mediante la imagen revisada del runner en lugar de instalar herramientas mutables dentro de cada script.

### Ejecutor de Kubernetes {#kubernetes-executor}

El runner es propietario de la identidad de su pod y de sus límites de recursos. Concede al trabajo únicamente el acceso al espacio de nombres que requiera su despliegue. No montes un socket Docker del host sin restricciones ni un `kubeconfig` de `cluster-admin` solo para ejecutar Xec.

## Gestión de secretos {#secret-management}

### Uso de variables de GitLab CI {#using-gitlab-ci-variables}

```typescript
// Inside the project's activation command
const commit = process.env.RELEASE_COMMIT;
const target = process.env.DEPLOY_TARGET;
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('A full release commit is required');
if (target !== 'staging' && target !== 'production') throw new Error('Select a declared deployment target');
console.log(`Prepared inputs for ${target} at ${commit}`);
```

Usa variables protegidas, enmascaradas o de tipo archivo para las credenciales según corresponda; no imprimas sus valores ni vuelques el entorno del proceso.

### Integración con Vault {#vault-integration}

Usa la integración de secretos externos configurada en el runner para materializar una credencial limitada. Xec consume el archivo o la variable de entorno resultante. El intercambio de tokens, la audiencia y la política de confianza pertenecen a esa integración; un script no debe inventar una ruta de lectura de Vault sin autenticación.

## Supervisión y notificaciones {#monitoring-and-notifications}

### Notificaciones de estado del pipeline {#pipeline-status-notifications}

Prefiere la integración de notificaciones del proveedor. Un webhook personalizado debe verificar su respuesta y mantener la URL fuera de los registros:

```typescript
const webhook = process.env.STATUS_WEBHOOK;
if (!webhook) throw new Error('STATUS_WEBHOOK is required');
const response = await fetch(webhook, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ project: process.env.CI_PROJECT_PATH, pipeline: process.env.CI_PIPELINE_ID, status: process.env.CI_JOB_STATUS }),
  signal: AbortSignal.timeout(5000)
});
if (!response.ok) throw new Error(`Notification failed (${response.status})`);
```

Ejecuta esto en la fase de finalización del proveedor; no dejes que una notificación exitosa reemplace el fallo original del trabajo.

## Estrategias de caché {#caching-strategies}

### Configuración eficiente de caché {#efficient-caching-configuration}

Almacena en caché las descargas del gestor de paquetes usando la clave del archivo lockfile, como se mostró arriba. Mantén las credenciales y el estado mutable del despliegue fuera de la caché. Una caché restaurada no sustituye la instalación mediante lockfile ni la verificación de artefactos.

## Optimización del rendimiento {#performance-optimization}

### Ejecución paralela de trabajos {#parallel-job-execution}

Usa trabajos de GitLab para fragmentos independientes de sistema operativo/entorno de ejecución o pruebas, y el `Pipeline` compartido de Xec para los pasos dentro de un trabajo. Evita multiplicar ambos niveles de concurrencia por encima de la capacidad del runner.

## Características específicas de GitLab {#gitlab-specific-features}

### Pipelines de Merge Request {#merge-request-pipelines}

Ejecuta verificaciones en los merge requests sin exponer credenciales de producción. Un pipeline de merge request no es autorización para desplegar su código fuente en un entorno protegido.

### Pipelines hijos dinámicos {#dynamic-child-pipelines}

Genera configuraciones hijas únicamente a partir de datos revisados del repositorio y valídalas con el analizador de GitLab. Mantén la ejecución de tareas de Xec en el punto de entrada explícito del script del trabajo hijo; no evalúes configuraciones arbitrarias como JavaScript.

## Configuración de Xec para GitLab {#xec-configuration-for-gitlab}

Después de instalar con `npm ci`, previsualiza la misma tarea desde la raíz del proyecto.

```bash
npx --no-install xec run ci --dry-run
npx --no-install xec run ci
```

Mantén la lista de comprobaciones dentro de la tarea. El trabajo de GitLab define cuándo se ejecuta y quién puede consumir sus resultados.

## Características de rendimiento {#performance-characteristics}

### Rendimiento del pipeline {#pipeline-performance}

Mide por separado las duraciones de instalación, compilación, pruebas y entrega. Reutiliza un artefacto aceptado tras la verificación en lugar de repetir la compilación durante la publicación.

### Ejecución de trabajos {#job-execution}

Establece los plazos límite de los trabajos del proveedor y los tiempos de espera de las operaciones según el trabajo medido. La cancelación debe esperar a la limpieza de los procesos propios antes de que otro trabajo reutilice la misma instalación.

## Solución de problemas {#troubleshooting}

### Problemas comunes {#common-issues}

Una CLI faltante indica una instalación incompleta del lockfile. Un fallo de resolución de objetivos indica que falta configuración del proyecto. Un fallo de autorización en la nube pertenece al contrato de credenciales del trabajo. Diagnostica la capa que falló en lugar de reintentar todo el despliegue.

## Recetas relacionadas {#related-recipes}

- [GitHub Actions](github-actions.md)
- [Jenkins](jenkins.md)
- [Despliegue de aplicación Node.js](../deployment/node-app-deploy.md)

## Véase también {#see-also}

- [API Pipeline](../../ops/pipeline.md)
- [Configuración](../../configuration/overview.md)
