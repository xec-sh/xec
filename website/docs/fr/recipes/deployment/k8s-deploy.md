---
title: "Déploiement Kubernetes"
description: "Déployer des manifestes Kubernetes avec une identité de cluster explicite et une validation du déploiement"
slug: "/fr/docs/recipes/deployment/k8s-deploy"
locale: "fr"
canonicalId: "recipes/deployment/k8s-deploy"
canonicalSha256: "e7a995abdcaa2104"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Déploiement Kubernetes {#kubernetes-deployment}

## Problème {#problem}

Appliquer une version connue sur le cluster et l'espace de noms voulus, puis distinguer l'acceptation par l'API, la disponibilité du déploiement et la santé de l'application.

## Solution {#solution}

Conservez les déclarations de charge de travail dans les manifestes ou le chart de l'application. Xec exécute les commandes du fournisseur sélectionné avec un contexte et un espace de noms explicites et attend leurs résultats. Il ne synthétise aucune politique de cluster, de secret ou d'équilibreur de charge qui n'ait été revue.

## Exemple rapide {#quick-example}

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('KUBE_CONTEXT and KUBE_NAMESPACE are required');
await $`kubectl --context ${context} --namespace ${namespace} apply -k deploy/overlays/staging`;
await $`kubectl --context ${context} --namespace ${namespace} rollout status deployment/myapp --timeout=180s`.timeout(200_000);
```

La surcouche (overlay) doit déjà déclarer le condensat (digest) d'image accepté et le bon espace de noms. Un déploiement réussi nécessite toujours une validation applicative.

## Recettes complètes de déploiement Kubernetes {#complete-kubernetes-deployment-recipes}

### Configuration {#configuration}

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

Les cibles de pod configurées sont utiles pour le diagnostic ; l'application des manifestes reste une opération d'API de cluster, et non une commande exécutée à l'intérieur d'un pod.

### Script complet de déploiement Kubernetes {#full-kubernetes-deployment-script}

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

Les vérifications de projet nommées doivent être implémentées avant d'utiliser ce script. Conservez la révision précédente acceptée du manifeste ou du chart et évaluez la compatibilité de schéma avant d'appliquer. En cas d'échec, signalez l'état observé du déploiement et suivez la procédure de récupération revue ; ne réessayez pas aveuglément et ne revenez pas à une révision non spécifiée.

### Déploiement avec Helm {#helm-deployment}

Figez la version de la CLI Helm et du chart utilisés par le projet. Cet exemple transmet explicitement la release, le contexte et l'espace de noms, puis attend les ressources déclarées :

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select the cluster and namespace');
await $`helm upgrade --install myapp ./deploy/chart --kube-context ${context} --namespace ${namespace} --values deploy/values.staging.yaml --wait --timeout 5m`.timeout(330_000);
await $`helm test myapp --kube-context ${context} --namespace ${namespace} --timeout 2m`.timeout(150_000);
```

Des tests de chart doivent réellement exister pour que `helm test` établisse une vérification applicative. Les options de récupération diffèrent selon les versions de Helm ; consultez la [référence de la CLI figée](https://helm.sh/docs/helm/helm_upgrade/) et enregistrez la révision acceptée de la release avant la mise à jour.

### Déploiement canari avec Flagger {#canary-deployment-with-flagger}

Flagger gère la progression canari, les métriques et la politique de trafic. Installez et validez ses CRD et son contrôleur séparément, et conservez la ressource Canary dans les manifestes revus de l'application. Xec applique cette déclaration et invoque la vérification d'acceptation du projet :

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select cluster and namespace');
await $`kubectl --context ${context} --namespace ${namespace} apply -f deploy/canary.yaml`;
await $`npm run verify:canary -- ${context} ${namespace}`.timeout(900_000);
```

La commande d'acceptation doit échouer si l'analyse est rejetée ou encore incomplète. Un objet Canary créé ne signifie pas que le déploiement canari a réussi.

### GitOps avec ArgoCD {#gitops-with-argocd}

Lorsque ArgoCD détient l'installation, mettez à jour la source GitOps revue via son circuit de revue normal. N'exécutez pas en plus `kubectl apply` sur les mêmes ressources depuis un mécanisme de déploiement parallèle.

```typescript
const application = process.env.ARGO_APPLICATION;
if (!application) throw new Error('Select ARGO_APPLICATION');
await $`argocd app sync ${application}`.timeout(300_000);
await $`argocd app wait ${application} --sync --health --timeout 180`.timeout(200_000);
```

Configurez et authentifiez au préalable le serveur ArgoCD exact. Vérifiez la révision source attendue et le comportement applicatif après la synchronisation.

## Exemples d'utilisation {#usage-examples}

```bash
KUBE_CONTEXT=staging-cluster KUBE_NAMESPACE=myapp-staging xec run scripts/deploy-k8s.ts
```

Fournissez également le condensat `APP_IMAGE` accepté et l'URL de santé applicative requis par le script complet. Une entrée manquante échoue avant l'application.

## Bonnes pratiques {#best-practices}

Utilisez une identité de cluster exacte, des identifiants à privilèges minimaux, des images immuables et des manifestes revus. Séparez la disponibilité des charges de travail de la migration des données et de la validation métier. Conservez les politiques spécifiques au fournisseur dans leur source déclarative.

## Dépannage {#troubleshooting}

### Problèmes de pod {#pod-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get pods
kubectl --context staging-cluster --namespace myapp-staging describe deployment myapp
xec logs pods.api --tail 100
```

Inspectez séparément les échecs de planification, de téléchargement d'image, de sortie et de disponibilité.

### Problèmes de service {#service-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get service myapp
kubectl --context staging-cluster --namespace myapp-staging get endpointslices -l kubernetes.io/service-name=myapp
```

### Problèmes d'Ingress {#ingress-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get ingress
```

Vérifiez le contrôleur sélectionné, l'hôte, le secret TLS et la réponse externe réelle. Ne désactivez pas la vérification TLS pour masquer une erreur de routage ou de certificat.

## Sujets connexes {#related-topics}

- [Cibles Kubernetes](../../targets/kubernetes/overview.md)
- [Déploiement Docker](docker-deploy.md)
- [Contrôles de santé](../maintenance/health-checks.md)
