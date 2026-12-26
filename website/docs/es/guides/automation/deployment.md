---
sidebar_position: 3
title: "Automatización de despliegues"
description: "Ensaya un despliegue canario de Xec de forma local, verifica el artefacto y prueba la reversión antes de conectarte a un destino de despliegue."
slug: "/es/docs/guides/automation/deployment"
locale: "es"
canonicalId: "guides/automation/deployment"
canonicalSha256: "25c04a843814c157"
source_files:
  - packages/ops/src/deploy/index.ts
  - .xec/commands/verify.ts
---

# Automatización de despliegues {#deployment-automation}

Comienza con una [comprobación de CI reproducible](./ci-cd-pipelines.md) y un artefacto
inmutable. Usa un comando de proyecto para decidir qué destinos pueden cambiar, cómo
verificar el resultado y cuándo detenerse. Ensaya la ruta de fallo antes de dar
al comando acceso a un entorno compartido.

## Descripción general {#overview}

Una tarea en `.xec/config.yaml` puede invocar directamente una herramienta de despliegue existente.
Cuando el proyecto necesite opciones y recuperación por destino, coloca la implementación
en `.xec/commands/` y usa [`Deployer`](../../ops/deploy.md) de
`@xec-sh/ops/deploy`. Llama al comando directamente desde CI y desde la terminal.

`Deployer` programa los destinos y ejecuta tus hooks. Un destino es una cadena que se pasa
a esos hooks. Nombrar un servidor no abre una conexión hacia él. Los hooks
eligen el transporte, comprueban la identidad del destino y aplican el cambio.

## Patrones básicos de despliegue {#basic-deployment-patterns}

### Despliegue sencillo basado en archivos {#simple-file-based-deployment}

Prueba esto con un `dist/index.html` no vacío de una compilación local. El ejemplo
necesita `@xec-sh/cli`, `@xec-sh/ops` y `commander` en tu proyecto. Guárdalo
como `.xec/commands/rehearse.ts`. Ambos destinos son archivos en un directorio temporal
nuevo. El comando nunca modifica tu compilación ni contacta a un servidor.

```typescript
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Command } from 'commander';
import { Deployer } from '@xec-sh/ops/deploy';

const digest = (bytes: Uint8Array) =>
  createHash('sha256').update(bytes).digest('hex');

export function command(program: Command): void {
  program
    .command('rehearse')
    .description('Verify a static build in two temporary locations')
    .option('--fail-canary', 'Write an empty first copy to exercise recovery')
    .allowExcessArguments(false)
    .action(async (options: { failCanary?: boolean }) => {
      const bytes = await readFile('dist/index.html');
      if (!bytes.length) throw new Error('Empty build');
      const root = await mkdtemp(join(tmpdir(), 'xec-preview-'));
      try {
        const preview = Deployer.create({
          name: 'preview',
          targets: ['canary', 'second'],
          strategy: 'canary',
          maxConcurrent: 1,
          abortOnFirstFailure: true,
          timeout: 10_000,
          hooks: {
            deploy: async ({ target, signal }) => {
              const corrupt = target === 'canary' && options.failCanary;
              await writeFile(join(root, target), corrupt ? Buffer.alloc(0) : bytes,
                { flag: 'wx', signal });
            },
            verify: async ({ target, version, signal }) => {
              const copy = await readFile(join(root, target), { signal });
              return digest(copy) === version;
            },
            rollback: async ({ target }) => {
              await rm(join(root, target), { force: true });
            },
          },
        });
        const result = await preview.deploy(digest(bytes));
        console.log(JSON.stringify(result));
        if (!result.success) throw new Error('Preview failed');
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    });
}
```

Ejecuta cada caso desde la raíz del proyecto. La segunda invocación falla deliberadamente.

```bash
pnpm exec xec rehearse
pnpm exec xec rehearse --fail-canary
```

| Caso | Primer destino | Segundo destino | Proceso |
| --- | --- | --- | --- |
| Compilación válida | El resumen criptográfico coincide | El resumen criptográfico coincide | Termina correctamente |
| Primera copia dañada | La verificación falla, `rolledBack: true` | `skipped: true` | Termina con error |

El comprobante cuenta los destinos omitidos en `summary.failed`. Inspecciona `targets` para
distinguir una comprobación fallida de un destino que nunca fue modificado. El comando
de proyecto convierte un resultado fallido en una salida de proceso con fallo para CI.

### Despliegue basado en Git {#git-based-deployment}

Registra el commit de origen junto con el resumen criptográfico de la compilación. Para producción, compara
los bytes contra el resumen de la compilación aprobada antes de cualquier escritura. El
ensayo local calcula su propio resumen y solo puede detectar errores de copia.
Para lanzamientos de paquetes, usa la [API de lanzamiento](../../ops/release.md).

## Despliegues sin tiempo de inactividad {#zero-downtime-deployments}

Mantén disponible el lanzamiento actual hasta que un candidato supere una sonda real de
disponibilidad. Comprueba la capacidad, la compatibilidad de la base de datos y el drenado de conexiones antes
de dirigir el tráfico. Mide también los errores y la latencia desde fuera del destino.

### Despliegue azul-verde {#blue-green-deployment}

`blue-green` y `all-at-once` inician los destinos de forma concurrente. La aplicación
aún debe preparar el entorno inactivo, verificarlo y cambiar el
enrutador solo si la revisión activa es la esperada. Conserva la ruta anterior
y sus recursos hasta que se cierre la ventana de reversión.

### Despliegue gradual {#rolling-deployment}

Usa `rolling` con `maxConcurrent: 1` y `abortOnFirstFailure: true` cuando
solo una réplica pueda estar no disponible. Un límite más alto permite que el trabajo ya en
curso termine después de que falle otro destino.

