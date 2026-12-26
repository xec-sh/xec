---
title: "Docker 配接器"
description: "在 Docker 容器中執行指令"
slug: "/zh-tw/docs/core/execution-engine/adapters/docker-adapter"
locale: "zh-tw"
canonicalId: "core/execution-engine/adapters/docker-adapter"
canonicalSha256: "401e33558fd97003"
---

# Docker 配接器 {#docker-adapter}

Docker 配接器可在 Docker 容器內執行指令，並提供完整的生命週期管理與進階功能。

## 概觀 {#overview}

Docker 配接器（`packages/core/src/adapters/docker/index.ts`）提供包含以下功能的容器指令執行機制：

- **容器生命週期管理**（建立、啟動、停止、移除）
- **Docker Compose 整合**，用於多容器應用程式
- **磁碟區與網路管理**
- **日誌擷取**
- **映像檔建置與管理**
- **健康檢查**

## 基本用法 {#basic-usage}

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

`$.docker(container)`／`$.docker(options)` 兩者皆會回傳一個指向該容器的一般 `ExecutionEngine`，具備與任何其他目標相同的鏈式 API。一次性容器預設會在指令結束後移除；設定 `autoRemove: false` 可保留其已停止的狀態以供檢查。選項物件也支援指定名稱、連接埠、磁碟區、網路、標籤與進入點。對於長期執行的服務與資源限制，請使用下方的流暢建構器（fluent builder）。

## 容器組態 {#container-configuration}

### 使用現有容器 {#working-with-existing-containers}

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

### 在已存在的容器中執行 {#running-in-a-container-that-already-exists}

`$.docker({ container })` 會執行 `docker exec`，因此該容器的掛載點、網路與生命週期均維持其原有設定。在此處指定 `volumes` 會被拒絕而非被忽略：掛載點是在建立容器時固定的，若靜默接受它，將導致指令在與呼叫端預期不符的檔案系統上執行。若要使用這些掛載點建立容器，請改為提供 `image`（或 `runMode: 'run'`）。

`Privileged` 與引擎的 `defaultEnv` 在兩種模式下皆會套用。過去它們只會傳給 `exec` 而不套用於 `run`，導致相同的目標組態在沒有明確選擇模式的情況下表現出兩種不同行為。

### 建立新容器 {#creating-new-containers}

一般的 `$.docker({ image, ... })` 形式會執行單一附加式（attached）指令。它會轉發 `image`、`container`（名稱）、`volumes`、`workdir`、`user`、`env`、`ports`、`network`、`platform`、`pull`、`labels`、`entrypoint` 與 `privileged`。若需要獨立管理的服務，請呼叫無引數的 `$.docker()` 所回傳的流暢建構器：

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

`.start()` 會使用至今已設定的所有選項執行 `docker run -d`，接著同一個建構器即可對執行中的容器呼叫 `.exec()` 執行指令，或呼叫 `.stop()`、`.restart()`、`.remove()`。在您呼叫其中一個動作方法之前，系統不會實際執行任何操作——上述呼叫僅用於建置組態。

## 取消與擁有權 {#cancellation-and-ownership}

以下擁有權與協調（reconciliation）合約於 Xec 0.13.0 提供，較舊的 0.12.0 套件不提供此功能。

Run 模式會先建立容器、取得其完整不可變 ID，然後再於附加 stdout/stderr 的情況下啟動它。一般的處理程序控點會將該身分暴露為 `handle.resource`（`type: 'docker-container'`、`id`）。`handle.pid` 仍代表本機 Docker CLI 的 PID，而非容器內的處理程序。

逾時、`AbortSignal`、`handle.kill()` 與配接器處置（disposal）會同時等待本機傳輸與所擁有的容器結束。Xec 會檢查 Docker 的狀態，對仍在執行中的容器請求有限時間的停止，並在回傳前確認其已結束。停止操作會使用指定的訊號（預設為 SIGTERM），並給予 Docker 一秒鐘後升級訊號；SIGKILL 則沒有寬限期。清理動作共用單一 `managementTimeout` 預算（預設為 60 秒，當一般管理期限停用時亦適用）。無論是否使用 `nothrow`，失敗的狀態觀察、停止或移除操作仍會維持錯誤。指令逾時只會在上述確認完成後才轉為結束代碼 124。

