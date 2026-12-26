---
title: "Kubernetes 배포"
description: "명시적 클러스터 식별자 및 롤아웃 승인으로 Kubernetes 매니페스트 배포"
slug: "/ko/docs/recipes/deployment/k8s-deploy"
locale: "ko"
canonicalId: "recipes/deployment/k8s-deploy"
canonicalSha256: "e7a995abdcaa2104"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Kubernetes 배포 {#kubernetes-deployment}

## 문제 {#problem}

알려진 릴리스를 의도한 클러스터와 네임스페이스에 적용한 다음, API 수락, 롤아웃 준비 상태 및 애플리케이션 상태를 구분하여 확인합니다.

## 해결 방법 {#solution}

워크로드 선언은 애플리케이션의 매니페스트나 차트에 유지하세요. Xec은 명시적인 컨텍스트와 네임스페이스를 사용하여 선택된 프로바이더 명령을 실행하고 그 결과를 대기합니다. 검토되지 않은 클러스터, 시크릿 또는 로드 밸런서 정책을 임의로 합성하지 않습니다.

## 빠른 예제 {#quick-example}

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('KUBE_CONTEXT and KUBE_NAMESPACE are required');
await $`kubectl --context ${context} --namespace ${namespace} apply -k deploy/overlays/staging`;
await $`kubectl --context ${context} --namespace ${namespace} rollout status deployment/myapp --timeout=180s`.timeout(200_000);
```

오버레이에는 이미 승인된 이미지 다이제스트와 올바른 네임스페이스가 선언되어 있어야 합니다. 롤아웃이 성공하더라도 애플리케이션 수준의 승인은 여전히 필요합니다.

## 전체 Kubernetes 배포 레시피 {#complete-kubernetes-deployment-recipes}

### 구성 {#configuration}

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

구성된 파드 대상은 진단에 유용하지만, 매니페스트 적용은 파드 내부에서 실행되는 명령이 아니라 클러스터 API 작업으로 유지됩니다.

### 전체 Kubernetes 배포 스크립트 {#full-kubernetes-deployment-script}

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

이 스크립트를 사용하기 전에 지정된 프로젝트 검사 항목이 구현되어 있어야 합니다. 적용하기 전에 이전에 승인된 매니페스트/차트 리비전을 저장하고 스키마 호환성을 평가하세요. 실패 시에는 관찰된 롤아웃 상태를 보고하고 검토된 복구 절차를 사용하세요. 무작정 재시도하거나 지정되지 않은 리비전으로 롤백하지 마세요.

### Helm 배포 {#helm-deployment}

프로젝트에서 사용하는 Helm CLI와 차트 버전을 고정하세요. 이 예제는 명시적인 릴리스, 컨텍스트 및 네임스페이스를 전달하고 선언된 리소스를 기다립니다:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select the cluster and namespace');
await $`helm upgrade --install myapp ./deploy/chart --kube-context ${context} --namespace ${namespace} --values deploy/values.staging.yaml --wait --timeout 5m`.timeout(330_000);
await $`helm test myapp --kube-context ${context} --namespace ${namespace} --timeout 2m`.timeout(150_000);
```

`helm test`가 애플리케이션 검사를 입증하려면 차트 테스트가 실제로 존재해야 합니다. 복구 플래그는 Helm 버전에 따라 다릅니다. [고정된 CLI에 대한 참조 문서](https://helm.sh/docs/helm/helm_upgrade/)를 참조하고 업데이트 전에 승인된 릴리스 리비전을 기록하세요.

### Flagger를 사용한 카나리아 배포 {#canary-deployment-with-flagger}

Flagger는 카나리아 진행, 메트릭 및 트래픽 정책을 소유합니다. CRD 및 컨트롤러를 별도로 설치하고 검증하며, Canary 리소스는 애플리케이션의 검토된 매니페스트에 보관하세요. Xec은 해당 선언을 적용하고 프로젝트의 승인 검사를 호출합니다:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select cluster and namespace');
await $`kubectl --context ${context} --namespace ${namespace} apply -f deploy/canary.yaml`;
await $`npm run verify:canary -- ${context} ${namespace}`.timeout(900_000);
```

분석이 거부되었거나 아직 완료되지 않은 경우 승인 명령은 반드시 실패해야 합니다. Canary 객체가 생성되었다고 해서 카나리아 롤아웃이 성공한 것은 아닙니다.

### ArgoCD를 사용한 GitOps {#gitops-with-argocd}

ArgoCD가 설치를 소유할 때는 일반적인 검토 경로를 통해 검토된 GitOps 소스를 업데이트하세요. 병렬 배포 메커니즘에서 동일한 리소스에 `kubectl apply`를 함께 실행하지 마세요.

```typescript
const application = process.env.ARGO_APPLICATION;
if (!application) throw new Error('Select ARGO_APPLICATION');
await $`argocd app sync ${application}`.timeout(300_000);
await $`argocd app wait ${application} --sync --health --timeout 180`.timeout(200_000);
```

정확한 ArgoCD 서버를 미리 구성하고 인증하세요. 동기화 후 예상 소스 리비전과 애플리케이션 동작을 확인하세요.

## 사용 예제 {#usage-examples}

```bash
KUBE_CONTEXT=staging-cluster KUBE_NAMESPACE=myapp-staging xec run scripts/deploy-k8s.ts
```

전체 스크립트에서 요구하는 승인된 `APP_IMAGE` 다이제스트와 애플리케이션 상태 URL도 함께 제공하세요. 입력이 누락되면 적용 전에 실패합니다.

## 모범 사례 {#best-practices}

정확한 클러스터 식별자, 최소 권한 자격 증명, 불변(immutable) 이미지 및 검토된 매니페스트를 사용하세요. 워크로드 준비 상태 확인을 데이터 마이그레이션 및 비즈니스 수준 승인과 분리하세요. 프로바이더별 정책은 선언적 소스에 보관하세요.

## 문제 해결 {#troubleshooting}

### 파드 문제 {#pod-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get pods
kubectl --context staging-cluster --namespace myapp-staging describe deployment myapp
xec logs pods.api --tail 100
```

스케줄링 실패, 이미지 풀 오류, 종료 및 준비 상태 실패를 각각 구분하여 검사하세요.

### 서비스 문제 {#service-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get service myapp
kubectl --context staging-cluster --namespace myapp-staging get endpointslices -l kubernetes.io/service-name=myapp
```

### 인그레스 문제 {#ingress-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get ingress
```

선택된 컨트롤러, 호스트, TLS 시크릿 및 실제 외부 응답을 확인하세요. 라우팅이나 인증서 오류를 숨기기 위해 TLS 검사를 비활성화하지 마세요.

## 관련 주제 {#related-topics}

- [Kubernetes 대상](../../targets/kubernetes/overview.md)
- [Docker 배포](docker-deploy.md)
- [상태 확인](../maintenance/health-checks.md)
