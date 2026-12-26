---
sidebar_position: 3
title: "Docker ネットワーキング"
description: "Xec を用いたコンテナネットワーキングの設定と管理"
slug: "/ja/docs/targets/docker/networking"
locale: "ja"
canonicalId: "targets/docker/networking"
canonicalSha256: "0c2f10a6df9cbf8d"
---

# Docker ネットワーキング {#docker-networking}

ポート公開とネットワーク所属はどちらも `docker run` 実行時の関心事であるため、プレーンな `$.docker({...})` の exec/run 短縮記法ではなく、エフェメラルコンテナビルダーに配置されています。ネットワーク管理そのもの（`create`/`connect`/`disconnect`/`inspect`）は、`$.docker()` から生える専用のハンドルとして提供されます。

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

## ポート {#ports}

ポートを公開できるのはエフェメラルビルダーのみです。

```typescript
const web = $.docker().ephemeral('nginx:alpine').name('web');

web.ports(['80:80']);                        // host:container, raw -p syntax
web.ports(['127.0.0.1:8080:8080']);          // bind to one interface
web.ports(['9229:9229/udp']);                // protocol suffix
web.port(3000, 3000);                        // single mapping, same effect as ports(['3000:3000'])
web.port(5000, 5000, 'udp');
```

`.ports()` は生の文字列をそのまま `-p` に追加するため、ポート範囲（`'8000-8010:8000-8010'`）を含め、`docker run -p` フラグが受け付けるものはすべて動作します。`.port(host, container, protocol?)` は、よく使われる単一マッピング向けの型付きヘルパーです。

プレーンオブジェクトの短縮記法には同等の機能がありません。`$.docker({ image: 'nginx', ports: [...] })` は型レベル（`DockerEphemeralOptions`）では `ports` を受け付けますが、エンジンメソッドはそれを `docker run` に転送しません。`image`/`volumes`/`workdir`/`user` 以外の指定にはエフェメラルビルダーを使用してください。

## ネットワークの作成と管理 {#creating-and-managing-networks}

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

より低レベルなアダプタには、`labels` を除いた同じ作成・削除・一覧取得の操作があります。

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createNetwork('backend', { driver: 'bridge', internal: true });
const names = await docker.listNetworks();
await docker.removeNetwork('backend');
```

`createNetwork` は冪等です。まず `listNetworks()` を確認してその名前がすでに存在する場合は静かに返り、競合状態（race）をすり抜けた場合でもデーモン自身の "already exists" エラーを吸収します。

## 既存コンテナの別ネットワークへの接続 {#connecting-an-existing-container-to-another-network}

エフェメラルまたは永続コンテナは、`docker run` 時に指定されたネットワークにのみ参加します（すでに実行中のコンテナに対する `docker exec` ではデフォルトブリッジ以外はなし）。後から実行中のコンテナを別のネットワークに追加するには、`network.connect()` を使用します。

```typescript
await $.docker().network('app-network').create();
await $.docker().network('app-network').connect('db', { alias: ['database'] });
await $.docker().network('app-network').connect('app');

// Containers sharing a network resolve each other by name or alias
await $.docker('app')`ping -c 1 database`;
```

## コンテナのネットワーク状態の検査 {#inspecting-a-containers-network-state}

どちらのライフサイクルビルダーでも `.info()` を呼び出すと、`ip`（デフォルトネットワークのアドレス）と `networks`（コンテナが参加しているすべてのネットワーク名）が返されます。

```typescript
const info = await $.docker().container('app').info();
console.log(info?.ip, info?.networks);
```

## 関連トピック {#related-topics}

- [Docker 概要](./overview.md) - Docker の基本
- [コンテナライフサイクル](./container-lifecycle.md) - コンテナ管理
- [Compose 統合](./compose-integration.md) - マルチコンテナネットワーキング
- [ボリューム管理](./volume-management.md) - データ永続化
