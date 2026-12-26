---
title: "Despliegue de aplicaciones Node.js"
description: "Despliegue servicios Node.js con contratos explícitos de lanzamiento y aceptación"
slug: "/es/docs/recipes/deployment/node-app-deploy"
locale: "es"
canonicalId: "recipes/deployment/node-app-deploy"
canonicalSha256: "e0c36e193119b77b"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Despliegue de aplicaciones Node.js {#nodejs-application-deployment}

## Problema {#problem}

Una actualización de código fuente, la instalación de dependencias, el cambio de proceso y una aplicación saludable son estados diferentes. El despliegue debe preservar esa distinción y ofrecer una ruta de recuperación conocida.

## Solución {#solution}

Utilice el `Deployer` compartido para coordinar los destinos. La aplicación es propietaria de la instalación de su versión, el gestor de procesos, la compatibilidad de la base de datos y el registro duradero de la versión anterior. Xec coordina los ganchos (hooks) e informa el resultado de cada destino; no infiere ese protocolo a partir de `git pull` ni del nombre de un proceso.

## Ejemplo rápido {#quick-example}

El destino ya contiene los scripts de paquete revisados `deploy:release` y `verify:release`. Pase un identificador de versión inmutable en lugar de `latest`.

```typescript
const version = args[0];
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`npm run deploy:release -- ${version}`;
await server`npm run verify:release -- ${version}`;
```

Estos dos scripts de paquete deben instalar/activar y verificar realmente esa versión. Xec no proporciona comandos con esos nombres específicos de la aplicación.

## Receta completa de despliegue {#complete-deployment-recipe}

### Configuración {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    staging:
      type: ssh
      host: staging.example.com
      user: deploy
      hostKeyChecking: strict
    production:
      type: ssh
      host: production.example.com
      user: deploy
      hostKeyChecking: strict
tasks:
  deploy:
    description: Deploy and verify a prepared release
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy.ts ${params.commit}
```

Aprovisione la clave de host y las credenciales esperadas antes de ejecutar. El punto de entrada de despliegue de la aplicación debe serializar las actualizaciones conflictivas sobre la misma instalación.

### Script de despliegue {#deployment-script}

```typescript
// scripts/deploy.ts
import { ConfigurationManager, TargetResolver, createTargetEngine, Deployer } from '@xec-sh/ops';
const version = args[0] ?? process.env.RELEASE_COMMIT;
const environment = process.env.DEPLOY_TARGET ?? 'staging';
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const server = (await createTargetEngine(target)).cd('/srv/app');
const result = await Deployer.create({
  name: 'node-service',
  targets: [target.id],
  strategy: 'rolling',
  maxConcurrent: 1,
  abortOnFirstFailure: true,
  timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await server`npm run deploy:prepare -- ${ctx.version}`.signal(ctx.signal); },
    deploy: async ctx => { await server`npm run deploy:activate -- ${ctx.version}`.signal(ctx.signal); },
    verify: async ctx => (await server`npm run verify:release -- ${ctx.version}`.signal(ctx.signal).nothrow()).ok,
    rollback: async ctx => { await server`npm run deploy:restore-reviewed`.signal(ctx.signal); }
  }
}).deploy(version);
console.log(result);
if (!result.success) throw new Error('Deployment failed; inspect target and rollback results');
```

`deploy:prepare` comprueba el archivo empaquetado, la compatibilidad y la versión de recuperación disponible sin cambiar procesos. `deploy:activate` conmuta la instalación. `verify:release` comprueba tanto la identidad como el comportamiento. `deploy:restore-reviewed` restaura el estado duradero previamente aceptado y lo verifica; debe ser seguro cuando la preparación falla antes de la activación. Defina estos scripts en el proyecto de destino. El resultado en memoria de `Deployer` no es un registro duradero de lanzamientos.

### Comprobaciones previas al despliegue {#pre-deployment-checks}

Antes de la primera mutación, verifique la identidad del destino, el espacio disponible en disco, el resumen criptográfico (digest) exacto del artefacto, la compatibilidad del esquema y el artefacto de recuperación. Ejecute las comprobaciones declaradas del proyecto:

```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`node --version`;
await server`npm run deploy:preflight`;
```

No reinstale dependencias de producción en el directorio activo como prueba previa al despliegue.

### Validación posterior al despliegue {#post-deployment-validation}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const expected = args[0];
if (!expected) throw new Error('Pass the expected release identity');
await HealthChecker.create().http('https://staging.example.com/health', { status: 200, timeout: 3000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 1000 });
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')
  `npm run verify:release -- ${expected}`;
```

