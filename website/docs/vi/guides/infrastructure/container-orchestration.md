---
sidebar_position: 2
title: "Điều phối container"
description: "Quản lý các dịch vụ Docker và khối lượng công việc Kubernetes thông qua Xec"
slug: "/vi/docs/guides/infrastructure/container-orchestration"
locale: "vi"
canonicalId: "guides/infrastructure/container-orchestration"
canonicalSha256: "8d6935488d524f93"
---

# Điều phối container {#container-orchestration}

## Vấn đề {#problem}

Một đợt triển khai container kết hợp việc chọn tạo phẩm, quản lý vòng đời dịch vụ và kiểm tra tính sẵn sàng của ứng dụng. Xec cung cấp các API lệnh dùng chung và API dịch vụ Docker để kịch bản có thể giữ các thao tác đó tường minh và xác minh kết quả của chúng.

## Điều kiện tiên quyết {#prerequisites}

- Xec CLI và các gói công khai của nó
- Docker daemon đang chạy cho các ví dụ Docker
- `kubectl` và một `kubeconfig` đã được cấp quyền cho các ví dụ Kubernetes
- Image ứng dụng, tệp kê khai và kiểm tra sức khỏe khớp với các ví dụ

## Giải pháp {#solution}

### Bước 1: Quản lý container Docker {#step-1-docker-container-management}

Khai báo bản ứng viên bằng API chuỗi công khai. Đặt cho nó một tên tách biệt và một kiểm tra sức khỏe ứng dụng trước khi khởi chạy. Ví dụ này giả định image phục vụ HTTP trên cổng 3000 và có sẵn Node.js hỗ trợ `fetch`.

```typescript
import { $ } from '@xec-sh/core';

const candidate = $.docker().ephemeral('registry.example.com/myapp:1.2.3')
  .name('myapp-candidate')
  .autoRemove(false)
  .ports(['127.0.0.1:8081:3000'])
  .env({ NODE_ENV: 'production' })
  .command(['node', 'dist/index.js'])
  .healthcheck(
    'node -e "fetch(\'http://127.0.0.1:3000/health\').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"',
    { interval: '5s', timeout: '3s', retries: 3 }
  );

await candidate.start();
await candidate.waitForReady(60_000);
const status = await candidate.status();
if (!status.running || status.healthy !== true) throw new Error('Candidate is not ready');
console.log(status.containers);
```

Giữ lại dịch vụ đang hoạt động cho đến khi bản ứng viên vượt qua kiểm tra sẵn sàng và việc chuyển lưu lượng đã khai báo thành công. Sử dụng `$.docker().container(name)` để kiểm tra hoặc điều khiển một dịch vụ hiện có thông qua cùng giao diện vòng đời đó.

### Bước 2: Quy trình Docker Compose {#step-2-docker-compose-workflows}

Một tệp Compose sở hữu các phụ thuộc dịch vụ, volume và kiểm tra sức khỏe của riêng nó. Chọn thống nhất một tên dự án xuyên suốt quá trình build, khởi chạy, thực thi lệnh và xem nhật ký.

```typescript
import { $, retry } from '@xec-sh/core';

const compose = $.docker().compose('compose.yaml').withProject('myproject');
await compose.build();
await compose.up();
await retry(() => compose.exec('database', 'pg_isready -U postgres'), {
  maxRetries: 15,
  initialDelay: 1000,
  maxDelay: 1000,
  isRetryable: result => result.exitCode === 1 || result.exitCode === 2,
});
await compose.exec('app', 'npm run migrate');
await compose.exec('app', 'curl --fail --silent --show-error --max-time 5 http://localhost:3000/health');
console.log(await compose.ps());
```

Lệnh kiểm tra sẵn sàng sẽ kiểm thử chính dịch vụ đó. Việc một cái tên xuất hiện trong `compose ps` không chứng minh được tính sẵn sàng lẫn phiên bản ứng dụng đã triển khai. Đối với triển khai blue-green, hãy cấp cho mỗi bên một dự án Compose riêng, xác minh bản ứng viên và chuyển lưu lượng thông qua bộ định tuyến đã cấu hình của ứng dụng.

### Bước 3: Triển khai Kubernetes {#step-3-kubernetes-deployments}

Chạy các thao tác cụm thông qua engine lệnh dùng chung với context và namespace tường minh. `$.k8s()` cung cấp tính năng thực thi trong pod, truyền tệp, xem nhật ký và chuyển tiếp cổng.

```typescript
import { $ } from '@xec-sh/core';

const cluster = ['--context', 'staging', '--namespace', 'myapp'];
await $.exec('kubectl', {
  args: [...cluster, 'apply', '-f', 'k8s/staging/'],
  shell: false,
  timeout: '2m',
});
await $.exec('kubectl', {
  args: [...cluster, 'rollout', 'status', 'deployment/myapp', '--timeout=120s'],
  shell: false,
  timeout: '130s',
});
const pods = await $.exec('kubectl', {
  args: [...cluster, 'get', 'pods', '-l', 'app=myapp', '-o', 'json'],
  shell: false,
}).json<{ items: { metadata: { name: string } }[] }>();
if (pods.items.length === 0) throw new Error('Deployment has no matching pods');
for (const pod of pods.items) {
  const target = $.k8s({ pod: pod.metadata.name, namespace: 'myapp', context: 'staging' });
  await target`node --version`;
}
```

