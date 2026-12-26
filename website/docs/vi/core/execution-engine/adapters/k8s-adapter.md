---
title: "Bộ điều hợp Kubernetes"
description: "Thực thi lệnh trong các pod Kubernetes thông qua kubectl"
slug: "/vi/docs/core/execution-engine/adapters/k8s-adapter"
locale: "vi"
canonicalId: "core/execution-engine/adapters/k8s-adapter"
canonicalSha256: "e2e97aeb60183e1a"
---

# Bộ điều hợp Kubernetes {#kubernetes-adapter}

Bộ điều hợp Kubernetes cho phép thực thi lệnh bên trong các pod Kubernetes hiện có, với tính năng chuyển tiếp cổng, truy cập nhật ký và sao chép tệp được xây dựng trên nền `kubectl`.

## Tổng quan {#overview}

Bộ điều hợp Kubernetes (`packages/core/src/adapters/kubernetes/index.ts`) gọi ra `kubectl` và cung cấp:

- **Thực thi lệnh trong pod**, bao gồm một container cụ thể trong pod đa container
- **Chuyển tiếp cổng** (port forwarding) đến một pod
- **Truy xuất và truyền phát nhật ký**
- **Sao chép tệp** đến/từ một pod (thông qua `kubectl cp`)
- **Chỉ định namespace và context**

Bộ điều hợp này không tạo, vá hoặc xóa tài nguyên cụm — không tạo pod, Job, ConfigMap, Secret hay Namespace. Mọi thao tác ở đây đều nhắm vào một pod đã tồn tại; việc tạo pod nằm ngoài phạm vi, tương tự như cách bộ điều hợp SSH không cấp phát máy chủ mà nó kết nối tới.

## Sử dụng cơ bản {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing pod — string shorthand or options object
const pod = $.k8s('production/my-app-7d9f8c6b5-x2vjm');
// same as: $.k8s({ pod: 'my-app-7d9f8c6b5-x2vjm', namespace: 'production' })

const files = await pod`ls -la /app`.text();
console.log(files);

// Execute in a specific container of a multi-container pod
const container = $.k8s({
  pod: 'multi-container-pod',
  container: 'app',
  namespace: 'default'
});

await container`cat /etc/config/app.yaml`;
```

`$.k8s(target)` trả về một `K8sExecutionContext` với cùng API dạng chuỗi như mọi mục tiêu khác (`.env()`, `.cd()`, `.timeout()`, `.shell()`, `.retry()`, `.with()`, `.pwd()`, `.which()`, `.transfer`, v.v.) — một bước được viết cho mục tiêu K8s chạy giống hệt như khi chạy trên SSH, Docker hoặc cục bộ.

## Cấu hình Pod {#pod-configuration}

### Làm việc với các Pod hiện có {#working-with-existing-pods}

```typescript
// Connect to a running pod
const existing = $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production'
});

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/app.log`) {
  console.log(line);
}

// A specific container
const sidecar = $.k8s({
  pod: 'app-pod',
  container: 'logging-agent',
  namespace: 'monitoring'
});
```

`KubernetesAdapterOptions` cũng chấp nhận `context` (ngữ cảnh cụm sẽ sử dụng — nếu không có, sẽ dùng bất kỳ ngữ cảnh nào đang được đặt bởi `kubectl config current-context`) và `kubeconfig` (đường dẫn đến một tệp kubeconfig cụ thể):

```typescript
const staging = $.k8s({
  pod: 'app-pod',
  namespace: 'staging',
  context: 'staging-cluster'
});
```

## Namespace và Context {#namespace-and-context}

Không có API quản lý namespace (`createNamespace`, `deleteNamespace` và tương tự không tồn tại) — `namespace` trên một mục tiêu chỉ chọn namespace mà `kubectl` tìm kiếm pod bạn chỉ định:

```typescript
// Default namespace
const defaultNs = $.k8s({ pod: 'my-pod' });

// A specific one
const prodNs = $.k8s({ pod: 'app-pod', namespace: 'production' });
```

### Di chuyển dữ liệu giữa các Pod {#moving-data-between-pods}

Không có phương thức sao chép liên namespace chuyên dụng; hãy thu thập đầu ra và nội suy nó vào lệnh tiếp theo, giống như bạn làm ở cục bộ:

```typescript
const source = $.k8s({ pod: 'source-pod', namespace: 'dev' });
const dest = $.k8s({ pod: 'dest-pod', namespace: 'staging' });

const data = (await source`cat /data/export.json`).stdout;
await dest`cat > /data/import.json <<'XEC_EOF'
${data}
XEC_EOF`;
```

## Chuyển tiếp cổng {#port-forwarding}

Chuyển tiếp cổng là một phương thức trên **pod**, được truy cập qua `.pod(name)` — không có `$.k8s.portForward(...)`; `k8s` là một phương thức, không phải một namespace, và tính năng chuyển tiếp không được cung cấp trực tiếp trên ngữ cảnh:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-service-7d9f8c6b5-x2vjm');

// Forward a fixed local port to a pod port
const forward = await pod.portForward(8080, 80);

// Access the pod locally
const response = await fetch('http://localhost:8080');

// Close forwarding
await forward.close();
```

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'data', context: 'development' }).pod('database-pod');
const forward = await pod.portForwardDynamic(5432);
try {
  await $`psql -h 127.0.0.1 -p ${forward.localPort} -U app -d app -c 'SELECT 1'`;
} finally {
  await forward.close();
}
```

