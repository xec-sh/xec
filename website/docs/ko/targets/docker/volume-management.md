---
sidebar_position: 4
title: "Docker 볼륨 관리"
description: "Xec으로 Docker 볼륨 및 파일 작업 관리하기"
slug: "/ko/docs/targets/docker/volume-management"
locale: "ko"
canonicalId: "targets/docker/volume-management"
canonicalSha256: "39d1fcc508e4057d"
---

# Docker 볼륨 관리 {#docker-volume-management}

명명된 볼륨(named volume) 관리(`create`/`remove`/`inspect`)는 `$.docker()`에서 제공되는 핸들입니다. 컨테이너에 볼륨을 바인드 마운트하는 것은 `docker run` 시점의 결정이며 — 이미 실행 중인 컨테이너에 연결할 수 있는 기능이 아니라 일회성(ephemeral) 빌더나 대상 구성에 속합니다. 실행 중인 컨테이너와 파일을 주고받는 전송은 볼륨과는 무관한 `docker cp`입니다.

```typescript
import { $ } from '@xec-sh/core';

await $.docker().volume('app-data').create({ driver: 'local' });

await $.docker()
  .ephemeral('postgres:16-alpine')
  .name('db')
  .volume('app-data', '/var/lib/postgresql/data')
  .start();
```

## 명명된 볼륨 {#named-volumes}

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

하위 수준 어댑터에도 목록 조회를 포함한 동일한 작업이 있습니다:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createVolume('db-data', { driver: 'local' });
const names = await docker.listVolumes();       // string[]
await docker.removeVolume('db-data', true);      // true = force
```

## 바인드 마운트 {#bind-mounts}

마운트는 이후가 아니라 컨테이너가 생성될 때 설정됩니다 — Docker 자체에도 "실행 중인 컨테이너에 마운트를 연결하는" 작업이 없으므로 xec에도 없습니다. 일회성 컨테이너의 경우:

```typescript
await $.docker()
  .ephemeral('node:22-alpine')
  .volume('./src', '/app/src', 'ro')     // host, container, mode?
  .volumes(['npm-cache:/root/.npm'])     // more mounts, appended; named volume or bind path
  .workdir('/app')
  .start();
```

또는 일반 객체 단축 표기법을 사용할 수 있습니다(이 형식에서는 `volumes`/`workdir`/`user`만 `docker run`에 전달됩니다 — [개요](./overview.md#container-execution) 참조):

```typescript
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./src:/app/src:ro', 'npm-cache:/root/.npm'],
  workdir: '/app',
})`npm run build`;
```

또는 대상 구성에서 설정할 수 있습니다:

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

`runMode: 'exec'`(`image` 없이 `container`만 설정된 경우의 기본값)에서는 `volumes`가 아무런 효과가 없습니다 — exec 시점에는 새 마운트를 연결할 컨테이너가 생성되지 않기 때문입니다.

## 파일 복사 {#copying-files}

볼륨 기반 파일 API는 없으며, 복사는 `docker cp`를 통해 이루어집니다:

```typescript
await $`docker cp ./config.json my-app:/app/config.json`;
await $`docker cp my-app:/app/logs ./logs`;
```

또는 동일한 세 개의 인자를 같은 순서로 받는 동등한 어댑터 메서드를 사용할 수 있습니다:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./config.json', 'my-app', '/app/config.json');
await docker.copyFromContainer('my-app', '/app/logs', './logs');
```

두 형식 모두 소유권, 모드 또는 압축 옵션을 받지 않습니다 — `docker cp`에도 해당 옵션이 없기 때문입니다. 복사 후 소유권을 변경해야 한다면 후속 exec를 체인으로 연결하세요:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./app.jar', 'java-app', '/app/app.jar');
await $.docker({ container: 'java-app', user: 'root' })`chown appuser:appuser /app/app.jar`;
```

## 컨테이너로 스트리밍 {#streaming-into-a-container}

디스크에 이미 파일로 존재하지 않는 데이터의 경우, `.with()`를 통해 `stdin`으로 스트림을 파이프하세요(전용 `.stdin()` 체인 메서드가 없으므로 일반 명령 옵션 재정의를 통해 전달합니다):

```typescript
import { createReadStream } from 'node:fs';

const stream = createReadStream('./large-file.dat');
await $.docker('processor').with({ stdin: stream })`cat > /tmp/input.dat`;
```

## 정리(Pruning) {#pruning}

```typescript
// docker system prune --force --volumes (stopped containers, unused networks,
// dangling images, and now unused volumes too)
await $.docker().prune(false, true);

// also remove all unused images, not just dangling ones
await $.docker().prune(true, true);
```

## 관련 주제 {#related-topics}

- [Docker 개요](./overview.md) - Docker 기초
- [컨테이너 생명주기](./container-lifecycle.md) - 컨테이너 관리
- [Compose 통합](./compose-integration.md) - 멀티 컨테이너 앱
- [네트워킹](./networking.md) - 네트워크 구성
