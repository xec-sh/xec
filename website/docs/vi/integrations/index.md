---
title: "Tích hợp"
description: "Hướng dẫn tích hợp cho CI/CD, các nhà cung cấp đám mây và công cụ bên thứ ba"
slug: "/vi/docs/integrations"
locale: "vi"
canonicalId: "integrations/index"
canonicalSha256: "5cc807f5dfc4a5b2"
---

# Tích hợp {#integrations}

## Tổng quan {#overview}

Hãy bắt đầu bằng một [tác vụ xác minh](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
chạy được trên máy của lập trình viên. Nhà cung cấp CI/CD sẽ cấp phát runner, checkout
bản sửa đổi và cài đặt các dependency đã khóa phiên bản. Hãy chạy chính tác vụ đó tại đây
trước khi thêm các môi trường hoặc thông tin xác thực triển khai.

## Nền tảng CI/CD {#cicd-platforms}

### Các tích hợp hiện có {#available-integrations}
- [GitHub Actions](../recipes/integration/github-actions.md) - Quy trình GitHub Actions với Xec
- [GitLab CI](../recipes/integration/gitlab-ci.md) - Pipeline GitLab CI/CD
- [Jenkins](../recipes/integration/jenkins.md) - Tích hợp pipeline Jenkins
- [Tích hợp AWS](../recipes/integration/aws-integration.md) - Tích hợp các dịch vụ AWS

Để xem hướng dẫn chung về CI/CD:
- [Hướng dẫn Pipeline CI/CD](../guides/automation/ci-cd-pipelines.md) - Xây dựng pipeline CI/CD với Xec

## Nền tảng Container & Điều phối {#container--orchestration-platforms}

### Docker {#docker}
- [Docker Target](../targets/docker/overview.md) - Thiết lập Docker target
- [Docker Compose](../targets/docker/compose-integration.md) - Tích hợp Docker Compose
- [Vòng đời Container](../targets/docker/container-lifecycle.md) - Quản lý container
- [Mạng Docker](../targets/docker/networking.md) - Cấu hình mạng
- [Docker Volume](../targets/docker/volume-management.md) - Quản lý volume

### Kubernetes {#kubernetes}
- [Kubernetes Target](../targets/kubernetes/overview.md) - Cấu hình K8s target
- [Thực thi trong Pod](../targets/kubernetes/pod-execution.md) - Thực thi lệnh trong pod
- [Chuyển tiếp cổng](../targets/kubernetes/port-forwarding.md) - Chuyển tiếp dịch vụ
- [Truyền phát nhật ký](../targets/kubernetes/log-streaming.md) - Nhật ký thời gian thực
- [Pod đa Container](../targets/kubernetes/multi-container.md) - Thiết lập pod phức tạp

## Quy trình phát triển {#development-workflows}

### Công thức triển khai {#deployment-recipes}
- [Triển khai Node.js](../recipes/deployment/node-app-deploy.md) - Triển khai ứng dụng Node.js
- [Triển khai trang tĩnh](../recipes/deployment/static-site-deploy.md) - Triển khai trang web tĩnh
- [Triển khai Docker](../recipes/deployment/docker-deploy.md) - Triển khai container
- [Triển khai Kubernetes](../recipes/deployment/k8s-deploy.md) - Tự động hóa triển khai K8s

### Quản lý hạ tầng {#infrastructure-management}
- [Quản lý máy chủ](../guides/infrastructure/server-management.md) - Quản lý nhiều máy chủ
- [Điều phối Container](../guides/infrastructure/container-orchestration.md) - Quy trình Docker/K8s

## Ví dụ tích hợp nhanh {#quick-integration-examples}

### GitHub Actions {#github-actions}

Sử dụng [quy trình hoàn chỉnh](../recipes/integration/github-actions.md#complete-cicd-workflow)
để thiết lập Node và tệp nhị phân pnpm đã ghim phiên bản. Sau khi cài đặt khóa phiên bản (`frozen install`), một
bước duy nhất sẽ chạy các bài kiểm tra xác minh.

```yaml
- run: pnpm exec xec run ci
```

### Tích hợp Docker {#docker-integration}

```typescript
import { $ } from '@xec-sh/core';

// The remote compose.yaml owns ports, volumes and service configuration.
async function deployDocker(tag: string) {
  if (!/^[a-zA-Z0-9_.-]+$/.test(tag)) throw new Error('Invalid image tag');
  const image = `registry.example.com/myapp:${tag}`;
  await $`docker build -t ${image} .`;
  await $`docker push ${image}`;
  const remote = $.ssh({ host: 'prod.example.com', username: 'deploy' })
    .cd('/srv/myapp').env({ APP_IMAGE: image });
  // compose.yaml reads APP_IMAGE. up replaces the container; restart would not.
  await remote`docker compose pull`;
  await remote`docker compose up -d --wait`;
}
```

### Tích hợp AWS {#aws-integration}

```typescript
async function deployToECS(cluster: string, service: string) {
  const registry = process.env.ECR_REGISTRY;
  if (!registry) throw new Error('ECR_REGISTRY is required');
  await $`aws ecr get-login-password --region us-east-1`
    .pipe($`docker login --username AWS --password-stdin ${registry}`);
  const image = `${registry}/${service}:latest`;
  await $`docker build -t ${image} .`;
  await $`docker push ${image}`;
  // The service task definition must reference this image tag.
  await $`aws ecs update-service --cluster ${cluster} --service ${service} --force-new-deployment`;
  await $`aws ecs wait services-stable --cluster ${cluster} --services ${service}`.timeout(600_000);
}
```

### Triển khai Kubernetes {#kubernetes-deployment}

```typescript
async function deployToK8s(context: string, namespace: string, deployment: string, image: string) {
  // Use the same explicit context and namespace for change and acceptance.
  const kubeArgs = ['--context', context, '--namespace', namespace];
  await $`kubectl ${kubeArgs} set image ${`deployment/${deployment}`} ${`app=${image}`}`;
  await $`kubectl ${kubeArgs} rollout status ${`deployment/${deployment}`} --timeout=10m`.timeout(610_000);
}
```

### Tích hợp GitLab CI {#gitlab-ci-integration}

[Công thức GitLab](../recipes/integration/gitlab-ci.md) sử dụng npm. Chạy
`npm ci` theo sau bởi `npx --no-install xec run ci` trong job xác minh.
Giữ thông tin xác thực môi trường trong một job được bảo vệ riêng biệt.

### Jenkins Pipeline {#jenkins-pipeline}

Cả hai [kiểu pipeline Jenkins](../recipes/integration/jenkins.md) đều chạy cùng một
tác vụ sau khi checkout và cài đặt. Sử dụng các agent label để chọn runtime.
Thu thập mã thoát (exit status) của tác vụ trước khi xử lý báo cáo.

## Các mẫu tích hợp {#integration-patterns}

### Trình xử lý Webhook {#webhook-handlers}

```typescript
// Invoke only after the HTTP boundary authenticates the sender, verifies the
// signature on raw bytes and authorizes this repository. Do not expose this as
// an unauthenticated endpoint. The checkout is an isolated, unprivileged CI workspace.
async function validateVerifiedCommit(commit: string) {
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)) throw new Error('Expected a full Git object ID');
  const checkedOut = await $`git rev-parse HEAD`.text();
  if (checkedOut.trim() !== commit) throw new Error('Checkout does not match the verified event');
  await $`npm ci`;
  await $`npx --no-install xec run ci`;
}
```

### Tích hợp API {#api-integrations}

```typescript
async function createJiraIssue(title: string, description: string) {
  const { JIRA_URL, JIRA_USER, JIRA_TOKEN } = process.env;
  if (!JIRA_URL || !JIRA_USER || !JIRA_TOKEN) throw new Error('Jira credentials and URL are required');
  const response = await fetch(new URL('/rest/api/2/issue', JIRA_URL), {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: `Basic ${Buffer.from(`${JIRA_USER}:${JIRA_TOKEN}`).toString('base64')}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ fields: {
      project: { key: 'PROJ' }, summary: title, description, issuetype: { name: 'Task' }
    } })
  });
  if (!response.ok) throw new Error(`Jira returned HTTP ${response.status}`);
  return response.json();
}
```

### Thông báo Slack {#slack-notifications}

```typescript
async function notifySlack(webhook: string, message: string) {
  const response = await fetch(webhook, {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: message })
  });
  if (!response.ok) throw new Error(`Notification failed with HTTP ${response.status}`);
}
```

### Tự động hóa hướng sự kiện {#event-driven-automation}

```typescript
import { Pipeline } from '@xec-sh/ops';

