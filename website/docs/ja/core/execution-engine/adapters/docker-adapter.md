---
title: "Docker アダプター"
description: "Docker コンテナ内でのコマンド実行"
slug: "/ja/docs/core/execution-engine/adapters/docker-adapter"
locale: "ja"
canonicalId: "core/execution-engine/adapters/docker-adapter"
canonicalSha256: "401e33558fd97003"
---

# Docker アダプター {#docker-adapter}

Docker アダプターを使用すると、完全なライフサイクル管理と高度な機能を備えた Docker コンテナ内でのコマンド実行が可能になります。

## 概要 {#overview}

Docker アダプター（`packages/core/src/adapters/docker/index.ts`）は、以下の機能を備えたコンテナコマンド実行を提供します。

- **コンテナのライフサイクル管理**（作成、起動、停止、削除）
- **マルチコンテナアプリケーション向けの Docker Compose 統合**
- **ボリュームおよびネットワーク管理**
- **ログの取得**
- **イメージのビルドと管理**
- **ヘルスチェック**

## 基本的な使い方 {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing container — by name (shorthand) or options object
const container = $.docker('my-app');
// same as: $.docker({ container: 'my-app' })

const files = await container`ls -la /app`.text();
console.log(files);

// Execute in a new, one-off container from an image
const ephemeral = $.docker({
  image: 'node:18-alpine',
});

await ephemeral`npm --version`;
```

`$.docker(container)` / `$.docker(options)` はどちらも、そのコンテナをターゲットとし、他のあらゆるターゲットと同じチェーン API を備えたプレーンな `ExecutionEngine` を返します。単発（one-off）のコンテナはデフォルトでコマンド終了後に削除されます。`autoRemove: false` を指定すると、調査のために停止状態のまま保持されます。オプションオブジェクトでは、名前、ポート、ボリューム、ネットワーク、ラベル、エントリーポイントも受け付けます。長寿命サービスやリソース制限には、以下の流暢な（fluent）ビルダーを使用してください。

## コンテナ設定 {#container-configuration}

### 既存コンテナでの作業 {#working-with-existing-containers}

```typescript
// Connect to a running container
const existing = $.docker('web-server');

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/nginx/access.log`) {
  console.log(line);
}

// With a specific user
const asRoot = $.docker({
  container: 'database',
  user: 'root'
});
```

### すでに存在するコンテナでの実行 {#running-in-a-container-that-already-exists}

`$.docker({ container })` は `docker exec` を実行するため、コンテナのマウント、ネットワーク、ライフタイムは既存のコンテナの設定のままになります。ここで `volumes` を指定すると、無視されるのではなく拒否されます。マウントはコンテナ作成時に固定されるため、これを黙って受け入れてしまうと、呼び出し元が想定しているのとは別のファイルシステムに対してコマンドが実行されてしまうためです。これらのマウントを指定してコンテナを作成するには、`image`（または `runMode: 'run'`）を指定してください。

`Privileged` およびエンジンの `defaultEnv` は両方のモードに適用されます。以前は `exec` にのみ届き `run` には届かなかったため、明示的に選択していないモードによって 1 つのターゲット設定が 2 通りの意味を持ってしまっていました。

### 新しいコンテナの作成 {#creating-new-containers}

プレーンな `$.docker({ image, ... })` 形式は、アタッチされた 1 つのコマンドを実行します。これは `image`、`container`（名前）、`volumes`、`workdir`、`user`、`env`、`ports`、`network`、`platform`、`pull`、`labels`、`entrypoint`、`privileged` を転送します。独立して管理されるサービスには、引数なしで `$.docker()` が返す流暢なビルダーを使用してください。

