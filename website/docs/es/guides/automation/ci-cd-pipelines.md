---
sidebar_position: 2
title: "Creación de pipelines de CI/CD"
description: "Ejecute una misma tarea de Xec localmente y en CI, pruebe su ruta de fallo y pase un artefacto aceptado al despliegue."
slug: "/es/docs/guides/automation/ci-cd-pipelines"
locale: "es"
canonicalId: "guides/automation/ci-cd-pipelines"
canonicalSha256: "1805ec7df5212c34"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - .xec/commands/verify.ts
  - .xec/tests/first-automation.test.js
---

# Creación de pipelines de CI/CD {#building-cicd-pipelines}

Proporcione a los colaboradores y al ejecutor de CI el mismo comando:
`pnpm exec xec run ci`. Comience con una tarea ordenada. Agregue un comando de
proyecto cuando necesite una interfaz tipada, un grafo de dependencias o un
informe legible por máquina.

## ¿Por qué usar Xec para CI/CD? {#why-xec-for-cicd}

Un revisor debe poder reproducir un trabajo fallido a partir del mismo commit y
archivo de bloqueo (`lockfile`). El repositorio define qué comprobar. El
proveedor de CI aporta el ejecutor, el evento, los permisos y el almacenamiento
de artefactos. Un sistema de compilación de paquetes como Turbo puede seguir
gestionando el orden y la caché del espacio de trabajo.

## Estructura básica de un pipeline {#basic-pipeline-structure}

### Pipeline de compilación simple {#simple-build-pipeline}

