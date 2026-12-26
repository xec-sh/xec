---
sidebar_position: 2
title: "Docker コンテナライフサイクル"
description: "Xec による Docker コンテナライフサイクルの管理"
slug: "/ja/docs/targets/docker/container-lifecycle"
locale: "ja"
canonicalId: "targets/docker/container-lifecycle"
canonicalSha256: "7e49876a89e9b021"
---

# Docker コンテナライフサイクル {#docker-container-lifecycle}

コンテナのライフサイクルを扱う 2 つの流暢なビルダーが用意されています。すでに存在する (またはこれから存在する) コンテナ向けの `$.docker().container(name)` と、イメージから新規に構築する `$.docker().ephemeral(image)` です。どちらも引数なしの `$.docker()` から呼び出され、`start`/`stop`/`restart`/`remove`/`status`/`exec`/`info`/`isRunning`/`logs`/`waitForReady` という同じインターフェースを実装していますが、実際に尊重されるオプションは以下のように異なります。

```typescript
import { $ } from '@xec-sh/core';

const app = $.docker().container('my-app');
await app.start();
await app.exec`npm run migrate`;
await app.stop();
```

## 永続コンテナ {#persistent-containers}

`.container(name)` は名前でコンテナを対象とします。その `exec`/`run` 呼び出しに実際に影響するセッターは、`.workdir()`、`.user()`、`.env()`/`.addEnv()`、および `.lifecycle()` です。

```typescript
const app = $.docker()
  .container('my-app')
  .workdir('/app')
  .user('node')
  .env({ NODE_ENV: 'production' })
  .lifecycle({
    beforeStart: () => console.log('starting...'),
    afterStart: () => console.log('started'),
    beforeStop: () => console.log('stopping...'),
  });

await app.start();          // docker start (no-ops if already running)
await app.exec`npm test`;   // workdir/user/env above are applied here
await app.restart();
await app.stop();
await app.remove();         // stops first unless already stopped
```

`.labels()`、`.addLabel()`、`.command()`、および `.entrypoint()` もこのビルダーに存在しますが (ephemeral ビルダーと共通の基底クラスから継承されているため)、永続コンテナには何の影響もありません。`.exec()`/`.start()`/`.stop()` 内のどの処理もこれらを読み取りません。これらが意味を持つのは `.ephemeral()` のみです。

## エフェメラルコンテナ {#ephemeral-containers}

`.ephemeral(image)` は `docker run` 呼び出しを構築します。以下のすべてのセッターが実際のコマンドに反映されます。

```typescript
const worker = $.docker()
  .ephemeral('node:22-alpine')
  .name('build-worker')
  .env({ NODE_ENV: 'test' })
  .volume('./app', '/app')            // single bind mount, host, container, mode?
  .volumes(['npm-cache:/root/.npm'])  // more volumes, appended
  .ports(['3000:3000'])
  .network('app-network')
  .workdir('/app')
  .user('node')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost:3000/health'], {
    interval: '30s', timeout: '5s', retries: 3,
  })
  .pull();                            // pull the image before running

await worker.start();
```

`.name()` は `.exec()` の動作に影響します。名前を付けて**かつ**起動した場合、`.exec()`/`.run` は永続ビルダーと同じように、その実行中の同じコンテナ内で exec します。

```typescript
const cache = $.docker().ephemeral('redis:alpine').name('cache').autoRemove();
await cache.start();
await cache.exec`redis-cli ping`;   // execs into the running `cache` container
await cache.exec`redis-cli ping`;   // same container again
await cache.stop();                 // also removes it (autoRemove)
```

`.start()` で名前を割り当てる前の状態では、名前のないビルダーの `.exec()` は単発の新しい `docker run --rm ... sh -c '<command>'` を実行します (呼び出しごとに新しいコンテナが作成されます)。

```typescript
const run = $.docker().ephemeral('node:22-alpine').volume('./app', '/app').workdir('/app');
await run.exec`npm test`;   // its own container, removed when it exits
await run.exec`npm test`;   // a *different* container, not the same one
```

コマンドを繰り返し実行するには、`.start()` を一度呼び出してください。名前のないサービスには生成された名前が割り当てられ、`.build().name` で取得できます。以降の実行およびクリーンアップはそのサービスを対象とします。停止済みの既存サービスに対して `.start()` を呼び出すと、記録された Docker アイデンティティが起動されます。名前付きビルダーでは、`.exec()` を実行する前にターゲットが存在している必要があります。