// The trusted event handler selects this versioned pipeline.
const result = await Pipeline.create('delivery')
  .step('tests', { run: 'npm test' })
  .step('build', { run: 'npm run build', dependsOn: ['tests'] })
  .step('deploy', { run: 'npm run deploy', dependsOn: ['build'] })
  .run({}, { onEvent: event => { console.log(event.type); } });
if (!result.success) throw new Error('Delivery failed');
```

## Lưu ý về bảo mật {#security-considerations}

### Quản lý bí mật (Secret) {#secret-management}

1. **Không bao giờ commit bí mật** vào hệ thống quản lý phiên bản
2. **Sử dụng biến môi trường** hoặc các dịch vụ quản lý bí mật
3. **Xoay vòng thông tin xác thực** định kỳ
4. **Giới hạn phạm vi bí mật** ở mức quyền tối thiểu cần thiết
5. **Kiểm toán quyền truy cập bí mật** thông qua ghi nhật ký

Để xử lý thông tin xác thực an toàn, hãy xem:
- [Lệnh Secrets](../commands/built-in/secrets.md) - Quản lý bí mật với Xec

### Bảo mật mạng {#network-security}

1. **Sử dụng khóa SSH** thay cho mật khẩu
2. **Áp dụng danh sách IP cho phép (IP whitelisting)** khi có thể
3. **Sử dụng VPN hoặc bastion host** cho truy cập production
4. **Bật ghi nhật ký kiểm toán (audit logging)** cho mọi thao tác
5. **Sử dụng TLS/SSL** cho mọi kết nối giao tiếp

## Tối ưu hóa hiệu năng {#performance-optimization}

### Gom nhóm kết nối (Connection Pooling) {#connection-pooling}

```typescript
// Engines derived from $ share its adapter pool. The CLI disposes it at exit.
const server = $.ssh({ host: 'prod.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
```

Để tìm hiểu thêm về gom nhóm kết nối:
- [Connection Pooling](../core/execution-engine/features/connection-pooling.md) - Quản lý kết nối SSH

### Chiến lược lưu đệm (Caching) {#caching-strategies}

```typescript
// Cache only observations whose staleness is acceptable; refresh before mutation.
const cache = new Map<string, { checkedAt: number; healthy: boolean }>();
async function getHealth(url: string) {
  const cached = cache.get(url);
  if (cached && Date.now() - cached.checkedAt < 5_000) return cached.healthy;
  const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
  const healthy = response.ok;
  cache.set(url, { checkedAt: Date.now(), healthy });
  return healthy;
}
```

## Xử lý sự cố {#troubleshooting}

### Các vấn đề thường gặp {#common-issues}

1. **Lỗi xác thực** - Kiểm tra thông tin xác thực và quyền hạn
2. **Hết thời gian chờ mạng (timeout)** - Điều chỉnh giá trị timeout và kiểm tra kết nối
3. **Giới hạn tần suất (rate limiting)** - Triển khai logic backoff và thử lại
4. **Thay đổi API** - Giữ cho các SDK và tích hợp luôn được cập nhật
5. **Giới hạn tài nguyên** - Giám sát và mở rộng quy mô phù hợp

### Kỹ thuật gỡ lỗi {#debug-techniques}

```bash
# Enable debug output
xec --verbose run scripts/deploy.ts

# Test connectivity
xec on hosts.production echo test

# Verify credentials
xec inspect --validate

# Check API access
curl -H "Authorization: Bearer $TOKEN" https://api.example.com/status
```

## Tài liệu liên quan {#related-documentation}

- [Pipeline CI/CD](../guides/automation/ci-cd-pipelines.md) - Thực hành tốt nhất cho CI/CD
- [Tài liệu tham khảo API](../api/index.md) - Tài liệu Core API
- [Cấu hình](../configuration/overview.md) - Hướng dẫn cấu hình
- [Công thức mẫu (Recipes)](../recipes/index.md) - Các ví dụ tích hợp
- [Các mẫu thiết kế (Patterns)](../patterns/index.md) - Các mẫu phổ biến và thực hành tốt nhất
