---
title: "Despliegue de sitios estáticos"
description: "Publique un sitio estático preparado y verifique su origen de servicio real"
slug: "/es/docs/recipes/deployment/static-site-deploy"
locale: "es"
canonicalId: "recipes/deployment/static-site-deploy"
canonicalSha256: "cec61910572a5768"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Despliegue de sitios estáticos {#static-site-deployment}

## Problema {#problem}

Publicar un artefacto estático conocido sin perder la versión anterior ni confundir el éxito de la carga con estar sirviendo el nuevo contenido.

## Solución {#solution}

Compile una sola vez, conserve la salida y la identidad de la versión, y luego use la ruta de despliegue del proveedor de alojamiento. Xec orquesta esa ruta y verifica su resultado. La invalidación de caché y la activación del origen son operaciones separadas.

## Ejemplo rápido {#quick-example}

Este ejemplo prepara una compilación ya generada en un prefijo S3 inmutable. Deliberadamente no elimina el sitio actual ni cambia su origen:

```typescript
const bucket = process.env.SITE_BUCKET;
const commit = args[0];
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select SITE_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass the prepared source commit');
await $`npm run verify:site-artifact -- ${commit}`;
const destination = `s3://${bucket}/releases/${commit}/`;
await $`aws s3 cp dist/ ${destination} --recursive`;
console.log(`Staged ${destination}; origin activation and acceptance are still required`);
```

`verify:site-artifact` es la comprobación del proyecto de que `dist/` pertenece a ese commit. Configure las credenciales de AWS fuera del script.

## Recetas completas de despliegue {#complete-deployment-recipes}

### Configuración {#configuration}

```yaml
version: '1.0'
tasks:
  site:build:
    command: npm run build
  site:stage:
    params:
      - name: commit
        required: true
    command: xec run scripts/stage-site.ts ${params.commit}
  site:deploy:
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy-site.ts ${params.commit}
```

Mantenga la compilación y la carga separadas para que los reintentos no reconstruyan silenciosamente un artefacto diferente.

### Script de despliegue multiplataforma {#multi-platform-deployment-script}

Use un punto de entrada de proveedor revisado en lugar de inventar una implementación universal de cambio de origen. Estos scripts de proyecto implementan los contratos de despliegue y recuperación del host especificado:

```typescript
// scripts/deploy-site.ts
import { Deployer } from '@xec-sh/ops';
const provider = process.env.SITE_PROVIDER;
const commit = args[0];
if (provider !== 's3' && provider !== 'nginx') throw new Error('Select s3 or nginx');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass a full commit');
const result = await Deployer.create({
  name: 'static-site', targets: [provider], strategy: 'all-at-once', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run site:prepare -- ${ctx.target} ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run site:activate -- ${ctx.target} ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run site:verify -- ${ctx.target} ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run site:restore-reviewed -- ${ctx.target}`; }
  }
}).deploy(commit);
console.log(result);
if (!result.success) throw new Error('Site activation or acceptance failed');
```

Para S3, el proyecto controla el prefijo del bucket y el origen de CDN. Para Nginx, controla el directorio inmutable y el selector de servicio. `site:verify` debe consultar el origen público y comparar el marcador de versión esperado. Conserve el selector y el artefacto anteriores; la reversión de código no revierte datos externos.

### Despliegue en CDN con optimización {#cdn-deployment-with-optimization}

Una vez que el origen haya cambiado correctamente, invalide solo las rutas requeridas por la política de caché elegida y espere a que se complete esa invalidación:

```typescript
const distribution = process.env.CLOUDFRONT_DISTRIBUTION;
if (!distribution) throw new Error('CLOUDFRONT_DISTRIBUTION is required');
const id = (await $`aws cloudfront create-invalidation --distribution-id ${distribution} --paths ${'/*'} --query Invalidation.Id --output text`.text()).trim();
if (!id || id === 'None') throw new Error('CloudFront did not return an invalidation ID');
await $`aws cloudfront wait invalidation-completed --distribution-id ${distribution} --id ${id}`.timeout(660_000);
```

El [esperador de invalidación de AWS](https://docs.aws.amazon.com/cli/latest/reference/cloudfront/wait/invalidation-completed.html) confirma la finalización de la invalidación, no la corrección de la aplicación. Obtenga y verifique la versión pública después.

## Gestión de certificados SSL {#ssl-certificate-management}

Use el ciclo de vida de certificados del proveedor de alojamiento o la [receta de renovación de certificados](../maintenance/certificate-renewal.md) para un host gestionado explícitamente. No genere una configuración de Nginx que desactive silenciosamente la validación de certificados o reemplace el listener de otro sitio.

## Optimización de rendimiento {#performance-optimization}

Deje que el empaquetador del sitio gestione la compresión, los hashes de contenido y los mapas de origen (source maps). Suba los activos inmutables con su política de caché revisada y mantenga revalidables los metadatos de HTML/lanzamiento. No renombre ni comprima archivos con gzip después de generar referencias a menos que la herramienta de compilación también actualice esas referencias.

## Ejemplos de uso {#usage-examples}

```bash
xec run scripts/stage-site.ts 0123456789abcdef0123456789abcdef01234567
SITE_PROVIDER=s3 xec run scripts/deploy-site.ts 0123456789abcdef0123456789abcdef01234567
```

Use un commit preparado real e implemente los hooks del proveedor nombrados antes de la activación.

## Mejores prácticas {#best-practices}

Verifique las rutas relativas de activos, redirecciones, anclas de fragmento y la URL base de producción. Conserve un artefacto aceptado previamente. Verifique tanto el HTML como los activos representativos a través del origen público real, incluidos los encabezados de caché.

## Solución de problemas {#troubleshooting}

### Problemas de caché {#cache-issues}

```typescript
const origin = process.env.SITE_URL;
if (!origin || new URL(origin).protocol !== 'https:') throw new Error('Select an HTTPS SITE_URL');
const response = await fetch(origin, { signal: AbortSignal.timeout(5000) });
console.log({ status: response.status, cacheControl: response.headers.get('cache-control'), age: response.headers.get('age') });
if (!response.ok) throw new Error('Published site is not reachable');
```

Inspeccione la selección de origen antes de volver a invalidar las cachés.

### Errores de CORS {#cors-errors}

Configure solo los orígenes, métodos y encabezados que la aplicación necesita. CORS es una política del navegador; no autentica el acceso a un bucket privado ni reemplaza una comprobación de autorización de archivos.

## Temas relacionados {#related-topics}

- [Despliegue con Docker](docker-deploy.md)
- [GitHub Actions](../integration/github-actions.md)
- [Renovación de certificados](../maintenance/certificate-renewal.md)