`status()` は観測された Docker の状態を報告します。エフェメラルビルダーは、イメージで定義されたヘルスチェックや動的に割り当てられたポートを含め、同じインスペクション結果から `running`、`healthy`、および公開された `endpoints` を導出します。任意の `lifecycle({ healthCheck })` コールバックによってアプリケーションのレディネスを提供できます。インベントリの読み取り失敗や不正な形式の応答は拒否されます。不在が確認された場合は `info() === null` および `isRunning() === false` となります。

## コマンドの実行 {#executing-commands}

どちらのビルダーも以下の 2 つの呼び出し規約を公開しています。

```typescript
const app = $.docker().container('my-app');

// Tagged template — returns a ProcessPromise (streaming, .pipe(), .nothrow(), ...)
await app.exec`npm run build`;
await app.run`npm run build`;        // .run is an alias for .exec

// String or argv array — returns Promise<ExecutionResult> directly
const result = await app.exec('npm run build');
const result2 = await app.exec(['npm', 'run', 'build']);
```

## 準備完了の待機 {#waiting-for-readiness}

`.waitForReady(timeout?)` のデフォルトは 30000ms です。エフェメラルビルダーは、イメージから継承されたチェックを含め、実行状態とコンテナのヘルスチェックを監視します。ライフサイクルの `healthCheck` コールバックが渡された場合は、それがアプリケーションのレディネスを提供します。ヘルスチェックを持たないコンテナは、実行状態になった時点で準備完了とみなされます。永続ビルダーは実行状態を待機します。

より低レベルな `DockerAdapter.waitForHealthy(container, timeout?)` はさらに厳格で、`docker inspect` の `State.Health.Status` を直接ポーリングし、`"healthy"` になった場合にのみ解決します。コンテナに `HEALTHCHECK` (イメージで設定されたもの、または `runContainer` に渡されたもの) がない場合、ヘルスステータスは一切報告されず、この呼び出しはタイムアウトまで待機して例外をスローします。

```typescript
const worker = $.docker().ephemeral('node:24-alpine').name('build-worker');
await worker.waitForReady(60000);

// Or, against the adapter directly, when you need the stricter check
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.waitForHealthy('my-app', 60000);
```

## 背後にあるアダプター {#the-adapter-underneath}

名前付きの `.exec()` 呼び出しは `DockerAdapter` を使用しており、`$.getAdapter('docker')` から直接アクセスできます。ライフサイクルコマンドは、設定されたホスト実行エンジンと、アダプターと同じコンテナアイデンティティパーサーを使用します。これはチェーン呼び出しのないプレーンなコンテナ名とオプションオブジェクトを用いる低レベルな API ですが、ビルダーにはない `getStats()` や、統合された `run` だけではなく 2 段階の create/start といった機能を備えています。

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createContainer({ name: 'db', image: 'postgres:16-alpine' });
await docker.startContainer('db');
// or in one call:
await docker.runContainer({ name: 'db', image: 'postgres:16-alpine', ports: ['5432:5432'] });

const names = await docker.listContainers(true);      // string[], true = include stopped
const info = await docker.inspectContainer('db');     // raw `docker inspect` JSON
await docker.stopContainer('db');
await docker.removeContainer('db', true);              // true = force
```

`getStats(container)` は `docker stats --no-stream --format json <container>` からパースされた JSON を返します。これは CLI のコンテナごとのフラットな行 (`CPUPerc`、`MemUsage`、`MemPerc`、`NetIO`、`BlockIO`、`PIDs`、および `Container`/`ID`/`Name`) であり、すでに人間が読める文字列としてフォーマットされています。Docker Engine HTTP API のネストされた `cpu_stats`/`memory_stats`/`precpu_stats` 形式ではないため、結果に対してバイト単位の計算を行う必要はなく、フィールドをそのまま読み取れます。

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
const stats = await docker.getStats('db');
console.log(stats.CPUPerc, stats.MemUsage);
```

## 自動作成とクリーンアップ {#auto-creation-and-cleanup}

