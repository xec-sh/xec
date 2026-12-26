---
sidebar_position: 1
title: "Tổng quan về Đích thực thi"
description: "Một API thực thi duy nhất xuyên suốt shell cục bộ, máy chủ SSH, container Docker và pod Kubernetes"
slug: "/vi/docs/targets/overview"
locale: "vi"
canonicalId: "targets/overview"
canonicalSha256: "9d21a91d024815f6"
---

# Tổng quan về Đích thực thi {#targets-overview}

Đích thực thi (target) là nơi một lệnh được chạy. Xec cung cấp sẵn bốn loại: máy cục bộ, máy chủ SSH, container Docker và pod Kubernetes. Cả bốn đều nằm sau cùng một API template-literal, do đó đoạn mã chạy lệnh không thay đổi khi nơi thực thi thay đổi.

```typescript
import { $ } from '@xec-sh/core';

await $`uptime`;                          // local machine
await $.ssh('deploy@web-1')`uptime`;      // SSH host
await $.docker('my-app')`uptime`;         // Docker container
await $.k8s('prod/api-7d9f')`uptime`;     // Kubernetes pod
```

Mỗi đích được triển khai dưới dạng một bộ điều hợp trong `@xec-sh/core`. Các bộ điều hợp được tải trễ — một script không bao giờ đụng tới Kubernetes sẽ không phải gánh chi phí cho bộ điều hợp Kubernetes.

## Bốn loại đích {#the-four-targets}

### [Cục bộ](./local/overview.md) {#local}

Mặc định. Các lệnh chạy trên máy đang thực thi script thông qua API `node:child_process` dùng chung trên Node, Bun và Deno — không cần cấu hình. Phần này đề cập đến [lựa chọn shell](./local/shell-config.md) và [xử lý sự cố](./local/troubleshooting.md) khi thực thi cục bộ.

### [SSH](./ssh/overview.md) {#ssh}

Các lệnh chạy trên máy chủ từ xa thông qua nhóm kết nối do `@xec-sh/ssh` quản lý. Phần này đề cập đến [cấu hình kết nối](./ssh/connection-config.md), [xác thực](./ssh/authentication.md), [sudo và bảo mật](./ssh/sudo-security.md), [tạo đường hầm](./ssh/tunneling.md) và [thao tác hàng loạt](./ssh/batch-operations.md) trên nhiều máy chủ.

### [Docker](./docker/overview.md) {#docker}

Các lệnh chạy bên trong container bằng cách gọi CLI `docker` cục bộ của bạn — dưới dạng `exec` vào một container đang chạy hoặc một `run` tạm thời từ một image. Phần này đề cập đến [API vòng đời container](./docker/container-lifecycle.md), [tích hợp Compose](./docker/compose-integration.md), [volume](./docker/volume-management.md) và [mạng](./docker/networking.md).

### [Kubernetes](./kubernetes/overview.md) {#kubernetes}

Các lệnh chạy bên trong pod thông qua `kubectl exec`, hỗ trợ nhắm đích theo namespace, container và ngữ cảnh kubeconfig. Phần này đề cập đến [thực thi trong pod](./kubernetes/pod-execution.md), [pod đa container](./kubernetes/multi-container.md), [chuyển tiếp cổng](./kubernetes/port-forwarding.md), [truyền luồng nhật ký](./kubernetes/log-streaming.md) và [thao tác tệp](./kubernetes/file-operations.md).

## Những gì giữ nguyên xuyên suốt các đích {#what-stays-the-same-across-targets}

Mỗi đích đều trả về cùng một `ExecutionResult` — `stdout`, `stderr`, `exitCode` và `ok` — và ném lỗi theo cùng một cách khi thất bại trừ khi bạn chọn tắt hành vi đó:

```typescript
const result = await $.ssh('deploy@web-1')`systemctl is-active nginx`.nothrow();
if (!result.ok) {
  console.error(`nginx is not active: ${result.stderr.trim()}`);
}
```

Mỗi ngữ cảnh đích đều chấp nhận cùng một cấu hình nối chuỗi trước khi lệnh chạy:

```typescript
const app = $.docker('my-app')
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000);

await app`npm run build`;
```

Các giá trị được nội suy vào template sẽ được thoát ký tự theo shell của đích trên mọi bộ điều hợp. `$.transfer.copy` di chuyển tệp giữa các đích cục bộ, SSH và Docker (Kubernetes có [thao tác tệp](./kubernetes/file-operations.md) riêng được xây dựng trên `kubectl cp`). Nhờ bề mặt API đồng nhất, một hàm nhận vào một công cụ thực thi sẽ chạy nguyên vẹn trên bất kỳ đích nào trong bốn loại — [Làm việc xuyên môi trường](../guides/infrastructure/multi-environment.md) tận dụng chính điều đó để trình bày việc triển khai đa máy chủ, thử lại và đường ống xuyên đích.

## Đích thực thi trong CLI {#targets-in-the-cli}

Script chọn đích ngay trong mã như trên. CLI chọn đích từ `.xec/config.yaml`, nơi các đích được đặt tên lưu giữ thông tin chi tiết về kết nối:

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
  containers:
    app:
      container: my-app
```

```bash
xec on hosts.production "systemctl status nginx"   # SSH host
xec in containers.app "npm test"                   # Docker container
```

[Cấu hình Đích](../configuration/targets/overview.md) ghi chép đầy đủ lược đồ YAML cho từng loại đích.
