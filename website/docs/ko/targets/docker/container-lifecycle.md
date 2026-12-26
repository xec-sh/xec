---
sidebar_position: 2
title: "Docker 컨테이너 수명 주기"
description: "Xec로 Docker 컨테이너 수명 주기 관리하기"
slug: "/ko/docs/targets/docker/container-lifecycle"
locale: "ko"
canonicalId: "targets/docker/container-lifecycle"
canonicalSha256: "7e49876a89e9b021"
---

# Docker 컨테이너 수명 주기 {#docker-container-lifecycle}

두 가지 플루언트 빌더가 컨테이너 수명 주기를 다룹니다: 이미 존재하는(또는 존재할) 컨테이너용 `$.docker().container(name)`과 이미지에서 새로 생성되는 컨테이너용 `$.docker().ephemeral(image)`입니다. 두 빌더 모두 인자 없이 `$.docker()`에서 시작하며 동일한 `start`/`stop`/`restart`/`remove`/`status`/`exec`/`info`/`isRunning`/`logs`/`waitForReady` 인터페이스를 구현하지만, 실제로 반영하는 옵션은 아래에서 설명하는 것처럼 서로 다릅니다.

```typescript
import { $ } from '@xec-sh/core';

const app = $.docker().container('my-app');
await app.start();
await app.exec`npm run migrate`;
await app.stop();
```

## 영구 컨테이너 {#persistent-containers}

`.container(name)`은 이름으로 컨테이너를 대상으로 지정합니다. `exec`/`run` 호출에 실제로 영향을 주는 세터(setter)는 `.workdir()`, `.user()`, `.env()`/`.addEnv()`, 그리고 `.lifecycle()`입니다:

```typescript
const app = $.docker()
  .container('my-app')
  .workdir('/app')
  .user('node')
  .env({ NODE_ENV: 'production' })
  .lifecycle({
    beforeStart: () => console.log('starting...'),
    afterStart: () => console.log('started'),
    beforeStop: () => console.log('stopping...'),
  });

await app.start();          // docker start (no-ops if already running)
await app.exec`npm test`;   // workdir/user/env above are applied here
await app.restart();
await app.stop();
await app.remove();         // stops first unless already stopped
```

`.labels()`, `.addLabel()`, `.command()` 및 `.entrypoint()`도 이 빌더에 존재하지만(임시 빌더와 공유하는 기본 클래스에서 상속됨), 영구 컨테이너에서는 아무런 효과가 없습니다 — `.exec()`/`.start()`/`.stop()` 중 어느 것도 이를 읽지 않습니다. 이 옵션들은 `.ephemeral()`에서만 의미가 있습니다.

## 임시 컨테이너 {#ephemeral-containers}

`.ephemeral(image)`는 `docker run` 호출을 구성합니다. 아래의 모든 세터가 실제 명령어에 전달됩니다:

```typescript
const worker = $.docker()
  .ephemeral('node:22-alpine')
  .name('build-worker')
  .env({ NODE_ENV: 'test' })
  .volume('./app', '/app')            // single bind mount, host, container, mode?
  .volumes(['npm-cache:/root/.npm'])  // more volumes, appended
  .ports(['3000:3000'])
  .network('app-network')
  .workdir('/app')
  .user('node')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost:3000/health'], {
    interval: '30s', timeout: '5s', retries: 3,
  })
  .pull();                            // pull the image before running

await worker.start();
```

`.name()`은 `.exec()`의 동작 방식에 영향을 줍니다. 이름이 지정되고 **동시에** 시작된 상태라면, 영구 빌더와 마찬가지로 `.exec()`/`.run`은 실행 중인 동일한 컨테이너 내부에서 exec를 수행합니다:

```typescript
const cache = $.docker().ephemeral('redis:alpine').name('cache').autoRemove();
await cache.start();
await cache.exec`redis-cli ping`;   // execs into the running `cache` container
await cache.exec`redis-cli ping`;   // same container again
await cache.stop();                 // also removes it (autoRemove)
```

`.start()`로 이름을 할당하기 전에는, 이름이 지정되지 않은 빌더의 `.exec()`가 매 호출마다 새 컨테이너를 띄우는 일회성 `docker run --rm ... sh -c '<command>'`를 실행합니다:

```typescript
const run = $.docker().ephemeral('node:22-alpine').volume('./app', '/app').workdir('/app');
await run.exec`npm test`;   // its own container, removed when it exits
await run.exec`npm test`;   // a *different* container, not the same one
```

반복적인 명령어 실행을 위해서는 `.start()`를 한 번 호출하세요. 이름이 지정되지 않은 서비스에는 `.build().name`을 통해 확인할 수 있는 생성된 이름이 할당됩니다. 이후의 실행과 정리는 해당 서비스를 대상으로 합니다. 이미 존재하지만 중지된 서비스에서 `.start()`를 호출하면 기록된 Docker ID를 시작합니다. 이름이 지정된 빌더는 `.exec()`를 실행하기 전에 해당 대상이 존재해야 합니다.

