---
sidebar_position: 4
title: "Chuyển tiếp cổng"
description: "Chuyển tiếp cổng Kubernetes để truy cập cục bộ vào các dịch vụ của pod"
slug: "/vi/docs/targets/kubernetes/port-forwarding"
locale: "vi"
canonicalId: "targets/kubernetes/port-forwarding"
canonicalSha256: "b3c91ebf4007569c"
---

# Chuyển tiếp cổng {#port-forwarding}

Chuyển tiếp cổng chạy `kubectl port-forward` như một tiến trình con và gắn một cổng cục bộ tới một cổng của pod. Thao tác này nhắm vào namespace mạng dùng chung của pod, chứ không nhắm vào từng container riêng lẻ — xem [Pod đa container](./multi-container.md).

## Cổng cục bộ cố định {#fixed-local-port}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-app');

const forward = await pod.portForward(8080, 80); // already open when this resolves
console.log(`Access app at: http://localhost:${forward.localPort}`);

await $`curl http://localhost:8080/health`;

await forward.close();
```

## Cổng cục bộ động {#dynamic-local-port}

Để `kubectl` tự yêu cầu hệ điều hành cấp một cổng cục bộ. Giá trị `localPort` trả về là
cổng lắng nghe thực tế do `kubectl` báo cáo, chứ không phải một cổng ngẫu nhiên đoán trước:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForwardDynamic(3000); // remote port 3000, local port assigned
console.log(`API available at: http://localhost:${forward.localPort}`);

await forward.close();
```

## Trạng thái chuyển tiếp {#forward-state}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForward(5432, 5432);

console.log(forward.localPort, forward.remotePort, forward.isOpen); // true

await forward.close();
console.log(forward.isOpen); // false
```

Luôn đóng các kết nối chuyển tiếp bạn đã mở — mỗi kết nối là một tiến trình con `kubectl` đang chạy:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const dbForward = await pod.portForward(5432, 5432);
try {
  await $`pg_dump -h localhost -p ${dbForward.localPort} mydb > backup.sql`;
} finally {
  await dbForward.close();
}
```

## Thời hạn, hủy bỏ và quyền sở hữu {#deadlines-cancellation-and-ownership}

Cả hai phương thức trên pod đều nhận `{ timeout, signal, maxBuffer }` làm đối số cuối cùng.
`timeout` giới hạn thời gian sẵn sàng theo mili-giây (`0` tắt thời hạn này). Tín hiệu
`signal` vẫn được gắn sau khi đã sẵn sàng, nên việc hủy bỏ cũng sẽ đóng một chuyển tiếp
đang mở. Context và kubeconfig từ đích của pod được áp dụng cho thao tác này.

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
import { getExecutionSignal } from '@xec-sh/core';

const forward = await pod.portForwardDynamic(3000, {
  timeout: 10_000,
  signal: getExecutionSignal(),
  maxBuffer: 1024 * 1024,
});
try {
  await $`curl http://localhost:${forward.localPort}/health`;
} finally {
  await forward.close();
}
```

Promise sẽ bị từ chối (reject) nếu `kubectl` thoát trước khi báo trạng thái sẵn sàng,
ngay cả khi mã thoát bằng không. `close()` chờ tiến trình kết thúc ở mức gốc; việc hủy
adapter cũng chờ các chuyển tiếp đang mở hoặc đang khởi động của nó. Một chuyển tiếp
đã sẵn sàng về sau vẫn có thể dừng: `isOpen` phản ánh trạng thái đó, và khả năng kết nối
ở tầng ứng dụng vẫn cần được kiểm tra.

## Nhiều chuyển tiếp đồng thời {#multiple-forwards}

```typescript
const k8s = $.k8s({ namespace: 'production' });

const webForward = await k8s.pod('web-server').portForward(8080, 80);
const dbForward = await k8s.pod('database').portForward(5432, 5432);

await $`curl http://localhost:${webForward.localPort}/health`;
await $`pg_isready -h localhost -p ${dbForward.localPort}`;

await Promise.all([webForward.close(), dbForward.close()]);
```

## Dạng adapter cấp thấp {#low-level-adapter-form}

Khi không có handle của pod, `portForward` của chính adapter yêu cầu gọi `.open()` một cách tường minh — khác với API của pod, nó không tự động mở:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

const forward = await k8s.portForward('nginx-pod', 0, 80, {
  namespace: 'production',
  dynamicLocalPort: true,
});
await forward.open();

await forward.close();
```

## Xử lý lỗi {#error-handling}

```typescript
async function robustPortForward(podName: string, localPort: number, remotePort: number) {
  const pod = $.k8s({ namespace: 'default' }).pod(podName);

  try {
    return await pod.portForward(localPort, remotePort);
  } catch (error) {
    if (error instanceof Error && error.message.includes('address already in use')) {
      return await pod.portForwardDynamic(remotePort);
    }
    throw error;
  }
}
```

## Thực hành tốt nhất {#best-practices}

- Ưu tiên cổng động (`portForwardDynamic`) để tránh xung đột cổng cục bộ.
- `await close()` trong khối `finally` và truyền vào `signal` của thao tác sở hữu. Các script CLI của Xec dùng phạm vi hủy của nó thay vì các trình xử lý tín hiệu tiến trình cạnh tranh lẫn nhau.
- `kubectl port-forward` mặc định chỉ lắng nghe trên `localhost`; các chuyển tiếp không thể truy cập từ máy khác nếu không có thiết lập bổ sung.
- Kiểm tra kết nối trước khi dựa vào một chuyển tiếp: `` await $`nc -z localhost ${forward.localPort}`.nothrow() ``.
