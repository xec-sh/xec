---
sidebar_position: 2
title: "Thực thi trong Pod"
description: "Thực thi lệnh bên trong các pod Kubernetes với Xec"
slug: "/vi/docs/targets/kubernetes/pod-execution"
locale: "vi"
canonicalId: "targets/kubernetes/pod-execution"
canonicalSha256: "7fe9f32da19637d7"
---

# Thực thi trong Pod {#pod-execution}

Việc thực thi lệnh trong pod đi qua `kubectl exec`. Trang này trình bày các tùy chọn định hình lời gọi đó: chọn pod, TTY/stdin, shell so với raw, biến môi trường và thư mục làm việc, thời gian chờ và xử lý lỗi. Xem [Tổng quan đích Kubernetes](./overview.md) để nắm các kiến thức cơ bản về `$.k8s(...)` và [Pod nhiều container](./multi-container.md) để nhắm tới một container cụ thể.

## Thực thi trực tiếp trong Pod {#direct-pod-execution}

```typescript
import { $ } from '@xec-sh/core';

const processes = await $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production',
})`ps aux`.text();

console.log(processes);
```

## Sử dụng một thực thể Pod {#using-a-pod-instance}

Để chạy nhiều lệnh trên cùng một pod, hãy lấy một handle một lần:

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('my-app-pod');

const hostname = await pod.exec`hostname`.text();
const processes = await pod.exec`ps aux | grep node`;

console.log(`Pod: ${hostname}`);
```

## Chọn Pod theo nhãn (Label) {#pod-selection-by-label}

Một giá trị `pod` bắt đầu bằng `-l` sẽ được phân giải thành tên pod khớp trước khi lệnh exec chạy — adapter sẽ tra cứu pod đầu tiên khớp với bộ chọn (selector) và exec vào pod đó, chứ không truyền thẳng selector vào lệnh exec:

```typescript
await $.k8s({
  pod: '-l app=web,env=production',
  namespace: 'production',
})`systemctl status nginx`;
```

Không hỗ trợ khớp glob hay regex trên tên pod — một giá trị `pod` không có tiền tố `-l` được dùng làm tên pod nguyên văn.

## TTY và Stdin {#tty-and-stdin}

```typescript
// Full interactive TTY (implies stdin)
await $.k8s({ pod: 'debug-pod', tty: true })`top -b -n 1`;

// Explicitly disable stdin (no -i passed to kubectl)
await $.k8s({ pod: 'worker-pod', stdin: false })`batch-process --config /app/config.json`;
```

`kubectl exec` mặc định nhận `-i` bất cứ khi nào `stdin` không được đặt tường minh là `false` — các lệnh thông thường vốn đã chạy với stdin được gắn sẵn. `tty: true` bổ sung thêm `-t` và luôn ngầm định bật `-i`, bất kể tùy chọn `stdin`.

## Cờ kubectl tùy chỉnh {#custom-kubectl-flags}

`execFlags` nối thêm các tham số thô vào lời gọi `kubectl exec`:

```typescript
await $.k8s({
  pod: 'my-pod',
  execFlags: ['--request-timeout=30s'],
})`long-running-command`;
```

## Thực thi qua Shell so với Raw {#shell-vs-raw-execution}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
// Through a shell — interpolated values are quoted for it
await pod.exec`ps aux | grep node | wc -l`;
await pod.exec`echo $HOME`;                 // shell expands this

const userInput = 'x; rm -rf /tmp/*';
await pod.exec`echo ${userInput}`;          // safe: shell-escaped, printed literally
await pod.raw`echo ${userInput}`;           // unsafe: spliced into the command as-is
```

Cả hai vẫn chạy thông qua một shell bên trong pod (pipe, `&&`, chuyển hướng luồng đều hoạt động ở cả hai) — điểm khác biệt duy nhất là các giá trị nội suy `${}` có được thoát ký tự (escape) trước hay không. `exec` là mặc định và an toàn cho các giá trị không tin cậy; chỉ dùng `raw` cho những giá trị bạn đã tin cậy hoặc cố tình mang cú pháp shell.

## Biến môi trường và thư mục làm việc {#environment-and-working-directory}

`namespace` và `container` được thiết lập một lần, tại thời điểm gọi `$.k8s(...)` hoặc dạng viết tắt — chúng không thể thay đổi bằng cách nối chuỗi (chaining). `env` và `cwd` thì có thể:

```typescript
const configured = $.k8s({ pod: 'my-pod' })
  .env({ DATABASE_URL: 'postgres://localhost:5432/mydb' })
  .cd('/app');

await configured`echo "DB: $DATABASE_URL" && pwd`;
```

Cả hai được truyền tới pod dưới dạng phần mở đầu shell (`cd ... && export ... && <command>`) — chúng chạy bên trong pod, chứ không phải trên máy đang chạy Xec.

## Thời gian chờ và thử lại {#timeouts-and-retries}

```typescript
const longRunning = $.k8s({ pod: 'batch-processor' }).timeout(300_000); // ms
await longRunning`large-batch-job --input /data/large-file.csv`;

const resilient = $.k8s({ pod: 'api-pod' }).retry({
  maxRetries: 3,
  initialDelay: 1000,
});
await resilient`curl -f http://external-api/data`;
```

## Phát luồng đầu ra (Streaming) {#streaming-output}

`ProcessPromise` hỗ trợ lặp bất đồng bộ theo từng dòng cho mọi lệnh chạy dài, bao gồm cả Kubernetes:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const tail = pod.exec`tail -f /var/log/app.log`;

for await (const line of tail) {
  if (line.includes('ERROR')) console.error(line);
}
```

Thoát khỏi vòng lặp và gọi `tail.kill()` để dừng lệnh. Riêng với log của pod (thay vì một lệnh streaming tùy ý), hãy ưu tiên `pod.streamLogs()` / `pod.follow()` — xem [Phát luồng Log](./log-streaming.md).

## Xử lý lỗi {#error-handling}

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s({ pod: 'worker-pod' })`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError && error.code === 'KUBERNETES_ERROR') {
    console.log('kubectl failed:', error.message);
    console.log('stderr:', error.details?.stderr);
  }
}
```

Sử dụng `.nothrow()` để nhận về đối tượng kết quả thay vì ném ra ngoại lệ:

```typescript
const result = await $.k8s({ pod: 'test-pod' })`risky-operation`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed with code:', result.exitCode);
  console.log('Error:', result.stderr);
}
```

## Kiểm tra trạng thái sẵn sàng của Pod {#checking-pod-readiness}

`isPodReady` và `getPodFromSelector` nằm trên adapter, không nằm trên ngữ cảnh pod — hãy truy cập chúng thông qua `$.getAdapter('kubernetes')`:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

if (await k8s.isPodReady('my-pod', 'default')) {
  await $.k8s({ pod: 'my-pod' })`echo ready`;
}
```