`status()`는 관찰된 Docker 상태를 보고합니다. 임시 빌더는 이미지에 정의된 상태 점검과 동적으로 할당된 포트를 포함하여 동일한 검사에서 `running`, `healthy` 및 게시된 `endpoints`를 도출합니다. 선택 사항인 `lifecycle({ healthCheck })` 콜백은 애플리케이션 준비 상태를 제공합니다. 인벤토리 읽기에 실패하거나 형식이 잘못된 응답을 받으면 거부(reject)됩니다. 존재하지 않음이 확인되면 `info() === null` 및 `isRunning() === false`가 생성됩니다.

## 명령어 실행 {#executing-commands}

두 빌더 모두 동일한 두 가지 호출 규칙을 제공합니다:

```typescript
const app = $.docker().container('my-app');

// Tagged template — returns a ProcessPromise (streaming, .pipe(), .nothrow(), ...)
await app.exec`npm run build`;
await app.run`npm run build`;        // .run is an alias for .exec

// String or argv array — returns Promise<ExecutionResult> directly
const result = await app.exec('npm run build');
const result2 = await app.exec(['npm', 'run', 'build']);
```

## 준비 상태 대기 {#waiting-for-readiness}

`.waitForReady(timeout?)`의 기본값은 30000ms입니다. 임시 빌더는 이미지에서 상속된 점검을 포함하여 실행 상태와 컨테이너 상태 점검을 관찰합니다. 제공된 수명 주기 `healthCheck` 콜백은 애플리케이션 준비 상태를 제공합니다. 상태 점검이 없는 컨테이너는 실행 중이 되면 준비된 것으로 간주됩니다. 영구 빌더는 실행 상태를 기다립니다.

저수준의 `DockerAdapter.waitForHealthy(container, timeout?)`는 더 엄격합니다 — `docker inspect`의 `State.Health.Status`를 직접 폴링하며 `"healthy"`일 때만 확인(resolve)됩니다. 컨테이너에(이미지에 설정되었거나 `runContainer`에 전달된) `HEALTHCHECK`가 없다면 상태 정보가 보고되지 않으며, 이 호출은 시간만 채우고 예외를 던집니다.

```typescript
const worker = $.docker().ephemeral('node:24-alpine').name('build-worker');
await worker.waitForReady(60000);

// Or, against the adapter directly, when you need the stricter check
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.waitForHealthy('my-app', 60000);
```

## 내부 어댑터 {#the-adapter-underneath}

이름이 지정된 `.exec()` 호출은 `$.getAdapter('docker')`를 통해 직접 접근할 수 있는 `DockerAdapter`를 사용합니다. 수명 주기 명령어는 구성된 호스트 실행 엔진과 어댑터와 동일한 컨테이너 ID 파서를 사용합니다. 체이닝 없이 일반 컨테이너 이름과 옵션 객체를 사용하는 더 저수준의 인터페이스이지만, 빌더에는 없는 `getStats()`와 결합된 `run` 대신 2단계 create/start 기능을 제공합니다.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createContainer({ name: 'db', image: 'postgres:16-alpine' });
await docker.startContainer('db');
// or in one call:
await docker.runContainer({ name: 'db', image: 'postgres:16-alpine', ports: ['5432:5432'] });

const names = await docker.listContainers(true);      // string[], true = include stopped
const info = await docker.inspectContainer('db');     // raw `docker inspect` JSON
await docker.stopContainer('db');
await docker.removeContainer('db', true);              // true = force
```

`getStats(container)`는 `docker stats --no-stream --format json <container>`에서 파싱된 JSON을 반환합니다 — 이는 CLI의 컨테이너별 플랫 라인(`CPUPerc`, `MemUsage`, `MemPerc`, `NetIO`, `BlockIO`, `PIDs` 및 `Container`/`ID`/`Name`)으로, 이미 사람이 읽을 수 있는 문자열 형식으로 포맷되어 있습니다. Docker Engine HTTP API의 중첩된 `cpu_stats`/`memory_stats`/`precpu_stats` 형태가 아니므로 결과에 대해 바이트 수준 계산을 수행할 필요 없이 필드를 그대로 읽으면 됩니다.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
const stats = await docker.getStats('db');
console.log(stats.CPUPerc, stats.MemUsage);
```

## 자동 생성 및 정리 {#auto-creation-and-cleanup}

