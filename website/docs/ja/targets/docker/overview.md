---
sidebar_position: 1
title: "Docker ターゲットの概要"
description: "コンテナーでのコマンド実行、ライフサイクル管理、および Docker 操作"
slug: "/ja/docs/targets/docker/overview"
locale: "ja"
canonicalId: "targets/docker/overview"
canonicalSha256: "b63a03b9dc78fd2a"
---

# Docker ターゲットの概要 {#docker-target-overview}

Docker ターゲットはコンテナー内部でコマンドを実行します。Xec はローカルの `docker` CLI を直接呼び出しており（`packages/core/src/adapters/docker/` — Docker Engine API クライアントは同梱していません）、その上にコンテナーライフサイクル、Compose、ネットワーク、ボリューム、およびイメージ向けの流暢な API（`$.docker()`）を重ねて提供します。

```typescript
import { $ } from '@xec-sh/core';

await $.docker('my-app')`ls -la`;
```

## ターゲット設定 {#target-configuration}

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

## コンテナーでの実行 {#container-execution}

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

オブジェクト形式のターゲットは、環境変数、ポート、ネットワーク、プラットフォーム、イメージのプル、エントリーポイント、ラベルなど、宣言された作成オプションを `docker run` に転送します。`workingDir` および `workdir` はコンテナー内の作業ディレクトリを選択します。既存のコンテナーに対して作成時専用のオプションを渡した場合は、理由とともにエラーとして拒否されます。

## Fluent API {#the-fluent-api}

引数なしで `$.docker()` を呼び出すと、単なる exec のショートカットではなく、ビルダーサーフェス全体を提供する流暢な Docker API が返されます。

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

ビルダーサーフェスの全容（`.ports()`、`.healthcheck()`、`.memory()`、ライフサイクルフック、および永続コンテナーと一時コンテナーで有効になるオプションの違い — 両者で有効なオプションは同一ではありません）については、[コンテナーライフサイクル](./container-lifecycle.md)を参照してください。

## Docker Compose {#docker-compose}

```typescript
const compose = $.docker().compose('docker-compose.yml');
await compose.up(true, true);       // detached, build first
await compose.exec('web', 'npm test');
await compose.down(true);           // also remove volumes
```

完全なリファレンス: [Compose 連携](./compose-integration.md)。

## ボリュームとネットワーク {#volumes-and-networks}

```typescript
await $.docker().volume('app-data').create({ driver: 'local' });
await $.docker().network('app-network').create({ driver: 'bridge' });
await $.docker().network('app-network').connect('my-app', { alias: ['app', 'web'] });
```

コンテナーとのファイル出し入れはボリューム API ではなく `docker cp` を経由します。

```typescript
await $`docker cp ./data my-app:/app/data`;
await $`docker cp my-app:/app/logs ./logs`;
```

詳細: [ボリューム管理](./volume-management.md)、[ネットワーキング](./networking.md)。

## イメージ管理 {#image-management}

```typescript
const docker = $.docker();

await docker.pull('node:22-alpine');
await docker.build('.', 'my-app:latest').execute();
console.log(await docker.images());
console.log(await docker.ps(true));   // true = include stopped
await docker.rm('old-container', true);
await docker.rmi('my-app:old');
```

## アダプター設定 {#adapter-configuration}

Docker アダプターのデフォルト値は、`new DockerAdapter()` を自分で構築するのではなく（そのインスタンスは `$` に組み込まれません）、`configure()` を通じてグローバルに一度設定します。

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

`defaultExecOptions.Env` はフォールバックとして機能し、メソッドチェーンによる `.env(...)`（またはコマンド上の生 `env` フィールド）は同じキーに対して常に優先されます。`autoCreate` は、まだ存在しないコンテナー名を対象とした初回時に使い捨てコンテナーを透過的に作成・起動し、`autoRemove` が設定されていれば `dispose()` 時にそれを削除します。

アダプターは常にローカルの `docker` バイナリを呼び出します。この設定内の `socketPath`、`host`、`port`、または `version` は読み取らないため、これらのフィールドは効果を持ちません。リモートデーモンに接続する場合は、xec 経由ではなく、他のあらゆる `docker` 呼び出しと同じ方法（`DOCKER_HOST` や `docker context use`）で設定してください。

### イベント {#events}

```typescript
const adapter = $.getAdapter('docker');
adapter?.on('docker:run', (e) => console.log('run:', e.image, e.container));
adapter?.on('docker:exec', (e) => console.log('exec:', e.container, e.command));
adapter?.on('temp:cleanup', (e) => console.log('cleaned up:', e.path));
```

### 利用可能性の確認 {#availability}

```typescript
const available = await $.getAdapter('docker')?.isAvailable();
if (!available) {
  console.error('Docker is not available');
}
```

## エラーハンドリング {#error-handling}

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

## ベストプラクティス {#best-practices}

1. `latest` ではなく**特定のイメージタグを使用する**
2. **非 root ユーザーとしてコンテナーを実行する**
3. リソース枯渇を防ぐため**リソース制限を設定する**（一時ビルダーの `memory()` / `cpus()`）
4. 本番コンテナーでは**ヘルスチェックを使用する**（ビルダーの `healthcheck()`）
5. **コンテナーを起動したままにして**、繰り返しのコマンドには exec を使用する（既存コンテナーでの実行はコンテナー起動処理を完全にスキップしますが、一時コンテナーでは呼び出しごとに起動コストが発生します）

## 関連ドキュメント {#related-documentation}

- [コンテナーライフサイクル](./container-lifecycle.md) - 詳細なライフサイクル管理
- [Compose 連携](./compose-integration.md) - Docker Compose の使い方
- [ボリューム管理](./volume-management.md) - ボリューム操作
- [ネットワーキング](./networking.md) - Docker ネットワーキング
- [Docker アダプター API](../../core/execution-engine/adapters/docker-adapter.md) - API リファレンス