```typescript
// Create a named container from an image
const newContainer = $.docker()
  .ephemeral('ubuntu:22.04')
  .name('temp-ubuntu')
  .command(['sleep', '3600']);

await newContainer.start();

// With environment variables
const withEnv = $.docker()
  .ephemeral('postgres:15')
  .name('test-db')
  .env({
    POSTGRES_USER: 'admin',
    POSTGRES_PASSWORD: 'secret',
    POSTGRES_DB: 'testdb'
  });

await withEnv.start();

// With port mapping (host:container)
const webApp = $.docker()
  .ephemeral('nginx:alpine')
  .name('web')
  .port(8080, 80)
  .port(8443, 443);

await webApp.start();
```

`.start()` はそれまでに設定した内容すべてを使って `docker run -d` を実行します。その後、同じビルダーで実行中のコンテナに対して `.exec()` でコマンドを実行したり、`.stop()`、`.restart()`、`.remove()` を行ったりできます。これらのいずれかを呼び出すまで何も実行されません — 上記の呼び出しは設定を構築するだけです。

## キャンセルと所有権 {#cancellation-and-ownership}

以下の所有権と調整（reconciliation）のコントラクトは Xec 0.13.0 で利用可能です。古い 0.12.0 パッケージでは提供されません。

実行モード（run mode）では最初にコンテナを作成し、変更不可能な完全な ID を取得してから、stdout/stderr をアタッチして起動します。通常のプロセスハンドルは、その ID を `handle.resource`（`type: 'docker-container'`、`id`）として公開します。`handle.pid` は引き続きコンテナプロセスではなく、ローカルの Docker CLI を識別します。

タイムアウト、`AbortSignal`、`handle.kill()`、およびアダプターの破棄（disposal）は、ローカルのトランスポートと所有コンテナの両方が終了するまで待機します。Xec は Docker の状態を確認し、まだ実行中のコンテナに対して期限付きの停止を要求し、戻る前に終了を確認します。停止には要求されたシグナル（デフォルトは SIGTERM）が使用され、Docker がエスカレーションするまで 1 秒の猶予があります。SIGKILL には猶予期間がありません。クリーンアップは単一の `managementTimeout` 予算（デフォルト 60 秒、通常の管理期限が無効化されている場合にも使用）を共有します。状態の監視、停止、または削除の失敗は、`nothrow` を使用している場合でもエラーのままとなります。コマンドのタイムアウトは、その確認が完了した後にのみ終了コード 124 になります。

`autoRemove: false` は停止したコンテナを保持します。アドミッションが中断された場合、未起動のコンテナは削除されるため、保留中の起動がキャンセルをすり抜けることはありません。確認応答（ack）のない `create` が開始を許可することは決してありません。そのエラーでは、所有する未起動リソースが調整・削除されたのか、それともクリーンアップが未確認のままなのかが報告されます。並行して置き換えられた同名のコンテナがクリーンアップ対象になることはありません。

予約済みの `sh.xec.execution` ラベルには、作成前に一意の操作 UUID が割り当てられ、ユーザーオプション経由で指定することはできません。create の応答が失われた場合、Xec は管理期限内にそのラベルを調整し、完全な ID とラベルを検証して、まだ起動していない所有済みコンテナのみを削除します。インベントリの観測結果が空であっても、保留中のリクエストが絶対に完了しないことの証明にはなりません。利用できないデーモン、曖昧な ID、予期せず実行中のリソース、または期限切れの場合は、後の調査に必要なラベルを含む明示的な不確実性が返されます。近隣のリソースが誤って採用されることはありません。

Exec モードは、Xec がライフタイムを所有していない既存コンテナを対象とします。ローカルトランスポートを停止しても、リモートコマンドが停止したことは**証明されません**。また、Xec は exec のキャンセルのためにコンテナ全体を停止することは決してありません。確実なキャンセルが必要なジョブには、長寿命サービス内のシェルラッパーではなく、必要なネットワークやボリュームへのアクセス権を持つ所有済みの run モードコンテナを使用してください。SSH と Kubernetes は独自のトランスポートコントラクトを保持しており、Docker の所有権保証を取得することはありません。

### 永続的な所有権 {#durable-ownership}

