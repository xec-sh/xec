---
title: "API Mock"
description: "用于开发与测试的 Mock API 服务器及服务"
slug: "/zh/docs/recipes/development/api-mocking"
locale: "zh"
canonicalId: "recipes/development/api-mocking"
canonicalSha256: "1ca0dd694e66cdac"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# API Mock 实践指南 {#api-mocking-recipe}

## 实现参考 {#implementation-reference}

本指南使用 Xec 的公共执行 API 与标准 Node API。其对应的 Xec 入口点为：

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## 概述 {#overview}

请在应用的锁文件（lockfile）中声明所选用的 mock 工具，并在 `package.json` 中声明其启动命令。下文示例使用项目自有的 `mock:json`、`mock:wiremock`、`mock:express` 和 `mock:graphql` 脚本。它们演示了 Xec 的编排方式；mock 的具体实现及其路由/schema 测试归属于应用本身。运行时不会隐式安装任何依赖。

## JSON Server Mock {#json-server-mock}

### 快速配置 JSON Server {#quick-json-server-setup}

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

### 使用 Docker 运行 JSON Server {#json-server-with-docker}

```typescript
// docker-compose.mock.yml belongs to the project: pin its image, publish only
// a loopback test port, and mount .fixtures/api.json read-only.
await $`docker compose -f docker-compose.mock.yml up -d --wait`;
await $`docker compose -f docker-compose.mock.yml ps`;
```

## WireMock 配置 {#wiremock-setup}

### 使用 WireMock 进行复杂 Mock {#wiremock-for-complex-mocking}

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

## 自定义 Express Mock 服务器 {#custom-express-mock-server}

### 使用 TypeScript 编写 Express 服务器 {#express-server-with-typescript}

```typescript
// Keep the mock server as an ordinary application module, with declared
// Express dependencies and its own route tests. Xec orchestrates that module.
await $`npm run typecheck:mock`;
await $`npm run mock:express`;
```

### 运行自定义服务器 {#running-the-custom-server}

```typescript
// mock:express must bind 127.0.0.1 and honor PORT; do not expose test fixtures publicly.
await $`npm run mock:express`.env({ HOST: '127.0.0.1', PORT: '3001' });
```

## GraphQL Mock 服务器 {#graphql-mock-server}

### Apollo Server Mock {#apollo-server-mock}

```typescript
// The project's GraphQL schema/resolvers remain in a tested module. Do not
// generate source strings or install dependencies at runtime in the orchestrator.
await $`npm run test:mock-schema`;
await $`npm run mock:graphql`;
```

## 使用 Mock API 进行测试 {#testing-with-mock-apis}

### 集成测试示例 {#integration-test-example}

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

## Mock 服务配置 {#mock-service-configuration}

### Xec 配置 {#xec-configuration}

将上述集成示例保存为 `scripts/test-api.ts`。每个服务器命令都在前台运行；该进程的所有者同时负责其关闭。无需按进程名搜索，也无需全局执行 `pkill`。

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

## 性能特征 {#performance-characteristics}

### Mock 服务器性能 {#mock-server-performance}

使用应用真实的夹具数据形状与请求并发度来测量所选 mock 实现的性能。

### 响应时间 {#response-times}

使用显式的就绪状态检查与请求期限。人工延迟应当是明确声明的 mock 场景，而不能用固定的 sleep 来替代服务器就绪验收。

### 资源使用 {#resource-usage}

将 mock 绑定到回环地址（loopback），并仅清理自有进程与容器。Xec 不提供应用级 HTTP 路由器，也不内置捆绑 Express、Apollo、JSON Server 或 WireMock。

## 最佳实践 {#best-practices}

1. **对 Mock 数据进行版本控制**
   - 将 `db.json` 保留在 Git 中
   - 使用 `.gitignore` 忽略生成的数据
   - 维护初始化填充（seed）脚本

2. **保持一致的 Mock 响应**
   - 使用确定性的 ID
   - 使用一致的时间戳
   - 提供可预测的错误场景

3. **环境隔离**
   - 为不同的 mock 分配不同的端口
   - 使用特定于环境的配置
   - 采用清晰的命名约定

4. **Mock 状态管理**
   - 在测试运行之间重置状态
   - 提供快照与恢复能力
   - 提供清理状态的端点

## 故障排查 {#troubleshooting}

### 常见问题 {#common-issues}

1. **端口冲突**
   ```bash
   # Find process using port
   lsof -i :3000
   # Kill process
   kill -9 <PID>
   ```

2. **Mock 数据损坏**
   ```bash
   # Restore from backup
   cp db.backup.json db.json
   # Restart server
   ```

3. **Docker 网络问题**
   ```bash
   # Use host network
   docker run --network host ...
   ```

## 相关指南 {#related-recipes}

- [数据库配置](./database-setup.md) - 数据库配置
- [测试数据](./test-data.md) - 生成测试数据
- [热重载](./hot-reload.md) - 开发工作流
- [GitHub Actions](../integration/github-actions.md) - 结合 mock 的 CI/CD

## 另请参阅 {#see-also}

- [HTTP 操作](../../scripting/basics/command-execution.md)
- [Docker 目标](../../targets/docker/overview.md)
- [测试指南](../../guides/automation/testing.md)
