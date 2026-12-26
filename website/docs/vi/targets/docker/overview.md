---
sidebar_position: 1
title: "Tổng quan về target Docker"
description: "Thực thi lệnh trong container, quản lý vòng đời và các thao tác Docker"
slug: "/vi/docs/targets/docker/overview"
locale: "vi"
canonicalId: "targets/docker/overview"
canonicalSha256: "b63a03b9dc78fd2a"
---

# Tổng quan về target Docker {#docker-target-overview}

Các target Docker chạy lệnh bên trong container. Xec gọi trực tiếp ra `docker` CLI cục bộ của bạn (`packages/core/src/adapters/docker/`) — không có client Docker Engine API nào được đóng gói kèm theo — và xếp thêm một API dạng chuỗi (`$.docker()`) lên trên để quản lý vòng đời container, Compose, mạng, volume và image.

```typescript
import { $ } from '@xec-sh/core';

await $.docker('my-app')`ls -la`;
```

## Cấu hình target {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  containers:
    app:
      container: my-app  # Container name or ID

    database:
      container: postgres-db
      user: postgres      # Execute as specific user

    web-app:
      container: web-app
      user: www-data
      workdir: /app
      env:
        NODE_ENV: production
        PORT: "3000"
      tty: true

      # Ephemeral: run in a fresh container from an image instead of
      # execing into an existing one
      # image: node:22-alpine
      # runMode: run
      # volumes:
      #   - ./app:/app
      # autoRemove: true
```

## Thực thi trong container {#container-execution}

```typescript
// Execute in an existing container — string shorthand
await $.docker('my-app')`ls -la`;

// Same, with options
await $.docker({ container: 'my-app', user: 'node', workdir: '/app' })`npm install`;

// Ephemeral container from an image, removed automatically after the command
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./app:/app'],
  workdir: '/app'
})`npm test`;

// Per-command environment overrides values declared on the target.
await $.docker('my-app').env({ NODE_ENV: 'production', DEBUG: 'app:*' })`npm start`;

// Interactive execution (on the process, not the engine)
await $.docker('my-app')`/bin/bash`.interactive();

// Stream output line by line
for await (const line of $.docker('my-app')`cat /data/large-file.csv`) {
  console.log(line);
}

// Pipe between containers
await $.docker('source')`cat data.sql`
  .pipe($.docker('postgres')`psql -U postgres`);
```

Các target dạng đối tượng chuyển tiếp các tùy chọn khởi tạo đã khai báo sang `docker run`, bao gồm biến môi trường, cổng, mạng, nền tảng, kéo image, entrypoint và nhãn (labels). `workingDir` và `workdir` chọn thư mục bên trong container. Các tùy chọn chỉ dành cho lúc tạo nếu truyền vào một container đã tồn tại sẽ bị từ chối kèm giải thích.

## API dạng chuỗi (Fluent API) {#the-fluent-api}

Gọi `$.docker()` không kèm đối số trả về Docker API dạng chuỗi — đầy đủ bề mặt trình tạo (builder), không chỉ là các phím tắt exec:

```typescript
const docker = $.docker();

// Ephemeral container builder — every setter here actually reaches `docker run`
await docker
  .ephemeral('node:22-alpine')
  .env({ NODE_ENV: 'test' })
  .volume('./app', '/app')
  .workdir('/app')
  .autoRemove()
  .run`npm test`;

// Persistent container management
const app = docker.container('my-app');
await app.start();
await app.exec`npm run migrate`;
const logs = await app.logs({ tail: 100 });
await app.restart();
await app.stop();

if (await app.isRunning()) {
  console.log('Container state:', await app.info());
}
```

Xem [Vòng đời container](./container-lifecycle.md) để biết đầy đủ bề mặt trình tạo (`.ports()`, `.healthcheck()`, `.memory()`, các hook vòng đời, và những tùy chọn nào có hiệu lực trên container bền vững so với container tạm thời — chúng không chia sẻ cùng các tùy chọn hiệu lực).

## Docker Compose {#docker-compose}

```typescript
const compose = $.docker().compose('docker-compose.yml');
await compose.up(true, true);       // detached, build first
await compose.exec('web', 'npm test');
await compose.down(true);           // also remove volumes
```

Tài liệu tham chiếu đầy đủ: [Tích hợp Compose](./compose-integration.md).

## Volume và mạng {#volumes-and-networks}

```typescript
await $.docker().volume('app-data').create({ driver: 'local' });
await $.docker().network('app-network').create({ driver: 'bridge' });
await $.docker().network('app-network').connect('my-app', { alias: ['app', 'web'] });
```

Việc truyền tệp vào và ra khỏi container đi qua `docker cp`, không phải API volume:

```typescript
await $`docker cp ./data my-app:/app/data`;
await $`docker cp my-app:/app/logs ./logs`;
```

Chi tiết: [Quản lý Volume](./volume-management.md), [Kết nối mạng](./networking.md).

## Quản lý image {#image-management}

```typescript
const docker = $.docker();

