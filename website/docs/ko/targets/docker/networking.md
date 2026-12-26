---
sidebar_position: 3
title: "Docker 네트워킹"
description: "Xec를 사용한 컨테이너 네트워킹 설정 및 관리"
slug: "/ko/docs/targets/docker/networking"
locale: "ko"
canonicalId: "targets/docker/networking"
canonicalSha256: "0c2f10a6df9cbf8d"
---

# Docker 네트워킹 {#docker-networking}

포트 게시(port publishing)와 네트워크 멤버십은 모두 `docker run` 시점의 관심사이므로 일반 `$.docker({...})` exec/run 단축 문법이 아니라 임시(ephemeral) 컨테이너 빌더에 위치합니다. 네트워크 관리 자체(`create`/`connect`/`disconnect`/`inspect`)는 `$.docker()`에서 파생되는 자체 핸들입니다.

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

## 포트 {#ports}

임시 컨테이너 빌더만 포트를 게시할 수 있습니다:

```typescript
const web = $.docker().ephemeral('nginx:alpine').name('web');

web.ports(['80:80']);                        // host:container, raw -p syntax
web.ports(['127.0.0.1:8080:8080']);          // bind to one interface
web.ports(['9229:9229/udp']);                // protocol suffix
web.port(3000, 3000);                        // single mapping, same effect as ports(['3000:3000'])
web.port(5000, 5000, 'udp');
```

`.ports()`는 원시 문자열을 `-p`에 그대로 추가하므로 포트 범위(`'8000-8010:8000-8010'`)를 포함해 `docker run -p` 플래그가 허용하는 모든 형식이 작동합니다. `.port(host, container, protocol?)`는 흔한 단일 매핑 사례를 위한 타입 지정 편의 메서드입니다.

일반 객체 단축 문법에는 이에 상응하는 동작이 없습니다. `$.docker({ image: 'nginx', ports: [...] })`는 타입 수준(`DockerEphemeralOptions`)에서 `ports`를 허용하지만 엔진 메서드가 이를 `docker run`으로 전달하지 않습니다. `image`/`volumes`/`workdir`/`user` 외의 설정에는 임시 컨테이너 빌더를 사용하세요.

## 네트워크 생성 및 관리 {#creating-and-managing-networks}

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

하위 수준 어댑터에도 `labels`를 제외한 동일한 생성/제거/조회 작업이 있습니다:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createNetwork('backend', { driver: 'bridge', internal: true });
const names = await docker.listNetworks();
await docker.removeNetwork('backend');
```

`createNetwork`는 멱등적(idempotent)입니다. 먼저 `listNetworks()`를 확인하여 해당 이름이 이미 존재하면 조용히 반환하며, 경합 상태(race)로 인해 데몬 자체의 "already exists" 오류가 발생하더라도 이를 무시합니다.

## 기존 컨테이너를 다른 네트워크에 연결하기 {#connecting-an-existing-container-to-another-network}

임시 또는 영구 컨테이너는 `docker run` 시점에 지정된 네트워크에만 참여합니다(또는 이미 실행 중인 컨테이너에 `docker exec`를 실행하는 경우 기본 bridge 외에는 참여하지 않음). 실행 중인 컨테이너를 나중에 다른 네트워크에 추가하려면 `network.connect()`를 사용하세요:

```typescript
await $.docker().network('app-network').create();
await $.docker().network('app-network').connect('db', { alias: ['database'] });
await $.docker().network('app-network').connect('app');

// Containers sharing a network resolve each other by name or alias
await $.docker('app')`ping -c 1 database`;
```

## 컨테이너의 네트워크 상태 검사하기 {#inspecting-a-containers-network-state}

두 수명 주기 빌더 모두에서 `.info()`를 호출하면 `ip`(기본 네트워크의 주소)와 `networks`(컨테이너가 속한 모든 네트워크 이름)를 반환합니다:

```typescript
const info = await $.docker().container('app').info();
console.log(info?.ip, info?.networks);
```

## 관련 주제 {#related-topics}

- [Docker 개요](./overview.md) - Docker 기본 사항
- [컨테이너 수명 주기](./container-lifecycle.md) - 컨테이너 관리
- [Compose 통합](./compose-integration.md) - 다중 컨테이너 네트워킹
- [볼륨 관리](./volume-management.md) - 데이터 영속성
