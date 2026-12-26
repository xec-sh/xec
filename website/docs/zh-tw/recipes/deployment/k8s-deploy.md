---
title: "Kubernetes 部署"
description: "以明確的叢集身分與滾動驗收部署 Kubernetes 清單"
slug: "/zh-tw/docs/recipes/deployment/k8s-deploy"
locale: "zh-tw"
canonicalId: "recipes/deployment/k8s-deploy"
canonicalSha256: "e7a995abdcaa2104"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Kubernetes 部署 {#kubernetes-deployment}

## 問題 {#problem}

將已知的版本套用至預期的叢集與命名空間，並區分 API 接受、滾動就緒（rollout readiness）與應用程式健康狀態。

## 解決方案 {#solution}

將工作負載宣告保留在應用程式的清單（manifest）或 Helm chart 中。Xec 會以明確的 context 與命名空間執行所選的提供者指令，並等待其結果。它不會自行合成未經審閱的叢集、機密資料或負載平衡器原則。

## 快速範例 {#quick-example}

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('KUBE_CONTEXT and KUBE_NAMESPACE are required');
await $`kubectl --context ${context} --namespace ${namespace} apply -k deploy/overlays/staging`;
await $`kubectl --context ${context} --namespace ${namespace} rollout status deployment/myapp --timeout=180s`.timeout(200_000);
```

覆寫層（overlay）必須已宣告經核可的映像檔摘要（digest）與正確的命名空間。即使滾動部署成功，仍需要執行應用程式驗收檢查。

## 完整 Kubernetes 部署秘訣 {#complete-kubernetes-deployment-recipes}

### 組態設定 {#configuration}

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

已組態的 Pod 目標適合用於診斷；套用清單仍然是叢集 API 操作，而不是在 Pod 內部執行的指令。

### 完整 Kubernetes 部署腳本 {#full-kubernetes-deployment-script}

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

使用此腳本前，必須先實作其中具名的專案檢查。請保存前一次經核可的清單／chart 修訂版，並在套用前評估結構相容性（schema compatibility）。若發生失敗，請回報觀察到的滾動狀態並採用經審閱的復原程序；切勿盲目重試或回滾至未指定的修訂版。

### Helm 部署 {#helm-deployment}

請固定專案所使用的 Helm CLI 與 chart 版本。此範例會傳入明確的 release、context 與命名空間，並等待所宣告的資源就緒：

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select the cluster and namespace');
await $`helm upgrade --install myapp ./deploy/chart --kube-context ${context} --namespace ${namespace} --values deploy/values.staging.yaml --wait --timeout 5m`.timeout(330_000);
await $`helm test myapp --kube-context ${context} --namespace ${namespace} --timeout 2m`.timeout(150_000);
```

若要透過 `helm test` 建立應用程式檢查，chart 測試必須實際存在。不同 Helm 版本的復原旗標有所差異；請參閱[所固定 CLI 版本的參考文件](https://helm.sh/docs/helm/helm_upgrade/)，並在更新前記錄經核可的 release 修訂版。

### 使用 Flagger 進行金絲雀部署 {#canary-deployment-with-flagger}

Flagger 負責管理金絲雀（canary）進度、指標與流量原則。請另外安裝並驗證其 CRD 與控制器，並將 Canary 資源保留在應用程式經過審閱的清單中。Xec 會套用該宣告並呼叫專案的驗收檢查：

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select cluster and namespace');
await $`kubectl --context ${context} --namespace ${namespace} apply -f deploy/canary.yaml`;
await $`npm run verify:canary -- ${context} ${namespace}`.timeout(900_000);
```

若分析遭拒或尚未完成，驗收指令必須失敗。建立 Canary 物件本身並不代表金絲雀滾動部署已經成功。

### 使用 ArgoCD 實現 GitOps {#gitops-with-argocd}

當安裝環境由 ArgoCD 接管時，請透過正常審閱流程更新經審閱的 GitOps 來源。切勿同時透過另一套並行的部署機制對相同資源執行 `kubectl apply`。

```typescript
const application = process.env.ARGO_APPLICATION;
if (!application) throw new Error('Select ARGO_APPLICATION');
await $`argocd app sync ${application}`.timeout(300_000);
await $`argocd app wait ${application} --sync --health --timeout 180`.timeout(200_000);
```

請事先組態並驗證確切的 ArgoCD 伺服器。在同步完成後，確認預期的來源修訂版與應用程式行為。

## 使用範例 {#usage-examples}

```bash
KUBE_CONTEXT=staging-cluster KUBE_NAMESPACE=myapp-staging xec run scripts/deploy-k8s.ts
```

同時請提供完整腳本所需的經核可 `APP_IMAGE` 摘要與應用程式健康檢查 URL。若缺少必要輸入，會在套用前即失敗中止。

## 最佳實踐 {#best-practices}

請使用確切的叢集身分、最小權限憑證、不可變（immutable）映像檔與經過審閱的清單。將工作負載就緒狀態與資料遷移及業務層級驗收分開處理。將提供者專用的原則保留在其宣告式來源中。

## 疑難排解 {#troubleshooting}

### Pod 問題 {#pod-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get pods
kubectl --context staging-cluster --namespace myapp-staging describe deployment myapp
xec logs pods.api --tail 100
```

請分別檢視排程失敗、映像檔拉取失敗、程序結束與就緒檢查（readiness）問題。

### Service 問題 {#service-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get service myapp
kubectl --context staging-cluster --namespace myapp-staging get endpointslices -l kubernetes.io/service-name=myapp
```

### Ingress 問題 {#ingress-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get ingress
```

請確認所選的控制器、主機、TLS 機密資料與實際的外部回應。切勿停用 TLS 檢查來掩蓋路由或憑證錯誤。

## 相關主題 {#related-topics}

- [Kubernetes 目標](../../targets/kubernetes/overview.md)
- [Docker 部署](docker-deploy.md)
- [健康檢查](../maintenance/health-checks.md)