await docker.pull('node:22-alpine');
await docker.build('.', 'my-app:latest').execute();
console.log(await docker.images());
console.log(await docker.ps(true));   // true = include stopped
await docker.rm('old-container', true);
await docker.rmi('my-app:old');
```

## Cấu hình bộ điều hợp {#adapter-configuration}

Các thiết lập mặc định của bộ điều hợp Docker được đặt một lần trên toàn cục thông qua `configure()` — không phải bằng cách tự khởi tạo `new DockerAdapter()` (instance đó sẽ không được nối vào `$`):

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    docker: {
      managementTimeout: 30_000,     // inspect/ps/start/stop/cp — default 60s
      transferTimeout: 20 * 60_000,  // pull/push/build/compose up — default 10min
      defaultExecOptions: {
        User: '1000:1000',
        WorkingDir: '/workspace',
        Env: ['NODE_ENV=production'],
      },
      autoCreate: {
        enabled: true,
        image: 'alpine:latest',
        autoRemove: true,
      },
    },
  },
});
```

`defaultExecOptions.Env` đóng vai trò giá trị dự phòng: một lệnh gọi nối chuỗi `.env(...)` (hoặc trường `env` thô trên lệnh) luôn ghi đè nó cho cùng một khóa. `autoCreate` tự động tạo và khởi chạy một container dùng một lần ngay lần đầu bạn nhắm tới một tên container chưa tồn tại, và xóa nó khi gọi `dispose()` nếu `autoRemove` được bật.

Bộ điều hợp luôn gọi ra tệp thực thi `docker` cục bộ — nó không đọc `socketPath`, `host`, `port` hay `version` từ cấu hình này, vì vậy các trường đó không có tác dụng. Để kết nối tới một daemon từ xa, hãy cấu hình theo đúng cách bạn làm với mọi lệnh `docker` khác (`DOCKER_HOST`, `docker context use`), không cấu hình qua xec.

### Sự kiện {#events}

```typescript
const adapter = $.getAdapter('docker');
adapter?.on('docker:run', (e) => console.log('run:', e.image, e.container));
adapter?.on('docker:exec', (e) => console.log('exec:', e.container, e.command));
adapter?.on('temp:cleanup', (e) => console.log('cleaned up:', e.path));
```

### Tính khả dụng {#availability}

```typescript
const available = await $.getAdapter('docker')?.isAvailable();
if (!available) {
  console.error('Docker is not available');
}
```

## Xử lý lỗi {#error-handling}

```typescript
import { DockerError } from '@xec-sh/core';

try {
  await $.docker('my-app')`command`;
} catch (error) {
  if (error instanceof DockerError) {
    console.error(error.container, error.operation, error.message);
  }
}

// Or without exceptions
const result = await $.docker('my-app')`command`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

## Thực hành tốt nhất {#best-practices}

1. **Dùng thẻ image cụ thể** thay vì `latest`
2. **Chạy container với người dùng không phải root**
3. **Đặt giới hạn tài nguyên** để tránh cạn kiệt tài nguyên (`memory()`/`cpus()` trên trình tạo tạm thời)
4. **Dùng kiểm tra tình trạng (health check)** cho các container môi trường production (`healthcheck()` trên trình tạo)
5. **Giữ container luôn chạy** và dùng exec cho các lệnh lặp lại — việc thực thi trong một container đang tồn tại bỏ qua hoàn toàn bước khởi động container, trong khi container tạm thời phải chịu chi phí đó ở mỗi lần gọi

## Tài liệu liên quan {#related-documentation}

- [Vòng đời container](./container-lifecycle.md) - Quản lý vòng đời chi tiết
- [Tích hợp Compose](./compose-integration.md) - Sử dụng Docker Compose
- [Quản lý Volume](./volume-management.md) - Các thao tác volume
- [Kết nối mạng](./networking.md) - Mạng trong Docker
- [API bộ điều hợp Docker](../../core/execution-engine/adapters/docker-adapter.md) - Tài liệu tham chiếu API
