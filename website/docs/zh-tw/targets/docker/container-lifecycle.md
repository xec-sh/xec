---
sidebar_position: 2
title: "Docker 容器生命週期"
description: "使用 Xec 管理 Docker 容器生命週期"
slug: "/zh-tw/docs/targets/docker/container-lifecycle"
locale: "zh-tw"
canonicalId: "targets/docker/container-lifecycle"
canonicalSha256: "7e49876a89e9b021"
---

# Docker 容器生命週期 {#docker-container-lifecycle}

兩個流暢建構器（fluent builder）涵蓋了容器生命週期：用於已存在（或將存在）容器的 `$.docker().container(name)`，以及用於從映像檔全新建立容器的 `$.docker().ephemeral(image)`。兩者皆從無引數的 `$.docker()` 取得，且實作相同的 `start`/`stop`/`restart`/`remove`/`status`/`exec`/`info`/`isRunning`/`logs`/`waitForReady` 介面 — 但各自實際會採納的選項有所不同，以下將詳細說明。

```typescript
import { $ } from '@xec-sh/core';

const app = $.docker().container('my-app');
await app.start();
await app.exec`npm run migrate`;
await app.stop();
```

## 持久化容器 {#persistent-containers}

`.container(name)` 依名稱鎖定容器。實際會影響其 `exec`/`run` 呼叫的設定器為 `.workdir()`、`.user()`、`.env()`/`.addEnv()` 與 `.lifecycle()`：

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

此建構器上也有 `.labels()`、`.addLabel()`、`.command()` 與 `.entrypoint()`（繼承自與暫時性容器共用的基底類別），但對持久化容器沒有任何作用 — `.exec()`/`.start()`/`.stop()` 皆不會讀取它們。它們僅對 `.ephemeral()` 有意義。

## 暫時性容器 {#ephemeral-containers}

`.ephemeral(image)` 會建構一個 `docker run` 呼叫。以下每個設定器都會傳遞至實際命令：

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

`.name()` 會影響 `.exec()` 的行為。當已命名**且**已啟動時，`.exec()`/`.run` 會在同一個執行中的容器內執行，與持久化建構器相同：

```typescript
const cache = $.docker().ephemeral('redis:alpine').name('cache').autoRemove();
await cache.start();
await cache.exec`redis-cli ping`;   // execs into the running `cache` container
await cache.exec`redis-cli ping`;   // same container again
await cache.stop();                 // also removes it (autoRemove)
```

在 `.start()` 指派名稱之前，未命名建構器的 `.exec()` 會執行一次性的全新 `docker run --rm ... sh -c '<command>'` — 每次呼叫皆啟動新容器：

```typescript
const run = $.docker().ephemeral('node:22-alpine').volume('./app', '/app').workdir('/app');
await run.exec`npm test`;   // its own container, removed when it exits
await run.exec`npm test`;   // a *different* container, not the same one
```

若要重複執行命令，請先呼叫一次 `.start()`。未命名的服務會取得一個產生的名稱，可透過 `.build().name` 取得。後續的執行與清理皆指向該服務。對已存在但已停止的服務呼叫 `.start()`，會啟動其所記錄的 Docker 識別資訊。已命名的建構器則要求目標必須先存在，才能執行 `.exec()`。

`status()` 會回報觀測到的 Docker 狀態。暫時性建構器會從同一份檢查結果推導出 `running`、`healthy` 與發佈的 `endpoints`，包含映像檔定義的健康檢查與動態配置連接埠。選用的 `lifecycle({ healthCheck })` 回呼可提供應用程式就緒狀態檢查。清冊讀取失敗與格式錯誤的回應會遭到拒絕。確認不存在則會回傳 `info() === null` 與 `isRunning() === false`。

## 執行命令 {#executing-commands}

兩個建構器皆公開相同的兩種呼叫慣例：

```typescript
const app = $.docker().container('my-app');

// Tagged template — returns a ProcessPromise (streaming, .pipe(), .nothrow(), ...)
await app.exec`npm run build`;
await app.run`npm run build`;        // .run is an alias for .exec

// String or argv array — returns Promise<ExecutionResult> directly
const result = await app.exec('npm run build');
const result2 = await app.exec(['npm', 'run', 'build']);
```

## 等待就緒 {#waiting-for-readiness}

`.waitForReady(timeout?)` 預設為 30000ms。暫時性建構器會觀測執行狀態與容器健康檢查，包含自映像檔繼承的檢查。提供的生命週期 `healthCheck` 回呼可提供應用程式就緒檢查。沒有健康檢查的容器在進入執行狀態時即視為就緒。持久化建構器則會等待進入執行狀態。

較底層的 `DockerAdapter.waitForHealthy(container, timeout?)` 更為嚴格 — 它會直接輪詢 `docker inspect` 的 `State.Health.Status`，並且只在狀態為 `"healthy"` 時才解析。若容器沒有設定 `HEALTHCHECK`（於映像檔設定或傳入 `runContainer`），健康狀態永遠不會回報，此呼叫便會一直耗盡時間並擲出例外。

