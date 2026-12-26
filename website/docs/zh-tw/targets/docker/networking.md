---
sidebar_position: 3
title: "Docker 網路"
description: "使用 Xec 進行容器網路組態與管理"
slug: "/zh-tw/docs/targets/docker/networking"
locale: "zh-tw"
canonicalId: "targets/docker/networking"
canonicalSha256: "0c2f10a6df9cbf8d"
---

# Docker 網路 {#docker-networking}

連接埠發布（port publishing）與網路成員資格皆屬於 `docker run` 階段的設定，因此它們位於臨時容器建構器（ephemeral container builder）上，而非單純的 `$.docker({...})` exec/run 簡寫上。網路本身的管理操作（`create`/`connect`/`disconnect`/`inspect`）則是掛在 `$.docker()` 下的獨立控制代碼。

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

## 連接埠 {#ports}

只有臨時容器建構器能發布連接埠：

```typescript
const web = $.docker().ephemeral('nginx:alpine').name('web');

web.ports(['80:80']);                        // host:container, raw -p syntax
web.ports(['127.0.0.1:8080:8080']);          // bind to one interface
web.ports(['9229:9229/udp']);                // protocol suffix
web.port(3000, 3000);                        // single mapping, same effect as ports(['3000:3000'])
web.port(5000, 5000, 'udp');
```

`.ports()` 會將原始字串直接附加到 `-p` 參數後，因此任何 `docker run -p` 旗標接受的格式皆可使用，包含連接埠範圍（`'8000-8010:8000-8010'`）。`.port(host, container, protocol?)` 則是針對常見單一對應情況提供的型別化便利方法。

純物件簡寫沒有對應的等價功能——雖然 `$.docker({ image: 'nginx', ports: [...] })` 在型別層級（`DockerEphemeralOptions`）接受 `ports`，但引擎方法從未將它轉發給 `docker run`。若需使用超出 `image`/`volumes`/`workdir`/`user` 之外的設定，請改用臨時容器建構器。

## 建立與管理網路 {#creating-and-managing-networks}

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

較底層的配接器提供相同的建立、移除與列出操作，僅少了 `labels`：

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createNetwork('backend', { driver: 'bridge', internal: true });
const names = await docker.listNetworks();
await docker.removeNetwork('backend');
```

`createNetwork` 具備冪等性（idempotent）——它會先檢查 `listNetworks()`，若該名稱已存在便會靜默返回；即使在競爭條件下出現了 daemon 回報的 "already exists" 錯誤，也會將其吸收。

## 將現有容器連接至另一個網路 {#connecting-an-existing-container-to-another-network}

臨時容器或持久容器只會加入在 `docker run` 階段指定的網路（或者對於在已執行中容器上執行 `docker exec` 的情況，除了預設的 bridge 之外不會加入其他網路）。若要在事後將執行中的容器加入另一個網路，請使用 `network.connect()`：

```typescript
await $.docker().network('app-network').create();
await $.docker().network('app-network').connect('db', { alias: ['database'] });
await $.docker().network('app-network').connect('app');

// Containers sharing a network resolve each other by name or alias
await $.docker('app')`ping -c 1 database`;
```

## 檢查容器的網路狀態 {#inspecting-a-containers-network-state}

在任一生命週期建構器上呼叫 `.info()` 會回傳 `ip`（預設網路的位址）與 `networks`（容器所屬每個網路的名稱）：

```typescript
const info = await $.docker().container('app').info();
console.log(info?.ip, info?.networks);
```

## 相關主題 {#related-topics}

- [Docker 概覽](./overview.md) - Docker 基礎概念
- [容器生命週期](./container-lifecycle.md) - 容器管理
- [Compose 整合](./compose-integration.md) - 多容器網路
- [磁碟區管理](./volume-management.md) - 資料持久化
