---
sidebar_position: 3
title: "Pod nhiều container"
description: "Nhắm tới các container cụ thể trong các pod Kubernetes có nhiều container"
slug: "/vi/docs/targets/kubernetes/multi-container"
locale: "vi"
canonicalId: "targets/kubernetes/multi-container"
canonicalSha256: "8446113f56cce4d9"
---

# Pod nhiều container {#multi-container-pods}

Một pod có thể chạy nhiều container — một tiến trình chính cùng với các sidecar cho việc ghi log, làm proxy hoặc thu thập chỉ số. `kubectl exec` chỉ chạy trong đúng một container cho mỗi lần gọi, vì vậy tùy chọn `container` của Xec giúp chọn đúng container đó.

## Nhắm tới một container {#targeting-a-container}

`container` được thiết lập ngay tại nơi tạo target — thông qua dạng đối tượng hoặc hậu tố `:container` trong cú pháp viết tắt — chứ không thông qua gọi nối chuỗi (chaining):

```typescript
import { $ } from '@xec-sh/core';

await $.k8s({ pod: 'web-app-pod', container: 'app', namespace: 'production' })`curl -s http://localhost:8080/health`;

await $.k8s({ pod: 'web-app-pod', container: 'log-collector', namespace: 'production' })`tail -n 50 /var/log/app.log`;

// Shorthand form
await $.k8s('production/web-app-pod:log-collector')`tail -n 50 /var/log/app.log`;
```

Nếu không có `container`, `kubectl exec` sẽ dùng container mặc định của pod (container đầu tiên).

## Khám phá các container {#discovering-containers}

Xec không có hàm liệt kê container ở cấp độ riêng — hãy hỏi trực tiếp `kubectl` thông qua adapter:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

async function getContainers(pod: string, namespace: string): Promise<string[]> {
  const { stdout } = await k8s.executeKubectl([
    'get', 'pod', pod,
    '-n', namespace,
    '-o', 'jsonpath={.spec.containers[*].name}',
  ], { throwOnNonZeroExit: true });
  return stdout.trim().split(' ').filter(Boolean);
}
```

## Chạy lệnh trong mọi container {#running-a-command-in-every-container}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('kubernetes') as KubernetesAdapter;
const { stdout } = await adapter.executeKubectl([
  'get', 'pod', 'multi-container-pod', '-n', 'production',
  '-o', 'jsonpath={.spec.containers[*].name}',
], { throwOnNonZeroExit: true });
const containers = stdout.trim().split(/\s+/).filter(Boolean);

const results = await Promise.all(
  containers.map((container) =>
    $.k8s({ pod: 'multi-container-pod', container, namespace: 'production' })`hostname`.nothrow()
  )
);

containers.forEach((container, i) => {
  console.log(container, results[i]!.ok ? 'ok' : results[i]!.stderr);
});
```

Mỗi container nhận một tiến trình `kubectl exec` riêng — không có cơ chế gộp nhóm (batching), vì vậy đây là một tiến trình con cho mỗi container trên mỗi lệnh.

## Các container dùng chung mạng của pod {#containers-share-the-pods-network}

Tất cả các container trong một pod đều dùng chung một không gian tên mạng (network namespace) và do đó dùng chung một địa chỉ IP. Một container lắng nghe trên cổng 8080 có thể truy cập được tại `localhost:8080` từ bất kỳ container nào khác trong cùng pod, và [chuyển tiếp cổng](./port-forwarding.md) nhắm tới toàn bộ pod chứ không tới một container cụ thể — không có tùy chọn `container` trên `portForward`. Hãy chọn container bằng cách chọn đúng cổng từ xa thay vì đặt tên container.

## Tài liệu liên quan {#related}

- [Thực thi trong Pod](./pod-execution.md) để biết về TTY, stdin, shell/raw và xử lý lỗi — tất cả đều áp dụng giống nhau cho từng container.
- [Chuyển tiếp cổng](./port-forwarding.md)
- [Thao tác tệp](./file-operations.md)
