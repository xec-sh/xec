---
sidebar_position: 5
title: "Truyền phát nhật ký"
description: "Truy xuất hoặc theo dõi nhật ký Kubernetes với bộ đệm giới hạn và cơ chế hoàn tất rõ ràng"
slug: "/vi/docs/targets/kubernetes/log-streaming"
locale: "vi"
canonicalId: "targets/kubernetes/log-streaming"
canonicalSha256: "fea44fe0cdf39fbd"
---

# Truyền phát nhật ký {#log-streaming}

Các đối tượng điều khiển pod chạy `kubectl logs` với namespace, context và kubeconfig đã được chọn trên `$.k8s(...)`. Lệnh truy xuất một lần trả về văn bản; còn truyền phát cung cấp một handle có trạng thái hoàn tất có thể quan sát được và hỗ trợ đợi tắt tiến trình.

## Truy xuất tĩnh {#static-retrieval}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const logs = await pod.logs({ tail: 100, timestamps: true });
console.log(logs);

// Requires an actual previous container instance.
const previous = await pod.logs({ previous: true, tail: 200 });
```

`pod.logs()` không theo dõi liên tục. Nếu kubectl thoát với mã khác 0, hàm sẽ reject với `ExecutionError` và `code: 'KUBERNETES_ERROR'`.

## Truyền phát thời gian thực {#real-time-streaming}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.streamLogs(
  line => process.stdout.write(line),
  { follow: true, tail: 10, maxBuffer: 1024 * 1024 }
);

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

Hàm callback nhận được các dòng hoàn chỉnh, bao gồm ký tự xuống dòng gốc của chúng. Các dòng trống, khoảng trắng và ký tự UTF-8 bị chia cắt qua các khối (chunk) gốc đều được giữ nguyên. Một dòng cuối chưa kết thúc sẽ được gửi một lần mà không tự thêm ký tự xuống dòng. Việc cắt khoảng trắng hay định dạng là tùy ở bên gọi.

`stream.completion` kết thúc (settle) sau khi tiến trình con và đầu ra của nó đã xong. Nó sẽ reject khi tiến trình thoát lỗi, callback gặp lỗi, bị hủy, quá hạn hoặc chạm giới hạn bộ đệm. `await stream.stop()` yêu cầu kết thúc tiến trình và đợi chính promise hoàn tất đó; các lần gọi lặp lại sẽ dùng chung kết quả. Việc chủ động dừng sẽ không tạo ra lỗi kubectl giả, nhưng một lỗi đã quan sát được từ trước vẫn được giữ nguyên là lỗi.

`follow()` bật `follow: true`; các tùy chọn của nó loại bỏ `follow` và `previous`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.follow(line => process.stdout.write(line), {
  tail: 20, timestamps: true,
});

// When the owning operation is finished:
await stream.stop();
```

## Thời hạn và hủy bỏ {#deadlines-and-cancellation}

Các luồng theo dõi (follow stream) mặc định không có thời hạn. `timeout` được tính bằng mili giây; `0` sẽ tắt nó. Các luồng không theo dõi sử dụng thời hạn đã cấu hình của bộ điều hợp. `maxBuffer` giới hạn độ dài từng dòng nhật ký và phần stderr được thu thập thay vì giữ lại toàn bộ luồng. Nếu chạm giới hạn hoặc hết thời hạn, tiến trình kubectl thuộc quyền sở hữu sẽ bị dừng trước khi `completion` reject.

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const cancellation = new AbortController();
const stream = await pod.follow(line => process.stdout.write(line), {
  signal: cancellation.signal,
  timeout: 60_000,
  maxBuffer: 1024 * 1024,
});

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

Hãy truyền `AbortSignal` của thao tác sở hữu khi nhúng API này. Trong một kịch bản CLI của Xec, `getExecutionSignal()` cung cấp phạm vi hủy hợp tác của lệnh; không cài đặt các trình xử lý tín hiệu tiến trình cạnh tranh với nó.

## Truyền phát theo Container cụ thể {#container-specific-streaming}

```typescript
const multiPod = $.k8s({ namespace: 'production' }).pod('multi-container-pod');
const stream = await multiPod.follow(line => process.stdout.write(line), {
  container: 'nginx', tail: 50,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## Dạng bộ điều hợp cấp thấp {#low-level-adapter-form}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;
const stream = await k8s.streamLogs('web-server-pod', line => process.stdout.write(line), {
  namespace: 'production', context: 'production-cluster',
  follow: true, timestamps: true,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## Nhiều Pod {#multiple-pods}

Không có cơ chế tổng hợp tích hợp sẵn. Hãy tự quản lý từng luồng, gắn các trình xử lý `completion` và đợi tất cả tắt hoàn toàn. Khối `finally` cũng xử lý trường hợp một luồng sau khởi tạo thất bại sau khi một luồng trước đó đã được mở.

```typescript
import type { K8sLogStream } from '@xec-sh/core';

async function streamAll(pods: string[], namespace: string, signal: AbortSignal) {
  const streams: K8sLogStream[] = [];
  try {
    for (const name of pods) {
      streams.push(await $.k8s({ namespace }).pod(name).follow(
        line => process.stdout.write(`[${name}] ${line}`), { signal, tail: 50 },
      ));
    }
    await Promise.all(streams.map(stream => stream.completion));
  } finally {
    await Promise.allSettled(streams.map(stream => stream.stop()));
  }
}
```

## Các thực hành tốt nhất {#best-practices}

- Giới hạn `tail` để hạn chế lượng lịch sử ban đầu được gửi trước khi bắt đầu theo dõi.
- Quan sát `completion`; việc nhận được handle không phải bằng chứng cho thấy luồng luôn duy trì trạng thái khỏe mạnh.
- Gọi `await stream.stop()` trước khi giải phóng các tài nguyên thuộc quyền sở hữu của thao tác của bạn.
- `previous: true` đòi hỏi phải có một phiên bản container trước đó thực sự tồn tại; không có cơ chế dự phòng nếu không có.