```typescript
const worker = $.docker().ephemeral('node:24-alpine').name('build-worker');
await worker.waitForReady(60000);

// Or, against the adapter directly, when you need the stricter check
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.waitForHealthy('my-app', 60000);
```

## 底層的配接器 {#the-adapter-underneath}

已命名的 `.exec()` 呼叫使用 `DockerAdapter`，可直接透過 `$.getAdapter('docker')` 取得。生命週期命令使用已組態的主機執行引擎，以及與配接器相同的容器身分解析器。它屬於較底層的介面 — 僅使用純容器名稱與選項物件，沒有鏈式呼叫 — 但具備建構器沒有的幾項功能：`getStats()`，以及兩步驟的 create/start（而非僅有合併的 `run`）。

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

`getStats(container)` 會回傳解析自 `docker stats --no-stream --format json <container>` 的 JSON — 這是 CLI 扁平化的單容器輸出行（`CPUPerc`、`MemUsage`、`MemPerc`、`NetIO`、`BlockIO`、`PIDs`，加上 `Container`/`ID`/`Name`），已格式化為人類可讀的字串。它並不是來自 Docker Engine HTTP API 的巢狀 `cpu_stats`/`memory_stats`/`precpu_stats` 結構 — 無須對結果進行位元組層級的計算，直接讀取欄位即可。

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
const stats = await docker.getStats('db');
console.log(stats.CPUPerc, stats.MemUsage);
```

## 自動建立與清理 {#auto-creation-and-cleanup}

透過 `configure({ adapters: { docker: { autoCreate: {...} } } })` 進行一次性組態（請參閱[配接器組態](./overview.md#adapter-configuration)）：第一次對尚未存在的容器名稱執行 exec 時，會透明地從 `autoCreate.image` 建立並啟動容器；若設定了 `autoCreate.autoRemove`，`dispose()` 則會移除所有以此方式建立的容器。

```typescript
// Dispose the adapter when its work is complete. Engine disposal also releases its adapters.
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.dispose();
```

## 錯誤處理 {#error-handling}

遭到拒絕的停止或移除操作會 reject，並將失敗資訊保留給呼叫端。`afterStop` 僅在獲得確認的停止或確認容器不存在之後才會執行。移除操作會先在異動前解析出不可變的容器 ID，並在事後驗證容器已不存在。若出現同名替代容器，將會明確回報。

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

在未啟用 `autoCreate` 的 exec 模式下，不存在的容器會在命令執行前先行拒絕。`.nothrow()` 只會改變已完成之非零命令的處理方式；它不會將目標解析或傳輸失敗轉換為合成結果。

## 確認移除 {#confirmed-removal}

`DockerAdapter.removeContainer(nameOrId, force)` 會依據成功的 Docker 清冊解析參照、移除該不可變 ID，並在解析完成前確認其已不存在。原本就不存在的容器視為等冪成功。無法連線的 daemon 或權限錯誤不能解讀為容器不存在。若在移除期間有另一個容器取代了原始名稱，該操作會拒絕並保持該替代容器不受影響。呼叫端在重試衝突操作前應重新整理其清冊。

在 `main` 上，身分檢查僅讀取容器名稱與完整 ID。當另一個容器的可寫層正在被移除時，Docker 仍能解析該目標。

若要在移除前進行有秩序的關閉，請使用 `removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds: 30 })`。兩個步驟皆以同一個不可變 ID 為目標。停止失敗會阻止移除繼續進行。已組態的管理命令逾時仍然適用；寬限期不允許無限期的命令。預設行為仍為直接移除，僅在第二個引數為 `true` 時才強制移除。

## 取消期間的持久化擁有權 {#durable-ownership-during-cancellation}

針對一次性 Docker 執行，請提供穩定的操作 UUID，並在回傳前持久化每個 `onResource(resource, signal)` 回呼。Xec 會在建立前先註冊 Docker daemon 與操作身分，接著在執行前註冊不可變的容器 ID。復原會透過 `inspectExecution` 與 `terminateExecution` 使用同一份身分；它不會重複原始命令。

**未發佈的原始碼變更：** 當 Docker 建立容器但遺失其回應時，Xec 在移除尚未啟動的容器之前，也會等待所復原 ID 的註冊完成。建立後的身分寫入會使用獨立的有界復原訊號，因此命令的取消不會抹除驗證清理所需的證據。請遵守回呼的訊號，而非替換為命令已中止的訊號。

若身分寫入失敗或超過期限，執行結果仍會維持為未知結果，且尚未啟動的容器會被保留以待協調對帳（reconciliation）。它既不會被啟動，也不會被靜默移除。沒有先前已記錄 ID 的空清冊，仍無法證明延遲的建立請求永遠不會完成。這些變更可防止新的遺失身分收據；它們無法重建舊版所建立收據中缺少的證明。

## 相關主題 {#related-topics}

- [Docker 概觀](./overview.md) - Docker 目標基礎
- [Compose 整合](./compose-integration.md) - Docker Compose 支援
- [磁碟區管理](./volume-management.md) - 管理磁碟區
- [網路](./networking.md) - 容器網路
