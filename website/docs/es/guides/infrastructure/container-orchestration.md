---
sidebar_position: 2
title: "Orquestación de contenedores"
description: "Gestiona servicios Docker y cargas de trabajo de Kubernetes mediante Xec"
slug: "/es/docs/guides/infrastructure/container-orchestration"
locale: "es"
canonicalId: "guides/infrastructure/container-orchestration"
canonicalSha256: "8d6935488d524f93"
---

# Orquestación de contenedores {#container-orchestration}

## Problema {#problem}

Un despliegue en contenedores combina selección de artefactos, ciclo de vida del servicio y disponibilidad de la aplicación. Xec proporciona APIs compartidas de comandos y servicios Docker para que los scripts mantengan esas operaciones explícitas y verifiquen sus resultados.

## Requisitos previos {#prerequisites}

- La CLI de Xec y sus paquetes públicos
- Un demonio de Docker en ejecución para los ejemplos de Docker
- `kubectl` y un `kubeconfig` autorizado para los ejemplos de Kubernetes
- Imágenes de aplicación, manifiestos y comprobaciones de salud que coincidan con los ejemplos

## Solución {#solution}

### Paso 1: Gestión de contenedores Docker {#step-1-docker-container-management}

Declara el candidato con la API fluida pública. Dale un nombre distinto y una comprobación de salud de la aplicación antes de iniciarlo. Este ejemplo asume que la imagen sirve HTTP en el puerto 3000 e incluye Node.js con soporte para `fetch`.

```typescript
import { $ } from '@xec-sh/core';

const candidate = $.docker().ephemeral('registry.example.com/myapp:1.2.3')
  .name('myapp-candidate')
  .autoRemove(false)
  .ports(['127.0.0.1:8081:3000'])
  .env({ NODE_ENV: 'production' })
  .command(['node', 'dist/index.js'])
  .healthcheck(
    'node -e "fetch(\'http://127.0.0.1:3000/health\').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"',
    { interval: '5s', timeout: '3s', retries: 3 }
  );

await candidate.start();
await candidate.waitForReady(60_000);
const status = await candidate.status();
if (!status.running || status.healthy !== true) throw new Error('Candidate is not ready');
console.log(status.containers);
```

Mantén el servicio activo hasta que el candidato supere la comprobación de disponibilidad y el cambio de tráfico declarado tenga éxito. Usa `$.docker().container(name)` para inspeccionar o controlar un servicio existente mediante la misma interfaz de ciclo de vida.

### Paso 2: Flujos de trabajo con Docker Compose {#step-2-docker-compose-workflows}

Un archivo Compose posee sus dependencias de servicio, volúmenes y comprobaciones de salud. Selecciona un nombre de proyecto de forma coherente entre compilación, inicio, ejecución de comandos y registros.

```typescript
import { $, retry } from '@xec-sh/core';

const compose = $.docker().compose('compose.yaml').withProject('myproject');
await compose.build();
await compose.up();
await retry(() => compose.exec('database', 'pg_isready -U postgres'), {
  maxRetries: 15,
  initialDelay: 1000,
  maxDelay: 1000,
  isRetryable: result => result.exitCode === 1 || result.exitCode === 2,
});
await compose.exec('app', 'npm run migrate');
await compose.exec('app', 'curl --fail --silent --show-error --max-time 5 http://localhost:3000/health');
console.log(await compose.ps());
```

El comando de disponibilidad prueba el propio servicio. Que un nombre aparezca en `compose ps` no demuestra ni su disponibilidad ni la versión de la aplicación desplegada. Para un despliegue blue-green, asigna a cada lado su propio proyecto Compose, verifica el candidato y cambia el tráfico mediante el enrutador configurado de la aplicación.

### Paso 3: Despliegues en Kubernetes {#step-3-kubernetes-deployments}

Ejecuta operaciones de clúster a través del motor de comandos compartido con un contexto y espacio de nombres explícitos. `$.k8s()` proporciona ejecución en pods, transferencia de archivos, registros y reenvío de puertos.

```typescript
import { $ } from '@xec-sh/core';

const cluster = ['--context', 'staging', '--namespace', 'myapp'];
await $.exec('kubectl', {
  args: [...cluster, 'apply', '-f', 'k8s/staging/'],
  shell: false,
  timeout: '2m',
});
await $.exec('kubectl', {
  args: [...cluster, 'rollout', 'status', 'deployment/myapp', '--timeout=120s'],
  shell: false,
  timeout: '130s',
});
const pods = await $.exec('kubectl', {
  args: [...cluster, 'get', 'pods', '-l', 'app=myapp', '-o', 'json'],
  shell: false,
}).json<{ items: { metadata: { name: string } }[] }>();
if (pods.items.length === 0) throw new Error('Deployment has no matching pods');
for (const pod of pods.items) {
  const target = $.k8s({ pod: pod.metadata.name, namespace: 'myapp', context: 'staging' });
  await target`node --version`;
}
```

