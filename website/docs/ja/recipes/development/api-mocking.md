---
title: "API モッキング"
description: "開発およびテスト用のモック API サーバーとサービス"
slug: "/ja/docs/recipes/development/api-mocking"
locale: "ja"
canonicalId: "recipes/development/api-mocking"
canonicalSha256: "1ca0dd694e66cdac"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# API モッキングレシピ {#api-mocking-recipe}

## 実装リファレンス {#implementation-reference}

このレシピでは Xec の公開実行 API と標準の Node API を使用します。使用される Xec のエントリーポイントは以下の通りです。

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## 概要 {#overview}

選択したモックツールをアプリケーションのロックファイルに宣言し、その起動コマンドを package.json に記述します。以下の例では、プロジェクトが所有する `mock:json`、`mock:wiremock`、`mock:express`、`mock:graphql` スクリプトを使用しています。これらは Xec によるオーケストレーションを示しており、モックの実装やルート/スキーマのテスト自体はアプリケーションに属します。実行時に依存関係が暗黙的にインストールされることはありません。

## JSON Server モック {#json-server-mock}

### クイック JSON Server セットアップ {#quick-json-server-setup}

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

### Docker を使用した JSON Server {#json-server-with-docker}

```typescript
// docker-compose.mock.yml belongs to the project: pin its image, publish only
// a loopback test port, and mount .fixtures/api.json read-only.
await $`docker compose -f docker-compose.mock.yml up -d --wait`;
await $`docker compose -f docker-compose.mock.yml ps`;
```

## WireMock セットアップ {#wiremock-setup}

### 複雑なモッキングのための WireMock {#wiremock-for-complex-mocking}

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

## カスタム Express モックサーバー {#custom-express-mock-server}

### TypeScript による Express サーバー {#express-server-with-typescript}

```typescript
// Keep the mock server as an ordinary application module, with declared
// Express dependencies and its own route tests. Xec orchestrates that module.
await $`npm run typecheck:mock`;
await $`npm run mock:express`;
```

### カスタムサーバーの実行 {#running-the-custom-server}

```typescript
// mock:express must bind 127.0.0.1 and honor PORT; do not expose test fixtures publicly.
await $`npm run mock:express`.env({ HOST: '127.0.0.1', PORT: '3001' });
```

## GraphQL モックサーバー {#graphql-mock-server}

### Apollo Server モック {#apollo-server-mock}

```typescript
// The project's GraphQL schema/resolvers remain in a tested module. Do not
// generate source strings or install dependencies at runtime in the orchestrator.
await $`npm run test:mock-schema`;
await $`npm run mock:graphql`;
```

## モック API を使用したテスト {#testing-with-mock-apis}

### 統合テストの例 {#integration-test-example}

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

## モックサービスの設定 {#mock-service-configuration}

### Xec 設定 {#xec-configuration}

統合テストの例を `scripts/test-api.ts` として保存します。各サーバーコマンドはフォアグラウンドで実行されるため、そのプロセスの所有者がシャットダウンも所有します。プロセス名による検索やグローバルな `pkill` は不要です。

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

## パフォーマンス特性 {#performance-characteristics}

### モックサーバーのパフォーマンス {#mock-server-performance}

選択したモック実装を、アプリケーションの実際のフィクスチャ形状とリクエスト同時実行数で計測してください。

### 応答時間 {#response-times}

明示的な準備完了待機（readiness）とリクエスト期限を使用します。人工的なレイテンシは、サーバーの受け入れを待つための固定スリープではなく、宣言されたモックシナリオとして設定する必要があります。

### リソース使用量 {#resource-usage}

モックをループバックアドレスにバインドし、自身が所有するプロセスとコンテナのみをクリーンアップしてください。Xec はアプリケーションの HTTP ルーターを提供したり、Express、Apollo、JSON Server、WireMock をバンドルしたりすることはありません。

## ベストプラクティス {#best-practices}

1. **モックデータのバージョン管理**
   - `db.json` を Git で管理する
   - 生成されたデータには `.gitignore` を使用する
   - シードスクリプトをメンテナンスする

2. **一貫したモックレスポンス**
   - 決定論的な ID を使用する
   - 一貫したタイムスタンプを使用する
   - 予測可能なエラーシナリオを用意する

3. **環境の分離**
   - モックごとに異なるポートを使用する
   - 環境固有の設定を用意する
   - 明確な命名規則を設ける

4. **モック状態の管理**
   - テスト実行間で状態をリセットする
   - スナップショットと復元の機能を備える
   - 状態をクリアするエンドポイントを用意する

## トラブルシューティング {#troubleshooting}

### 一般的な問題 {#common-issues}

1. **ポートの競合**
   ```bash
   # Find process using port
   lsof -i :3000
   # Kill process
   kill -9 <PID>
   ```

2. **モックデータの破損**
   ```bash
   # Restore from backup
   cp db.backup.json db.json
   # Restart server
   ```

3. **Docker ネットワークの問題**
   ```bash
   # Use host network
   docker run --network host ...
   ```

## 関連レシピ {#related-recipes}

- [データベースのセットアップ](./database-setup.md) - データベース設定
- [テストデータ](./test-data.md) - テストデータの生成
- [ホットリロード](./hot-reload.md) - 開発ワークフロー
- [GitHub Actions](../integration/github-actions.md) - モックを使った CI/CD

## 関連項目 {#see-also}

- [HTTP 操作](../../scripting/basics/command-execution.md)
- [Docker ターゲット](../../targets/docker/overview.md)
- [テストガイド](../../guides/automation/testing.md)
