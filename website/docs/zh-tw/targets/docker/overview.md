---
sidebar_position: 1
title: "Docker 目標概觀"
description: "容器命令執行、生命週期管理與 Docker 操作"
slug: "/zh-tw/docs/targets/docker/overview"
locale: "zh-tw"
canonicalId: "targets/docker/overview"
canonicalSha256: "b63a03b9dc78fd2a"
---

# Docker 目標概觀 {#docker-target-overview}

Docker 目標會在容器內部執行命令。Xec 會呼叫本地端的 `docker` CLI（位於 `packages/core/src/adapters/docker/`）——它沒有內建 Docker Engine API 用戶端——並在其上封裝了一套流暢的 API（`$.docker()`），用於容器生命週期、Compose、網路、磁碟區（volume）與映像檔管理。

```typescript
import { $ } from '@xec-sh/core';

await $.docker('my-app')`ls -la`;
```

## 目標組態 {#target-configuration}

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

## 容器執行 {#container-execution}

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

物件形式的目標會將宣告的建立選項轉發給 `docker run`，包含環境變數、連接埠、網路、平台、映像檔拉取、進入點（entrypoint）與標籤。`workingDir` 與 `workdir` 用於指定容器內的工作目錄。若將僅限建立時使用的選項傳遞給既有的容器，系統將會拒絕執行並附上說明。

## 流暢 API {#the-fluent-api}

不帶任何引數呼叫 `$.docker()` 會回傳完整的流暢 Docker API——涵蓋完整的建構器介面，而不僅止於快速執行捷徑：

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

關於完整的建構器介面（包含 `.ports()`、`.healthcheck()`、`.memory()`、生命週期勾點，以及持久性容器與臨時容器之間實際生效選項的差異——兩者並不共用相同的有效選項），請參閱[容器生命週期](./container-lifecycle.md)。

## Docker Compose {#docker-compose}

```typescript
const compose = $.docker().compose('docker-compose.yml');
await compose.up(true, true);       // detached, build first
await compose.exec('web', 'npm test');
await compose.down(true);           // also remove volumes
```

完整參考請見：[Compose 整合](./compose-integration.md)。

## 磁碟區與網路 {#volumes-and-networks}

```typescript
await $.docker().volume('app-data').create({ driver: 'local' });
await $.docker().network('app-network').create({ driver: 'bridge' });
await $.docker().network('app-network').connect('my-app', { alias: ['app', 'web'] });
```

將檔案傳入或傳出容器是透過 `docker cp` 執行，而非磁碟區 API：

```typescript
await $`docker cp ./data my-app:/app/data`;
await $`docker cp my-app:/app/logs ./logs`;
```

詳細資訊：[磁碟區管理](./volume-management.md)、[網路組態](./networking.md)。

## 映像檔管理 {#image-management}

```typescript
const docker = $.docker();

await docker.pull('node:22-alpine');
await docker.build('.', 'my-app:latest').execute();
console.log(await docker.images());
console.log(await docker.ps(true));   // true = include stopped
await docker.rm('old-container', true);
await docker.rmi('my-app:old');
```

## 配接器組態 {#adapter-configuration}

Docker 配接器的預設值應透過 `configure()` 進行一次性全域設定——請勿自行建構 `new DockerAdapter()`（該實例不會連結至 `$`）：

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

`defaultExecOptions.Env` 屬於備援預設值：針對同一個鍵名，串接呼叫 `.env(...)`（或在命令上直接設定 `env` 欄位）永遠會覆蓋它。當您首次針對尚未存在的容器名稱執行操作時，`autoCreate` 會自動建立並啟動一個免洗容器；若同時設定了 `autoRemove`，則會在 `dispose()` 時將其移除。

配接器永遠會呼叫本地的 `docker` 執行檔——它不會從這份組態中讀取 `socketPath`、`host`、`port` 或 `version`，因此這些欄位沒有任何作用。若要連線至遠端 daemon，請依照一般操作 `docker` 命令的方式組態（`DOCKER_HOST`、`docker context use`），而非透過 xec 設定。

### 事件 {#events}

```typescript
const adapter = $.getAdapter('docker');
adapter?.on('docker:run', (e) => console.log('run:', e.image, e.container));
adapter?.on('docker:exec', (e) => console.log('exec:', e.container, e.command));
adapter?.on('temp:cleanup', (e) => console.log('cleaned up:', e.path));
```

### 可用性檢查 {#availability}

```typescript
const available = await $.getAdapter('docker')?.isAvailable();
if (!available) {
  console.error('Docker is not available');
}
```

## 錯誤處理 {#error-handling}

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

## 最佳實務 {#best-practices}

1. **使用明確的映像檔標籤**，避免使用 `latest`
2. **以非 root 使用者身分執行容器**
3. **設定資源上限**以防止資源耗盡（在臨時容器建構器上使用 `memory()`/`cpus()`）
4. **為正式環境容器設定健康檢查**（在建構器上使用 `healthcheck()`）
5. **讓容器保持執行狀態**並使用 exec 執行重複命令——在既有的容器內執行命令可完全跳過容器啟動開銷，而臨時容器則會在每次呼叫時都付出啟動成本

## 延伸閱讀 {#related-documentation}

- [容器生命週期](./container-lifecycle.md) - 詳細的生命週期管理
- [Compose 整合](./compose-integration.md) - Docker Compose 用法
- [磁碟區管理](./volume-management.md) - 磁碟區操作
- [網路組態](./networking.md) - Docker 網路管理
- [Docker 配接器 API](../../core/execution-engine/adapters/docker-adapter.md) - API 參考文件
