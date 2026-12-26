---
sidebar_position: 4
title: "Docker 卷管理"
description: "使用 Xec 管理 Docker 卷与文件操作"
slug: "/zh/docs/targets/docker/volume-management"
locale: "zh"
canonicalId: "targets/docker/volume-management"
canonicalSha256: "39d1fcc508e4057d"
---

# Docker 卷管理 {#docker-volume-management}

具名卷管理（`create`/`remove`/`inspect`）是从 `$.docker()` 获取的句柄操作。将卷绑定挂载到容器则是 `docker run` 阶段的行为——它属于临时容器构建器或目标配置，而不是可以附加到已运行容器上的操作。向运行中的容器传出或传入文件通过 `docker cp` 完成，与卷无关。

```typescript
import { $ } from '@xec-sh/core';

await $.docker().volume('app-data').create({ driver: 'local' });

await $.docker()
  .ephemeral('postgres:16-alpine')
  .name('db')
  .volume('app-data', '/var/lib/postgresql/data')
  .start();
```

## 具名卷 {#named-volumes}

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

底层的适配器提供了相同的操作，此外还支持列表查询：

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createVolume('db-data', { driver: 'local' });
const names = await docker.listVolumes();       // string[]
await docker.removeVolume('db-data', true);      // true = force
```

## 绑定挂载 {#bind-mounts}

挂载只能在创建容器时设置，不能在创建后添加——Docker 本身就没有“向运行中的容器附加挂载”的操作，因此 Xec 也没有。对于临时容器：

```typescript
await $.docker()
  .ephemeral('node:22-alpine')
  .volume('./src', '/app/src', 'ro')     // host, container, mode?
  .volumes(['npm-cache:/root/.npm'])     // more mounts, appended; named volume or bind path
  .workdir('/app')
  .start();
```

或者通过普通对象简写形式（只有 `volumes`/`workdir`/`user` 会通过该形式传递到 `docker run`——参见[概述](./overview.md#container-execution)）：

```typescript
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./src:/app/src:ro', 'npm-cache:/root/.npm'],
  workdir: '/app',
})`npm run build`;
```

或者在目标配置中设置：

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

对于 `runMode: 'exec'`（即只设置 `container` 而未设置 `image` 时的默认模式），`volumes` 不会产生任何效果——在 exec 时并没有可附加新挂载的容器创建过程。

## 复制文件 {#copying-files}

Xec 没有基于卷的文件 API；文件复制通过 `docker cp` 完成：

```typescript
await $`docker cp ./config.json my-app:/app/config.json`;
await $`docker cp my-app:/app/logs ./logs`;
```

或者使用等效的适配器方法，它们按相同顺序接受相同的三个参数：

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./config.json', 'my-app', '/app/config.json');
await docker.copyFromContainer('my-app', '/app/logs', './logs');
```

这两种形式都不接受属主、权限模式或压缩选项——`docker cp` 本身也不支持这些选项。如果需要在复制后修改属主，请在之后链式调用一次 exec：

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./app.jar', 'java-app', '/app/app.jar');
await $.docker({ container: 'java-app', user: 'root' })`chown appuser:appuser /app/app.jar`;
```

## 流式输入到容器 {#streaming-into-a-container}

对于并非磁盘上已有文件的数据，可以通过 `.with()` 将流接入 `stdin`（没有专用的 `.stdin()` 链式方法，因此需通过通用的命令选项覆盖接口传入）：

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

## 相关主题 {#related-topics}

- [Docker 概述](./overview.md) - Docker 基础知识
- [容器生命周期](./container-lifecycle.md) - 容器管理
- [Compose 集成](./compose-integration.md) - 多容器应用
- [网络](./networking.md) - 网络配置
