---
sidebar_position: 5
title: "Docker Compose 整合"
description: "在 Xec 中使用 Docker Compose"
slug: "/zh-tw/docs/targets/docker/compose-integration"
locale: "zh-tw"
canonicalId: "targets/docker/compose-integration"
canonicalSha256: "0057409f76ec7dc7"
---

# Docker Compose 整合 {#docker-compose-integration}

## 概觀 {#overview}

Xec 透過流暢的 Docker API 與 Docker Compose 整合：`$.docker().compose(file?)` 會回傳一個繫結到選填 compose 檔案的 compose 控點（未指定檔案時，將套用 `docker compose` CLI 自身的探索規則）。所有操作都會透過 Shell 呼叫 `docker compose`，因此 CLI 支援的任何功能皆可使用。

## 取得 Compose 控點 {#getting-a-compose-handle}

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

`withEnv` 會將環境變數套用到每一個 Compose 指令。帶有不同數值的控點可以同時執行，且呼叫端處理程序的環境變數會予以保留。

建構器僅接收單一 compose 檔案。若需要 `-f file1 -f file2` 的覆寫疊加方式，請直接使用支援陣列的配接器：

```typescript
const compose = $.docker().compose();

const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.composeUp({ file: ['docker-compose.yml', 'docker-compose.override.yml'] });
```

## 啟動與停止服務 {#starting-and-stopping-services}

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

## 在服務中執行指令 {#executing-commands-in-services}

```typescript
const compose = $.docker().compose();

// Execute in a running service container
const result = await compose.exec('web', 'npm test');
console.log(result.stdout);

await compose.exec('api', 'python manage.py migrate');
```

若需要互動式工作階段或更多控制選項（使用者、工作目錄、串流），請直接使用 Docker 配接器以底層容器為目標：

```typescript
// Compose containers are named <project>-<service>-<index>
await $.docker({ container: 'myapp-web-1', user: 'node' })`npm run repl`.interactive();
```

## 日誌與狀態 {#logs-and-status}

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

若要即時追蹤日誌，請迭代指令的輸出：

```typescript
for await (const line of $`docker compose logs -f --tail 100 web`) {
  console.log(`[web] ${line}`);
}
```

## 擴展規模 {#scaling}

目前沒有專用的擴展方法——請使用 CLI 形式：

```typescript
await $`docker compose up -d --scale worker=5 --no-recreate`;
```

## 透過 Xec 目標進行組態 {#configuration-via-xec-targets}

由 Compose 管理的容器本質上也是一般的 Docker 容器，因此一旦進入執行狀態，即可將它們作為 Xec 目標來存取：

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

## CI/CD 範例 {#cicd-example}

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

## 相關文件 {#related-documentation}

- [Docker 目標概觀](./overview.md) - Docker 執行基礎
- [容器生命週期](./container-lifecycle.md) - 容器管理
- [磁碟區管理](./volume-management.md) - 磁碟區操作
- [網路組態](./networking.md) - Docker 網路