実行前に操作の意図を永続化してください。`operationId` にその UUID を設定し、`retry: { maxRetries: 0 }` を設定します。`onResource(resource, signal)` は、create の前にデーモン ID とともに `await` され、さらに start の前に完全なコンテナ ID とともに再度 `await` されます。それぞれの値を同じジャーナルに永続化してください。コールバックが拒否された場合、次のエフェクトは防止されます。渡されるシグナルはコマンドの期限を強制します。

`ExecutionResource` には `type`、`operationId`、`daemonId` およびオプションの `id` のみが含まれます。永続化された値を検証するには `assertExecutionResource` を使用してください。`inspectExecution(resource)` は読み取り専用です。`terminateExecution(resource)` は、検証された所有済みリソースのみを停止して削除します。どちらもネイティブのデーモン ID を検証します。コンテキストが変更された場合やデーモンに到達できない場合、不在を証明することはできません。完全な ID を持たない未確認の create は、インベントリが空であっても不明（unknown）のままとなります。

`ExecutionOutcomeUnknownError` は `code: 'EXECUTION_OUTCOME_UNKNOWN'`、`kind: 'outcome-unknown'`、および型付きリソースの証跡を持ちます。調整が完了するまで操作のライフサイクルフェンスを維持してください。通常の run モードの戻り値はクリーンアップを確認します。`autoRemove: true` の場合、記録された完全な ID は追加の検査リクエストなしで不在となります。

1 つの操作 ID は 1 回の試行を識別します。アドミッションとべき等なリプレイは、インメモリキャッシュではなく呼び出し元の永続ジャーナルに属します。明示的な操作 ID を伴う自動リトライは拒否されます。別の試行には、新しい ID と確認済みの前回結果が必要です。既存コンテナ内での Exec はこの所有権コントラクトを提供できません。

制約されたジョブには、不変のローカルイメージ ID、`pull: 'never'`、および `resources: { cpus: 0.5, memoryBytes: 268435456, pidsLimit: 32 }` を使用してください。これらの設定は別の Docker コマンドを使用することなく、通常の run アダプターによって強制されます。

## ボリューム管理 {#volume-management}

### ボリュームのマウント {#mounting-volumes}

```typescript
// Bind mount
const withBindMount = $.docker()
  .ephemeral('node:18')
  .volume('/local/path', '/container/path')
  .volume('/host/data', '/data', 'ro'); // read-only

// Named volume
const withNamedVolume = $.docker()
  .ephemeral('mysql:8')
  .volumes([
    'mysql-data:/var/lib/mysql',
    'mysql-config:/etc/mysql/conf.d'
  ]);
```

### ボリューム操作 {#volume-operations}

```typescript
// Copy files to/from a container, via $.transfer's docker:// URLs
await $.transfer.copy('/local/config.json', 'docker://app:/app/config.json');
await $.transfer.copy('docker://app:/app/logs', '/local/backup/logs', { recursive: true });

// Create a named volume
await $.docker().volume('app-data').create();

// Check it exists / inspect it
const exists = await $.docker().volume('app-data').exists();
const info = await $.docker().volume('app-data').inspect();

// Remove a volume
await $.docker().volume('old-data').remove();
```

## ネットワーク設定 {#network-configuration}

### ネットワークモード {#network-modes}

```typescript
// Host network
const hostNetwork = $.docker().ephemeral('nginx').network('host');

// Custom network
const customNetwork = $.docker().ephemeral('api').network('my-app-network');

// No network
const isolated = $.docker().ephemeral('tool').network('none');
```

### ネットワーク管理 {#network-management}

```typescript
// Create a network
await $.docker().network('app-network').create({
  driver: 'bridge',
  subnet: '172.20.0.0/16',
  gateway: '172.20.0.1'
});

// Connect a running container to it
await $.docker().network('app-network').connect('web', {
  alias: ['web-service']
});

// Disconnect
await $.docker().network('app-network').disconnect('web');
```

## Docker Compose 統合 {#docker-compose-integration}

### Compose プロジェクトでの作業 {#working-with-compose-projects}

