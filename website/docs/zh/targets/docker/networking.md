---
sidebar_position: 3
title: "Docker 网络"
description: "使用 Xec 配置与管理容器网络"
slug: "/zh/docs/targets/docker/networking"
locale: "zh"
canonicalId: "targets/docker/networking"
canonicalSha256: "0c2f10a6df9cbf8d"
---

# Docker 网络 {#docker-networking}

端口发布和网络成员身份都是 `docker run` 阶段的概念，因此它们位于临时容器构建器上，而不在普通的 `$.docker({...})` exec/run 简写形式上。网络管理本身（`create`/`connect`/`disconnect`/`inspect`）则是直接挂在 `$.docker()` 下的独立句柄。

```typescript
import { $ } from '@xec-sh/core';

await $.docker().network('app-network').create({ driver: 'bridge' });

await $.docker()
  .ephemeral('nginx:alpine')
  .name('web')
  .network('app-network')
  .ports(['80:80'])
  .start();
```

## 端口 {#ports}

只有临时容器构建器支持发布端口：

```typescript
const web = $.docker().ephemeral('nginx:alpine').name('web');

web.ports(['80:80']);                        // host:container, raw -p syntax
web.ports(['127.0.0.1:8080:8080']);          // bind to one interface
web.ports(['9229:9229/udp']);                // protocol suffix
web.port(3000, 3000);                        // single mapping, same effect as ports(['3000:3000'])
web.port(5000, 5000, 'udp');
```

`.ports()` 会将原始字符串直接附加到 `-p` 参数后，因此任何 `docker run -p` 标志接受的格式都适用，包括端口范围（`'8000-8010:8000-8010'`）。`.port(host, container, protocol?)` 则是针对常见单端口映射场景的类型化便捷方法。

普通对象简写没有等效功能——`$.docker({ image: 'nginx', ports: [...] })` 在类型层面上（`DockerEphemeralOptions`）接受 `ports`，但引擎方法从未将其转发给 `docker run`。对于超出 `image`/`volumes`/`workdir`/`user` 之外的配置，请使用临时容器构建器。

## 创建与管理网络 {#creating-and-managing-networks}

```typescript
const network = $.docker().network('app-network');

await network.create({
  driver: 'bridge',        // 'bridge' | 'host' | 'overlay' | 'macvlan' | 'none'
  subnet: '172.20.0.0/16',
  gateway: '172.20.0.1',
  ipRange: '172.20.1.0/24',
  attachable: true,
  internal: false,
  labels: { app: 'myapp' },
});

await network.connect('my-app', { alias: ['app', 'web'] });  // note: `alias`, singular field, array value
await network.connect('my-app', { ip: '172.20.0.5' });
await network.disconnect('my-app');
await network.disconnect('my-app', true);  // force

console.log(await network.inspect());      // raw `docker network inspect` JSON
console.log(await network.exists());
await network.remove();
```

更底层的适配器具有相同的创建/删除/列表操作，只是不包含 `labels`：

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createNetwork('backend', { driver: 'bridge', internal: true });
const names = await docker.listNetworks();
await docker.removeNetwork('backend');
```

`createNetwork` 是幂等的——它会先检查 `listNetworks()`，如果该名称已存在则静默返回；如果在竞态条件下仍然发生守护进程自身的“already exists”错误，也会将其忽略。

## 将已有容器连接到另一个网络 {#connecting-an-existing-container-to-another-network}

临时容器或持久容器仅在创建时加入 `docker run` 指定的网络（对于在已运行容器上执行 `docker exec`，则除了默认网桥之外不加入其他网络）。若要在之后将运行中的容器添加到另一个网络，请使用 `network.connect()`：

```typescript
await $.docker().network('app-network').create();
await $.docker().network('app-network').connect('db', { alias: ['database'] });
await $.docker().network('app-network').connect('app');

// Containers sharing a network resolve each other by name or alias
await $.docker('app')`ping -c 1 database`;
```

## 检查容器的网络状态 {#inspecting-a-containers-network-state}

在任一生命周期构建器上调用 `.info()` 都会返回 `ip`（默认网络的 IP 地址）和 `networks`（容器所在的所有网络名称）：

```typescript
const info = await $.docker().container('app').info();
console.log(info?.ip, info?.networks);
```

## 相关主题 {#related-topics}

- [Docker 概述](./overview.md) - Docker 基础知识
- [容器生命周期](./container-lifecycle.md) - 容器管理
- [Compose 集成](./compose-integration.md) - 多容器网络
- [卷管理](./volume-management.md) - 数据持久化
