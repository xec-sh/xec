---
title: "Giám sát sức khỏe dịch vụ"
description: "Giám sát sức khỏe và tính sẵn sàng của dịch vụ trên nhiều môi trường"
slug: "/vi/docs/recipes/maintenance/health-checks"
locale: "vi"
canonicalId: "recipes/maintenance/health-checks"
canonicalSha256: "65a70c786eca0905"
source_files:
  - packages/ops/src/health/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Giám sát sức khỏe dịch vụ {#service-health-monitoring}

## Vấn đề {#problem}

Việc giám sát sức khỏe và tính sẵn sàng của các dịch vụ trên nhiều môi trường (cục bộ, container, Kubernetes, máy chủ từ xa) đòi hỏi nhiều công cụ và cách tiếp cận khác nhau. Các đội ngũ cần cơ chế kiểm tra sức khỏe nhất quán, cảnh báo tự động và theo dõi lịch sử hoạt động.

## Giải pháp {#solution}

Xec cung cấp một cách tiếp cận thống nhất cho việc giám sát sức khỏe bằng cách thực thi các bước kiểm tra sức khỏe trên mọi loại đích thực thi thông qua cùng một API, cho phép giám sát nhất quán bất kể môi trường triển khai.

## Ví dụ nhanh {#quick-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .http('http://127.0.0.1:3000/health', { timeout: 2000, status: 200 })
  .tcp('127.0.0.1', 5432, { timeout: 1000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
```

## Hệ thống giám sát sức khỏe hoàn chỉnh {#complete-health-monitoring-system}

### 1. Kiểm tra sức khỏe đa môi trường {#1-multi-environment-health-checks}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create()
  .http('https://staging.example.com/health', { timeout: 5000 })
  .custom('production-service', async () => {
    const result = await $.ssh({ host: 'prod.example.com', username: 'observer' })
      `curl --fail --silent http://localhost:3000/health`.timeout(5000).nothrow();
    return result.ok;
  });
const report = await checker.run();
for (const check of report.checks) console.log(check.name, check.healthy, check.error ?? check.message);
if (!report.healthy) throw new Error('One or more services failed their declared check');
```

### 2. Giám sát sức khỏe container Docker {#2-docker-container-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create().custom('app-container', async () => {
  const result = await $`docker inspect --format=${'{{.State.Health.Status}}'} app-container`.timeout(5000).nothrow();
  return result.ok && result.stdout.trim() === 'healthy';
});
const report = await checker.run();
console.log(report);
// Running without a declared healthcheck is not evidence of application health.
if (!report.healthy) process.exitCode = 1;
```

### 3. Giám sát sức khỏe pod Kubernetes {#3-kubernetes-pod-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('kubectl --context staging --namespace myapp wait --for=condition=Ready pod --all --timeout=10s', { timeout: 15_000 })
  .http('https://staging.example.com/health', { timeout: 3000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
// Pod readiness and application health are separate observations.
```

### 4. Giám sát sức khỏe liên tục {#4-continuous-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
import { getExecutionSignal } from '@xec-sh/core';
import { setTimeout as delay } from 'node:timers/promises';
const signal = getExecutionSignal();
const checker = HealthChecker.create().http('http://127.0.0.1:3000/health', { timeout: 2000 });
while (true) {
  signal?.throwIfAborted();
  const report = await checker.run({ signal });
  console.log(JSON.stringify(report));
  await delay(10_000, undefined, { signal });
}
// A supervisor owns this process; alert routing belongs to the monitoring system.
```

### 5. Tệp cấu hình {#5-configuration-file}

Sử dụng cấu hình Xec thông thường để đặt tên các đích thực thi; script `HealthChecker` định kiểu sẽ định nghĩa các đầu dò kiểm tra thực tế. Không có bộ nạp YAML cấu hình sức khỏe ngầm định riêng biệt.

```yaml
version: '1.0'
targets:
  hosts:
    production:
      type: ssh
      host: prod.example.com
      user: observer
```

Đầu dò SSH tùy chỉnh ở trên chỉ định tường minh máy chủ của nó. Để dùng tên đã cấu hình thay thế, hãy phân giải nó thông qua `ConfigurationManager` và `TargetResolver` như hướng dẫn trong [tài liệu cấu hình](../../configuration/overview.md).

### 6. Cấu hình tác vụ Xec {#6-xec-task-configuration}

```yaml
version: '1.0'
tasks:
  health:check:
    description: Run the bounded health-check script once
    command: xec run scripts/health-check.ts
  health:monitor:
    description: Run the continuous monitor in the foreground
    command: xec run scripts/continuous-monitor.ts
```

Lưu các ví dụ tương ứng theo những đường dẫn này. Một trình giám sát tiến trình (supervisor) bên ngoài có thể quản lý tác vụ chạy liên tục; `daemon: true` không phải là một tùy chọn tác vụ của Xec.

## Thực hành tốt nhất {#best-practices}

### 1. Thiết kế kiểm tra sức khỏe {#1-health-check-design}
- **Kiểm tra nhanh**: Giữ thời gian kiểm tra sức khỏe dưới 5 giây
- **Kiểm tra phụ thuộc**: Xác minh các thành phần phụ thuộc quan trọng (cơ sở dữ liệu, bộ nhớ đệm, v.v.)
- **Suy giảm nhẹ nhàng**: Phân biệt giữa lỗi nghiêm trọng và lỗi không nghiêm trọng
- **Phản hồi chi tiết**: Bao gồm phiên bản, thời gian hoạt động (uptime) và trạng thái phụ thuộc

### 2. Chiến lược giám sát {#2-monitoring-strategy}
- **Kiểm tra đa tầng**: Sức khỏe ở cấp ứng dụng, hệ thống và hạ tầng
- **Chu kỳ phù hợp**: Cân bằng giữa độ cập nhật dữ liệu và tải hệ thống
- **Theo dõi lịch sử**: Lưu trữ số liệu để phân tích xu hướng
- **Tự động khôi phục**: Triển khai cơ chế tự phục hồi ở những nơi phù hợp

### 3. Quản lý cảnh báo {#3-alert-management}
- **Cảnh báo thông minh**: Tránh tình trạng nhiễu cảnh báo bằng các ngưỡng hợp lý
- **Lộ trình leo thang xử lý**: Định nghĩa quy trình chuyển cấp xử lý rõ ràng
- **Tích hợp sổ tay vận hành**: Liên kết cảnh báo tới hướng dẫn khắc phục
- **Tương quan sự cố**: Gom nhóm các cảnh báo liên quan để xác định nguyên nhân gốc

## Các mẫu phổ biến {#common-patterns}

### Triển khai điểm cuối kiểm tra sức khỏe {#health-endpoint-implementation}
```typescript
// The application owns /health and its DB/cache checks. Xec consumes that contract.
import { HealthChecker } from '@xec-sh/ops';
await HealthChecker.create().http('http://127.0.0.1:3000/health', { status: 200, timeout: 2000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 500 });
```

### Tích hợp bộ cân bằng tải {#load-balancer-integration}
```bash
# HAProxy health check
backend web_servers
    option httpchk GET /health
    http-check expect status 200
    server web1 10.0.1.10:3000 check
    server web2 10.0.1.11:3000 check
```

## Xử lý sự cố {#troubleshooting}

### Các vấn đề thường gặp {#common-issues}

1. **Dương tính giả**: Kiểm tra sức khỏe báo đạt nhưng dịch vụ thực tế đang suy giảm chất lượng
   - Bổ sung các bước kiểm tra toàn diện hơn
   - Xác minh chức năng thực tế, chứ không chỉ kiểm tra sự tồn tại của tiến trình

2. **Dịch vụ chập chờn**: Dịch vụ liên tục thất bại rồi khôi phục lặp đi lặp lại
   - Tăng khoảng thời gian giữa các lần kiểm tra
   - Thêm cơ chế trễ chuyển trạng thái (hysteresis) để tránh đổi trạng thái quá nhanh

3. **Lỗi dây chuyền**: Một sự cố kích hoạt hàng loạt cảnh báo
   - Triển khai ánh xạ quan hệ phụ thuộc
   - Sử dụng bộ ngắt mạch (circuit breaker)

## Chủ đề liên quan {#related-topics}

- [Tổng hợp nhật ký](./log-aggregation.md) - Thu thập nhật ký tập trung
- [Sao lưu & Khôi phục](./backup-restore.md) - Bảo vệ dữ liệu
- [Gia hạn chứng chỉ](./certificate-renewal.md) - Quản lý SSL
- [Tích hợp GitHub Actions](../integration/github-actions.md) - Kiểm tra sức khỏe trong CI/CD
