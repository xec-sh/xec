---
title: "Integraciones"
description: "Guías de integración para CI/CD, proveedores en la nube y herramientas de terceros"
slug: "/es/docs/integrations"
locale: "es"
canonicalId: "integrations/index"
canonicalSha256: "5cc807f5dfc4a5b2"
---

# Integraciones {#integrations}

## Descripción general {#overview}

Comience con una [tarea de verificación](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
que se ejecute en la máquina de un desarrollador. El proveedor aprovisiona el agente de ejecución (runner), descarga la revisión e instala las dependencias bloqueadas. Ejecute allí esa misma tarea antes de añadir entornos o credenciales de entrega.

## Plataformas CI/CD {#cicd-platforms}

### Integraciones disponibles {#available-integrations}
- [GitHub Actions](../recipes/integration/github-actions.md): flujos de trabajo de GitHub Actions con Xec
- [GitLab CI](../recipes/integration/gitlab-ci.md): canalizaciones de GitLab CI/CD
- [Jenkins](../recipes/integration/jenkins.md): integración de canalizaciones con Jenkins
- [Integración con AWS](../recipes/integration/aws-integration.md): integración con servicios de AWS

Para orientación general sobre CI/CD:
- [Guía de canalizaciones CI/CD](../guides/automation/ci-cd-pipelines.md): creación de canalizaciones CI/CD con Xec

## Plataformas de contenedores y orquestación {#container--orchestration-platforms}

### Docker {#docker}
- [Destinos Docker](../targets/docker/overview.md): configuración de destinos Docker
- [Docker Compose](../targets/docker/compose-integration.md): integración con Docker Compose
- [Ciclo de vida de contenedores](../targets/docker/container-lifecycle.md): gestión de contenedores
- [Redes en Docker](../targets/docker/networking.md): configuración de red
- [Volúmenes en Docker](../targets/docker/volume-management.md): gestión de volúmenes

### Kubernetes {#kubernetes}
- [Destinos Kubernetes](../targets/kubernetes/overview.md): configuración de destinos K8s
- [Ejecución en pods](../targets/kubernetes/pod-execution.md): ejecución dentro de pods
- [Reenvío de puertos](../targets/kubernetes/port-forwarding.md): reenvío de servicios
- [Transmisión de registros](../targets/kubernetes/log-streaming.md): registros en tiempo real
- [Pods multicontenedor](../targets/kubernetes/multi-container.md): configuraciones de pods complejas

## Flujos de trabajo de desarrollo {#development-workflows}

### Recetas de despliegue {#deployment-recipes}
- [Despliegue de Node.js](../recipes/deployment/node-app-deploy.md): despliegue de aplicaciones Node.js
- [Despliegue de sitios estáticos](../recipes/deployment/static-site-deploy.md): despliegue de sitios web estáticos
- [Despliegue con Docker](../recipes/deployment/docker-deploy.md): despliegue de contenedores
- [Despliegue en Kubernetes](../recipes/deployment/k8s-deploy.md): automatización de despliegues en K8s

### Gestión de infraestructura {#infrastructure-management}
- [Gestión de servidores](../guides/infrastructure/server-management.md): gestión de múltiples servidores
- [Orquestación de contenedores](../guides/infrastructure/container-orchestration.md): flujos de trabajo con Docker y K8s

## Ejemplos rápidos de integración {#quick-integration-examples}

### GitHub Actions {#github-actions}

Utilice el [flujo de trabajo completo](../recipes/integration/github-actions.md#complete-cicd-workflow)
para configurar Node y el binario fijado de pnpm. Tras la instalación con archivo de bloqueo congelado, un único paso ejecuta las comprobaciones.

```yaml
- run: pnpm exec xec run ci
```

### Integración con Docker {#docker-integration}

```typescript
import { $ } from '@xec-sh/core';

// The remote compose.yaml owns ports, volumes and service configuration.
async function deployDocker(tag: string) {
  if (!/^[a-zA-Z0-9_.-]+$/.test(tag)) throw new Error('Invalid image tag');
  const image = `registry.example.com/myapp:${tag}`;
  await $`docker build -t ${image} .`;
  await $`docker push ${image}`;
  const remote = $.ssh({ host: 'prod.example.com', username: 'deploy' })
    .cd('/srv/myapp').env({ APP_IMAGE: image });
  // compose.yaml reads APP_IMAGE. up replaces the container; restart would not.
  await remote`docker compose pull`;
  await remote`docker compose up -d --wait`;
}
```

### Integración con AWS {#aws-integration}

```typescript
async function deployToECS(cluster: string, service: string) {
  const registry = process.env.ECR_REGISTRY;
  if (!registry) throw new Error('ECR_REGISTRY is required');
  await $`aws ecr get-login-password --region us-east-1`
    .pipe($`docker login --username AWS --password-stdin ${registry}`);
  const image = `${registry}/${service}:latest`;
  await $`docker build -t ${image} .`;
  await $`docker push ${image}`;
  // The service task definition must reference this image tag.
  await $`aws ecs update-service --cluster ${cluster} --service ${service} --force-new-deployment`;
  await $`aws ecs wait services-stable --cluster ${cluster} --services ${service}`.timeout(600_000);
}
```

### Despliegue en Kubernetes {#kubernetes-deployment}

```typescript
async function deployToK8s(context: string, namespace: string, deployment: string, image: string) {
  // Use the same explicit context and namespace for change and acceptance.
  const kubeArgs = ['--context', context, '--namespace', namespace];
  await $`kubectl ${kubeArgs} set image ${`deployment/${deployment}`} ${`app=${image}`}`;
  await $`kubectl ${kubeArgs} rollout status ${`deployment/${deployment}`} --timeout=10m`.timeout(610_000);
}
```

### Integración con GitLab CI {#gitlab-ci-integration}

La [receta de GitLab](../recipes/integration/gitlab-ci.md) utiliza npm. Ejecute
`npm ci` seguido de `npx --no-install xec run ci` en el trabajo de verificación.
Mantenga las credenciales del entorno en un trabajo protegido aparte.

### Canalización de Jenkins {#jenkins-pipeline}

Ambos [estilos de canalización de Jenkins](../recipes/integration/jenkins.md) ejecutan la misma
tarea después de clonar e instalar dependencias. Utilice etiquetas de agente para seleccionar un entorno de ejecución.
Capture el código de salida de la tarea antes de procesar los informes.

## Patrones de integración {#integration-patterns}

### Manejadores de webhooks {#webhook-handlers}

```typescript
// Invoke only after the HTTP boundary authenticates the sender, verifies the
// signature on raw bytes and authorizes this repository. Do not expose this as
// an unauthenticated endpoint. The checkout is an isolated, unprivileged CI workspace.
async function validateVerifiedCommit(commit: string) {
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)) throw new Error('Expected a full Git object ID');
  const checkedOut = await $`git rev-parse HEAD`.text();
  if (checkedOut.trim() !== commit) throw new Error('Checkout does not match the verified event');
  await $`npm ci`;
  await $`npx --no-install xec run ci`;
}
```

### Integraciones con API {#api-integrations}

```typescript
async function createJiraIssue(title: string, description: string) {
  const { JIRA_URL, JIRA_USER, JIRA_TOKEN } = process.env;
  if (!JIRA_URL || !JIRA_USER || !JIRA_TOKEN) throw new Error('Jira credentials and URL are required');
  const response = await fetch(new URL('/rest/api/2/issue', JIRA_URL), {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: `Basic ${Buffer.from(`${JIRA_USER}:${JIRA_TOKEN}`).toString('base64')}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ fields: {
      project: { key: 'PROJ' }, summary: title, description, issuetype: { name: 'Task' }
    } })
  });
  if (!response.ok) throw new Error(`Jira returned HTTP ${response.status}`);
  return response.json();
}
```

### Notificaciones en Slack {#slack-notifications}

```typescript
async function notifySlack(webhook: string, message: string) {
  const response = await fetch(webhook, {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: message })
  });
  if (!response.ok) throw new Error(`Notification failed with HTTP ${response.status}`);
}
```

### Automatización orientada a eventos {#event-driven-automation}

```typescript
import { Pipeline } from '@xec-sh/ops';

