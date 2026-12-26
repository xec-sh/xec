---
sidebar_position: 4
title: "Quản lý Volume Docker"
description: "Quản lý các volume Docker và thao tác tệp với Xec"
slug: "/vi/docs/targets/docker/volume-management"
locale: "vi"
canonicalId: "targets/docker/volume-management"
canonicalSha256: "39d1fcc508e4057d"
---

# Quản lý Volume Docker {#docker-volume-management}

Việc quản trị volume có tên (`create`/`remove`/`inspect`) là một handle đi từ `$.docker()`. Gắn kết (bind-mount) một volume vào container là quyết định tại thời điểm `docker run` — nó thuộc về trình dựng container tạm thời (ephemeral builder) hoặc cấu hình của một đích, chứ không phải thứ bạn có thể gắn thêm vào một container đang chạy sẵn. Việc truyền tệp vào và ra khỏi một container đang chạy là `docker cp`, không liên quan đến volume.

```typescript
import { $ } from '@xec-sh/core';

await $.docker().volume('app-data').create({ driver: 'local' });

await $.docker()
  .ephemeral('postgres:16-alpine')
  .name('db')
  .volume('app-data', '/var/lib/postgresql/data')
  .start();
```

## Volume có tên {#named-volumes}

```typescript
const vol = $.docker().volume('app-data');

await vol.create({
  driver: 'local',
  labels: { app: 'myapp', env: 'production' },
  driverOpts: { type: 'nfs', o: 'addr=10.0.0.1,rw', device: ':/data' },
});

console.log(await vol.exists());
console.log(await vol.inspect());   // raw `docker volume inspect` JSON
await vol.remove();                 // add `true` to force-remove even if in use
```

Bộ điều hợp ở tầng thấp hơn có các thao tác tương tự, cộng thêm tính năng liệt kê:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createVolume('db-data', { driver: 'local' });
const names = await docker.listVolumes();       // string[]
await docker.removeVolume('db-data', true);      // true = force
```

## Gắn kết Bind Mount {#bind-mounts}

Các điểm gắn kết được thiết lập khi tạo container, không phải sau đó — bản thân Docker không có thao tác "gắn mount vào một container đang chạy", nên xec cũng vậy. Đối với container tạm thời:

```typescript
await $.docker()
  .ephemeral('node:22-alpine')
  .volume('./src', '/app/src', 'ro')     // host, container, mode?
  .volumes(['npm-cache:/root/.npm'])     // more mounts, appended; named volume or bind path
  .workdir('/app')
  .start();
```

Hoặc thông qua dạng viết tắt đối tượng thuần túy (chỉ `volumes`/`workdir`/`user` mới đi tới `docker run` thông qua dạng này — xem [Tổng quan](./overview.md#container-execution)):

```typescript
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./src:/app/src:ro', 'npm-cache:/root/.npm'],
  workdir: '/app',
})`npm run build`;
```

Hoặc trong cấu hình đích:

```yaml
targets:
  containers:
    app:
      container: my-app
      image: node:22-alpine
      runMode: run
      volumes:
        - app-data:/data
        - ./config:/app/config:ro
```

`volumes` không có tác dụng đối với `runMode: 'exec'` (mặc định khi chỉ thiết lập `container` mà không có `image`) — không có container mới nào để gắn thêm mount tại thời điểm exec.

## Sao chép tệp {#copying-files}

Không có API tệp dựa trên volume; việc sao chép đi qua `docker cp`:

```typescript
await $`docker cp ./config.json my-app:/app/config.json`;
await $`docker cp my-app:/app/logs ./logs`;
```

hoặc các phương thức bộ điều hợp tương đương, nhận cùng ba đối số theo đúng thứ tự đó:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./config.json', 'my-app', '/app/config.json');
await docker.copyFromContainer('my-app', '/app/logs', './logs');
```

Cả hai dạng đều không nhận tùy chọn quyền sở hữu, chế độ quyền hay nén — `docker cp` cũng không có các tùy chọn đó. Hãy nối tiếp một lệnh exec theo sau nếu bạn cần đổi quyền sở hữu sau khi sao chép:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./app.jar', 'java-app', '/app/app.jar');
await $.docker({ container: 'java-app', user: 'root' })`chown appuser:appuser /app/app.jar`;
```

## Truyền luồng vào Container {#streaming-into-a-container}

Đối với dữ liệu chưa phải là một tệp nằm sẵn trên đĩa, hãy truyền một luồng vào `stdin` thông qua `.with()` (không có phương thức nối chuỗi `.stdin()` riêng, nên nó đi qua phần ghi đè tùy chọn lệnh tổng quát):

```typescript
import { createReadStream } from 'node:fs';

const stream = createReadStream('./large-file.dat');
await $.docker('processor').with({ stdin: stream })`cat > /tmp/input.dat`;
```

## Dọn dẹp tài nguyên thừa {#pruning}

```typescript
// docker system prune --force --volumes (stopped containers, unused networks,
// dangling images, and now unused volumes too)
await $.docker().prune(false, true);

// also remove all unused images, not just dangling ones
await $.docker().prune(true, true);
```

## Chủ đề liên quan {#related-topics}

- [Tổng quan về Docker](./overview.md) - Kiến thức cơ bản về Docker
- [Vòng đời Container](./container-lifecycle.md) - Quản lý container
- [Tích hợp Compose](./compose-integration.md) - Ứng dụng đa container
- [Mạng](./networking.md) - Cấu hình mạng