`K8sPortForward` có `.localPort`, `.remotePort`, `.isOpen` và `.close()`. Để chuyển tiếp nhiều cổng trên cùng một pod, hãy mở nhiều kết nối chuyển tiếp — không có dạng gộp/đa cổng.

## Nhật ký {#logs}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// One-shot retrieval
const logs = await pod.logs({ tail: 100, timestamps: true });

// A specific container's logs
const nginxLogs = await pod.logs({ container: 'nginx' });

// The previous instance of a crashed/restarted container
const crashLogs = await pod.logs({ previous: true, container: 'app' });
```

### Truyền phát nhật ký {#streaming-logs}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production', context: 'production' }).pod('worker-0');
const stream = await pod.follow(line => { process.stdout.write(line); }, {
  container: 'app', tail: 100, timeout: 60_000,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

### Nhật ký trên nhiều Pod {#logs-across-several-pods}

Không có lệnh tổng hợp nhật ký theo nhãn (label). Hãy liệt kê các pod khớp trực tiếp bằng `kubectl`, sau đó đọc từng pod:

```typescript
const names = (await $`kubectl get pods -n production -l app=web-server -o jsonpath='{.items[*].metadata.name}'`.text())
  .split(/\s+/);

for (const name of names) {
  const logs = await $.k8s({ namespace: 'production' }).pod(name).logs({ tail: 50 });
  console.log(`${name}:\n${logs}`);
}
```

`KubernetesAdapter.getPodFromSelector(selector, namespace?)` và `.isPodReady(pod, namespace?)` cũng tồn tại và thực hiện phiên bản cho một pod duy nhất của thao tác này (khớp đầu tiên cho bộ chọn nhãn và kiểm tra trạng thái sẵn sàng), có thể truy cập qua `($.getAdapter('kubernetes'))` với ép kiểu sang `KubernetesAdapter`, nhưng đối với bất kỳ thứ gì nhiều hơn một pod, `kubectl get pods` đơn giản hơn.

## Thao tác tệp {#file-operations}

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('app-pod');

// Copy a file (or a directory — kubectl cp handles both) to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs/error.log', '/local/logs/error.log');

// With a specific container
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Không có tùy chọn nén — `copyTo`/`copyFrom` chạy `kubectl cp` đúng như cách nó hoạt động trên dòng lệnh. Đây là các lệnh gốc của pod; giao diện đồng nhất xuyên suốt các mục tiêu đạt tới chính `kubectl cp` thông qua `$.k8s(pod).transfer.upload(local, remote)` và `.download(remote, local)`, vốn mang theo namespace, container và ngữ cảnh cụm của mục tiêu. Chỉ có cú pháp URL của `$.transfer.copy()` là không có nhánh Kubernetes — nó xử lý các đường dẫn cục bộ/SSH/Docker.

## Pod đa container {#multi-container-pods}

Một container phụ (sidecar container) — như proxy lưới dịch vụ kiểu Istio, tác nhân ghi nhật ký hoặc bất kỳ thứ gì chạy cùng container chính trong cùng một pod — được truy cập giống như bất kỳ container nào khác: hãy chỉ định rõ tên của nó.

```typescript
// The main container
const app = $.k8s({ pod: 'app-pod', container: 'app', namespace: 'default' });
await app`npm run migrate`;

// A sidecar
const proxy = $.k8s({ pod: 'app-pod', container: 'istio-proxy', namespace: 'default' });
await proxy`curl -s localhost:15000/clusters`;
```

Không có lệnh chuyên dụng để "liệt kê các container trong pod này" — hãy đọc trực tiếp từ `kubectl get pod`: `` await $`kubectl get pod app-pod -n default -o jsonpath='{.spec.containers[*].name}'` ``.

## Xử lý lỗi {#error-handling}

Các lỗi sẽ ném ra `KubernetesError` hoặc `CommandError`, cả hai đều kế thừa `ExecutionError` với một `kind` để phân nhánh thay vì một mã lỗi cụ thể:

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const pod = $.k8s({ pod: 'app-pod', namespace: 'default' });

try {
  await pod`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Pod or container does not exist');
    } else if (error.kind === 'connection-refused' || error.kind === 'connection-lost') {
      console.error('Cluster unreachable — check kubeconfig and context');
    }
  }
}
```

## Chi tiết triển khai {#implementation-details}

Bộ điều hợp Kubernetes được triển khai trong:
- `packages/core/src/adapters/kubernetes/index.ts` — bộ điều hợp chính, gọi `kubectl`, chuyển tiếp cổng, truyền phát nhật ký, sao chép tệp
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` — `K8sExecutionContext`/`K8sPod`, giao diện chuỗi lệnh được trình bày xuyên suốt trang này
- `packages/core/src/adapters/kubernetes/kubernetes-utils.ts` — phân tích cú pháp mục tiêu và các hàm trợ giúp

## Xem thêm {#see-also}

- [Bộ điều hợp SSH](/vi/docs/core/execution-engine/adapters/ssh-adapter)
- [Bộ điều hợp Docker](/vi/docs/core/execution-engine/adapters/docker-adapter)
- [Truyền phát (Streaming)](/vi/docs/core/execution-engine/features/streaming)
