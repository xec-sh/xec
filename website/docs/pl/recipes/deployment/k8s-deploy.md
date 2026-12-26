---
title: "Wdrożenie Kubernetes"
description: "Wdrażaj manifesty Kubernetes z jawną tożsamością klastra i weryfikacją akceptacji wdrożenia"
slug: "/pl/docs/recipes/deployment/k8s-deploy"
locale: "pl"
canonicalId: "recipes/deployment/k8s-deploy"
canonicalSha256: "e7a995abdcaa2104"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Wdrożenie Kubernetes {#kubernetes-deployment}

## Problem {#problem}

Zastosuj znane wydanie na docelowym klastrze i w docelowej przestrzeni nazw, a następnie odróżnij akceptację przez API, gotowość wdrożenia (rollout readiness) oraz zdrowie aplikacji.

## Rozwiązanie {#solution}

Przechowuj deklaracje obciążeń w manifestach aplikacji lub w wykresie (chart). Xec wykonuje wybrane polecenia dostawcy z jawnym kontekstem oraz przestrzenią nazw i oczekuje na ich wyniki. Nie syntetyzuje nieprzejrzanych zasad klastra, sekretów ani load-balancera.

## Szybki przykład {#quick-example}

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('KUBE_CONTEXT and KUBE_NAMESPACE are required');
await $`kubectl --context ${context} --namespace ${namespace} apply -k deploy/overlays/staging`;
await $`kubectl --context ${context} --namespace ${namespace} rollout status deployment/myapp --timeout=180s`.timeout(200_000);
```

Nakładka (overlay) musi już deklarować zaakceptowany skrót (digest) obrazu oraz właściwą przestrzeń nazw. Pomyślny rollout nadal wymaga akceptacji ze strony aplikacji.

## Kompletne przepisy wdrażania w Kubernetes {#complete-kubernetes-deployment-recipes}

### Konfiguracja {#configuration}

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

Skonfigurowane cele podów przydają się w diagnostyce; stosowanie manifestów pozostaje operacją na API klastra, a nie poleceniem uruchamianym wewnątrz poda.

### Pełny skrypt wdrożenia Kubernetes {#full-kubernetes-deployment-script}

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

Nazwane kontrole projektu muszą zostać zaimplementowane przed użyciem tego skryptu. Zapisz poprzednią zaakceptowaną rewizję manifestu/wykresu i oceń zgodność schematu przed zastosowaniem (`apply`). W razie błędu zgłoś zaobserwowany stan wdrożenia i zastosuj zweryfikowaną procedurę odzyskiwania; nie ponawiaj ślepo ani nie wycofuj do nieokreślonej rewizji.

### Wdrożenie Helm {#helm-deployment}

Przypnij wersję Helm CLI oraz wykres używany przez projekt. Ten przykład przekazuje jawne wydanie, kontekst i przestrzeń nazw oraz czeka na zadeklarowane zasoby:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select the cluster and namespace');
await $`helm upgrade --install myapp ./deploy/chart --kube-context ${context} --namespace ${namespace} --values deploy/values.staging.yaml --wait --timeout 5m`.timeout(330_000);
await $`helm test myapp --kube-context ${context} --namespace ${namespace} --timeout 2m`.timeout(150_000);
```

Testy wykresu muszą faktycznie istnieć, aby `helm test` stanowiło sprawdzenie aplikacji. Flagi odzyskiwania różnią się między wersjami Helm; skorzystaj z [dokumentacji przypiętego CLI](https://helm.sh/docs/helm/helm_upgrade/) i zapisz zaakceptowaną rewizję wydania przed aktualizacją.

### Wdrożenie Canary z użyciem Flaggera {#canary-deployment-with-flagger}

Flagger zarządza postępem canary, metrykami oraz polityką ruchu. Zainstaluj i zweryfikuj jego zasoby CRD oraz kontroler oddzielnie, a zasób Canary utrzymuj w przejrzanych manifestach aplikacji. Xec stosuje tę deklarację i wywołuje kontrolę akceptacji projektu:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select cluster and namespace');
await $`kubectl --context ${context} --namespace ${namespace} apply -f deploy/canary.yaml`;
await $`npm run verify:canary -- ${context} ${namespace}`.timeout(900_000);
```

Polecenie akceptacji musi zakończyć się błędem, jeśli analiza została odrzucona lub jest nadal niekompletna. Utworzony obiekt Canary nie oznacza udanego wdrożenia canary.

### GitOps z ArgoCD {#gitops-with-argocd}

Gdy instalacją zarządza ArgoCD, aktualizuj przejrzane źródło GitOps standardową ścieżką przeglądu zmian. Nie wykonuj równolegle `kubectl apply` na tych samych zasobach z innego mechanizmu wdrażania.

```typescript
const application = process.env.ARGO_APPLICATION;
if (!application) throw new Error('Select ARGO_APPLICATION');
await $`argocd app sync ${application}`.timeout(300_000);
await $`argocd app wait ${application} --sync --health --timeout 180`.timeout(200_000);
```

Wcześniej skonfiguruj i uwierzytelnij dokładny serwer ArgoCD. Po synchronizacji zweryfikuj oczekiwaną rewizję źródła oraz zachowanie aplikacji.

## Przykłady użycia {#usage-examples}

```bash
KUBE_CONTEXT=staging-cluster KUBE_NAMESPACE=myapp-staging xec run scripts/deploy-k8s.ts
```

Podaj także zaakceptowany skrót `APP_IMAGE` oraz adres URL stanu zdrowia aplikacji wymagany przez pełny skrypt. Brakujące dane wejściowe powodują błąd przed wykonaniem `apply`.

## Dobre praktyki {#best-practices}

Stosuj dokładną tożsamość klastra, poświadczenia o najmniejszych uprawnieniach, niezmienne obrazy i przejrzane manifesty. Oddziel gotowość obciążeń od migracji danych i akceptacji biznesowej. Zasady specyficzne dla dostawcy utrzymuj w ich źródle deklaratywnym.

## Rozwiązywanie problemów {#troubleshooting}

### Problemy z podami {#pod-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get pods
kubectl --context staging-cluster --namespace myapp-staging describe deployment myapp
xec logs pods.api --tail 100
```

Badaj oddzielnie błędy szeregowania, pobierania obrazów, zakończenia procesów i gotowości.

### Problemy z usługami {#service-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get service myapp
kubectl --context staging-cluster --namespace myapp-staging get endpointslices -l kubernetes.io/service-name=myapp
```

### Problemy z Ingress {#ingress-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get ingress
```

Zweryfikuj wybrany kontroler, hosta, sekret TLS oraz faktyczną odpowiedź z zewnątrz. Nie wyłączaj sprawdzania TLS, aby ukryć błąd routingu lub certyfikatu.

## Powiązane tematy {#related-topics}

- [Cele Kubernetes](../../targets/kubernetes/overview.md)
- [Wdrożenie Docker](docker-deploy.md)
- [Kontrole stanu zdrowia](../maintenance/health-checks.md)
