---
title: "Развёртывание в Kubernetes"
description: "Развёртывание манифестов Kubernetes с явным указанием кластера и проверкой готовности выката"
slug: "/ru/docs/recipes/deployment/k8s-deploy"
locale: "ru"
canonicalId: "recipes/deployment/k8s-deploy"
canonicalSha256: "e7a995abdcaa2104"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Развёртывание в Kubernetes {#kubernetes-deployment}

## Задача {#problem}

Применить известный релиз к нужному кластеру и пространству имён, а затем разделить принятие API, готовность выката и работоспособность приложения.

## Решение {#solution}

Храните описания рабочих нагрузок в манифестах или чарте приложения. Xec выполняет команды выбранного провайдера с явным контекстом и пространством имён и дожидается их результата. Он не синтезирует непроверенные политики кластера, секретов или балансировщиков нагрузки.

## Быстрый пример {#quick-example}

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('KUBE_CONTEXT and KUBE_NAMESPACE are required');
await $`kubectl --context ${context} --namespace ${namespace} apply -k deploy/overlays/staging`;
await $`kubectl --context ${context} --namespace ${namespace} rollout status deployment/myapp --timeout=180s`.timeout(200_000);
```

Оверлей уже должен объявлять принятый дайджест образа и корректное пространство имён. Успешный выкат по-прежнему требует приёмочной проверки самого приложения.

## Полные рецепты развёртывания в Kubernetes {#complete-kubernetes-deployment-recipes}

### Конфигурация {#configuration}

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

Настроенные цели-поды полезны для диагностики; применение манифестов остаётся операцией API кластера, а не командой, выполняемой внутри пода.

### Полный скрипт развёртывания в Kubernetes {#full-kubernetes-deployment-script}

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

Указанные проектные проверки должны быть реализованы до использования этого скрипта. Сохраните предыдущую принятую ревизию манифеста или чарта и оцените совместимость схем до применения. При сбое сообщите наблюдаемое состояние выката и используйте проверенную процедуру восстановления; не повторяйте вслепую и не откатывайтесь к неуточнённой ревизии.

### Развёртывание через Helm {#helm-deployment}

Зафиксируйте используемые проектом CLI Helm и чарт. Этот пример передаёт явные релиз, контекст и пространство имён и ожидает готовности объявленных ресурсов:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select the cluster and namespace');
await $`helm upgrade --install myapp ./deploy/chart --kube-context ${context} --namespace ${namespace} --values deploy/values.staging.yaml --wait --timeout 5m`.timeout(330_000);
await $`helm test myapp --kube-context ${context} --namespace ${namespace} --timeout 2m`.timeout(150_000);
```

Чтобы `helm test` действительно подтверждал работу приложения, тесты чарта должны реально существовать. Флаги восстановления различаются между версиями Helm; сверяйтесь со [справочником для зафиксированной версии CLI](https://helm.sh/docs/helm/helm_upgrade/) и сохраняйте принятую ревизию релиза перед обновлением.

### Канареечное развёртывание с Flagger {#canary-deployment-with-flagger}

Flagger управляет продвижением канарейки, метриками и политикой трафика. Установите и проверьте его CRD и контроллер отдельно, а ресурс Canary храните в рецензируемых манифестах приложения. Xec применяет это описание и запускает приёмочную проверку проекта:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select cluster and namespace');
await $`kubectl --context ${context} --namespace ${namespace} apply -f deploy/canary.yaml`;
await $`npm run verify:canary -- ${context} ${namespace}`.timeout(900_000);
```

Команда приёмки должна завершиться ошибкой, если анализ отклонён или ещё не завершён. Созданный объект Canary сам по себе не означает успешного канареечного выката.

### GitOps с ArgoCD {#gitops-with-argocd}

Когда установкой управляет ArgoCD, обновляйте рецензируемый GitOps-источник через его стандартный процесс ревью. Не вызывайте параллельно `kubectl apply` для тех же ресурсов из другого механизма развёртывания.

```typescript
const application = process.env.ARGO_APPLICATION;
if (!application) throw new Error('Select ARGO_APPLICATION');
await $`argocd app sync ${application}`.timeout(300_000);
await $`argocd app wait ${application} --sync --health --timeout 180`.timeout(200_000);
```

Заранее настройте и аутентифицируйте точный сервер ArgoCD. После синхронизации проверьте ожидаемую ревизию источника и поведение приложения.

## Примеры использования {#usage-examples}

```bash
KUBE_CONTEXT=staging-cluster KUBE_NAMESPACE=myapp-staging xec run scripts/deploy-k8s.ts
```

Также передайте принятый дайджест `APP_IMAGE` и URL проверки работоспособности приложения, необходимые полному скрипту. Отсутствующий входной параметр приводит к сбою до этапа применения.

## Рекомендации {#best-practices}

Используйте точный идентификатор кластера, учётные данные с минимальными привилегиями, неизменяемые образы и прошедшие ревью манифесты. Отделяйте готовность рабочих нагрузок от миграции данных и бизнес-приёмки. Храните политики конкретного провайдера в его декларативном источнике.

## Устранение неполадок {#troubleshooting}

### Проблемы с подами {#pod-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get pods
kubectl --context staging-cluster --namespace myapp-staging describe deployment myapp
xec logs pods.api --tail 100
```

Проверяйте отдельно ошибки планирования, загрузки образов, завершения процессов и проб готовности.

### Проблемы с сервисами {#service-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get service myapp
kubectl --context staging-cluster --namespace myapp-staging get endpointslices -l kubernetes.io/service-name=myapp
```

### Проблемы с Ingress {#ingress-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get ingress
```

Проверьте выбранный контроллер, хост, TLS-секрет и реальный внешний ответ. Не отключайте проверку TLS, чтобы скрыть ошибку маршрутизации или сертификата.

## Связанные темы {#related-topics}

- [Цели Kubernetes](../../targets/kubernetes/overview.md)
- [Развёртывание в Docker](docker-deploy.md)
- [Проверки работоспособности](../maintenance/health-checks.md)
