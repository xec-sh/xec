---
title: "Розгортання в Kubernetes"
description: "Розгортання маніфестів Kubernetes із явною ідентифікацією кластера та прийняттям релізу"
slug: "/uk/docs/recipes/deployment/k8s-deploy"
locale: "uk"
canonicalId: "recipes/deployment/k8s-deploy"
canonicalSha256: "e7a995abdcaa2104"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Розгортання в Kubernetes {#kubernetes-deployment}

## Проблема {#problem}

Застосувати відомий реліз до потрібного кластера й простору імен, а потім розрізнити прийняття API, готовність розгортання та працездатність застосунку.

## Рішення {#solution}

Тримайте описи робочих навантажень у маніфестах або чарті застосунку. Xec виконує вибрані команди провайдера з явним контекстом і простором імен та очікує на їхні результати. Він не синтезує неперевірені політики кластера, секретів або балансувальника навантаження.

## Швидкий приклад {#quick-example}

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('KUBE_CONTEXT and KUBE_NAMESPACE are required');
await $`kubectl --context ${context} --namespace ${namespace} apply -k deploy/overlays/staging`;
await $`kubectl --context ${context} --namespace ${namespace} rollout status deployment/myapp --timeout=180s`.timeout(200_000);
```

Накладання (overlay) вже має містити прийнятий дайджест образу та правильний простір імен. Успішне розгортання (rollout) все одно потребує прийняття з боку застосунку.

## Повні рецепти розгортання в Kubernetes {#complete-kubernetes-deployment-recipes}

### Конфігурація {#configuration}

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

Налаштовані цілі подів корисні для діагностики; застосування маніфестів залишається операцією API кластера, а не командою, що виконується всередині пода.

### Повний скрипт розгортання в Kubernetes {#full-kubernetes-deployment-script}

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

Названі перевірки проєкту мають бути реалізовані до використання цього скрипту. Зберігайте попередню прийняту ревізію маніфесту чи чарту та оцінюйте сумісність схеми перед застосуванням. У разі збою повідомте про зафіксований стан розгортання та застосуйте перевірену процедуру відновлення; не повторюйте операцію всліпу й не відкочуйтеся до невизначеної ревізії.

### Розгортання за допомогою Helm {#helm-deployment}

Зафіксуйте версію CLI Helm і чарт, які використовуються в проєкті. Цей приклад передає явні реліз, контекст і простір імен та очікує на готовність оголошених ресурсів:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select the cluster and namespace');
await $`helm upgrade --install myapp ./deploy/chart --kube-context ${context} --namespace ${namespace} --values deploy/values.staging.yaml --wait --timeout 5m`.timeout(330_000);
await $`helm test myapp --kube-context ${context} --namespace ${namespace} --timeout 2m`.timeout(150_000);
```

Щоб `helm test` міг слугувати перевіркою застосунку, тести чарту мають реально існувати. Прапорці відновлення відрізняються між версіями Helm; користуйтеся [довідником для зафіксованого CLI](https://helm.sh/docs/helm/helm_upgrade/) і фіксуйте прийняту ревізію релізу перед оновленням.

### Канаркове розгортання з Flagger {#canary-deployment-with-flagger}

Flagger відповідає за прогрес канаркового розгортання, метрики та політику трафіку. Встановлюйте та перевіряйте його CRD і контролер окремо, а ресурс Canary зберігайте у перевірених маніфестах застосунку. Xec застосовує це оголошення та викликає перевірку прийняття проєкту:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select cluster and namespace');
await $`kubectl --context ${context} --namespace ${namespace} apply -f deploy/canary.yaml`;
await $`npm run verify:canary -- ${context} ${namespace}`.timeout(900_000);
```

Команда прийняття має завершуватися помилкою, якщо аналіз відхилено або ще не завершено. Створений об’єкт Canary ще не означає успішного канаркового розгортання.

### GitOps з ArgoCD {#gitops-with-argocd}

Коли встановленням керує ArgoCD, оновлюйте перевірене джерело GitOps через його звичайний процес рецензування. Не застосовуйте паралельно ті самі ресурси через `kubectl apply` з іншого механізму розгортання.

```typescript
const application = process.env.ARGO_APPLICATION;
if (!application) throw new Error('Select ARGO_APPLICATION');
await $`argocd app sync ${application}`.timeout(300_000);
await $`argocd app wait ${application} --sync --health --timeout 180`.timeout(200_000);
```

Заздалегідь налаштуйте й автентифікуйте точний сервер ArgoCD. Перевірте очікувану ревізію джерела та поведінку застосунку після синхронізації.

## Приклади використання {#usage-examples}

```bash
KUBE_CONTEXT=staging-cluster KUBE_NAMESPACE=myapp-staging xec run scripts/deploy-k8s.ts
```

Також передайте прийнятий дайджест `APP_IMAGE` та URL перевірки працездатності застосунку, необхідні для повного скрипту. Відсутні вхідні дані спричиняють збій ще до застосування.

## Найкращі практики {#best-practices}

Використовуйте точну ідентифікацію кластера, облікові дані з мінімальними привілеями, незмінні образи та перевірені маніфести. Відокремлюйте готовність робочих навантажень від міграції даних і бізнес-прийняття. Зберігайте специфічні для провайдера політики в їхньому декларативному джерелі.

## Усунення несправностей {#troubleshooting}

### Проблеми з подами {#pod-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get pods
kubectl --context staging-cluster --namespace myapp-staging describe deployment myapp
xec logs pods.api --tail 100
```

Окремо перевіряйте помилки планування, завантаження образів, завершення контейнерів і перевірки готовності.

### Проблеми із сервісами {#service-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get service myapp
kubectl --context staging-cluster --namespace myapp-staging get endpointslices -l kubernetes.io/service-name=myapp
```

### Проблеми з Ingress {#ingress-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get ingress
```

Перевіряйте вибраний контролер, хост, секрет TLS і фактичну зовнішню відповідь. Не вимикайте перевірку TLS, щоб приховати помилку маршрутизації або сертифіката.

## Пов’язані теми {#related-topics}

- [Цілі Kubernetes](../../targets/kubernetes/overview.md)
- [Розгортання в Docker](docker-deploy.md)
- [Перевірки працездатності](../maintenance/health-checks.md)