Use un proyecto Node con `src/index.mjs` y `test/unit.test.mjs`. Si acaba de
completar la [comprobación de catálogo](./first-automation.md), puede conservar su
tarea `check` y usar `task: check` en lugar del paso de pruebas unitarias que
aparece a continuación. Para el ejemplo tal como está escrito, se requieren ambos
archivos. Siga la
[instalación en el proyecto](../../introduction/installation.md#project-installation)
para fijar la versión publicada de la CLI y confirmar el archivo de bloqueo en el
repositorio. Fusione las siguientes tareas en `.xec/config.yaml`.

```yaml
version: '1.0'
tasks:
  ci:syntax:
    command: node --check src/index.mjs
  ci:unit:
    command: node --test test/unit.test.mjs
  ci:
    description: Check syntax before starting unit tests
    timeout: 2m
    steps:
      - name: Check source
        task: ci:syntax
      - name: Run unit tests
        task: ci:unit
```

Ejecute desde la raíz del repositorio. En una copia recién descargada, instale
primero las dependencias bloqueadas.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

La vista previa describe los pasos configurados sin ejecutar las pruebas. Para
comprobar el manejo de fallos en una copia desechable, introduzca un error de
sintaxis en `src/index.mjs`. El comando debe fallar antes de que arranque el
ejecutor de pruebas. Corrija el error y vuelva a ejecutar. Para aislar una
suite que falla, use `pnpm exec xec run ci:unit`.

### Pipeline con etapas {#pipeline-with-stages}

Los pasos se ejecutan en orden y se detienen ante un fallo no controlado de
forma predeterminada. Asigne a cada tarea hija un tiempo de espera si su
ejecutable necesita un plazo límite específico. Establezca un presupuesto
independiente para todo el trabajo de CI. Si su proyecto ya tiene un comando de
compilación, llámelo una vez en la tarea después de las comprobaciones. Para un
espacio de trabajo con grafo de compilación, deje que su herramienta de
compilación resuelva los requisitos previos.

Use [tareas de múltiples pasos](../../configuration/tasks/multi-step-tasks.md)
para comprobaciones ordenadas o grupos independientes. Para dependencias entre
pasos concretos, use `Pipeline` de `@xec-sh/ops/pipeline` dentro de un comando
de proyecto. El [ejemplo de pruebas](./testing.md#test-suite-manager) demuestra
cómo probar un fallo de dependencia sin un ejecutor de CI.

## Integración con GitHub Actions {#github-actions-integration}

### GitHub Action impulsada por Xec {#xec-powered-github-action}

La [receta de GitHub Actions](../../recipes/integration/github-actions.md#complete-cicd-workflow)
descarga el código fuente, aprovisiona la cadena de herramientas, instala desde
el archivo de bloqueo congelado y ejecuta `ci`. Cualquier cambio en la suite
pertenece a la tarea.

### Script de pipeline de CI {#ci-pipeline-script}

Como ejemplo con opciones, el repositorio de Xec registra `verify` en
`.xec/commands/verify.ts`. En una copia de trabajo de Xec con sus dependencias
instaladas, inspeccione ambos planes.

```bash
pnpm exec xec verify --dry-run
pnpm exec xec verify --ci --dry-run
```

El plan local comprueba los tipos del proyecto y ejercita el comando de
verificación y los ejemplos introductorios. El plan de CI añade la compilación de
paquetes y los fixtures de publicación. Ejecute cualquiera de los planes
quitando `--dry-run`. Ambos comandos se detienen ante un fallo.
`pnpm exec xec verify --audit` es una comprobación en línea independiente contra
OSV. Previsualícela con `--audit --dry-run` antes de usarla en un trabajo
restringido. Estas opciones pertenecen al comando de este repositorio. Defina sus
propios comandos en [`.xec/commands`](../../commands/custom/creating-commands.md).

## Despliegues en múltiples entornos {#multi-environment-deployments}

### Pipeline de despliegue progresivo {#progressive-deployment-pipeline}

1. Compile el candidato una vez. Registre el commit de origen, la cadena de
   herramientas y el resumen criptográfico (digest) del artefacto.
2. Pruebe el artefacto real. Conserve los resultados junto con su digest.
3. Requiera aprobación para el destino previsto y la revisión anterior. Verifique
   el digest después de la transferencia y antes de la activación.
4. Compruebe la revisión que atiende tráfico y el estado de salud en el primer
   destino antes de admitir el resto.
   [Ensaye un canary fallido localmente](./deployment.md#simple-file-based-deployment).

## CI/CD basado en Docker {#docker-based-cicd}

### Compilación y pruebas en contenedores {#building-and-testing-in-containers}

Use una imagen de compilación revisada y un espacio de trabajo aislado por
trabajo. Ejecute la misma tarea dentro de la imagen. Mantenga separadas las
dependencias nativas entre sistemas operativos, arquitecturas y versiones del
entorno de ejecución. Una prueba de humo de la imagen final debe iniciar su
punto de entrada real y verificar la disponibilidad antes de que el trabajo
registre el digest de la imagen.

### Pipeline de despliegue en Kubernetes {#kubernetes-deployment-pipeline}

Entregue a un trabajo de despliegue protegido el digest de la imagen aceptada y
el clúster, espacio de nombres y carga de trabajo exactos. Deje que el
controlador del clúster realice el despliegue. Observe la generación solicitada y
las réplicas listas antes de marcar el trabajo como exitoso. Mantenga las
credenciales de despliegue fuera de los trabajos de pull request.

## Funciones avanzadas de pipeline {#advanced-pipeline-features}

### Ejecución condicional {#conditional-execution}

En `Pipeline`, una `condition` falsa produce un paso omitido exitoso. Los pasos
posteriores aún pueden ejecutarse. Un requisito previo fallido normalmente omite
sus dependientes con `success: false`. Cuando una aprobación es obligatoria,
exija evidencia positiva antes de la acción de despliegue. Una comprobación
omitida no puede proporcionarla.

### Pruebas en matriz {#matrix-testing}

Use una matriz del proveedor para aprovisionar diferentes versiones de Node o
sistemas operativos. Use una `matrix` de `Pipeline` para combinaciones de entrada
que puedan compartir un ejecutor. Las variantes se ejecutan secuencialmente
dentro de su grupo de pasos. La opción `concurrency` limita los grupos
simultáneos.

### Monitorización del pipeline {#pipeline-monitoring}

`Pipeline.run` acepta un observador `onEvent` para `step-start`, `step-output`
y `step-complete`. Mantenga los datos sensibles fuera de los registros. Un
observador que falla puede rechazar la ejecución. En los resultados devueltos,
compruebe `success`, `status` y los pasos individuales antes de aceptar un
artefacto.

## Integración con plataformas de CI/CD {#integration-with-cicd-platforms}

### Integración con GitLab CI {#gitlab-ci-integration}

En un trabajo con Node y pnpm fijados disponibles, use la instalación congelada y
`pnpm exec xec run ci` como los dos comandos del trabajo. Conserve los informes
desechables en el directorio de artefactos del trabajo y limite las variables
protegidas únicamente al despliegue.

### Pipeline de Jenkins {#jenkins-pipeline}

Use los mismos comandos en un espacio de trabajo de agente limpio. Deje que el
paso de shell propague el código de salida. Si el trabajo captura un estado
numérico, haga fallar explícitamente la etapa ante un valor distinto de cero.
Recopile los informes en la fase de finalización del trabajo.

## Mejores prácticas {#best-practices}

### 1. Pipeline como código {#1-pipeline-as-code}

Revise juntos la tarea, los comandos del proyecto y el archivo de bloqueo. Incluya
el comando de reproducción más corto posible en la salida del trabajo que falla.

### 2. Configuración del entorno {#2-environment-configuration}

Declare las versiones del entorno de ejecución y los requisitos de servicio.
Reserve puertos, directorios temporales y nombres de bases de datos separados
para ejecuciones concurrentes.

### 3. Gestión de secretos {#3-secrets-management}

Use lecturas anónimas para dependencias públicas. Suministre una identidad de
publicación únicamente a la operación de carga protegida. Trate el código de un
pull request como no confiable.

### 4. Gestión de artefactos {#4-artifact-management}

Conserve los bytes aceptados y sus registros de verificación entre reintentos.
Para publicaciones de paquetes, use la [API de release de Ops](../../ops/release.md)
para preparar, publicar y conciliar el mismo lote. Un acierto de caché por sí
solo no puede establecer la aceptación.

## Solución de problemas {#troubleshooting}

### Problemas comunes {#common-issues}

| Síntoma | Primera comprobación |
| --- | --- |
| Falta la tarea | Confirme la raíz del repositorio y el nombre de la tarea en `.xec/config.yaml`. |
| La vista previa pasó pero la ejecución falló | Inspeccione el primer comando real, las herramientas instaladas y los fixtures de prueba. |
| Se omitió una comprobación obligatoria | Examine el resultado de la dependencia, las condiciones y el estado de cancelación. |
| La activación agotó el tiempo de espera | Lea la operación original y la revisión que atiende tráfico antes de considerar un reintento. |

## Próximos pasos {#next-steps}

- [Diseñar un flujo de trabajo de proyecto](./workflow-design.md)
- [Automatización de pruebas](./testing.md)
- [API de Pipeline](../../ops/pipeline.md)

## Resumen {#summary}

El mismo comando del repositorio debe reproducir un fallo de CI localmente. El
despliegue toma la salida verificada de ese comando y registra qué llegó a cada
destino.