Las sondas de disponibilidad (`readiness`) y actividad (`liveness`) pertenecen al manifiesto versionado. Un despliegue también debe superar las comprobaciones de aceptación de la aplicación antes de retirar la versión anterior.

### Paso 4: Orquestación híbrida {#step-4-hybrid-orchestration}

Una sonda compartida puede operar sobre destinos locales de Docker y Kubernetes. Conserva la identidad del destino en el resultado para que el operador pueda localizar una carga de trabajo con fallos.

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = [
  { name: 'local/myapp', exec: $.docker('myapp') },
  { name: 'staging/myapp-0', exec: $.k8s({ pod: 'myapp-0', namespace: 'myapp', context: 'staging' }) },
];
const result = await parallel(
  targets.map(target => target.exec`curl --fail --silent --show-error --max-time 5 http://localhost:3000/health`.nothrow()),
  { maxConcurrent: 2 }
);
for (const [index, observation] of result.results.entries()) {
  console.log(targets[index]?.name, observation instanceof Error ? observation.message : observation.exitCode);
}
if (result.failed.length) throw new AggregateError(result.failed, 'Workload checks failed');
```

Usa tareas de Xec para el grafo de compilación circundante y hooks de despliegue para la activación y reversión específicas de la aplicación. [Tareas](../../configuration/tasks/overview.md), [Operaciones de despliegue](../../ops/deploy.md)

### Paso 5: Gestión de registros de contenedores {#step-5-container-registry-management}

Usa una credencial de registro con ámbito limitado a través de la entrada estándar. Verifica la imagen antes de publicarla y conserva su resumen (`digest`) junto con el registro de la versión.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const registry = 'registry.example.com';
const image = `${registry}/myapp:1.2.3`;
const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');
await $.exec('docker', {
  args: ['login', registry, '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
});
await $.docker().build('.', image).execute();
await $`trivy image --exit-code 1 --severity CRITICAL ${image}`;
await $.docker().run`push ${image}`;
console.log(await $.docker().run`image inspect ${image} --format '{{json .RepoDigests}}'`.text());
```

Configura la retención del registro frente a las referencias activas y de reversión. Retirar imágenes es una operación separada de publicar una nueva.

## Mejores prácticas {#best-practices}

- Fija las versiones de imagen y registra los resúmenes (`digest`) del registro.
- Declara límites de recursos y comprobaciones de disponibilidad con cada carga de trabajo.
- Vincula los puertos locales de prueba a loopback cuando no sea necesario el acceso externo.
- Mantén explícitos el contexto y el espacio de nombres de Kubernetes.
- Conserva la versión anterior hasta que se complete la aceptación.
- Inspecciona los fallos de comandos y resultados parciales antes de reintentar mutaciones.

## Errores comunes {#common-pitfalls}

Un estado `unhealthy` contiene el texto `healthy`. Compara los valores estructurados de salud de forma exacta o usa `status()` y `waitForReady()` del servicio fluido. Mantén la disponibilidad de la aplicación separada de la existencia del proceso.

## Solución de problemas {#troubleshooting}

### Problema: El contenedor no inicia {#issue-container-fails-to-start}

```typescript
import { $ } from '@xec-sh/core';

const container = $.docker().container('myapp-candidate');
console.log(await container.logs({ tail: 50 }));
console.log(await container.status());
```

### Problema: Pod bloqueado en estado Pending {#issue-pod-stuck-in-pending}

```bash
kubectl --context staging -n myapp describe pod myapp-0
kubectl --context staging -n myapp get events --sort-by=.lastTimestamp
kubectl --context staging -n myapp get pvc
```

### Problema: Errores al descargar imágenes {#issue-image-pull-errors}

```typescript
import { $ } from '@xec-sh/core';

const image = 'registry.example.com/myapp:1.2.3';
await $.docker().pull(image);
await $`kubectl --context staging -n myapp describe pod myapp-0`;
```

Inspecciona los eventos del pod y la referencia configurada del secreto de descarga de imágenes. Mantén el contenido de las credenciales fuera de la salida de diagnóstico.

### Problema: Fallo en el descubrimiento de servicios {#issue-service-discovery-failing}

```bash
kubectl --context staging -n myapp get services
kubectl --context staging -n myapp get endpointslices
kubectl --context staging -n myapp get networkpolicies
```

## Guías relacionadas {#related-guides}

- [Gestión de servidores](./server-management.md)
- [Trabajo entre entornos](./multi-environment.md)
- [Manejo de errores](../advanced/error-handling.md)
