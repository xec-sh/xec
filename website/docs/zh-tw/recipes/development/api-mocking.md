---
title: "API 模擬"
description: "用於開發與測試的模擬 API 伺服器與服務"
slug: "/zh-tw/docs/recipes/development/api-mocking"
locale: "zh-tw"
canonicalId: "recipes/development/api-mocking"
canonicalSha256: "1ca0dd694e66cdac"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# API 模擬食譜 {#api-mocking-recipe}

## 實作參考 {#implementation-reference}

本食譜使用 Xec 的公開執行 API 與標準 Node API。其 Xec 進入點為：

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## 概觀 {#overview}

請在應用程式的鎖定檔案中宣告所選的模擬工具，並在 package.json 中宣告其啟動指令。下方範例使用專案自有的 mock:json、mock:wiremock、mock:express 與 mock:graphql 腳本。它們示範了 Xec 的編排方式；模擬實作及其路由／結構描述測試則屬於應用程式的職責。執行時期不會隱含安裝任何相依套件。

## JSON Server 模擬 {#json-server-mock}

### 快速設定 JSON Server {#quick-json-server-setup}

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

### 搭配 Docker 使用 JSON Server {#json-server-with-docker}

```typescript
// docker-compose.mock.yml belongs to the project: pin its image, publish only
// a loopback test port, and mount .fixtures/api.json read-only.
await $`docker compose -f docker-compose.mock.yml up -d --wait`;
await $`docker compose -f docker-compose.mock.yml ps`;
```

## WireMock 設定 {#wiremock-setup}

### 用於複雜模擬的 WireMock {#wiremock-for-complex-mocking}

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

## 自訂 Express 模擬伺服器 {#custom-express-mock-server}

### 使用 TypeScript 的 Express 伺服器 {#express-server-with-typescript}

```typescript
// Keep the mock server as an ordinary application module, with declared
// Express dependencies and its own route tests. Xec orchestrates that module.
await $`npm run typecheck:mock`;
await $`npm run mock:express`;
```

### 執行自訂伺服器 {#running-the-custom-server}

```typescript
// mock:express must bind 127.0.0.1 and honor PORT; do not expose test fixtures publicly.
await $`npm run mock:express`.env({ HOST: '127.0.0.1', PORT: '3001' });
```

## GraphQL 模擬伺服器 {#graphql-mock-server}

### Apollo Server 模擬 {#apollo-server-mock}

```typescript
// The project's GraphQL schema/resolvers remain in a tested module. Do not
// generate source strings or install dependencies at runtime in the orchestrator.
await $`npm run test:mock-schema`;
await $`npm run mock:graphql`;
```

## 使用模擬 API 進行測試 {#testing-with-mock-apis}

### 整合測試範例 {#integration-test-example}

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

## 模擬服務組態 {#mock-service-configuration}

### Xec 組態 {#xec-configuration}

將整合範例儲存為 `scripts/test-api.ts`。每個伺服器指令都在前景執行；該處理程序的擁有者同時也負責其關機作業。不需要進行處理程序名稱搜尋或全域 `pkill`。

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

## 效能特性 {#performance-characteristics}

### 模擬伺服器效能 {#mock-server-performance}

請使用應用程式真實的測試設備資料形狀與請求平行度來測量所選的模擬實作。

### 回應時間 {#response-times}

請使用明確的就緒檢查與請求期限。人為延遲應作為明確宣告的模擬情境，而不是用固定休眠時間來充當伺服器驗收。

### 資源使用 {#resource-usage}

將模擬伺服器繫結至回環（loopback）位址，並僅清理自己擁有的處理程序與容器。Xec 不提供應用程式 HTTP 路由器，也不會內建打包 Express、Apollo、JSON Server 或 WireMock。

## 最佳實務 {#best-practices}

1. **對模擬資料進行版本控制**
   - 將 `db.json` 保留在 git 中
   - 使用 `.gitignore` 忽略產生的資料
   - 維護種子資料（seed）腳本

2. **一致的模擬回應**
   - 使用具決定性的 ID
   - 維持一致的時間戳記
   - 提供可預期的錯誤情境

3. **環境分離**
   - 為不同的模擬服務使用不同的連接埠
   - 採用特定環境的組態
   - 建立清楚的命名慣例

4. **模擬狀態管理**
   - 在測試執行之間重設狀態
   - 提供快照與還原能力
   - 提供清除狀態的端點

## 疑難排解 {#troubleshooting}

### 常見問題 {#common-issues}

1. **連接埠衝突**
   ```bash
   # Find process using port
   lsof -i :3000
   # Kill process
   kill -9 <PID>
   ```

2. **模擬資料損毀**
   ```bash
   # Restore from backup
   cp db.backup.json db.json
   # Restart server
   ```

3. **Docker 網路問題**
   ```bash
   # Use host network
   docker run --network host ...
   ```

## 相關食譜 {#related-recipes}

- [資料庫設定](./database-setup.md) - 資料庫組態
- [測試資料](./test-data.md) - 產生測試資料
- [熱重載](./hot-reload.md) - 開發工作流程
- [GitHub Actions](../integration/github-actions.md) - 搭配模擬服務的 CI/CD

## 另請參閱 {#see-also}

- [HTTP 操作](../../scripting/basics/command-execution.md)
- [Docker 目標](../../targets/docker/overview.md)
- [測試指南](../../guides/automation/testing.md)
