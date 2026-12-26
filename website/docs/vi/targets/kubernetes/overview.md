---
sidebar_position: 1
title: "Tổng quan mục tiêu Kubernetes"
description: "Thực thi lệnh bên trong các pod Kubernetes thông qua kubectl exec, hỗ trợ chỉ định pod/namespace/container và ngữ cảnh đa cụm"
slug: "/vi/docs/targets/kubernetes/overview"
locale: "vi"
canonicalId: "targets/kubernetes/overview"
canonicalSha256: "7c3f7ed6c488b883"
---

# Tổng quan mục tiêu Kubernetes {#kubernetes-target-overview}

## Tổng quan {#overview}

Các mục tiêu Kubernetes chạy lệnh bên trong các pod bằng cách gọi ra `kubectl exec`. Xec không giao tiếp trực tiếp với Kubernetes API — nó điều khiển tệp nhị phân `kubectl` giống như cách bạn thao tác từ terminal. Bộ điều hợp nằm tại `packages/core/src/adapters/kubernetes/`.

## Điều kiện tiên quyết {#prerequisites}

```bash
kubectl version --client
kubectl cluster-info
kubectl config current-context
```

Bộ điều hợp tìm kiếm `kubectl` tại các vị trí cài đặt phổ biến (Homebrew, Docker Desktop, các đường dẫn Linux tiêu chuẩn) và nếu không thấy sẽ chuyển sang tìm `kubectl` trên `PATH`. Hãy thiết lập `kubectlPath` một cách rõ ràng nếu tệp của bạn nằm ở nơi khác.

## Thực thi cơ bản {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// Shorthand: [namespace/]pod[:container]
await $.k8s('api-pod')`ls -la /app`;
await $.k8s('prod/api-7d9f')`hostname`;
await $.k8s('prod/api-7d9f:sidecar')`ps aux`;

// Object form — the only form that accepts every option
await $.k8s({ pod: 'api-pod', namespace: 'production', container: 'app' })`npm test`;
```

`$.k8s(target)` nhận đúng một đối số, là chuỗi viết tắt hoặc một đối tượng tùy chọn — không thể kết hợp cả hai. Không có `.container(...)` để nối chuỗi phía sau; hãy đặt nó trong lần gọi ban đầu hoặc dùng hậu tố `:container` của chuỗi viết tắt.

## Nối chuỗi lệnh (Chaining) {#chaining}

`$.k8s(...)` trả về một ngữ cảnh mà bạn có thể tinh chỉnh trước khi chạy bất cứ thứ gì:

```typescript
const app = $.k8s({ pod: 'api-pod' })
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000)                              // milliseconds; duration strings such as '30s' also work
  .retry({ maxRetries: 3, initialDelay: 1000 });

await app`npm test`;
```

Mỗi lần gọi trả về một ngữ cảnh mới thay vì thay đổi ngữ cảnh hiện tại, nên nó kết hợp giống như các bộ điều hợp khác. `.env(...)` hợp nhất với những gì đã được thiết lập; các phương thức còn lại sẽ thay thế giá trị trước đó.

## API Pod {#the-pod-api}

`.pod(name)` trả về một đối tượng điều khiển gắn với một pod, trong namespace đã được thiết lập trên ngữ cảnh, cung cấp nhiều tính năng hơn exec thông thường:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');

await pod.exec`hostname`;                // through a shell, interpolated values quoted
await pod.raw`echo "no escaping here"`;  // values interpolated literally

await pod.logs({ tail: 100 });
await pod.portForward(8080, 80);
await pod.copyTo('./config.json', '/app/config.json');
```

Cả `pod.exec` và `pod.raw` đều trả về cùng một `ProcessPromise` như mọi lệnh Xec khác — `.nothrow()`, `.timeout()`, lặp từng dòng `for await`, `.pipe()` đều hoạt động. Xem [Thực thi trên Pod](./pod-execution.md) và [Pod đa container](./multi-container.md) để chọn container, [Truyền phát nhật ký](./log-streaming.md), [Chuyển tiếp cổng](./port-forwarding.md) và [Thao tác tệp](./file-operations.md) để tìm hiểu chuyên sâu từng tính năng.