`autoRemove: false` 會保留已停止的容器。當準入（admission）遭到中斷時，未啟動的容器會被移除，避免待啟動的容器逃脫取消控制。未獲確認的 `create` 絕不會授權啟動；其錯誤會回報所擁有的未啟動資源是否已被協調並移除，或是清理仍未獲得確認。被並行取代的名稱絕不會成為清理目標。

保留標籤 `sh.xec.execution` 會在建立前指派一組唯一的操作 UUID，且不能透過使用者選項傳入。若建立回應遺失，Xec 會在管理期限內協調該標籤、驗證完整 ID 與標籤，並僅移除仍未啟動的所屬容器。空的清單觀察結果並不能證明待處理請求永遠不會完成。若守護進程（daemon）無法使用、身分不明確、出現預期外的執行中資源或期限耗盡，系統會回傳明確的不確定狀態及後續檢查所需的標籤；絕不會誤認並接管鄰近資源。

Exec 模式針對的是生命週期不由 Xec 擁有的現有容器。停止本機傳輸並**不能**證明遠端指令已停止，且 Xec 絕不會為了取消 exec 而停止整個容器。若工作需要已確認的取消機制，請改用具備所需網路或磁碟區存取權限的自有 run 模式容器，而非在長期服務中使用 Shell 包裝函式。SSH 與 Kubernetes 各自保留其傳輸合約；它們不會繼承 Docker 的擁有權保證。

### 永續擁有權 {#durable-ownership}

請在執行前先將操作意圖持久化。將 `operationId` 設為該 UUID，並設定 `retry: { maxRetries: 0 }`。`onResource(resource, signal)` 會在建立前以守護進程身分等待一次，並在啟動前以完整容器 ID 再次等待。請將這兩個值都持久化到同一個日誌（journal）中。回呼拒絕（rejection）會阻止下一個效果發生；它所提供的 signal 會強制執行指令期限。

`ExecutionResource` 僅包含 `type`、`operationId`、`daemonId` 與選填的 `id`。請使用 `assertExecutionResource` 驗證已持久化的值。`inspectExecution(resource)` 為唯讀操作。`terminateExecution(resource)` 僅會停止並移除經驗證的所屬資源。兩者皆會驗證原生守護進程 ID；變更後的環境或無法連線的守護進程無法證明資源不存在。沒有完整 ID 的未確認建立作業，即使清單為空，其狀態仍屬未知。

`ExecutionOutcomeUnknownError` 帶有 `code: 'EXECUTION_OUTCOME_UNKNOWN'`、`kind: 'outcome-unknown'` 與強型別的資源證據。請保留該操作的生命週期圍欄（lifecycle fence）直到完成協調為止。一般 run 模式的正常回傳即代表已確認清理；搭配 `autoRemove: true` 時，所記錄的完整 ID 已不存在，無需再發出另一次檢查請求。

一個操作 ID 僅代表單次嘗試。準入控制與冪等重播屬於呼叫端永續日誌的職責，而非記憶體內快取的責任。系統會拒絕帶有明確操作 ID 的自動重試；另一次嘗試必須使用新的 ID 並確認前一次的結果。在現有容器內執行 exec 無法提供此擁有權合約。

對於受資源限制的工作，請使用不可變的本機映像檔 ID、`pull: 'never'` 以及 `resources: { cpus: 0.5, memoryBytes: 268435456, pidsLimit: 32 }`。這些設定會直接由一般 run 配接器強制執行，無需額外的 Docker 指令。

## 磁碟區管理 {#volume-management}

### 掛載磁碟區 {#mounting-volumes}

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

### 磁碟區操作 {#volume-operations}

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

## 網路組態 {#network-configuration}

### 網路模式 {#network-modes}

```typescript
// Host network
const hostNetwork = $.docker().ephemeral('nginx').network('host');

// Custom network
const customNetwork = $.docker().ephemeral('api').network('my-app-network');

// No network
const isolated = $.docker().ephemeral('tool').network('none');
```

### 網路管理 {#network-management}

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

## Docker Compose 整合 {#docker-compose-integration}

### 使用 Compose 專案 {#working-with-compose-projects}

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

目前 Compose 流暢 API 上尚未提供 `.scale(...)` 或 `.service(name)` 子目標——若有需要，請透過原始指令傳遞 `--scale` 來擴展規模（`` $.docker().run`compose -f docker-compose.yml up -d --scale worker=3` ``），一旦知道 Compose 為容器指派的名稱，即可像存取任何容器一樣，使用 `$.docker('<compose-project>_web_1')` 或 `$.docker().container(name)` 來存取單一服務。