Các probe kiểm tra readiness và liveness thuộc về tệp kê khai có quản lý phiên bản. Một đợt rollout cũng phải vượt qua các bài kiểm tra chấp nhận của ứng dụng trước khi ngừng vận hành phiên bản trước đó.

### Bước 4: Điều phối kết hợp {#step-4-hybrid-orchestration}

Một probe dùng chung có thể vận hành trên cả đích Docker cục bộ lẫn đích Kubernetes. Hãy giữ định danh đích trong kết quả để người vận hành có thể xác định khối lượng công việc đang gặp lỗi.

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = [
  { name: 'local/myapp', exec: $.docker('myapp') },
  { name: 'staging/myapp-0', exec: $.k8s({ pod: 'myapp-0', namespace: 'myapp', context: 'staging' }) },
];
const result = await parallel(
  targets.map(target => target.exec`curl --fail --silent --show-error --max-time 5 http://localhost:3000/health`.nothrow()),
  { maxConcurrent: 2 }
);
for (const [index, observation] of result.results.entries()) {
  console.log(targets[index]?.name, observation instanceof Error ? observation.message : observation.exitCode);
}
if (result.failed.length) throw new AggregateError(result.failed, 'Workload checks failed');
```

Sử dụng các tác vụ Xec cho đồ thị build xung quanh và các hook triển khai cho việc kích hoạt và khôi phục đặc thù theo ứng dụng. [Tác vụ](../../configuration/tasks/overview.md), [Thao tác triển khai](../../ops/deploy.md)

### Bước 5: Quản lý sổ đăng ký container {#step-5-container-registry-management}

Truyền thông tin xác thực sổ đăng ký có phạm vi giới hạn qua đầu vào chuẩn. Xác minh image trước khi phát hành và lưu lại digest của nó cùng với bản ghi phát hành.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const registry = 'registry.example.com';
const image = `${registry}/myapp:1.2.3`;
const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');
await $.exec('docker', {
  args: ['login', registry, '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
});
await $.docker().build('.', image).execute();
await $`trivy image --exit-code 1 --severity CRITICAL ${image}`;
await $.docker().run`push ${image}`;
console.log(await $.docker().run`image inspect ${image} --format '{{json .RepoDigests}}'`.text());
```

Cấu hình chính sách lưu giữ của sổ đăng ký dựa trên các tham chiếu đang hoạt động và dùng để khôi phục. Ngừng lưu hành image cũ là một thao tác tách biệt với việc phát hành image mới.

## Thực hành tốt nhất {#best-practices}

- Ghim chặt phiên bản image và ghi nhận digest từ sổ đăng ký.
- Khai báo giới hạn tài nguyên và kiểm tra sẵn sàng cùng mỗi khối lượng công việc.
- Gắn cổng kiểm thử cục bộ vào loopback khi không cần truy cập từ bên ngoài.
- Giữ context và namespace Kubernetes luôn tường minh.
- Bảo toàn bản phát hành trước đó cho đến khi kiểm tra chấp nhận hoàn tất.
- Kiểm tra lỗi lệnh và kết quả từng phần trước khi thử lại các thao tác thay đổi trạng thái.

## Sai lầm phổ biến {#common-pitfalls}

Trạng thái `unhealthy` có chứa chuỗi `healthy`. Hãy so sánh chính xác các giá trị sức khỏe có cấu trúc hoặc sử dụng `status()` và `waitForReady()` của dịch vụ fluent. Tách biệt trạng thái sẵn sàng của ứng dụng khỏi sự tồn tại của tiến trình.

## Khắc phục sự cố {#troubleshooting}

### Vấn đề: Container khởi chạy thất bại {#issue-container-fails-to-start}

```typescript
import { $ } from '@xec-sh/core';

const container = $.docker().container('myapp-candidate');
console.log(await container.logs({ tail: 50 }));
console.log(await container.status());
```

### Vấn đề: Pod bị kẹt ở trạng thái Pending {#issue-pod-stuck-in-pending}

```bash
kubectl --context staging -n myapp describe pod myapp-0
kubectl --context staging -n myapp get events --sort-by=.lastTimestamp
kubectl --context staging -n myapp get pvc
```

### Vấn đề: Lỗi kéo image {#issue-image-pull-errors}

```typescript
import { $ } from '@xec-sh/core';

const image = 'registry.example.com/myapp:1.2.3';
await $.docker().pull(image);
await $`kubectl --context staging -n myapp describe pod myapp-0`;
```

Kiểm tra các sự kiện của pod và tham chiếu image-pull secret đã cấu hình. Giữ nội dung thông tin xác thực tách biệt khỏi đầu ra chẩn đoán.

### Vấn đề: Phát hiện dịch vụ thất bại {#issue-service-discovery-failing}

```bash
kubectl --context staging -n myapp get services
kubectl --context staging -n myapp get endpointslices
kubectl --context staging -n myapp get networkpolicies
```

## Hướng dẫn liên quan {#related-guides}

- [Quản lý máy chủ](./server-management.md)
- [Làm việc xuyên môi trường](./multi-environment.md)
- [Xử lý lỗi](../advanced/error-handling.md)
