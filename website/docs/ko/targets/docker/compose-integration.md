---
sidebar_position: 5
title: "Docker Compose 통합"
description: "Xec에서 Docker Compose 활용하기"
slug: "/ko/docs/targets/docker/compose-integration"
locale: "ko"
canonicalId: "targets/docker/compose-integration"
canonicalSha256: "0057409f76ec7dc7"
---

# Docker Compose 통합 {#docker-compose-integration}

## 개요 {#overview}

Xec는 플루언트 Docker API를 통해 Docker Compose와 통합됩니다. `$.docker().compose(file?)`는 선택적 compose 파일에 바인딩된 compose 핸들을 반환합니다(파일을 지정하지 않으면 `docker compose` CLI 자체의 탐색 규칙이 적용됩니다). 모든 작업은 `docker compose`를 셸로 호출하므로 CLI가 지원하는 모든 기능을 사용할 수 있습니다.

## Compose 핸들 가져오기 {#getting-a-compose-handle}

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

`withEnv`는 각 Compose 명령어에 환경 변수를 적용합니다. 서로 다른 값을 가진 핸들을 동시에 실행할 수 있으며, 호출 프로세스의 환경은 그대로 유지됩니다.

빌더는 단일 compose 파일만 받습니다. `-f file1 -f file2` 오버레이를 사용하려면 배열을 받는 어댑터를 직접 사용하십시오:

```typescript
const compose = $.docker().compose();

const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.composeUp({ file: ['docker-compose.yml', 'docker-compose.override.yml'] });
```

## 서비스 시작 및 중지 {#starting-and-stopping-services}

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

## 서비스에서 명령어 실행하기 {#executing-commands-in-services}

```typescript
const compose = $.docker().compose();

// Execute in a running service container
const result = await compose.exec('web', 'npm test');
console.log(result.stdout);

await compose.exec('api', 'python manage.py migrate');
```

대화형 세션이나 더 세밀한 제어(사용자, 작업 디렉터리, 스트리밍)가 필요하면 Docker 어댑터로 기본 컨테이너를 직접 대상으로 지정하십시오:

```typescript
// Compose containers are named <project>-<service>-<index>
await $.docker({ container: 'myapp-web-1', user: 'node' })`npm run repl`.interactive();
```

## 로그 및 상태 {#logs-and-status}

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

실시간으로 로그를 팔로우(follow)하려면 명령어 출력을 순회하십시오:

```typescript
for await (const line of $`docker compose logs -f --tail 100 web`) {
  console.log(`[web] ${line}`);
}
```

## 스케일링 {#scaling}

전용 scale 메서드는 없으므로 CLI 형식을 사용하십시오:

```typescript
await $`docker compose up -d --scale worker=5 --no-recreate`;
```

## Xec 타깃을 통한 구성 {#configuration-via-xec-targets}

Compose가 관리하는 컨테이너는 일반 Docker 컨테이너이므로 실행된 후에는 Xec 타깃으로 지정할 수 있습니다:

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

## CI/CD 예제 {#cicd-example}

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

## 관련 문서 {#related-documentation}

- [Docker 타깃 개요](./overview.md) - Docker 실행 기본 사항
- [컨테이너 수명 주기](./container-lifecycle.md) - 컨테이너 관리
- [볼륨 관리](./volume-management.md) - 볼륨 작업
- [네트워킹](./networking.md) - Docker 네트워킹