## Despliegues en contenedores {#container-deployments}

Usa un resumen criptográfico de imagen en el registro del despliegue. Deja que la plataforma gestione la programación
dentro de un servicio y usa Xec para secuenciar entornos independientes.

### Despliegue con Docker {#docker-deployment}

Comprueba la identidad de la imagen y el estado de salud del contenedor en ejecución. Verifica los
montajes persistentes antes de reemplazar cualquier contenedor que posea estado.

### Despliegue con Docker Compose {#docker-compose-deployment}

Revisa el proyecto resuelto y los servicios afectados. Mantén los volúmenes de base de datos y
las redes compartidas fuera de una reversión rutinaria de la aplicación.

### Despliegue en Kubernetes {#kubernetes-deployment}

Espera a que la generación de carga de trabajo prevista esté lista. Un pod saludable de
una revisión anterior no demuestra que el candidato esté atendiendo solicitudes.

## Despliegues en plataformas en la nube {#cloud-platform-deployments}

Pasa el ID de revisión del proveedor desde la operación de despliegue hacia la verificación.
Si se pierde una respuesta, consulta esa operación antes de intentar otra escritura.

### Despliegue en AWS ECS {#aws-ecs-deployment}

Identifica la definición de tarea candidata y verifica sus tareas activas saludables
por separado del despliegue anterior.

### Despliegue en Google Cloud Run {#google-cloud-run-deployment}

Comprueba la revisión candidata y registra las asignaciones de tráfico antes de modificarlas.
Restaura la asignación registrada si la nueva ruta falla.

### Despliegue en Azure App Service {#azure-app-service-deployment}

Verifica la ranura de staging y su configuración específica de ranura antes de un intercambio. Sondea
el punto de conexión público después y confirma qué compilación está sirviendo.

## Estrategias de despliegue {#deployment-strategies}

### Despliegue canario {#canary-deployment}

`canary` ejecuta únicamente la primera entrada de `targets`. Solo un resultado exitoso
inicia un despliegue gradual del resto. Elige la primera entrada deliberadamente.
Si necesitas un porcentaje de tráfico o una ventana de observación, implementa esa
política en tus hooks de enrutamiento y verificación.

### Despliegue con banderas de características {#feature-flag-deployment}

Haz seguimiento del lanzamiento y del estado de la bandera por separado. Prueba que restaurar el
valor anterior de la bandera sea seguro para los datos ya escritos por el código nuevo.

## Estrategias de reversión {#rollback-strategies}

### Reversión automatizada {#automated-rollback}

Si el hook de un destino falla, Xec invoca su `rollback` configurado y luego
`onError` con ámbitos de recuperación separados. La reversión puede ejecutarse tras un fallo
en `beforeDeploy`, así que comprueba si cambió algo. Nunca deshagas un despliegue
posterior realizado por otro operador. Un destino fallido no revierte automáticamente
los éxitos previos en otros destinos.

`deployer.rollback()` vuelve a desplegar una versión conocida como válida mediante la misma
instancia y requiere un hook de reversión. Su historial de versiones vive en memoria.
Para un trabajo de CI posterior, persiste la versión previa, las identidades de los destinos y el resultado
del despliegue en un almacén con control de acceso. Practica la restauración con comprobaciones reales
de compatibilidad de datos antes de habilitar la reversión automática.

## Configuración de despliegues {#deployment-configuration}

### Configuración basada en entornos {#environment-based-config}

Resuelve un nombre de entorno revisado a una lista permitida de destinos. Mantén los secretos
en el entorno de despliegue. Establece un `timeout` por destino en milisegundos
y pasa el `signal` del hook a las operaciones que admitan cancelación.

## Mejores prácticas {#best-practices}

### 1. Comprobaciones previas al despliegue {#1-pre-deployment-checks}

Comprueba la identidad prevista, el resumen criptográfico del artefacto, la revisión actual, la capacidad
y la ruta de recuperación antes del primer cambio. Falla ante un destino desconocido.

### 2. Notificaciones de despliegue {#2-deployment-notifications}

Notifica al propietario usando el resultado registrado. Informa por separado el fallo de despliegue,
el fallo de reversión y el fallo de notificación.

### 3. Registro de despliegues {#3-deployment-logging}

Conserva la versión, el destino, la duración y el resultado. El ensayo imprime el
resultado local completo. Para producción, oculta los errores y credenciales antes de
publicar cualquier informe.

## Solución de problemas {#troubleshooting}

### Problemas comunes {#common-issues}

| Observación | Comprobación |
| --- | --- |
| Todos los destinos pasan inmediatamente | Sin `verify` ni `healthCheck`, la comprobación de estado predeterminada tiene éxito. |
| La sonda configurada nunca se ejecuta | Un `verify` personalizado reemplaza la comprobación integrada. Llama a `await ctx.healthCheck()` en ese hook para incluirla. |
| Un despliegue distribuido falló parcialmente | Inspecciona cada destino, incluidos `skipped`, `rollbackError` y `handlerError`. Reconcilia el estado en vivo antes de reintentar. |
| Una solicitud con tiempo de espera agotado pudo haber cambiado el destino | Lee la revisión activa y el estado de la operación. Evita los reintentos a ciegas. |

## Próximos pasos {#next-steps}

Consulta [comandos personalizados](../../commands/custom/creating-commands.md) para el registro
de comandos y [automatización de pruebas](./testing.md) para probar rutas de fallo.

## Resumen {#summary}

Usa el mismo comando para ensayar tanto el éxito como el fallo. Antes de pasar a producción,
reemplaza las operaciones temporales con archivos por un mecanismo de despliegue verificado
y demuestra que un candidato fallido deja disponible una versión funcional.
