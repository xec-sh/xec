---
title: "Despliegue de contenedores Docker"
description: "Despliegue de imágenes de contenedor inmutables con verificación explícita de disponibilidad y recuperación"
slug: "/es/docs/recipes/deployment/docker-deploy"
locale: "es"
canonicalId: "recipes/deployment/docker-deploy"
canonicalSha256: "906d0396dcf29228"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Despliegue de contenedores Docker {#docker-container-deployment}

## Problema {#problem}

Desplegar una imagen de contenedor exacta conservando los datos persistentes y manteniendo una imagen de recuperación utilizable.

## Solución {#solution}

Deje que Docker Compose gestione la declaración del servicio y que Xec gestione la ejecución de comandos y la aceptación. Use un resumen (digest) de imagen registrado, un proyecto de Compose con nombre propio y una verificación real del estado de la aplicación. Un contenedor en ejecución no está sano automáticamente.

## Ejemplo rápido {#quick-example}

```typescript
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('APP_IMAGE must be a pinned image digest');
const docker = $.env({ APP_IMAGE: image });
await docker`docker compose --project-name myapp -f compose.production.yaml pull`;
await docker`docker compose --project-name myapp -f compose.production.yaml up -d --wait --wait-timeout 120`;
await docker`npm run verify:container-release -- ${image}`;
```

El proyecto proporciona `verify:container-release`, que comprueba la identidad y el comportamiento de la aplicación en servicio. [La opción de espera de Compose](https://docs.docker.com/reference/cli/docker/compose/up/) utiliza el contrato de salud declarado por el servicio.

## Recetas completas de despliegue con Docker {#complete-docker-deployment-recipes}

### Configuración {#configuration}

```yaml
# compose.production.yaml — the Node application exposes /health.
services:
  app:
    image: ${APP_IMAGE:?Set the accepted image digest}
    ports:
      - 127.0.0.1:3000:3000
    restart: unless-stopped
    healthcheck:
      test:
        - CMD
        - node
        - --input-type=module
        - -e
        - "const r = await fetch('http://127.0.0.1:3000/health', {signal: AbortSignal.timeout(2000)}); if (!r.ok) process.exitCode = 1"
      interval: 5s
      timeout: 3s
      retries: 12
```

Añada los volúmenes, límites y secretos de aplicación revisados a la declaración del proyecto. No incluya una contraseña de base de datos ni una imagen mutable `latest` en un ejemplo reutilizable.

### Compilación y despliegue Docker multietapa {#multi-stage-docker-build-and-deploy}

Compile una vez con el Dockerfile multietapa de la aplicación y luego publique ese artefacto. El commit de origen se usa como etiqueta para su localización; resuelva y registre el resumen (digest) del registro antes del despliegue.

```typescript
const repository = process.env.IMAGE_REPOSITORY;
const commit = (await $`git rev-parse HEAD`.text()).trim();
if (!repository || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Repository and full commit are required');
const image = `${repository}:${commit}`;
await $`docker build --tag ${image} .`;
await $`docker push ${image}`;
console.log(`Published ${image}; resolve its registry digest for APP_IMAGE`);
```

El Dockerfile y el archivo de bloqueo gestionan la instalación de dependencias y los insumos de compilación. Xec no genera un segundo proceso de compilación de la aplicación.

### Despliegue azul-verde {#blue-green-deployment}

El despliegue azul-verde requiere dos ranuras de servicio independientes, un cambio de tráfico revisado y drenaje. Mantenga esas definiciones en el orquestador de la aplicación. Los siguientes hooks de Deployer coordinan un protocolo de ranuras existente; el nombre de la estrategia de Xec por sí solo no crea un balanceador de carga.

```typescript
import { Deployer } from '@xec-sh/ops';
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('Pin APP_IMAGE');
const result = await Deployer.create({
  name: 'container-slots', targets: ['myapp'], strategy: 'blue-green', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run slot:prepare -- ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run slot:activate -- ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run slot:verify -- ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run slot:restore-reviewed`; }
  }
}).deploy(image);
if (!result.success) throw new Error(JSON.stringify(result));
```

Los scripts de paquete nombrados deben implementar identidad duradera de ranura, preparación, enrutamiento, drenaje y recuperación. Conserve la ranura anterior hasta que la aceptación de la aplicación tenga éxito.

### Gestión del registro de Docker {#docker-registry-management}

Autentíquese mediante el mecanismo de credenciales del ejecutor de CI y luego use la referencia fijada del repositorio. No imprima contraseñas ni las incruste en un comando de shell. El retiro de imágenes es una política de retención independiente; no pode todas las imágenes del host ni elimine el resumen aceptado anterior como parte del despliegue.

### Monitoreo y registro de contenedores {#container-monitoring-and-logging}

```typescript
await $`docker compose --project-name myapp -f compose.production.yaml ps`;
await $`docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app`;
```

Use la [receta de comprobación de estado](../maintenance/health-checks.md) para la verificación explícita de disponibilidad y la [receta de registro](../maintenance/log-aggregation.md) para la atribución de origen.

## Ejemplos de uso {#usage-examples}

```bash
APP_IMAGE=registry.example.com/myapp@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef01234567 xec run scripts/deploy-container.ts
```

Guarde el ejemplo rápido bajo esa ruta y reemplace el resumen ilustrativo por el resumen aceptado del registro.

## Mejores prácticas {#best-practices}

Mantenga explícitos la identidad de la imagen, el nombre del proyecto de Compose y la propiedad de los volúmenes. Compruebe la compatibilidad del esquema antes de reemplazar la aplicación. Conserve el resumen anterior. `up` puede reemplazar contenedores; no es intrínsecamente una operación sin pausas.

## Solución de problemas {#troubleshooting}

### El contenedor no inicia {#container-wont-start}

```bash
docker compose --project-name myapp -f compose.production.yaml ps
docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app
```

Revise el resumen exacto de la imagen, el comando, el entorno y la comprobación de estado declarada antes de cambiar la política de reinicio.

### Alto uso de memoria {#high-memory-usage}

Inspeccione las métricas del contenedor de destino y los límites configurados. No finalice contenedores de otro proyecto para hacer que una prueba pase.

### Problemas de red {#network-issues}

Revise las redes declaradas, las publicaciones en loopback y el puerto de escucha de destino. Una conexión de red Docker y una respuesta de estado HTTP establecen condiciones diferentes.

## Temas relacionados {#related-topics}

- [Despliegue de Node.js](node-app-deploy.md)
- [Despliegue en Kubernetes](k8s-deploy.md)
- [Copia de seguridad y restauración](../maintenance/backup-restore.md)