## 容器生命週期 {#container-lifecycle}

### 生命週期管理 {#lifecycle-management}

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

流暢建構器上沒有 `.pause()`／`.unpause()` 方法——若有需要，請使用一般指令暫停容器：`` $.docker().run`pause my-app` ``。

### 優雅關機 {#graceful-shutdown}

`DockerAdapter.stopContainer(nameOrId, timeoutSeconds)` 與 `DockerContainer.stop(timeoutSeconds)` 接受一個選填的整數寬限間隔（0 至 600 秒）。設為零會要求 Docker 立即停止。省略此參數則保留 Docker 設定的預設值。配接器會將明確指定的寬限間隔加到其 `managementTimeout`（毫秒，預設 60,000）上，使其自身的請求期限不會中斷所要求的關機間隔。RPC 呼叫端必須為這兩個間隔加上傳輸開銷保留足夠的時間。
明確設定 `managementTimeout: 0` 會停用請求期限，但不會停用 Docker 本身的寬限間隔。

`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds })` 會在移除觀察到的不可變容器身分前套用相同的停止合約。傳輸失敗仍屬於未確認的結果：請在重試前先檢查狀態。停止屬於原生生命週期操作；它不會變更外部控制器的預期狀態（desired state）。當 Stack 仍宣告為執行中時，Omnitron 等控制器可能會再次啟動該容器。

### 健康檢查 {#health-checks}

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

## 映像檔管理 {#image-management}

### 建置映像檔 {#building-images}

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

`.execute()` 會執行建置並解析為建置完成的標籤。此處沒有逐層（per-layer）的進度回呼——`.progress()` 僅用於選擇建置期間要印出哪一種 Docker 輸出樣式（`auto`、`plain`、`tty`）。

### 映像檔操作 {#image-operations}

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

## 日誌記錄 {#logging}

```typescript
const container = $.docker().ephemeral('app').name('app');
await container.start();

// One-shot log retrieval
const logs = await container.logs({ tail: 50, timestamps: true });
console.log(logs);
```

流暢建構器上的 `.logs({ follow: true })` 仍會等待整個 `docker logs -f` 呼叫結束，而該呼叫永遠不會自行終止——因此它不適合用來追蹤日誌。若要在日誌到達時即時串流，請直接執行指令並交由 Xec 自身的串流機制處理：

```typescript
const container_name = 'app';
for await (const line of $`docker logs -f ${container_name}`) {
  console.log('LOG:', line);
}
```

統計資訊同樣沒有專用的 stats API——請以相同方式執行 `docker stats`：

```typescript
const container_name = 'app';
const stats = await $`docker stats --no-stream --format '{{json .}}' ${container_name}`.json();
console.log(stats);
```

## 進階容器選項 {#advanced-container-options}

暫時性建構器涵蓋了 `docker run` 所公開的大部分功能：資源限制、重啟策略與數個安全性相關旗標。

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

若要依標籤查詢容器，請使用一般指令——Xec 端沒有提供篩選建構器：`` $.docker().run`ps --filter label=com.example.app=web` ``。

## 錯誤處理 {#error-handling}

Docker 失敗時會擲出 `DockerError`（包含 `container`、`operation` 與 `originalError`），或者對於一般的 `container` 目標指令擲出 `CommandError`——兩者皆繼承自 `ExecutionError`，並帶有一個 `kind` 屬性供您分支處理，無需解析錯誤訊息：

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

## 實作細節 {#implementation-details}

Docker 配接器的實作分散在以下檔案中：
- `packages/core/src/adapters/docker/index.ts` — 主要配接器實作，加上底層 Compose／建置輔助工具
- `packages/core/src/adapters/docker/docker-fluent-api/` — 本頁各處展示的流暢 API（`ephemeral()`、`container()`、`build()`、`compose()`、`network()`、`volume()`、`swarm()`）
- `packages/core/src/adapters/docker/docker-api.ts` — `DockerContainer`，內部使用的較底層生命週期包裝器

## 另請參閱 {#see-also}

- [SSH 配接器](/zh-tw/docs/core/execution-engine/adapters/ssh-adapter)
- [Kubernetes 配接器](/zh-tw/docs/core/execution-engine/adapters/k8s-adapter)
- [串流](/zh-tw/docs/core/execution-engine/features/streaming)
