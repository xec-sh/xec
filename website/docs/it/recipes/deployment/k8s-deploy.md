---
title: "Deployment su Kubernetes"
description: "Distribuisci manifest Kubernetes con identità esplicita del cluster e accettazione del rollout"
slug: "/it/docs/recipes/deployment/k8s-deploy"
locale: "it"
canonicalId: "recipes/deployment/k8s-deploy"
canonicalSha256: "e7a995abdcaa2104"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Deployment su Kubernetes {#kubernetes-deployment}

## Problema {#problem}

Applicare un rilascio noto al cluster e al namespace previsti, distinguendo poi tra accettazione da parte dell'API, disponibilità del rollout e stato di salute dell'applicazione.

## Soluzione {#solution}

Mantieni le dichiarazioni dei workload nei manifest o nei chart dell'applicazione. Xec esegue i comandi del provider selezionati con contesto e namespace espliciti e ne attende gli esiti. Non sintetizza policy non revisionate per cluster, segreti o load balancer.

## Esempio rapido {#quick-example}

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('KUBE_CONTEXT and KUBE_NAMESPACE are required');
await $`kubectl --context ${context} --namespace ${namespace} apply -k deploy/overlays/staging`;
await $`kubectl --context ${context} --namespace ${namespace} rollout status deployment/myapp --timeout=180s`.timeout(200_000);
```

L'overlay deve già dichiarare il digest dell'immagine accettata e il namespace corretto. Un rollout riuscito richiede comunque l'accettazione dell'applicazione.

## Ricette complete di deployment Kubernetes {#complete-kubernetes-deployment-recipes}

### Configurazione {#configuration}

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

I target pod configurati sono utili per la diagnostica; l'applicazione dei manifest rimane un'operazione sull'API del cluster, non un comando eseguito dentro un pod.

### Script completo di deployment Kubernetes {#full-kubernetes-deployment-script}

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

I controlli di progetto nominati devono essere implementati prima di utilizzare questo script. Persisti la revisione precedente accettata del manifest/chart e valuta la compatibilità dello schema prima di applicare. In caso di errore, segnala il rollout osservato e utilizza la procedura di ripristino revisionata; non riprovare alla cieca né eseguire un rollback verso una revisione non specificata.

### Deployment con Helm {#helm-deployment}

Fissa la versione della CLI di Helm e del chart utilizzati dal progetto. Questo esempio passa release, contesto e namespace espliciti e attende le risorse dichiarate:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select the cluster and namespace');
await $`helm upgrade --install myapp ./deploy/chart --kube-context ${context} --namespace ${namespace} --values deploy/values.staging.yaml --wait --timeout 5m`.timeout(330_000);
await $`helm test myapp --kube-context ${context} --namespace ${namespace} --timeout 2m`.timeout(150_000);
```

I test del chart devono esistere realmente affinché `helm test` stabilisca un controllo sull'applicazione. I flag di ripristino differiscono tra versioni di Helm; consulta il [riferimento per la CLI fissata](https://helm.sh/docs/helm/helm_upgrade/) e registra la revisione della release accettata prima dell'aggiornamento.

### Canary Deployment con Flagger {#canary-deployment-with-flagger}

Flagger gestisce la progressione canary, le metriche e la policy di traffico. Installa e valida separatamente i suoi CRD e il controller e mantieni la risorsa Canary nei manifest revisionati dell'applicazione. Xec applica tale dichiarazione e invoca il controllo di accettazione del progetto:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select cluster and namespace');
await $`kubectl --context ${context} --namespace ${namespace} apply -f deploy/canary.yaml`;
await $`npm run verify:canary -- ${context} ${namespace}`.timeout(900_000);
```

Il comando di accettazione deve fallire se l'analisi viene rifiutata o è ancora incompleta. Una risorsa Canary creata non equivale a un rollout canary riuscito.

### GitOps con ArgoCD {#gitops-with-argocd}

Quando ArgoCD gestisce l'installazione, aggiorna la sorgente GitOps revisionata attraverso il suo normale percorso di revisione. Non eseguire anche `kubectl apply` sulle stesse risorse da un meccanismo di deployment parallelo.

```typescript
const application = process.env.ARGO_APPLICATION;
if (!application) throw new Error('Select ARGO_APPLICATION');
await $`argocd app sync ${application}`.timeout(300_000);
await $`argocd app wait ${application} --sync --health --timeout 180`.timeout(200_000);
```

Configura e autentica preventivamente il server ArgoCD esatto. Verifica la revisione sorgente attesa e il comportamento dell'applicazione dopo la sincronizzazione.

## Esempi d'uso {#usage-examples}

```bash
KUBE_CONTEXT=staging-cluster KUBE_NAMESPACE=myapp-staging xec run scripts/deploy-k8s.ts
```

Fornisci inoltre il digest accettato `APP_IMAGE` e l'URL di controllo stato dell'applicazione richiesti dallo script completo. Un input mancante fallisce prima dell'applicazione.

## Best practice {#best-practices}

Usa un'identità esatta del cluster, credenziali con privilegio minimo, immagini immutabili e manifest revisionati. Separa la disponibilità del workload dalla migrazione dei dati e dall'accettazione a livello di business. Mantieni le policy specifiche del provider nella rispettiva sorgente dichiarativa.

## Risoluzione dei problemi {#troubleshooting}

### Problemi dei Pod {#pod-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get pods
kubectl --context staging-cluster --namespace myapp-staging describe deployment myapp
xec logs pods.api --tail 100
```

Ispeziona separatamente scheduling falliti, pull delle immagini, terminazioni e readiness.

### Problemi dei Service {#service-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get service myapp
kubectl --context staging-cluster --namespace myapp-staging get endpointslices -l kubernetes.io/service-name=myapp
```

### Problemi dell'Ingress {#ingress-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get ingress
```

Verifica il controller selezionato, l'host, il segreto TLS e la risposta esterna effettiva. Non disabilitare la verifica TLS per nascondere un errore di routing o di certificato.

## Argomenti correlati {#related-topics}

- [Target Kubernetes](../../targets/kubernetes/overview.md)
- [Deployment Docker](docker-deploy.md)
- [Controlli di integrità](../maintenance/health-checks.md)
