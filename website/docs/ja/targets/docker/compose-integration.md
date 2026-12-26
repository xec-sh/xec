---
sidebar_position: 5
title: "Docker Compose 統合"
description: "Xec で Docker Compose を操作する"
slug: "/ja/docs/targets/docker/compose-integration"
locale: "ja"
canonicalId: "targets/docker/compose-integration"
canonicalSha256: "0057409f76ec7dc7"
---

# Docker Compose 統合 {#docker-compose-integration}

## 概要 {#overview}

Xec は流暢な（fluent）Docker API を通じて Docker Compose と統合します。`$.docker().compose(file?)` は任意の compose ファイルにバインドされた compose ハンドルを返します（ファイルが指定されていない場合は `docker compose` CLI 自身の検出ロジックが適用されます）。すべての操作は `docker compose` をシェル実行するため、CLI がサポートする機能はすべて利用可能です。

## Compose ハンドルの取得 {#getting-a-compose-handle}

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

`withEnv` は各 Compose コマンドに環境変数を適用します。異なる値を持つハンドルを同時に実行しても、呼び出し元プロセスの環境は保持されます。

ビルダーは単一の compose ファイルを受け付けます。`-f file1 -f file2` のようなオーバーレイを使用する場合は、配列を受け付けるアダプターを直接使用してください。

```typescript
const compose = $.docker().compose();

const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.composeUp({ file: ['docker-compose.yml', 'docker-compose.override.yml'] });
```

## サービスの開始と停止 {#starting-and-stopping-services}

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

## サービス内でのコマンド実行 {#executing-commands-in-services}

```typescript
const compose = $.docker().compose();

// Execute in a running service container
const result = await compose.exec('web', 'npm test');
console.log(result.stdout);

await compose.exec('api', 'python manage.py migrate');
```

対話型セッションやより詳細な制御（ユーザー、作業ディレクトリ、ストリーミング）を行うには、Docker アダプターを使用して基盤となるコンテナを直接ターゲットにしてください。

```typescript
// Compose containers are named <project>-<service>-<index>
await $.docker({ container: 'myapp-web-1', user: 'node' })`npm run repl`.interactive();
```

## ログとステータス {#logs-and-status}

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

ライブログを追尾するには、コマンドの出力を反復処理します。

```typescript
for await (const line of $`docker compose logs -f --tail 100 web`) {
  console.log(`[web] ${line}`);
}
```

## スケーリング {#scaling}

専用のスケーリングメソッドはないため、CLI 形式を使用してください。

```typescript
await $`docker compose up -d --scale worker=5 --no-recreate`;
```

## Xec ターゲット経由での設定 {#configuration-via-xec-targets}

Compose で管理されたコンテナは通常の Docker コンテナであるため、起動後は Xec ターゲットとして扱うことができます。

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

## CI/CD の例 {#cicd-example}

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

## 関連ドキュメント {#related-documentation}

- [Docker ターゲットの概要](./overview.md) - Docker 実行の基本
- [コンテナのライフサイクル](./container-lifecycle.md) - コンテナ管理
- [ボリューム管理](./volume-management.md) - ボリューム操作
- [ネットワーキング](./networking.md) - Docker ネットワーキング
