---
title: "Despliegue en Kubernetes"
description: "Despliega manifiestos de Kubernetes con identidad de clúster explícita y aceptación de despliegue"
slug: "/es/docs/recipes/deployment/k8s-deploy"
locale: "es"
canonicalId: "recipes/deployment/k8s-deploy"
canonicalSha256: "e7a995abdcaa2104"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Despliegue en Kubernetes {#kubernetes-deployment}

## Problema {#problem}

Aplicar una versión conocida en el clúster y espacio de nombres previstos, y luego distinguir entre la aceptación de la API, la disponibilidad del despliegue y la salud de la aplicación.

## Solución {#solution}

Mantén las declaraciones de carga de trabajo en los manifiestos o el chart de la aplicación. Xec ejecuta los comandos del proveedor seleccionado con un contexto y espacio de nombres explícitos y espera sus resultados. No sintetiza una política de clúster, secreto o balanceador de carga sin revisar.

## Ejemplo rápido {#quick-example}

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('KUBE_CONTEXT and KUBE_NAMESPACE are required');
await $`kubectl --context ${context} --namespace ${namespace} apply -k deploy/overlays/staging`;
await $`kubectl --context ${context} --namespace ${namespace} rollout status deployment/myapp --timeout=180s`.timeout(200_000);
```

La superposición ya debe declarar el resumen de imagen aceptado y el espacio de nombres correcto. Un despliegue exitoso sigue necesitando la aceptación de la aplicación.

## Recetas completas de despliegue en Kubernetes {#complete-kubernetes-deployment-recipes}

### Configuración {#configuration}

```yaml
version: '1.0'
targets:
  pods:
    api:
      type: kubernetes
      context: staging-cluster
      namespace: myapp-staging
      selector: app=myapp
tasks:
  deploy:k8s:
    command: xec run scripts/deploy-k8s.ts
```

Los destinos de pod configurados son útiles para diagnósticos; aplicar manifiestos sigue siendo una operación de la API del clúster, no un comando ejecutado dentro de un pod.

### Script completo de despliegue en Kubernetes {#full-kubernetes-deployment-script}

```typescript
// scripts/deploy-k8s.ts
import { HealthChecker } from '@xec-sh/ops';
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
const expectedImage = process.env.APP_IMAGE;
const healthURL = process.env.APP_HEALTH_URL;
if (!context || !namespace || !expectedImage || !healthURL || !/@sha256:[a-f0-9]{64}$/.test(expectedImage)) {
  throw new Error('Select context, namespace, pinned APP_IMAGE and APP_HEALTH_URL');
}
// Project-owned verification checks the rendered overlay and migration contract.
await $`npm run verify:k8s-manifests -- ${context} ${namespace} ${expectedImage}`;
await $`kubectl --context ${context} --namespace ${namespace} apply -k deploy/overlays/staging`;
await $`kubectl --context ${context} --namespace ${namespace} rollout status deployment/myapp --timeout=180s`.timeout(200_000);
const servingImage = (await $`kubectl --context ${context} --namespace ${namespace} get deployment myapp -o ${'jsonpath={.spec.template.spec.containers[?(@.name=="app")].image}'}`.text()).trim();
if (servingImage !== expectedImage) throw new Error('Deployment image differs from the accepted artifact');
await HealthChecker.create().http(healthURL, { status: 200, timeout: 3000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 1000 });
await $`npm run verify:deployed-app -- ${context} ${namespace} ${expectedImage}`;
```

Las comprobaciones de proyecto nombradas deben implementarse antes de usar este script. Persiste la revisión anterior aceptada del manifiesto/chart y evalúa la compatibilidad del esquema antes de aplicar. En caso de fallo, informa el despliegue observado y utiliza el procedimiento de recuperación revisado; no reintentes ciegamente ni hagas rollback a una revisión no especificada.

### Despliegue con Helm {#helm-deployment}

Fija la CLI de Helm y el chart utilizados por el proyecto. Este ejemplo pasa explícitamente el release, el contexto y el espacio de nombres y espera por los recursos declarados:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select the cluster and namespace');
await $`helm upgrade --install myapp ./deploy/chart --kube-context ${context} --namespace ${namespace} --values deploy/values.staging.yaml --wait --timeout 5m`.timeout(330_000);
await $`helm test myapp --kube-context ${context} --namespace ${namespace} --timeout 2m`.timeout(150_000);
```

Las pruebas del chart deben existir realmente para que `helm test` establezca una comprobación de la aplicación. Las banderas de recuperación difieren entre versiones de Helm; consulta la [referencia para la CLI fijada](https://helm.sh/docs/helm/helm_upgrade/) y registra la revisión de release aceptada antes de la actualización.

### Despliegue Canary con Flagger {#canary-deployment-with-flagger}

Flagger gestiona la progresión canary, las métricas y la política de tráfico. Instala y valida sus CRD/controlador por separado y mantén el recurso Canary en los manifiestos revisados de la aplicación. Xec aplica esa declaración e invoca la comprobación de aceptación del proyecto:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select cluster and namespace');
await $`kubectl --context ${context} --namespace ${namespace} apply -f deploy/canary.yaml`;
await $`npm run verify:canary -- ${context} ${namespace}`.timeout(900_000);
```

El comando de aceptación debe fallar si el análisis es rechazado o sigue incompleto. Un objeto Canary creado no equivale a un despliegue canary exitoso.

### GitOps con ArgoCD {#gitops-with-argocd}

Cuando ArgoCD posee la instalación, actualiza la fuente GitOps revisada mediante su ruta de revisión habitual. No ejecutes también `kubectl apply` sobre los mismos recursos desde un mecanismo de despliegue paralelo.

```typescript
const application = process.env.ARGO_APPLICATION;
if (!application) throw new Error('Select ARGO_APPLICATION');
await $`argocd app sync ${application}`.timeout(300_000);
await $`argocd app wait ${application} --sync --health --timeout 180`.timeout(200_000);
```

Configura y autentica previamente el servidor exacto de ArgoCD. Verifica la revisión de origen esperada y el comportamiento de la aplicación después de la sincronización.

## Ejemplos de uso {#usage-examples}

```bash
KUBE_CONTEXT=staging-cluster KUBE_NAMESPACE=myapp-staging xec run scripts/deploy-k8s.ts
```

Proporciona también el resumen `APP_IMAGE` aceptado y la URL de salud de la aplicación requeridos por el script completo. Un dato faltante falla antes de aplicar.

## Mejores prácticas {#best-practices}

Usa una identidad de clúster exacta, credenciales con privilegios mínimos, imágenes inmutables y manifiestos revisados. Separa la disponibilidad de la carga de trabajo de la migración de datos y la aceptación a nivel de negocio. Mantén las políticas específicas del proveedor en su fuente declarativa.

## Solución de problemas {#troubleshooting}

### Problemas con pods {#pod-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get pods
kubectl --context staging-cluster --namespace myapp-staging describe deployment myapp
xec logs pods.api --tail 100
```

Inspecciona por separado los fallos de programación, descargas de imágenes, salidas y disponibilidad.

### Problemas con servicios {#service-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get service myapp
kubectl --context staging-cluster --namespace myapp-staging get endpointslices -l kubernetes.io/service-name=myapp
```

### Problemas con Ingress {#ingress-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get ingress
```

Verifica el controlador seleccionado, el host, el secreto TLS y la respuesta externa real. No desactives la verificación TLS para ocultar un error de enrutamiento o de certificado.

## Temas relacionados {#related-topics}

- [Destinos de Kubernetes](../../targets/kubernetes/overview.md)
- [Despliegue con Docker](docker-deploy.md)
- [Comprobaciones de salud](../maintenance/health-checks.md)
