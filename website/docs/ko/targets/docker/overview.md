---
sidebar_position: 1
title: "Docker 타깃 개요"
description: "컨테이너 명령어 실행, 수명 주기 관리 및 Docker 작업"
slug: "/ko/docs/targets/docker/overview"
locale: "ko"
canonicalId: "targets/docker/overview"
canonicalSha256: "b63a03b9dc78fd2a"
---

# Docker 타깃 개요 {#docker-target-overview}

Docker 타깃은 컨테이너 내부에서 명령어를 실행합니다. Xec은 번들된 Docker Engine API 클라이언트를 사용하는 대신 로컬 `docker` CLI(`packages/core/src/adapters/docker/`)를 직접 호출하며, 그 위에 컨테이너 수명 주기, Compose, 네트워크, 볼륨 및 이미지를 다루는 플루언트(fluent) API(`$.docker()`)를 제공합니다.

```typescript
import { $ } from '@xec-sh/core';

await $.docker('my-app')`ls -la`;
```

## 타깃 구성 {#target-configuration}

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

## 컨테이너 실행 {#container-execution}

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

객체 형태의 타깃은 환경 변수, 포트, 네트워크, 플랫폼, 이미지 풀링(pull), 엔트리포인트 및 레이블을 포함해 선언된 생성 옵션을 `docker run`에 전달합니다. `workingDir` 및 `workdir`은 컨테이너 작업 디렉터리를 선택합니다. 이미 존재하는 컨테이너에 생성 전용 옵션을 전달하면 설명과 함께 거부됩니다.

## 플루언트 API {#the-fluent-api}

인자 없이 `$.docker()`를 호출하면 단순 exec 단축키가 아닌 전체 빌더 표면을 제공하는 플루언트 Docker API를 반환합니다.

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

전체 빌더 표면(`.ports()`, `.healthcheck()`, `.memory()`, 수명 주기 훅, 그리고 영구 컨테이너와 임시(ephemeral) 컨테이너에서 실제로 적용되는 옵션 차이—두 유형은 동일한 유효 옵션을 공유하지 않음)은 [컨테이너 수명 주기](./container-lifecycle.md)를 참조하세요.

## Docker Compose {#docker-compose}

```typescript
const compose = $.docker().compose('docker-compose.yml');
await compose.up(true, true);       // detached, build first
await compose.exec('web', 'npm test');
await compose.down(true);           // also remove volumes
```

전체 레퍼런스: [Compose 통합](./compose-integration.md).

## 볼륨 및 네트워크 {#volumes-and-networks}

```typescript
await $.docker().volume('app-data').create({ driver: 'local' });
await $.docker().network('app-network').create({ driver: 'bridge' });
await $.docker().network('app-network').connect('my-app', { alias: ['app', 'web'] });
```

컨테이너와의 파일 전송은 볼륨 API가 아니라 `docker cp`를 통해 이루어집니다.

```typescript
await $`docker cp ./data my-app:/app/data`;
await $`docker cp my-app:/app/logs ./logs`;
```

자세한 내용: [볼륨 관리](./volume-management.md), [네트워킹](./networking.md).

## 이미지 관리 {#image-management}

```typescript
const docker = $.docker();

await docker.pull('node:22-alpine');
await docker.build('.', 'my-app:latest').execute();
console.log(await docker.images());
console.log(await docker.ps(true));   // true = include stopped
await docker.rm('old-container', true);
await docker.rmi('my-app:old');
```

## 어댑터 구성 {#adapter-configuration}

Docker 어댑터 기본값은 `new DockerAdapter()`를 직접 생성하는 방식(해당 인스턴스는 `$`에 연결되지 않음)이 아니라 `configure()`를 통해 전역으로 한 번만 설정합니다.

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

`defaultExecOptions.Env`는 폴백으로 동작하므로, 체이닝된 `.env(...)`(또는 명령어의 raw `env` 필드)가 동일한 키에 대해 항상 우선 적용됩니다. `autoCreate`는 아직 존재하지 않는 컨테이너 이름을 대상으로 할 때 처음 한 번 일회용 컨테이너를 투명하게 생성 및 시작하며, `autoRemove`가 설정된 경우 `dispose()` 시 해당 컨테이너를 제거합니다.

어댑터는 항상 로컬 `docker` 바이너리를 호출하며, 이 구성에서 `socketPath`, `host`, `port` 또는 `version`을 읽지 않으므로 해당 필드는 아무런 영향을 미치지 않습니다. 원격 데몬에 연결하려면 xec을 통하지 않고 다른 `docker` 호출과 동일한 방식(`DOCKER_HOST`, `docker context use`)으로 구성하세요.

### 이벤트 {#events}

```typescript
const adapter = $.getAdapter('docker');
adapter?.on('docker:run', (e) => console.log('run:', e.image, e.container));
adapter?.on('docker:exec', (e) => console.log('exec:', e.container, e.command));
adapter?.on('temp:cleanup', (e) => console.log('cleaned up:', e.path));
```

### 가용성 확인 {#availability}

```typescript
const available = await $.getAdapter('docker')?.isAvailable();
if (!available) {
  console.error('Docker is not available');
}
```

## 오류 처리 {#error-handling}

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

## 모범 사례 {#best-practices}

1. `latest` 대신 **특정 이미지 태그 사용**
2. **루트가 아닌(non-root) 사용자**로 컨테이너 실행
3. 리소스 고갈을 방지하기 위해 **리소스 제한 설정** (임시 빌더의 `memory()`/`cpus()`)
4. 프로덕션 컨테이너에 **상태 검사(health check) 사용** (빌더의 `healthcheck()`)
5. **컨테이너를 실행 상태로 유지**하고 반복 명령어에는 exec 사용 — 기존 컨테이너에서 실행하면 컨테이너 시작 과정을 완전히 건너뛰는 반면, 임시 컨테이너는 호출할 때마다 시작 비용이 발생합니다.

## 관련 문서 {#related-documentation}

- [컨테이너 수명 주기](./container-lifecycle.md) - 상세한 수명 주기 관리
- [Compose 통합](./compose-integration.md) - Docker Compose 사용법
- [볼륨 관리](./volume-management.md) - 볼륨 작업
- [네트워킹](./networking.md) - Docker 네트워킹
- [Docker 어댑터 API](../../core/execution-engine/adapters/docker-adapter.md) - API 레퍼런스
