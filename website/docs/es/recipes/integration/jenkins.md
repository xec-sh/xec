---
title: "Receta de integración con Jenkins"
description: "Usa la misma tarea de verificación de Xec en pipelines declarativos y con script de Jenkins."
slug: "/es/docs/recipes/integration/jenkins"
locale: "es"
canonicalId: "recipes/integration/jenkins"
canonicalSha256: "eea4b669745d8c40"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Receta de integración con Jenkins {#jenkins-integration-recipe}

## Referencia de implementación {#implementation-reference}

`apps/xec/src/commands/run.ts` implementa el punto de entrada del script; `packages/ops/src/pipeline/index.ts` proporciona pasos y resultados compartidos.

## Descripción general {#overview}

Jenkins selecciona agentes, credenciales y límites de trabajos. Usa la
[tarea compartida de ci](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
para ofrecer a los desarrolladores y a Jenkins una única lista de comprobaciones. Elige cualquiera de los estilos
de pipeline que aparecen a continuación.

## Pipeline declarativo {#declarative-pipeline}

### Pipeline básico de Jenkins {#basic-jenkins-pipeline}

Aprovisiona un agente etiquetado `node24` con Node 24 y las herramientas necesarias.
Estos ejemplos usan npm. Confirma en el repositorio la [configuración de registro del proyecto](../../introduction/installation.md#project-installation),
una dependencia fijada de `@xec-sh/cli` y el archivo lockfile de npm.

```groovy
pipeline {
  agent { label 'node24' }
  options {
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
  }
  stages {
    stage('Install') { steps { sh 'npm ci' } }
    stage('Verify') { steps { sh 'npx --no-install xec run ci' } }
  }
}
```

Este ejemplo usa pasos de agente Unix. Usa el paso `bat` o `powershell` de Jenkins en un agente Windows. Consulta la [sintaxis de pipelines de Jenkins](https://www.jenkins.io/doc/book/pipeline/syntax/) para conocer las directivas y complementos instalados.

## Pipeline avanzado con Docker {#advanced-pipeline-with-docker}

### Pipeline de Docker multietapa {#multi-stage-docker-pipeline}

Usa un agente con capacidad Docker revisado cuando la aplicación realmente compile o despliegue imágenes. Mantén el resumen criptográfico de la imagen y la aceptación de artefactos en el script de despliegue de Xec de la aplicación. Ejecutar Xec dentro de un contenedor no otorga automáticamente acceso seguro al daemon de Docker del host.

## Pipeline con script {#scripted-pipeline}

### Generación dinámica de pipelines {#dynamic-pipeline-generation}

```groovy
node('node24') {
  checkout scm
  stage('Install') { sh 'npm ci' }
  stage('Verify') { sh 'npx --no-install xec run ci' }
}
```

Mantén las etapas seleccionadas dinámicamente restringidas a datos revisados del proyecto. No construyas código fuente de shell a partir del texto de una pull request.

## Biblioteca compartida de Jenkins {#jenkins-shared-library}

### Biblioteca de pipelines de Xec {#xec-pipeline-library}

Mantén la selección de agentes y la vinculación de credenciales en la biblioteca compartida. Llama a
`npx --no-install xec run ci` desde el proyecto descargado. De este modo, cambiar las
comprobaciones requiere una sola revisión en el repositorio del proyecto.

## Pipeline en Blue Ocean {#blue-ocean-pipeline}

### Configuración visual de pipelines {#visual-pipeline-configuration}

Nombra las etapas de Jenkins según límites significativos como instalación, verificación y activación. Los eventos estructurados de pipeline de Xec describen pasos dentro de una etapa. Un visor cambia la presentación, no el contrato de ejecución.

## Jenkins Configuration as Code {#jenkins-configuration-as-code}

### JCasC con trabajos de Xec {#jcasc-with-xec-jobs}

Gestiona las etiquetas de agentes, las credenciales y la configuración de trabajos mediante Jenkins Configuration as Code y los complementos de trabajos instalados. Xec no proporciona un esquema JCasC separado. Valida la configuración frente a las versiones exactas de los complementos en ese controlador.

## Gestión de credenciales {#credentials-management}

### Uso de credenciales de Jenkins {#using-jenkins-credentials}

En un trabajo protegido independiente, vincula credenciales únicamente mientras ejecutas el
[comando de proyecto](../../commands/custom/creating-commands.md) aprobado.
Este ejemplo supone un comando `activate` definido por el proyecto que verifica una
versión de staging revisada. Nunca ejecutes este trabajo en una copia de trabajo no confiable.

```groovy
node('node24') {
  checkout scm
  sh 'npm ci'
  withCredentials([string(credentialsId: 'staging-deploy-token', variable: 'DEPLOY_TOKEN')]) {
    sh 'npx --no-install xec activate'
  }
}
```

El comando lee `process.env.DEPLOY_TOKEN` y debe mantenerlo fuera de los registros. Los permisos de despliegue siguen perteneciendo al proveedor configurado.

## Supervisión del rendimiento {#performance-monitoring}

### Recopilación de métricas del pipeline {#pipeline-metrics-collection}

Registra la duración y el estado de salida de la etapa de verificación. Cuando el trabajo
ya utilice un [pipeline de Ops](../../ops/pipeline.md), el resultado de su ejecución también
incluye `duration`, `status` y un desglose por paso. Recopila estos datos de la
invocación original. Conserva un resultado fallido incluso si la carga de métricas tiene éxito.

## Agentes de Jenkins con Xec {#jenkins-agents-with-xec}

### Configuración de agentes Docker {#docker-agent-configuration}

Construye la imagen del agente a partir de una base Node 24 revisada y fija su resumen criptográfico en Jenkins. Instala las dependencias del proyecto con el lockfile en el trabajo. Mantén las credenciales SSH, de registro y de la nube fuera de la imagen.

### Agente de Kubernetes {#kubernetes-agent}

El complemento de Kubernetes de Jenkins es propietario del pod del agente. Su cuenta de servicio debe coincidir con el acceso requerido por el trabajo, y sus límites de recursos deben reflejar la concurrencia declarada. Un agente de Kubernetes no es automáticamente un destino de despliegue.

## Configuración de Xec para Jenkins {#xec-configuration-for-jenkins}

Antes de cambiar la configuración del agente, reproduce el trabajo desde la raíz del
repositorio con la misma versión de Node.

```bash
npm ci
npx --no-install xec inspect tasks
npx --no-install xec run ci
```

Si falta `ci`, comprueba la declaración de la tarea y el directorio de trabajo.

## Características de rendimiento {#performance-characteristics}

### Rendimiento del pipeline {#pipeline-performance}

Mide por separado la instalación de paquetes, compilación, pruebas y transferencia. Reutiliza artefactos verificados y cachés de descarga de paquetes sin almacenar en caché credenciales ni estado mutable de instalación.

### Consejos de optimización {#optimization-tips}

Paraleliza trabajos de verificación independientes dentro de la capacidad del agente. Serializa las mutaciones sobre una misma instalación. No ejecutes a la vez una matriz de Jenkins y un grupo interno ilimitado de trabajadores sobre la misma máquina.

## Solución de problemas {#troubleshooting}

### Problemas comunes {#common-issues}

Verifica la versión de Node del agente, la instalación mediante lockfile, la raíz del proyecto y el alcance de las credenciales del proveedor. Si un trabajo se interrumpe, espera a la limpieza propia y revisa el estado registrado del destino antes de reiniciar un despliegue.

## Recetas relacionadas {#related-recipes}

- [GitHub Actions](github-actions.md)
- [GitLab CI](gitlab-ci.md)
- [Despliegue con Docker](../deployment/docker-deploy.md)

## Véase también {#see-also}

- [API de Pipeline](../../ops/pipeline.md)
- [Comando Run de la CLI](../../commands/built-in/run.md)
