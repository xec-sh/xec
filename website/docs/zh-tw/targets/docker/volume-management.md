---
sidebar_position: 4
title: "Docker 磁碟區管理"
description: "使用 Xec 管理 Docker 磁碟區與檔案操作"
slug: "/zh-tw/docs/targets/docker/volume-management"
locale: "zh-tw"
canonicalId: "targets/docker/volume-management"
canonicalSha256: "39d1fcc508e4057d"
---

# Docker 磁碟區管理 {#docker-volume-management}

具名磁碟區（named volume）的管理（`create`／`remove`／`inspect`）是掛在 `$.docker()` 上的控制代碼功能。將磁碟區綁定掛載（bind-mount）進容器則是 `docker run` 時的決定——它屬於暫時性建構器或目標組態的一部分，無法事後附加到執行中的容器上。與執行中容器之間的檔案傳輸是透過 `docker cp`，與磁碟區無關。

```typescript
import { $ } from '@xec-sh/core';

await $.docker().volume('app-data').create({ driver: 'local' });

await $.docker()
  .ephemeral('postgres:16-alpine')
  .name('db')
  .volume('app-data', '/var/lib/postgresql/data')
  .start();
```

## 具名磁碟區 {#named-volumes}

```typescript
const vol = $.docker().volume('app-data');

await vol.create({
  driver: 'local',
  labels: { app: 'myapp', env: 'production' },
  driverOpts: { type: 'nfs', o: 'addr=10.0.0.1,rw', device: ':/data' },
});

console.log(await vol.exists());
console.log(await vol.inspect());   // raw `docker volume inspect` JSON
await vol.remove();                 // add `true` to force-remove even if in use
```

較底層的轉接器提供相同操作，外加列表功能：

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createVolume('db-data', { driver: 'local' });
const names = await docker.listVolumes();       // string[]
await docker.removeVolume('db-data', true);      // true = force
```

## 綁定掛載 {#bind-mounts}

掛載是在容器建立時設定的，無法事後補上——Docker 本身沒有「將掛載附加到執行中容器」的操作，因此 xec 也沒有。針對暫時性容器：

```typescript
await $.docker()
  .ephemeral('node:22-alpine')
  .volume('./src', '/app/src', 'ro')     // host, container, mode?
  .volumes(['npm-cache:/root/.npm'])     // more mounts, appended; named volume or bind path
  .workdir('/app')
  .start();
```

或者使用一般物件簡寫形式（此形式僅有 `volumes`／`workdir`／`user` 會傳遞至 `docker run`——請參閱[概觀](./overview.md#container-execution)）：

```typescript
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./src:/app/src:ro', 'npm-cache:/root/.npm'],
  workdir: '/app',
})`npm run build`;
```

或在目標組態中設定：

```yaml
targets:
  containers:
    app:
      container: my-app
      image: node:22-alpine
      runMode: run
      volumes:
        - app-data:/data
        - ./config:/app/config:ro
```

當 `runMode: 'exec'`（僅設定 `container` 而未設定 `image` 時的預設值）時，`volumes` 不會產生任何作用——在 exec 當下沒有新容器可供附加新的掛載。

## 複製檔案 {#copying-files}

Xec 沒有基於磁碟區的檔案 API；複製檔案是透過 `docker cp` 進行：

```typescript
await $`docker cp ./config.json my-app:/app/config.json`;
await $`docker cp my-app:/app/logs ./logs`;
```

或使用對等的轉接器方法，兩者依相同順序接受相同的三個參數：

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./config.json', 'my-app', '/app/config.json');
await docker.copyFromContainer('my-app', '/app/logs', './logs');
```

這兩種寫法都不接受擁有權、權限模式或壓縮選項——`docker cp` 本身也沒有這些選項。若在複製後需要變更擁有權，請接續執行一次 exec：

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./app.jar', 'java-app', '/app/app.jar');
await $.docker({ container: 'java-app', user: 'root' })`chown appuser:appuser /app/app.jar`;
```

## 串流寫入容器 {#streaming-into-a-container}

對於尚未落盤成檔案的資料，請透過 `.with()` 將串流導入 `stdin`（系統沒有專屬的 `.stdin()` 鏈式方法，因此需透過通用的命令選項覆寫傳入）：

```typescript
import { createReadStream } from 'node:fs';

const stream = createReadStream('./large-file.dat');
await $.docker('processor').with({ stdin: stream })`cat > /tmp/input.dat`;
```

## 清理 {#pruning}

```typescript
// docker system prune --force --volumes (stopped containers, unused networks,
// dangling images, and now unused volumes too)
await $.docker().prune(false, true);

// also remove all unused images, not just dangling ones
await $.docker().prune(true, true);
```

## 相關主題 {#related-topics}

- [Docker 概觀](./overview.md) - Docker 基礎
- [容器生命週期](./container-lifecycle.md) - 容器管理
- [Compose 整合](./compose-integration.md) - 多容器應用程式
- [網路](./networking.md) - 網路組態