Un código HTTP 200 por sí solo no puede distinguir la nueva versión del proceso antiguo que sigue atendiendo tráfico.

## Despliegue sin tiempo de inactividad {#zero-downtime-deployment}

La disponibilidad depende del contrato de preparación de la aplicación, la capacidad de reserva, el drenaje de conexiones y las transiciones de estado compatibles. Una estrategia progresiva (rolling) solo controla el orden de los destinos; no puede convertir un único proceso ni una migración incompatible en una actualización sin tiempo de inactividad. Pruebe la transición y la recuperación reales antes de ofrecer esa garantía.

## Despliegue basado en Docker {#docker-based-deployment}

Utilice la [receta de despliegue con Docker](docker-deploy.md) para contar con una imagen inmutable y un proyecto de Compose explícito. Evite compilar en cada host de producción o reetiquetar una imagen desconocida como la versión anterior.

## Ejemplos de uso {#usage-examples}

```bash
xec run scripts/deploy.ts 0123456789abcdef0123456789abcdef01234567
```

El identificador del ejemplo debe reemplazarse por una versión real y preparada disponible para el destino.

## Buenas prácticas {#best-practices}

Mantenga separados la preparación, la activación y la aceptación. Conserve el artefacto anterior y la política de recuperación de datos. Utilice un bloqueo por instalación, operaciones acotadas y comprobaciones explícitas de identidad de la aplicación. No reintente una mutación parcialmente completada hasta conocer su resultado.

## Patrones comunes {#common-patterns}

### Configuración específica por entorno {#environment-specific-configuration}

Resuelva la configuración declarada en lugar de interpretar el nombre del entorno como un nombre de host:

```typescript
import { ConfigurationManager, TargetResolver, createTargetEngine } from '@xec-sh/ops';
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const engine = await createTargetEngine(target);
await engine`hostname`;
```

Un destino de producción ausente falla; nunca selecciona silenciosamente la máquina local.

### Despliegue en paralelo {#parallel-deployment}

Para instalaciones independientes, configure `Deployer` con `strategy: 'rolling'` y un límite `maxConcurrent` revisado. Los ganchos deben resolver `ctx.target` al motor de esa instalación. Evite envolver un despliegue ya gestionado en un segundo `Promise.all` sin límite.

### Despliegue secuencial con validación {#sequential-deployment-with-validation}

Utilice `maxConcurrent: 1` y `abortOnFirstFailure: true`. El siguiente destino comienza solo después de que finalizan los ganchos y la verificación del destino anterior; un destino fallido y los destinos omitidos permanecen visibles en el resultado.

## Solución de problemas {#troubleshooting}

### El despliegue falla {#deployment-fails}

Inspeccione el resultado y el destino nombrado antes de reintentar:

```typescript
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')`npm run deploy:status`;
```

El comando `deploy:status` de la aplicación debe identificar la versión seleccionada y cualquier transición incompleta.

### Procedimiento de reversión {#rollback-procedure}

Utilice la versión de recuperación registrada y su artefacto verificado, no una revisión de Git adivinada. El gancho de reversión tiene su propio alcance acotado de recuperación y su fallo se informa por separado. Restaurar el código no revierte los cambios de base de datos; las migraciones de datos incompatibles requieren su propio plan de recuperación.

## Temas relacionados {#related-topics}

- [Despliegue con Docker](docker-deploy.md)
- [Comprobaciones de estado](../maintenance/health-checks.md)
- [Copia de seguridad y restauración](../maintenance/backup-restore.md)
- [API de despliegue](../../ops/deploy.md)
