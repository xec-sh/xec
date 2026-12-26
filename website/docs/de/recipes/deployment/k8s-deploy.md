---
title: "Kubernetes-Deployment"
description: "Kubernetes-Manifeste mit eindeutiger Cluster-Identität und Rollout-Abnahme bereitstellen"
slug: "/de/docs/recipes/deployment/k8s-deploy"
locale: "de"
canonicalId: "recipes/deployment/k8s-deploy"
canonicalSha256: "e7a995abdcaa2104"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Kubernetes-Deployment {#kubernetes-deployment}

## Problem {#problem}

Ein bekanntes Release auf dem vorgesehenen Cluster und im gewünschten Namespace anwenden und anschließend zwischen API-Annahme, Rollout-Bereitschaft und Anwendungszustand unterscheiden.

## Lösung {#solution}

Belassen Sie Workload-Deklarationen in den Manifesten oder im Chart der Anwendung. Xec führt die ausgewählten Provider-Befehle mit explizitem Kontext und Namespace aus und wartet deren Ergebnisse ab. Es synthetisiert keine ungeprüfte Cluster-, Secret- oder Load-Balancer-Richtlinie.

## Schnelles Beispiel {#quick-example}

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('KUBE_CONTEXT and KUBE_NAMESPACE are required');
await $`kubectl --context ${context} --namespace ${namespace} apply -k deploy/overlays/staging`;
await $`kubectl --context ${context} --namespace ${namespace} rollout status deployment/myapp --timeout=180s`.timeout(200_000);
```

Das Overlay muss bereits den abgenommenen Image-Digest und den korrekten Namespace deklarieren. Ein erfolgreiches Rollout erfordert dennoch eine Abnahme der Anwendung.

## Vollständige Kubernetes-Deployment-Rezepte {#complete-kubernetes-deployment-recipes}

### Konfiguration {#configuration}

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

Konfigurierte Pod-Ziele sind für die Diagnose nützlich; das Anwenden von Manifesten bleibt jedoch eine Cluster-API-Operation und kein Befehl, der innerhalb eines Pods ausgeführt wird.

### Vollständiges Kubernetes-Deployment-Skript {#full-kubernetes-deployment-script}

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

Die genannten Projektprüfungen müssen vor der Verwendung dieses Skripts implementiert sein. Sichern Sie die vorherige abgenommene Manifest-/Chart-Revision und bewerten Sie die Schemakompatibilität vor dem Anwenden. Melden Sie im Fehlerfall den beobachteten Rollout-Zustand und nutzen Sie das geprüfte Wiederherstellungsverfahren; wiederholen Sie den Vorgang nicht blind und führen Sie kein Rollback auf eine unspezifizierte Revision durch.

### Helm-Deployment {#helm-deployment}

Fixieren Sie die vom Projekt verwendete Helm-CLI und das Chart. Dieses Beispiel übergibt Release, Kontext und Namespace explizit und wartet auf die deklarierten Ressourcen:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select the cluster and namespace');
await $`helm upgrade --install myapp ./deploy/chart --kube-context ${context} --namespace ${namespace} --values deploy/values.staging.yaml --wait --timeout 5m`.timeout(330_000);
await $`helm test myapp --kube-context ${context} --namespace ${namespace} --timeout 2m`.timeout(150_000);
```

Chart-Tests müssen tatsächlich existieren, damit `helm test` eine Anwendungsprüfung erbringen kann. Wiederherstellungs-Flags unterscheiden sich je nach Helm-Version; nutzen Sie die [Referenz für die fixierte CLI](https://helm.sh/docs/helm/helm_upgrade/) und protokollieren Sie die abgenommene Release-Revision vor der Aktualisierung.

### Canary-Deployment mit Flagger {#canary-deployment-with-flagger}

Flagger steuert Canary-Fortschritt, Metriken und Traffic-Richtlinien. Installieren und validieren Sie dessen CRDs/Controller separat und belassen Sie die Canary-Ressource in den geprüften Manifesten der Anwendung. Xec wendet diese Deklaration an und ruft die Abnahmeprüfung des Projekts auf:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select cluster and namespace');
await $`kubectl --context ${context} --namespace ${namespace} apply -f deploy/canary.yaml`;
await $`npm run verify:canary -- ${context} ${namespace}`.timeout(900_000);
```

Der Abnahmebefehl muss fehlschlagen, wenn die Analyse abgelehnt wird oder noch unvollständig ist. Ein erstelltes Canary-Objekt ist noch kein erfolgreiches Canary-Rollout.

### GitOps mit ArgoCD {#gitops-with-argocd}

Wenn ArgoCD die Installation verwaltet, aktualisieren Sie die geprüfte GitOps-Quelle über deren normalen Review-Pfad. Führen Sie nicht zusätzlich `kubectl apply` auf denselben Ressourcen über einen parallelen Deployment-Mechanismus aus.

```typescript
const application = process.env.ARGO_APPLICATION;
if (!application) throw new Error('Select ARGO_APPLICATION');
await $`argocd app sync ${application}`.timeout(300_000);
await $`argocd app wait ${application} --sync --health --timeout 180`.timeout(200_000);
```

Konfigurieren und authentifizieren Sie den genauen ArgoCD-Server im Voraus. Überprüfen Sie nach der Synchronisation die erwartete Quellrevision und das Verhalten der Anwendung.

## Anwendungsbeispiele {#usage-examples}

```bash
KUBE_CONTEXT=staging-cluster KUBE_NAMESPACE=myapp-staging xec run scripts/deploy-k8s.ts
```

Stellen Sie außerdem den abgenommenen `APP_IMAGE`-Digest und die vom vollständigen Skript benötigte Anwendungs-Health-URL bereit. Eine fehlende Eingabe führt bereits vor dem Anwenden zum Fehlschlag.

## Best Practices {#best-practices}

Verwenden Sie eine exakte Cluster-Identität, Zugangsdaten mit minimalen Rechten, unveränderliche Images und geprüfte Manifeste. Trennen Sie die Workload-Bereitschaft von der Datenmigration und der fachlichen Abnahme. Belassen Sie provider-spezifische Richtlinien in ihrer deklarativen Quelle.

## Fehlerbehebung {#troubleshooting}

### Pod-Probleme {#pod-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get pods
kubectl --context staging-cluster --namespace myapp-staging describe deployment myapp
xec logs pods.api --tail 100
```

Untersuchen Sie fehlgeschlagenes Scheduling, Image-Pulls, Beendigungen und Readiness-Probes getrennt voneinander.

### Service-Probleme {#service-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get service myapp
kubectl --context staging-cluster --namespace myapp-staging get endpointslices -l kubernetes.io/service-name=myapp
```

### Ingress-Probleme {#ingress-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get ingress
```

Überprüfen Sie den ausgewählten Controller, Host, das TLS-Secret und die tatsächliche externe Antwort. Deaktivieren Sie niemals die TLS-Prüfung, um einen Routing- oder Zertifikatsfehler zu verbergen.

## Verwandte Themen {#related-topics}

- [Kubernetes-Ziele](../../targets/kubernetes/overview.md)
- [Docker-Deployment](docker-deploy.md)
- [Health Checks](../maintenance/health-checks.md)