```typescript
// $.docker() with no arguments returns the fluent API; .compose(file?) from there
const compose = $.docker().compose('docker-compose.yml').withProject('myapp');

// Start services
await compose.up(/* detached */ true, /* build */ true);

// Execute a command in a service
await compose.exec('web', 'npm run migrate');

// View logs
const webLogs = await compose.logs('web', /* follow */ false, /* tail */ 100);

// Stop services
await compose.down(/* removeVolumes */ true);
```

### Compose 操作 {#compose-operations}

```typescript
const compose = $.docker().compose('docker-compose.yml');

// Restart a service
await compose.restart('web');

// List running services
const running = await compose.ps();

// Build one or more services
await compose.build('web');
```

現在、compose の流暢な API には `.scale(...)` や `.service(name)` サブターゲットはありません — 必要な場合は生コマンド経由で `--scale` を渡してスケーリングしてください（`` $.docker().run`compose -f docker-compose.yml up -d --scale worker=3` ``）。また、Compose が付与したコンテナ名が分かれば、他のコンテナと同じように `$.docker('<compose-project>_web_1')` や `$.docker().container(name)` を使って単一サービスにアクセスできます。

## コンテナライフサイクル {#container-lifecycle}

### ライフサイクル管理 {#lifecycle-management}

```typescript
const container = $.docker().ephemeral('app:latest').name('my-app');

// Start container
await container.start();

// Check status
const status = await container.status();
console.log(status.running, status.healthy);

// Restart
await container.restart();

// Remove
await container.remove();
```

流暢なビルダーには `.pause()` / `.unpause()` はありません — 必要な場合はプレーンなコマンドでコンテナを一時停止してください：`` $.docker().run`pause my-app` ``。

### グレースフルシャットダウン {#graceful-shutdown}

`DockerAdapter.stopContainer(nameOrId, timeoutSeconds)` および `DockerContainer.stop(timeoutSeconds)` は、0 から 600 秒までの任意の整数値の猶予期間（grace interval）を受け付けます。0 は Docker に即時停止を要求します。省略すると Docker に設定されたデフォルトが維持されます。アダプターは、明示的な猶予期間を自身の `managementTimeout`（ミリ秒、デフォルト 60,000）に加算するため、自身のリクエスト期限によって要求されたシャットダウン猶予期間が中断されることはありません。RPC 呼び出し元は、両方の期間とトランスポートのオーバーヘッドを含めた十分な時間を確保する必要があります。明示的に `managementTimeout: 0` を設定するとリクエスト期限は無効のままになりますが、Docker 自身の猶予期間が無効になるわけではありません。

`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds })` は、観測された不変のコンテナ ID を削除する前に同じ停止コントラクトを使用します。トランスポートの失敗は未確認の結果のままとなるため、リトライする前に状態を確認してください。停止はネイティブのライフサイクル操作であり、外部コントローラーの希望状態（desired state）を変更するものではありません。Omnitron などのコントローラーは、スタックの宣言状態が実行中のままである場合、コンテナを再び起動することがあります。

### ヘルスチェック {#health-checks}

```typescript
const healthy = $.docker()
  .ephemeral('app')
  .name('app')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost/health'], {
    interval: '30s',
    timeout: '3s',
    retries: 3,
    startPeriod: '40s'
  });

await healthy.start();

// Wait for the container to be running and, since a healthcheck is
// configured, for it to report healthy
await healthy.waitForReady(60000);

// Check status directly
const status = await healthy.status();
if (!status.healthy) {
  console.error('Container unhealthy');
}
```

## イメージ管理 {#image-management}

### イメージのビルド {#building-images}

```typescript
// Build from a Dockerfile
await $.docker()
  .build('./app', 'myapp:latest')
  .dockerfile('Dockerfile')
  .buildArg('NODE_VERSION', '18')
  .buildArg('ENV', 'production')
  .execute();

// Multi-stage build, targeting a specific stage
await $.docker()
  .build('.', 'app:prod')
  .dockerfile('Dockerfile.multi')
  .target('production')
  .execute();

// Control Docker's own build-progress output format
await $.docker()
  .build('.', 'app:dev')
  .progress('plain')
  .execute();
```

