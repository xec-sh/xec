---
title: "Kubernetes 部署"
description: "使用显式集群身份与滚动发布验收部署 Kubernetes 清单"
slug: "/zh/docs/recipes/deployment/k8s-deploy"
locale: "zh"
canonicalId: "recipes/deployment/k8s-deploy"
canonicalSha256: "e7a995abdcaa2104"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Kubernetes 部署 {#kubernetes-deployment}

## 问题 {#problem}

将已知版本部署到预期的集群和命名空间，随后区分 API 受理、滚动发布就绪状态以及应用健康状态。

## 解决方案 {#solution}

将工作负载声明保留在应用的清单或 Chart 中。Xec 会带着显式的上下文和命名空间执行所选提供程序命令，并等待其执行结果。它不会擅自合成未经审查的集群、Secret 或负载均衡策略。

## 快速示例 {#quick-example}

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('KUBE_CONTEXT and KUBE_NAMESPACE are required');
await $`kubectl --context ${context} --namespace ${namespace} apply -k deploy/overlays/staging`;
await $`kubectl --context ${context} --namespace ${namespace} rollout status deployment/myapp --timeout=180s`.timeout(200_000);
```

所使用的覆盖层（overlay）必须已声明经过验收的镜像摘要和正确的命名空间。滚动发布成功之后，仍需完成应用层验收。

## 完整 Kubernetes 部署配方 {#complete-kubernetes-deployment-recipes}

### 配置 {#configuration}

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

配置好的 Pod 目标适用于诊断排查；应用清单仍属于集群 API 操作，而不是在 Pod 内部执行的命令。

### 完整 Kubernetes 部署脚本 {#full-kubernetes-deployment-script}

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

在使用此脚本之前，必须先实现其中命名的项目检查。请在应用前持久化保存此前已验收的清单/Chart 版本，并评估 Schema 兼容性。若部署失败，应上报观测到的滚动状态并执行经过评审的恢复流程；切勿盲目重试或回滚到未明确指定的版本。

### Helm 部署 {#helm-deployment}

固定项目所使用的 Helm CLI 与 Chart 版本。以下示例会传入显式的 Release、上下文和命名空间，并等待所声明的资源就绪：

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select the cluster and namespace');
await $`helm upgrade --install myapp ./deploy/chart --kube-context ${context} --namespace ${namespace} --values deploy/values.staging.yaml --wait --timeout 5m`.timeout(330_000);
await $`helm test myapp --kube-context ${context} --namespace ${namespace} --timeout 2m`.timeout(150_000);
```

只有当 Chart 测试确实存在时，`helm test` 才能构成有效的应用检查。不同 Helm 版本的恢复标志有所差异；请查阅[对应固定版本 CLI 的参考文档](https://helm.sh/docs/helm/helm_upgrade/)，并在更新前记录此前已验收的 Release 版本号。

### 使用 Flagger 进行金丝雀部署 {#canary-deployment-with-flagger}

金丝雀发布进度、指标与流量策略均由 Flagger 管理。请单独安装并验证其 CRD 与控制器，并将 Canary 资源保留在应用经过审查的清单中。Xec 负责应用该声明并调用项目的验收检查：

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select cluster and namespace');
await $`kubectl --context ${context} --namespace ${namespace} apply -f deploy/canary.yaml`;
await $`npm run verify:canary -- ${context} ${namespace}`.timeout(900_000);
```

如果分析被拒绝或尚未完成，验收命令必须失败。仅仅创建出 Canary 对象并不代表金丝雀发布已经成功。

### 使用 ArgoCD 进行 GitOps 部署 {#gitops-with-argocd}

当安装由 ArgoCD 接管时，请通过正常的审查流程更新经过评审的 GitOps 源码。切勿再通过另一套并行的部署机制对同一批资源执行 `kubectl apply`。

```typescript
const application = process.env.ARGO_APPLICATION;
if (!application) throw new Error('Select ARGO_APPLICATION');
await $`argocd app sync ${application}`.timeout(300_000);
await $`argocd app wait ${application} --sync --health --timeout 180`.timeout(200_000);
```

请预先配置并认证准确的 ArgoCD 服务器。在同步完成后，验证预期的源码修订版本及应用行为。

## 用法示例 {#usage-examples}

```bash
KUBE_CONTEXT=staging-cluster KUBE_NAMESPACE=myapp-staging xec run scripts/deploy-k8s.ts
```

此外，还需提供完整脚本所需的已验收 `APP_IMAGE` 摘要与应用健康检查 URL。缺少任何输入都会在 apply 之前失败。

## 最佳实践 {#best-practices}

坚持使用精确的集群身份、最小权限凭据、不可变镜像以及经过审查的清单。将工作负载就绪状态、数据迁移和业务级验收彼此分离。将特定于提供程序的策略保留在其声明式配置源中。

## 故障排查 {#troubleshooting}

### Pod 问题 {#pod-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get pods
kubectl --context staging-cluster --namespace myapp-staging describe deployment myapp
xec logs pods.api --tail 100
```

请分别排查调度失败、镜像拉取、进程退出和就绪探针问题。

### Service 问题 {#service-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get service myapp
kubectl --context staging-cluster --namespace myapp-staging get endpointslices -l kubernetes.io/service-name=myapp
```

### Ingress 问题 {#ingress-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get ingress
```

验证所选控制器、主机名、TLS Secret 以及实际的外部响应。切勿为了掩盖路由或证书错误而禁用 TLS 校验。

## 相关主题 {#related-topics}

- [Kubernetes 目标](../../targets/kubernetes/overview.md)
- [Docker 部署](docker-deploy.md)
- [健康检查](../maintenance/health-checks.md)