`configure({ adapters: { docker: { autoCreate: {...} } } })` で一度設定すると ([アダプター設定](./overview.md#adapter-configuration) を参照)、まだ存在しないコンテナ名に対する最初の exec で `autoCreate.image` から透過的にコンテナが作成・起動され、`autoCreate.autoRemove` が設定されていれば `dispose()` がこの方法で作成されたすべてのコンテナを削除します。

```typescript
// Dispose the adapter when its work is complete. Engine disposal also releases its adapters.
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.dispose();
```

## エラーハンドリング {#error-handling}

拒否された停止または削除はリジェクトされ、その失敗を呼び出し元が利用できるよう保持します。`afterStop` は、停止が確認応答されたか、不在が確認された後にのみ実行されます。削除は変更前に不変のコンテナ ID を解決し、その後で不在を確認します。同じ名前への置き換えが発生した場合は、明示的に報告されます。

```typescript
import { DockerError } from '@xec-sh/core';

try {
  await $.docker('missing-container')`echo hi`;
} catch (error) {
  if (error instanceof DockerError) {
    console.error(error.container, error.operation, error.message);
  }
}
```

`autoCreate` を使用しない exec モードでは、存在しないコンテナはコマンド実行前に拒否されます。`.nothrow()` は完了した非ゼロコマンドの扱いのみを変更するものであり、ターゲット解決の失敗やトランスポートの失敗を合成結果に変換するものではありません。

## 確認済み削除 {#confirmed-removal}

`DockerAdapter.removeContainer(nameOrId, force)` は、成功した Docker インベントリに対して参照を解決し、その不変 ID を削除して、解決 (resolve) する前に不在を確認します。すでに存在しないコンテナはべき等な成功となります。利用できないデーモンや権限エラーを「不在」と解釈することはできません。削除中に別のコンテナが元の名前を置き換えた場合、操作は拒否され、置き換え後のコンテナには手を触れません。競合する操作をリトライする前に、呼び出し元はインベントリを更新する必要があります。

`main` 上では、アイデンティティチェックはコンテナ名とフル ID のみを読み取ります。別のコンテナの書き込み可能レイヤーが削除されている間でも、Docker はターゲットを解決できます。

削除前に整然とシャットダウンするには、`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds: 30 })` を使用します。どちらのステップも同一の不変 ID を対象とします。停止に失敗した場合、削除は行われません。設定された管理コマンドタイムアウトは引き続き適用され、猶予期間があるからといって無制限のコマンドが許可されるわけではありません。デフォルトは直接削除のままとなっており、強制削除は第 2 引数が `true` の場合のみ行われます。

## キャンセル時の永続的な所有権 {#durable-ownership-during-cancellation}

単発の Docker 実行では、安定した操作 UUID を指定し、各 `onResource(resource, signal)` コールバックを戻る前に永続化してください。Xec は作成前に Docker デーモンと操作アイデンティティを登録し、その後実行前に不変のコンテナ ID を登録します。復旧処理では、元のコマンドを繰り返すのではなく、`inspectExecution` および `terminateExecution` を通じて同じアイデンティティを使用します。

**未リリースのソース変更:** Docker がコンテナを作成したもののその応答が失われた場合、Xec は未起動のコンテナを削除する前に、復元された ID の登録も待機します。作成後のアイデンティティ書き込みには別の制限付き復旧シグナルを使用するため、コマンドのキャンセルによってクリーンアップの検証に必要な証拠が消去されることはありません。コマンドの中断されたシグナルに差し替えるのではなく、コールバックのシグナルを尊重してください。

アイデンティティの書き込みが失敗するか期限を超過した場合、実行は不明な結果のままとなり、未起動のコンテナは照合のために保持されます。開始も暗黙的な削除も行われません。以前に記録された ID がない空のインベントリであっても、遅延した作成リクエストが今後完了しないことを証明することはできません。これらの変更は新しいアイデンティティ紛失レシートを防ぐものであり、古いリリースで作成されたレシートから欠落している証拠を再構築することはできません。

## 関連トピック {#related-topics}

- [Docker 概要](./overview.md) - Docker ターゲットの基本
- [Compose 統合](./compose-integration.md) - Docker Compose のサポート
- [ボリューム管理](./volume-management.md) - ボリューム管理
- [ネットワーキング](./networking.md) - コンテナネットワーキング
