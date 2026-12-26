---
title: "Giả lập API"
description: "Máy chủ và dịch vụ API giả lập cho phát triển và kiểm thử"
slug: "/vi/docs/recipes/development/api-mocking"
locale: "vi"
canonicalId: "recipes/development/api-mocking"
canonicalSha256: "1ca0dd694e66cdac"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Công thức giả lập API {#api-mocking-recipe}

## Tham chiếu triển khai {#implementation-reference}

Công thức này sử dụng API thực thi công khai của Xec và các API chuẩn của Node. Các điểm đầu vào Xec của nó là:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Tổng quan {#overview}

Khai báo công cụ giả lập đã chọn trong lockfile của ứng dụng và các lệnh khởi chạy của nó trong package.json. Các ví dụ dưới đây sử dụng các script thuộc sở hữu của dự án là mock:json, mock:wiremock, mock:express và mock:graphql. Chúng minh họa khả năng điều phối của Xec; phần triển khai mock cũng như các bài kiểm thử route/schema thuộc về ứng dụng. Không có phần phụ thuộc nào được cài đặt ngầm lúc chạy.

## Giả lập JSON Server {#json-server-mock}

### Thiết lập JSON Server nhanh chóng {#quick-json-server-setup}

```typescript
import { mkdir, writeFile } from 'node:fs/promises';

await mkdir('.fixtures', { recursive: true });
await writeFile('.fixtures/api.json', JSON.stringify({
  users: [
    { id: '1', name: 'Alice', email: 'alice@example.invalid' },
    { id: '2', name: 'Bob', email: 'bob@example.invalid' }
  ]
}, null, 2));
// The project's mock:json script starts its pinned JSON Server on loopback.
// Keep it in the foreground so failure and cancellation propagate through Xec.
await $`npm run mock:json`;
```

### JSON Server với Docker {#json-server-with-docker}

```typescript
// docker-compose.mock.yml belongs to the project: pin its image, publish only
// a loopback test port, and mount .fixtures/api.json read-only.
await $`docker compose -f docker-compose.mock.yml up -d --wait`;
await $`docker compose -f docker-compose.mock.yml ps`;
```

## Thiết lập WireMock {#wiremock-setup}

### WireMock cho giả lập phức tạp {#wiremock-for-complex-mocking}

```typescript
import { mkdir, writeFile } from 'node:fs/promises';

await mkdir('.fixtures/wiremock/mappings', { recursive: true });
const login = {
  request: {
    method: 'POST',
    url: '/api/auth/login',
    bodyPatterns: [
      { matchesJsonPath: '$.email' },
      { matchesJsonPath: '$.password' }
    ]
  },
  response: {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    jsonBody: { token: 'synthetic-test-token' }
  }
};
await writeFile('.fixtures/wiremock/mappings/login.json', JSON.stringify(login, null, 2));
// The application owns the pinned WireMock dependency/container and its mount.
await $`npm run mock:wiremock`;
```

## Máy chủ giả lập Express tùy chỉnh {#custom-express-mock-server}

### Máy chủ Express với TypeScript {#express-server-with-typescript}

```typescript
// Keep the mock server as an ordinary application module, with declared
// Express dependencies and its own route tests. Xec orchestrates that module.
await $`npm run typecheck:mock`;
await $`npm run mock:express`;
```

### Chạy máy chủ tùy chỉnh {#running-the-custom-server}

```typescript
// mock:express must bind 127.0.0.1 and honor PORT; do not expose test fixtures publicly.
await $`npm run mock:express`.env({ HOST: '127.0.0.1', PORT: '3001' });
```

## Máy chủ giả lập GraphQL {#graphql-mock-server}

### Giả lập Apollo Server {#apollo-server-mock}

```typescript
// The project's GraphQL schema/resolvers remain in a tested module. Do not
// generate source strings or install dependencies at runtime in the orchestrator.
await $`npm run test:mock-schema`;
await $`npm run mock:graphql`;
```

## Kiểm thử với API giả lập {#testing-with-mock-apis}

### Ví dụ kiểm thử tích hợp {#integration-test-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
import { getExecutionSignal } from '@xec-sh/core';

const stop = new AbortController();
const inherited = getExecutionSignal();
const signal = inherited ? AbortSignal.any([stop.signal, inherited]) : stop.signal;
const server = $`npm run mock:json`.env({ HOST: '127.0.0.1', PORT: '3001' })
  .signal(signal).nothrow().start();
try {
  await HealthChecker.create().http('http://127.0.0.1:3001/users', { timeout: 1000 })
    .waitUntilHealthy({ timeout: 10_000, interval: 100, signal });
  const response = await fetch('http://127.0.0.1:3001/users', { signal: AbortSignal.any([signal, AbortSignal.timeout(2000)]) });
  if (!response.ok) throw new Error(`Mock returned HTTP ${response.status}`);
  const users: unknown = await response.json();
  if (!Array.isArray(users) || users.length !== 2) throw new Error('Expected both configured fixture users');
  await $`npm run test:api`.env({ API_URL: 'http://127.0.0.1:3001' }).signal(signal);
} finally {
  stop.abort();
  await server; // Terminate only the process owned here; never pkill by command name.
}
```

## Cấu hình dịch vụ giả lập {#mock-service-configuration}

### Cấu hình Xec {#xec-configuration}

Lưu ví dụ tích hợp thành `scripts/test-api.ts`. Mỗi lệnh máy chủ chạy ở tiền cảnh (foreground); chủ sở hữu tiến trình đó cũng sở hữu việc tắt nó. Không cần tìm kiếm theo tên tiến trình hay dùng `pkill` toàn cục.

```yaml
version: '1.0'
tasks:
  mock:json:
    command: npm run mock:json
  mock:wiremock:
    command: npm run mock:wiremock
  mock:graphql:
    command: npm run mock:graphql
  test:api:
    description: Start one owned mock, await health, test and clean up
    command: xec run scripts/test-api.ts
```

## Đặc tính hiệu năng {#performance-characteristics}

### Hiệu năng máy chủ giả lập {#mock-server-performance}

Đo lường phần triển khai giả lập đã chọn với hình dạng fixture thực tế và mức độ đồng thời yêu cầu của ứng dụng.

### Thời gian phản hồi {#response-times}

Sử dụng hạn chót sẵn sàng và hạn chót yêu cầu tường minh. Độ trễ nhân tạo nên là một kịch bản giả lập được khai báo, không phải một lệnh sleep cố định thay thế cho việc xác nhận máy chủ đã sẵn sàng tiếp nhận.

### Mức sử dụng tài nguyên {#resource-usage}

Gắn các máy chủ giả lập vào địa chỉ loopback và chỉ dọn dẹp các tiến trình và container thuộc quyền sở hữu. Xec không cung cấp bộ định tuyến HTTP ứng dụng hay đóng gói sẵn Express, Apollo, JSON Server hoặc WireMock.

## Thực hành tốt nhất {#best-practices}

1. **Quản lý phiên bản dữ liệu giả lập**
   - Giữ `db.json` trong git
   - Dùng `.gitignore` cho dữ liệu được sinh ra
   - Duy trì các script tạo dữ liệu hạt giống (seed)

2. **Phản hồi giả lập nhất quán**
   - Sử dụng các ID tất định
   - Dấu thời gian nhất quán
   - Các kịch bản lỗi dự đoán được

3. **Tách biệt môi trường**
   - Các cổng khác nhau cho các bản giả lập khác nhau
   - Cấu hình riêng theo từng môi trường
   - Quy ước đặt tên rõ ràng

4. **Quản lý trạng thái giả lập**
   - Đặt lại giữa các lần chạy kiểm thử
   - Khả năng chụp snapshot và khôi phục
   - Các endpoint xóa trạng thái rõ ràng

## Xử lý sự cố {#troubleshooting}

### Các vấn đề thường gặp {#common-issues}

1. **Xung đột cổng**
   ```bash
   # Find process using port
   lsof -i :3000
   # Kill process
   kill -9 <PID>
   ```

2. **Hỏng dữ liệu giả lập**
   ```bash
   # Restore from backup
   cp db.backup.json db.json
   # Restart server
   ```

3. **Sự cố mạng Docker**
   ```bash
   # Use host network
   docker run --network host ...
   ```

## Công thức liên quan {#related-recipes}

- [Thiết lập cơ sở dữ liệu](./database-setup.md) - Cấu hình cơ sở dữ liệu
- [Dữ liệu kiểm thử](./test-data.md) - Sinh dữ liệu kiểm thử
- [Tải lại nóng (Hot Reload)](./hot-reload.md) - Quy trình làm việc phát triển
- [GitHub Actions](../integration/github-actions.md) - CI/CD với các bản giả lập

## Xem thêm {#see-also}

- [Thao tác HTTP](../../scripting/basics/command-execution.md)
- [Target Docker](../../targets/docker/overview.md)
- [Hướng dẫn kiểm thử](../../guides/automation/testing.md)
