---
sidebar_position: 4
title: "Docker ボリューム管理"
description: "Xec を使用した Docker ボリュームとファイル操作の管理"
slug: "/ja/docs/targets/docker/volume-management"
locale: "ja"
canonicalId: "targets/docker/volume-management"
canonicalSha256: "39d1fcc508e4057d"
---

# Docker ボリューム管理 {#docker-volume-management}

名前付きボリュームの管理（`create` / `remove` / `inspect`）は `$.docker()` から生えるハンドルとして提供されています。コンテナへのボリュームのバインドマウントは `docker run` 実行時の決定事項であり、エフェメラルビルダーやターゲット設定に属するもので、すでに実行中のコンテナへ後からアタッチできるものではありません。実行中のコンテナとのファイル転送は `docker cp` であり、ボリュームとは無関係です。

```typescript
import { $ } from '@xec-sh/core';

await $.docker().volume('app-data').create({ driver: 'local' });

await $.docker()
  .ephemeral('postgres:16-alpine')
  .name('db')
  .volume('app-data', '/var/lib/postgresql/data')
  .start();
```

## 名前付きボリューム {#named-volumes}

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

低レベルのアダプターでも同じ操作に加え、一覧取得（listing）を利用できます：

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createVolume('db-data', { driver: 'local' });
const names = await docker.listVolumes();       // string[]
await docker.removeVolume('db-data', true);      // true = force
```

## バインドマウント {#bind-mounts}

マウントはコンテナの作成時に設定するものであり、作成後には設定できません。Docker 自体に「実行中のコンテナにマウントをアタッチする」操作がないため、xec にもありません。エフェメラルコンテナの場合は次のように指定します：

```typescript
await $.docker()
  .ephemeral('node:22-alpine')
  .volume('./src', '/app/src', 'ro')     // host, container, mode?
  .volumes(['npm-cache:/root/.npm'])     // more mounts, appended; named volume or bind path
  .workdir('/app')
  .start();
```

または、プレーンオブジェクトのショートハンドを使用します（この形式から `docker run` に渡されるのは `volumes` / `workdir` / `user` のみです。[概要](./overview.md#container-execution)を参照してください）：

```typescript
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./src:/app/src:ro', 'npm-cache:/root/.npm'],
  workdir: '/app',
})`npm run build`;
```

あるいはターゲット設定に記述します：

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

`volumes` は `runMode: 'exec'`（`image` なしで `container` のみを設定した場合のデフォルト）では効果がありません。exec 時には新しいマウントをアタッチできるコンテナの作成が行われないためです。

## ファイルのコピー {#copying-files}

ボリュームベースのファイル API はなく、コピーは `docker cp` を通じて行われます：

```typescript
await $`docker cp ./config.json my-app:/app/config.json`;
await $`docker cp my-app:/app/logs ./logs`;
```

または同等のアダプターメソッドを使用します。こちらも同じ 3 つの引数を同じ順序で取ります：

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./config.json', 'my-app', '/app/config.json');
await docker.copyFromContainer('my-app', '/app/logs', './logs');
```

どちらの形式も、所有者（ownership）、パーミッションモード、圧縮のオプションは受け取りません。`docker cp` 自体にもそれらがないためです。コピー後に所有者を変更する必要がある場合は、続けて exec をチェーンしてください：

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./app.jar', 'java-app', '/app/app.jar');
await $.docker({ container: 'java-app', user: 'root' })`chown appuser:appuser /app/app.jar`;
```

## コンテナへのストリーミング {#streaming-into-a-container}

ディスク上のファイルになっていないデータを渡す場合は、`.with()` を通じてストリームを `stdin` にパイプします（専用の `.stdin()` チェーンメソッドはないため、汎用的なコマンドオプションの上書きを使用します）：

```typescript
import { createReadStream } from 'node:fs';

const stream = createReadStream('./large-file.dat');
await $.docker('processor').with({ stdin: stream })`cat > /tmp/input.dat`;
```

## プルーニング {#pruning}

```typescript
// docker system prune --force --volumes (stopped containers, unused networks,
// dangling images, and now unused volumes too)
await $.docker().prune(false, true);

// also remove all unused images, not just dangling ones
await $.docker().prune(true, true);
```

## 関連トピック {#related-topics}

- [Docker の概要](./overview.md) - Docker の基本
- [コンテナのライフサイクル](./container-lifecycle.md) - コンテナ管理
- [Compose 統合](./compose-integration.md) - マルチコンテナアプリ
- [ネットワーキング](./networking.md) - ネットワーク設定
