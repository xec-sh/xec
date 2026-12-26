---
title: "Triển khai Kubernetes"
description: "Triển khai các manifest Kubernetes với định danh cụm rõ ràng và nghiệm thu rollout"
slug: "/vi/docs/recipes/deployment/k8s-deploy"
locale: "vi"
canonicalId: "recipes/deployment/k8s-deploy"
canonicalSha256: "e7a995abdcaa2104"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Triển khai Kubernetes {#kubernetes-deployment}

## Vấn đề {#problem}

Áp dụng một bản phát hành đã biết vào đúng cụm và namespace dự định, sau đó phân biệt rõ giữa việc API chấp nhận, trạng thái sẵn sàng rollout và tình trạng hoạt động của ứng dụng.

## Giải pháp {#solution}

Giữ nguyên các khai báo workload trong manifest hoặc chart của ứng dụng. Xec thực thi các lệnh của provider được chọn với context và namespace tường minh rồi chờ kết quả của chúng. Xec không tự tổng hợp chính sách cụm, secret hay bộ cân bằng tải chưa qua thẩm định.

## Ví dụ nhanh {#quick-example}

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('KUBE_CONTEXT and KUBE_NAMESPACE are required');
await $`kubectl --context ${context} --namespace ${namespace} apply -k deploy/overlays/staging`;
await $`kubectl --context ${context} --namespace ${namespace} rollout status deployment/myapp --timeout=180s`.timeout(200_000);
```

Overlay phải khai báo sẵn mã băm image đã được nghiệm thu và đúng namespace. Một lần rollout thành công vẫn cần bước nghiệm thu ở cấp ứng dụng.

## Các công thức triển khai Kubernetes hoàn chỉnh {#complete-kubernetes-deployment-recipes}

### Cấu hình {#configuration}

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

Các target pod đã cấu hình rất hữu ích cho việc chẩn đoán; còn việc áp dụng manifest vẫn là một thao tác với API của cụm, không phải lệnh chạy bên trong một pod.

### Script triển khai Kubernetes đầy đủ {#full-kubernetes-deployment-script}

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

Các bước kiểm tra dự án được nêu tên phải được triển khai trước khi sử dụng script này. Lưu lại phiên bản manifest/chart đã nghiệm thu trước đó và đánh giá tính tương thích lược đồ trước khi apply. Khi gặp lỗi, hãy báo cáo trạng thái rollout quan sát được và dùng quy trình khôi phục đã được rà soát; không thử lại mù quáng hoặc rollback về một phiên bản không xác định.

### Triển khai với Helm {#helm-deployment}

Ghim phiên bản Helm CLI và chart mà dự án sử dụng. Ví dụ này truyền tường minh tên bản phát hành, context và namespace rồi chờ các tài nguyên đã khai báo:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select the cluster and namespace');
await $`helm upgrade --install myapp ./deploy/chart --kube-context ${context} --namespace ${namespace} --values deploy/values.staging.yaml --wait --timeout 5m`.timeout(330_000);
await $`helm test myapp --kube-context ${context} --namespace ${namespace} --timeout 2m`.timeout(150_000);
```

Các bài kiểm thử chart phải thực sự tồn tại để `helm test` có thể xác lập bước kiểm tra ứng dụng. Các cờ khôi phục khác nhau giữa các phiên bản Helm; hãy xem [tài liệu tham khảo cho phiên bản CLI đã ghim](https://helm.sh/docs/helm/helm_upgrade/) và ghi nhận lại bản phát hành đã nghiệm thu trước khi cập nhật.

### Triển khai Canary với Flagger {#canary-deployment-with-flagger}

Flagger quản lý tiến trình canary, các chỉ số và chính sách lưu lượng. Hãy cài đặt và xác thực các CRD/controller của nó riêng biệt, đồng thời giữ tài nguyên Canary trong các manifest đã được rà soát của ứng dụng. Xec áp dụng khai báo đó và gọi bước kiểm tra nghiệm thu của dự án:

```typescript
const context = process.env.KUBE_CONTEXT;
const namespace = process.env.KUBE_NAMESPACE;
if (!context || !namespace) throw new Error('Select cluster and namespace');
await $`kubectl --context ${context} --namespace ${namespace} apply -f deploy/canary.yaml`;
await $`npm run verify:canary -- ${context} ${namespace}`.timeout(900_000);
```

Lệnh nghiệm thu phải thất bại nếu quá trình phân tích bị từ chối hoặc vẫn chưa hoàn tất. Một đối tượng Canary đã được tạo không đồng nghĩa với một đợt rollout canary thành công.

### GitOps với ArgoCD {#gitops-with-argocd}

Khi ArgoCD quản lý việc cài đặt, hãy cập nhật nguồn GitOps đã được rà soát thông qua quy trình đánh giá thông thường của nó. Không đồng thời chạy `kubectl apply` lên cùng các tài nguyên đó từ một cơ chế triển khai song song.

```typescript
const application = process.env.ARGO_APPLICATION;
if (!application) throw new Error('Select ARGO_APPLICATION');
await $`argocd app sync ${application}`.timeout(300_000);
await $`argocd app wait ${application} --sync --health --timeout 180`.timeout(200_000);
```

Cấu hình và xác thực chính xác máy chủ ArgoCD từ trước. Xác minh đúng revision nguồn kỳ vọng và hành vi của ứng dụng sau khi đồng bộ hóa.

## Ví dụ sử dụng {#usage-examples}

```bash
KUBE_CONTEXT=staging-cluster KUBE_NAMESPACE=myapp-staging xec run scripts/deploy-k8s.ts
```

Đồng thời cung cấp mã băm `APP_IMAGE` đã nghiệm thu và URL kiểm tra tình trạng ứng dụng mà script đầy đủ yêu cầu. Nếu thiếu đầu vào, quá trình sẽ dừng lỗi ngay trước khi apply.

## Thực hành tốt nhất {#best-practices}

Sử dụng định danh cụm chính xác, thông tin xác thực theo nguyên tắc đặc quyền tối thiểu, image bất biến và các manifest đã được rà soát. Tách biệt trạng thái sẵn sàng của workload khỏi quá trình di chuyển dữ liệu và bước nghiệm thu nghiệp vụ. Giữ các chính sách đặc thù của provider ngay trong nguồn khai báo của nó.

## Xử lý sự cố {#troubleshooting}

### Sự cố Pod {#pod-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get pods
kubectl --context staging-cluster --namespace myapp-staging describe deployment myapp
xec logs pods.api --tail 100
```

Kiểm tra tách biệt các lỗi lập lịch, kéo image, thoát tiến trình và trạng thái sẵn sàng.

### Sự cố Service {#service-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get service myapp
kubectl --context staging-cluster --namespace myapp-staging get endpointslices -l kubernetes.io/service-name=myapp
```

### Sự cố Ingress {#ingress-issues}

```bash
kubectl --context staging-cluster --namespace myapp-staging get ingress
```

Xác minh controller được chọn, host, TLS secret và phản hồi thực tế từ bên ngoài. Không tắt kiểm tra TLS để che giấu lỗi định tuyến hoặc lỗi chứng chỉ.

## Chủ đề liên quan {#related-topics}

- [Target Kubernetes](../../targets/kubernetes/overview.md)
- [Triển khai Docker](docker-deploy.md)
- [Kiểm tra tình trạng](../maintenance/health-checks.md)
