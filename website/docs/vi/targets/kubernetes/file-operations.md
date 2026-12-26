---
sidebar_position: 6
title: "Thao tác với tệp"
description: "Truyền tệp giữa hệ thống tệp cục bộ và các pod Kubernetes bằng kubectl cp"
slug: "/vi/docs/targets/kubernetes/file-operations"
locale: "vi"
canonicalId: "targets/kubernetes/file-operations"
canonicalSha256: "f3f29551bc5b9802"
---

# Thao tác với tệp {#file-operations}

Việc truyền tệp chạy thông qua `kubectl cp`, theo cả hai chiều, qua một handle của pod.

## Sao chép tới / từ một Pod {#copy-to--from-a-pod}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-server');

await pod.copyTo('./config.json', '/app/config.json');
await pod.copyFrom('/app/logs/application.log', './app-logs.log');
```

Cả hai đều chấp nhận đường dẫn thư mục — `kubectl cp` sao chép đệ quy, miễn là trong container mục tiêu có sẵn `tar` (nó sao chép bằng cách truyền luồng lưu trữ tar qua `kubectl exec`):

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo('./assets/', '/app/assets/');
await pod.copyFrom('/app/generated-reports/', './reports/');
```

Bề mặt đồng nhất xuyên suốt các loại mục tiêu cũng tiếp cận cùng `kubectl cp` đó mà không cần pod handle: `$.k8s(pod).transfer.upload(local, remote)` và `.download(remote, local)` mang theo namespace, container và cluster context của mục tiêu — các lệnh gọi giống hệt nhau này hoạt động cả với engine `$.ssh(...)` và `$.docker(...)`. Xem trang [K8s adapter](../../core/execution-engine/adapters/k8s-adapter.md).

## Sao chép tới một Container cụ thể {#copying-to-a-specific-container}

`copyTo`/`copyFrom` chấp nhận đối số thứ ba là `container`. Xec truyền nó dưới dạng tùy chọn `kubectl cp -c` riêng biệt; nó không bao giờ trở thành một phần của tên tệp. Pod handle bảo toàn namespace, context và kubeconfig đã cấu hình cho cả hai chiều.

```typescript
const pod = $.k8s({
  namespace: 'production', context: 'production-cluster',
  kubeconfig: '/etc/kubernetes/production.yaml',
}).pod('multi-container-pod');
await pod.copyTo('./nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
await pod.copyFrom('/var/log/nginx/access.log', './access.log', 'nginx');
```

Adapter cấp thấp hơn cung cấp thao tác tương tự khi không cần pod handle:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.copyFiles('./nginx.conf', 'multi-container-pod:/etc/nginx/nginx.conf', {
  namespace: 'production',
  container: 'nginx',
  direction: 'to',
});
```

## Triển khai cấu hình {#configuration-deployment}

Một chuỗi sao lưu rồi triển khai rồi xác thực điển hình, chỉ sử dụng `copyTo`/`copyFrom`/`exec`/`nothrow`:

```typescript
async function deployConfig(podName: string, configDir: string) {
  const pod = $.k8s({ namespace: 'production' }).pod(podName);
  const backupDir = `./backup/${Date.now()}`;

  await pod.copyFrom('/app/config/', `${backupDir}/`);
  await pod.copyTo(`${configDir}/`, '/app/config/');

  const validation = await pod.exec`/app/bin/validate-config`.nothrow();
  if (!validation.ok) {
    await pod.copyTo(`${backupDir}/`, '/app/config/'); // roll back
    throw new Error(`Configuration validation failed: ${validation.stderr}`);
  }
}
```

## Thu thập nhật ký và bản sao lưu {#log-and-backup-collection}

```typescript
async function collectLogs(podName: string, remoteFiles: string[], localDir: string) {
  const pod = $.k8s({ namespace: 'production' }).pod(podName);

  for (const remote of remoteFiles) {
    await pod.copyFrom(remote, `${localDir}/${remote.split('/').pop()}`);
  }
}

async function backupDatabase(dbPod: string) {
  const pod = $.k8s({ namespace: 'production' }).pod(dbPod);
  const remoteFile = `/tmp/backup-${Date.now()}.sql`;

  await pod.exec`pg_dump myapp > ${remoteFile}`;
  await pod.copyFrom(remoteFile, `./backups/${remoteFile.split('/').pop()}`);
  await pod.exec`rm ${remoteFile}`;
}
```

## Xử lý lỗi và thử lại {#error-handling-and-retries}

```typescript
import type { K8sPod } from '@xec-sh/core';

async function robustCopy(
  pod: K8sPod,
  localPath: string,
  remotePath: string,
  direction: 'to' | 'from',
  retries = 3
) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      if (direction === 'to') await pod.copyTo(localPath, remotePath);
      else await pod.copyFrom(remotePath, localPath);
      return;
    } catch (error) {
      if (attempt === retries) throw error;
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
}
```

## Xác minh tính toàn vẹn {#integrity-verification}

```typescript
import type { K8sPod } from '@xec-sh/core';

async function verifiedCopyTo(pod: K8sPod, localPath: string, remotePath: string) {
  const localHash = (await $`md5sum ${localPath}`.text()).split(' ')[0];

  await pod.copyTo(localPath, remotePath);

  const remoteHash = (await pod.exec`md5sum ${remotePath}`.text()).split(' ')[0];

  if (localHash !== remoteHash) {
    throw new Error(`Integrity check failed: ${localHash} != ${remoteHash}`);
  }
}
```

## Phân quyền {#permissions}

`copyTo`/`copyFrom` không bảo toàn siêu dữ liệu phân quyền nào ngoài những gì bản thân `kubectl cp` thực hiện — hãy thiết lập quyền một cách tường minh sau đó nếu chúng quan trọng:

```typescript
const configFile = './config.json';
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
await pod.copyTo(configFile, '/tmp/new-config.json');
await pod.exec`chown app:app /tmp/new-config.json && chmod 600 /tmp/new-config.json`;
await pod.exec`mv /tmp/new-config.json /app/config/secure-config.json`;
```

## Lưu ý về hiệu năng {#performance-notes}

- Nhiều tệp nhỏ sẽ chạy chậm qua `kubectl cp` (mỗi lệnh gọi tạo một luồng tar). Thay vào đó, hãy nén lưu trữ cục bộ, sao chép tệp lưu trữ duy nhất đó và giải nén bên trong pod:

  ```typescript
  const localDir = './assets';
  const remoteDir = '/app/assets';
  const pod = $.k8s({ namespace: 'production' }).pod('web-server');
  await $`tar -czf /tmp/transfer.tar.gz -C ${localDir} .`;
  await pod.copyTo('/tmp/transfer.tar.gz', '/tmp/transfer.tar.gz');
  await pod.exec`mkdir -p ${remoteDir} && tar -xzf /tmp/transfer.tar.gz -C ${remoteDir}`;
  ```

- Bỏ qua các lượt sao chép không cần thiết bằng cách so sánh mã kiểm tra (checksum) trước (như trong phần Xác minh tính toàn vẹn ở trên) thay vì ghi đè vô điều kiện.
- Đối với các tệp rất lớn, hãy ưu tiên volume mount hoặc lưu trữ đối tượng (object storage) thay cho `kubectl cp`.
