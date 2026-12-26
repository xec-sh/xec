---
sidebar_position: 5
title: "Tích hợp Docker Compose"
description: "Làm việc với Docker Compose trong Xec"
slug: "/vi/docs/targets/docker/compose-integration"
locale: "vi"
canonicalId: "targets/docker/compose-integration"
canonicalSha256: "0057409f76ec7dc7"
---

# Tích hợp Docker Compose {#docker-compose-integration}

## Tổng quan {#overview}

Xec tích hợp với Docker Compose thông qua Docker API linh hoạt: `$.docker().compose(file?)` trả về một compose handle gắn với một tệp compose tùy chọn (cơ chế tự tìm kiếm của CLI `docker compose` được áp dụng khi không truyền tệp). Mọi thao tác đều gọi ra `docker compose`, vì vậy bất cứ tính năng nào CLI hỗ trợ đều khả dụng.

## Lấy một Compose Handle {#getting-a-compose-handle}

```typescript
import { $ } from '@xec-sh/core';

// Default compose file discovery (docker-compose.yml, compose.yaml, ...)
const compose = $.docker().compose();

// Explicit file
const prod = $.docker().compose('docker-compose.prod.yml');

// Builder options
const staged = $.docker()
  .compose('docker-compose.yml')
  .withProject('myapp-staging')       // -p project name
  .withProfiles('frontend', 'debug')  // --profile ...
  .withEnv({ TAG: 'v1.2.3' });        // environment for the compose process
```

`withEnv` áp dụng các biến môi trường cho từng lệnh Compose. Các handle có giá trị khác nhau có thể chạy đồng thời, và môi trường của tiến trình gọi được bảo toàn.

Builder chỉ nhận một tệp compose đơn lẻ. Đối với các lớp phủ `-f file1 -f file2`, hãy dùng trực tiếp bộ điều hợp, vốn chấp nhận một mảng:

```typescript
const compose = $.docker().compose();

const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.composeUp({ file: ['docker-compose.yml', 'docker-compose.override.yml'] });
```

## Khởi động và dừng dịch vụ {#starting-and-stopping-services}

```typescript
const compose = $.docker().compose();

// Start all services, detached (default). Second argument builds first.
await compose.up();            // docker compose up -d
await compose.up(true, true);  // docker compose up -d --build

// Start / stop / restart specific services
await compose.start('web', 'api');
await compose.stop('web');
await compose.restart('web', 'worker');

// Build services
await compose.build();          // all
await compose.build('web');     // specific

// Tear down. First argument removes volumes, second removes images.
await compose.down();           // docker compose down
await compose.down(true);       // docker compose down -v
```

## Thực thi lệnh trong dịch vụ {#executing-commands-in-services}

```typescript
const compose = $.docker().compose();

// Execute in a running service container
const result = await compose.exec('web', 'npm test');
console.log(result.stdout);

await compose.exec('api', 'python manage.py migrate');
```

Đối với phiên tương tác hoặc kiểm soát chi tiết hơn (người dùng, thư mục làm việc, streaming), hãy nhắm trực tiếp vào container bên dưới bằng bộ điều hợp Docker:

```typescript
// Compose containers are named <project>-<service>-<index>
await $.docker({ container: 'myapp-web-1', user: 'node' })`npm run repl`.interactive();
```

## Nhật ký và trạng thái {#logs-and-status}

```typescript
const compose = $.docker().compose();

// All service logs
const logs = await compose.logs();

// One service, last 100 lines
const webLogs = await compose.logs('web', false, 100);

// List service containers
const status = await compose.ps();   // docker compose ps output
console.log(status);
```

Để theo dõi nhật ký trực tiếp, hãy lặp qua đầu ra của lệnh:

```typescript
for await (const line of $`docker compose logs -f --tail 100 web`) {
  console.log(`[web] ${line}`);
}
```

## Mở rộng quy mô (Scaling) {#scaling}

Không có phương thức mở rộng quy mô chuyên biệt — hãy dùng dạng CLI:

```typescript
await $`docker compose up -d --scale worker=5 --no-recreate`;
```

## Cấu hình qua Xec Targets {#configuration-via-xec-targets}

Các container do Compose quản lý là các container Docker thông thường, vì vậy chúng có thể được gọi như các target Xec sau khi đã chạy:

```yaml
# .xec/config.yaml
targets:
  containers:
    web:
      container: myapp-web-1
    db:
      container: myapp-db-1
```

```bash
xec in containers.web "npm test"
xec logs containers.web --follow
```

## Ví dụ CI/CD {#cicd-example}

```typescript
import { $ } from '@xec-sh/core';

async function integrationTests() {
  const compose = $.docker().compose('docker-compose.test.yml');

  try {
    await compose.up(true, true);          // build and start
    await compose.exec('web', 'npm run wait-for-db');
    const tests = await compose.exec('web', 'npm test');
    console.log(tests.stdout);
  } finally {
    await compose.down(true);              // clean up incl. volumes
  }
}
```

## Tài liệu liên quan {#related-documentation}

- [Tổng quan về Docker Target](./overview.md) - Kiến thức cơ bản về thực thi Docker
- [Vòng đời container](./container-lifecycle.md) - Quản lý container
- [Quản lý volume](./volume-management.md) - Thao tác với volume
- [Mạng (Networking)](./networking.md) - Mạng Docker