## Cụm (Cluster) và Ngữ cảnh (Context) {#cluster-and-context}

Mỗi lần gọi có thể chỉ định cụm riêng của nó:

```typescript
await $.k8s({ pod: 'api', context: 'production-cluster', kubeconfig: '/etc/kubernetes/production.yaml' })`whoami`;
```

Nếu không có `context`, mục tiêu sẽ chạy dựa trên bất kỳ ngữ cảnh nào mà `kubectl config current-context` hiện đang trỏ tới trên máy thực thi — hãy thiết lập nó một cách rõ ràng cho bất kỳ tác vụ nào bắt buộc phải chạy trên một cụm cụ thể bất chấp trạng thái kubectl cục bộ của người vận hành.

Để đặt giá trị mặc định cho mọi lần gọi `$.k8s(...)` thay vì lặp lại chúng, hãy cấu hình bộ điều hợp một lần ngay từ đầu:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    kubernetes: {
      context: 'production-cluster',
      kubeconfig: '/etc/kubernetes/production.yaml',
      namespace: 'production',
      kubectlPath: '/usr/local/bin/kubectl',
      kubectlTimeout: 30000,
    },
  },
});
```

Các giá trị cho từng mục tiêu được truyền vào một lệnh gọi `$.k8s(...)` riêng lẻ sẽ ghi đè các giá trị mặc định này.

## Truy cập bộ điều hợp cấp thấp {#low-level-adapter-access}

Đối với những việc mà API pod không bao phủ — kiểm tra trạng thái sẵn sàng của pod, phân giải bộ chọn nhãn (label selector), chạy lệnh `kubectl` tùy ý — hãy truy cập trực tiếp vào bộ điều hợp:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.isPodReady('api-pod', 'production');
const pod = await k8s.getPodFromSelector('app=web', 'production');
const { stdout } = await k8s.executeKubectl(['get', 'pods', '-o', 'name'], {
  context: 'production-cluster', throwOnNonZeroExit: true,
  timeout: 10_000, maxBuffer: 1024 * 1024,
});
```

`new KubernetesAdapter(config)` tạo một thể hiện độc lập bên ngoài engine, nhận cùng cấu trúc cấu hình như `configure()` ở trên. Nó không được quản lý bởi `$`, vì vậy hãy tự gọi `.dispose()` của nó khi bạn dùng xong.

## Xử lý lỗi {#error-handling}

`executeKubectl` trả về `{ stdout, stderr, exitCode }` cho một lần thoát khác 0 thông thường theo mặc định. Truyền `throwOnNonZeroExit: true` để reject nó. Lỗi khởi tạo tiến trình (spawn failure), giới hạn đầu ra, quá hạn hoặc hủy bỏ vẫn luôn reject; chúng không bao giờ bị chuyển đổi thành một kết quả rỗng thành công. Các trường hợp quá hạn và hủy bỏ sẽ đợi quá trình dọn dẹp tiến trình thuộc quyền sở hữu hoàn tất.

Một lần thoát kubectl bị reject sử dụng `ExecutionError` với `code: 'KUBERNETES_ERROR'` — stdout/stderr nằm trong `.details`, không nằm trực tiếp trên đối tượng lỗi:

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s('worker-pod')`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    console.error(error.code, error.details?.stderr);
  }
}

// Or without throwing
const result = await $.k8s('worker-pod')`risky-operation`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## Liên quan {#related}

- [Thực thi trên Pod](./pod-execution.md)
- [Pod đa container](./multi-container.md)
- [Chuyển tiếp cổng](./port-forwarding.md)
- [Truyền phát nhật ký](./log-streaming.md)
- [Thao tác tệp](./file-operations.md)
- [Mục tiêu Kubernetes trong `.xec/config.yaml`](../../configuration/targets/kubernetes-targets.md)
- [`xec in` — Thực thi trong pod qua CLI](../../commands/built-in/in.md)