`.execute()` はビルドを実行し、ビルドされたタグへと解決されます。レイヤーごとの進捗コールバックはありません — `.progress()` は、ビルド中に出力する Docker 自身の出力スタイル（`auto`、`plain`、`tty`）のいずれかを選択するだけです。

### イメージ操作 {#image-operations}

```typescript
// Pull an image
await $.docker().pull('node:18-alpine');

// Tag and push, as plain docker commands — there's no dedicated wrapper
await $.docker().run`tag app:latest app:v1.0.0`;
await $.docker().run`push myregistry.com/app:latest`;

// Remove an image
await $.docker().rmi('old-app:v0.9.0');

// List images
const images = await $.docker().images();
```

## ロギング {#logging}

```typescript
const container = $.docker().ephemeral('app').name('app');
await container.start();

// One-shot log retrieval
const logs = await container.logs({ tail: 50, timestamps: true });
console.log(logs);
```

流暢なビルダー上の `.logs({ follow: true })` は、`docker logs -f` の呼び出し全体の完了を待機し続けるため、ログが自動的に終了することはありません — ログの追尾（following）には適していません。ログが到着するたびにストリーミングするには、コマンドを直接実行し、Xec 自身のストリーミング機能で処理してください。

```typescript
const container_name = 'app';
for await (const line of $`docker logs -f ${container_name}`) {
  console.log('LOG:', line);
}
```

統計情報についても専用の stats API はありません — 同じように `docker stats` を実行してください。

```typescript
const container_name = 'app';
const stats = await $`docker stats --no-stream --format '{{json .}}' ${container_name}`.json();
console.log(stats);
```

## 高度なコンテナオプション {#advanced-container-options}

一時（ephemeral）ビルダーは `docker run` が公開しているオプションの大半をカバーしています：リソース制限、再起動ポリシー、およびセキュリティに関連する一連のフラグです。

```typescript
const configured = $.docker()
  .ephemeral('app')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .privileged(false)
  .capAdd(['NET_ADMIN'])
  .capDrop(['ALL'])
  .labels({
    'com.example.app': 'web',
    'com.example.version': '1.0.0'
  });
```

ラベルでコンテナをクエリするにはプレーンなコマンドを使用してください — Xec 側のフィルタービルダーはありません：`` $.docker().run`ps --filter label=com.example.app=web` ``。

## エラーハンドリング {#error-handling}

Docker の失敗は `DockerError`（`container`、`operation`、および `originalError` を持つ）をスローするか、プレーンな `container` を対象としたコマンドの場合は `CommandError` をスローします — どちらも `ExecutionError` を継承しており、メッセージをパースする代わりに分岐処理に使える `kind` を持っています。

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const container = $.docker('app');

try {
  await container`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Container does not exist');
    } else if (error.kind === 'connection-refused') {
      console.error('Docker daemon not accessible');
    }
  }
}
```

## 実装の詳細 {#implementation-details}

Docker アダプターは以下のファイル群に実装されています：
- `packages/core/src/adapters/docker/index.ts` — メインのアダプター実装および低レベルな compose/build ヘルパー
- `packages/core/src/adapters/docker/docker-fluent-api/` — このページ全体で紹介されている流暢な API（`ephemeral()`、`container()`、`build()`、`compose()`、`network()`、`volume()`、`swarm()`）
- `packages/core/src/adapters/docker/docker-api.ts` — 内部で使用される低レベルなライフサイクルラッパーである `DockerContainer`

## 関連項目 {#see-also}

- [SSH アダプター](/ja/docs/core/execution-engine/adapters/ssh-adapter)
- [Kubernetes アダプター](/ja/docs/core/execution-engine/adapters/k8s-adapter)
- [ストリーミング](/ja/docs/core/execution-engine/features/streaming)