`configure({ adapters: { docker: { autoCreate: {...} } } })`를 통해 한 번 구성하면([어댑터 구성](./overview.md#adapter-configuration) 참고), 아직 존재하지 않는 컨테이너 이름을 대상으로 첫 번째 exec를 실행할 때 `autoCreate.image`로부터 컨테이너를 투명하게 생성하고 시작하며, `autoCreate.autoRemove`가 설정된 경우 `dispose()`가 이 방식으로 생성된 모든 컨테이너를 제거합니다.

```typescript
// Dispose the adapter when its work is complete. Engine disposal also releases its adapters.
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.dispose();
```

## 오류 처리 {#error-handling}

중지 또는 제거가 거부되면 거부(reject)되며 호출자가 해당 실패 정보를 확인할 수 있습니다. `afterStop`은 중지가 승인되었거나 부재가 확인된 후에만 실행됩니다. 제거 작업은 변경 전에 불변 컨테이너 ID를 확인하고 이후 부재를 검증합니다. 동일한 이름으로 다른 컨테이너가 교체된 경우 이를 명시적으로 보고합니다.

```typescript
import { DockerError } from '@xec-sh/core';

try {
  await $.docker('missing-container')`echo hi`;
} catch (error) {
  if (error instanceof DockerError) {
    console.error(error.container, error.operation, error.message);
  }
}
```

`autoCreate`가 없는 exec 모드에서는 명령어 실행 전에 존재하지 않는 컨테이너가 거부됩니다. `.nothrow()`는 완료된 0이 아닌 명령어의 처리 방식만 변경할 뿐, 대상 확인 실패나 전송 실패를 인위적인 성공 결과로 변환하지 않습니다.

## 확인된 제거 {#confirmed-removal}

`DockerAdapter.removeContainer(nameOrId, force)`는 성공한 Docker 인벤토리를 기준으로 참조를 확인하고, 해당 불변 ID를 제거한 뒤, 확인(resolve)하기 전에 부재를 검증합니다. 이미 없는 컨테이너는 멱등적(idempotent) 성공으로 처리됩니다. 사용할 수 없는 데몬이나 권한 오류는 부재로 해석할 수 없습니다. 제거 도중 원래 이름을 다른 컨테이너가 대체하면 작업이 거부되며 대체된 컨테이너는 건드리지 않습니다. 호출자는 충돌하는 작업을 재시도하기 전에 인벤토리를 새로 고쳐야 합니다.

`main`에서 ID 검사는 컨테이너 이름과 전체 ID만 읽습니다. 다른 컨테이너의 쓰기 가능한 레이어가 제거되는 동안에도 Docker는 대상을 확인할 수 있습니다.

제거 전에 정상 종료(orderly shutdown)를 수행하려면 `removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds: 30 })`를 사용하세요. 두 단계 모두 동일한 불변 ID를 대상으로 합니다. 중지에 실패하면 제거가 수행되지 않습니다. 구성된 관리 명령어 타임아웃이 여전히 적용되므로, 유예 기간이 무제한 명령어를 허용하지는 않습니다. 기본값은 직접 제거이며, 두 번째 인자가 `true`일 때만 강제 제거됩니다.

## 취소 중 지속적 소유권 보장 {#durable-ownership-during-cancellation}

일회성 Docker 실행을 위해서는 안정적인 작업 UUID를 제공하고, 반환하기 전에 각 `onResource(resource, signal)` 콜백을 영속화하세요. Xec는 생성 전에 Docker 데몬과 작업 ID를 등록하고, 실행 전에 불변 컨테이너 ID를 등록합니다. 복구는 `inspectExecution`과 `terminateExecution`을 통해 동일한 ID를 사용하며, 원래 명령어를 반복하지 않습니다.

**미출시(unreleased) 소스 변경 사항:** Docker가 컨테이너를 생성했지만 응답이 유실된 경우, Xec는 시작되지 않은 컨테이너를 제거하기 전에 복구된 ID의 등록도 기다립니다. 생성 이후의 ID 기록에는 별도의 제한된 복구 시그널을 사용하므로, 명령어 취소가 정리 검증에 필요한 증거를 지우지 않습니다. 명령어의 중단된(aborted) 시그널로 대체하지 말고 콜백의 시그널을 존중하세요.

ID 기록이 실패하거나 제한 시간을 초과하면 실행은 알 수 없는 결과(unknown outcome) 상태로 남으며, 시작되지 않은 컨테이너는 조정을 위해 유지됩니다. 컨테이너가 시작되거나 조용히 제거되지 않습니다. 이전에 기록된 ID가 없는 빈 인벤토리만으로는 지연된 생성 요청이 절대 완료되지 않을 것임을 증명할 수 없습니다. 이러한 변경은 새로운 ID 유실 영수증이 생기는 것을 방지하며, 이전 릴리스에서 생성된 영수증에서 누락된 증명을 재구성할 수는 없습니다.

## 관련 주제 {#related-topics}

- [Docker 개요](./overview.md) - Docker 대상 기본 사항
- [Compose 통합](./compose-integration.md) - Docker Compose 지원
- [볼륨 관리](./volume-management.md) - 볼륨 관리하기
- [네트워킹](./networking.md) - 컨테이너 네트워킹