// The trusted event handler selects this versioned pipeline.
const result = await Pipeline.create('delivery')
  .step('tests', { run: 'npm test' })
  .step('build', { run: 'npm run build', dependsOn: ['tests'] })
  .step('deploy', { run: 'npm run deploy', dependsOn: ['build'] })
  .run({}, { onEvent: event => { console.log(event.type); } });
if (!result.success) throw new Error('Delivery failed');
```

## Consideraciones de seguridad {#security-considerations}

### Gestión de secretos {#secret-management}

1. **Nunca confirme secretos** en el control de versiones
2. **Utilice variables de entorno** o servicios de gestión de secretos
3. **Rote las credenciales** con regularidad
4. **Limite el alcance de los secretos** a los permisos mínimos necesarios
5. **Audite el acceso a los secretos** mediante registros

Para el manejo seguro de credenciales, consulte:
- [Comando Secrets](../commands/built-in/secrets.md): gestión de secretos con Xec

### Seguridad de red {#network-security}

1. **Utilice claves SSH** en lugar de contraseñas
2. **Implemente listas blancas de IP** cuando sea posible
3. **Utilice VPN o servidores bastión** para el acceso a producción
4. **Habilite el registro de auditoría** para todas las operaciones
5. **Utilice TLS/SSL** para todas las comunicaciones

## Optimización del rendimiento {#performance-optimization}

### Agrupación de conexiones (Connection Pooling) {#connection-pooling}

```typescript
// Engines derived from $ share its adapter pool. The CLI disposes it at exit.
const server = $.ssh({ host: 'prod.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
```

Para más información sobre agrupación de conexiones:
- [Agrupación de conexiones](../core/execution-engine/features/connection-pooling.md): gestión de conexiones SSH

### Estrategias de caché {#caching-strategies}

```typescript
// Cache only observations whose staleness is acceptable; refresh before mutation.
const cache = new Map<string, { checkedAt: number; healthy: boolean }>();
async function getHealth(url: string) {
  const cached = cache.get(url);
  if (cached && Date.now() - cached.checkedAt < 5_000) return cached.healthy;
  const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
  const healthy = response.ok;
  cache.set(url, { checkedAt: Date.now(), healthy });
  return healthy;
}
```

## Solución de problemas {#troubleshooting}

### Problemas comunes {#common-issues}

1. **Fallos de autenticación**: compruebe las credenciales y los permisos
2. **Tiempos de espera de red agotados**: ajuste los valores de tiempo de espera y verifique la conectividad
3. **Limitación de tasa (rate limiting)**: implemente lógica de retroceso exponencial y reintento
4. **Cambios en la API**: mantenga actualizados los SDK y las integraciones
5. **Límites de recursos**: supervise y escale adecuadamente

### Técnicas de depuración {#debug-techniques}

```bash
# Enable debug output
xec --verbose run scripts/deploy.ts

# Test connectivity
xec on hosts.production echo test

# Verify credentials
xec inspect --validate

# Check API access
curl -H "Authorization: Bearer $TOKEN" https://api.example.com/status
```

## Documentación relacionada {#related-documentation}

- [Canalizaciones CI/CD](../guides/automation/ci-cd-pipelines.md): buenas prácticas de CI/CD
- [Referencia de la API](../api/index.md): documentación de la API principal
- [Configuración](../configuration/overview.md): guía de configuración
- [Recetas](../recipes/index.md): ejemplos de integración
- [Patrones](../patterns/index.md): patrones comunes y buenas prácticas
