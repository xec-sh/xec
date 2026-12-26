---
title: "Docker 어댑터"
description: "Docker 컨테이너에서의 명령어 실행"
slug: "/ko/docs/core/execution-engine/adapters/docker-adapter"
locale: "ko"
canonicalId: "core/execution-engine/adapters/docker-adapter"
canonicalSha256: "401e33558fd97003"
---

# Docker 어댑터 {#docker-adapter}

Docker 어댑터는 전체 수명 주기 관리와 고급 기능을 갖춘 Docker 컨테이너 내 명령어 실행을 제공합니다.

## 개요 {#overview}

Docker 어댑터(`packages/core/src/adapters/docker/index.ts`)는 다음과 같은 컨테이너 명령어 실행 기능을 제공합니다:

- **컨테이너 수명 주기 관리** (생성, 시작, 중지, 제거)
- 다중 컨테이너 애플리케이션을 위한 **Docker Compose 통합**
- **볼륨 및 네트워크 관리**
- **로그 조회**
- **이미지 빌드 및 관리**
- **헬스 체크**

## 기본 사용법 {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing container — by name (shorthand) or options object
const container = $.docker('my-app');
// same as: $.docker({ container: 'my-app' })

const files = await container`ls -la /app`.text();
console.log(files);

// Execute in a new, one-off container from an image
const ephemeral = $.docker({
  image: 'node:18-alpine',
});

await ephemeral`npm --version`;
```

`$.docker(container)`/`$.docker(options)`는 모두 해당 컨테이너를 대상으로 하는 일반 `ExecutionEngine`을 반환하며, 다른 타깃과 동일한 체이닝 API를 제공합니다. 일회성 컨테이너는 기본적으로 명령어 종료 후 제거되며, `autoRemove: false`를 지정하면 검사를 위해 중지된 상태로 유지됩니다. 옵션 객체에는 이름, 포트, 볼륨, 네트워크, 레이블 및 엔트리포인트도 지정할 수 있습니다. 장기 실행 서비스와 리소스 제한에는 아래의 플루언트(fluent) 빌더를 사용하십시오.

## 컨테이너 구성 {#container-configuration}

### 기존 컨테이너에서 작업하기 {#working-with-existing-containers}

```typescript
// Connect to a running container
const existing = $.docker('web-server');

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/nginx/access.log`) {
  console.log(line);
}

// With a specific user
const asRoot = $.docker({
  container: 'database',
  user: 'root'
});
```

### 이미 존재하는 컨테이너에서 실행하기 {#running-in-a-container-that-already-exists}

`$.docker({ container })`는 `docker exec`를 실행하므로 컨테이너의 마운트, 네트워크 및 수명은 기존 설정을 그대로 따릅니다. 여기서 `volumes`는 무시되지 않고 거부됩니다. 마운트는 컨테이너가 생성될 때 고정되므로 이를 조용히 허용하면 호출자가 의도한 것과 다른 파일시스템을 대상으로 명령어가 실행될 수 있기 때문입니다. 이러한 마운트로 컨테이너를 생성하려면 `image`(또는 `runMode: 'run'`)를 지정하십시오.

`Privileged`와 엔진의 `defaultEnv`는 두 모드 모두에 적용됩니다. 이전에는 `exec`에는 전달되고 `run`에는 전달되지 않아 명시적으로 선택하지 않은 모드에 따라 동일한 타깃 구성이 서로 다르게 동작하는 문제가 있었습니다.

### 새 컨테이너 생성하기 {#creating-new-containers}

일반 `$.docker({ image, ... })` 형식은 연결된 단일 명령어를 실행합니다. 이는 `image`, `container`(이름), `volumes`, `workdir`, `user`, `env`, `ports`, `network`, `platform`, `pull`, `labels`, `entrypoint` 및 `privileged`를 전달합니다. 독립적으로 관리되는 서비스의 경우 인자 없이 `$.docker()`가 반환하는 플루언트 빌더를 사용하십시오:

```typescript
// Create a named container from an image
const newContainer = $.docker()
  .ephemeral('ubuntu:22.04')
  .name('temp-ubuntu')
  .command(['sleep', '3600']);

await newContainer.start();

// With environment variables
const withEnv = $.docker()
  .ephemeral('postgres:15')
  .name('test-db')
  .env({
    POSTGRES_USER: 'admin',
    POSTGRES_PASSWORD: 'secret',
    POSTGRES_DB: 'testdb'
  });

await withEnv.start();

// With port mapping (host:container)
const webApp = $.docker()
  .ephemeral('nginx:alpine')
  .name('web')
  .port(8080, 80)
  .port(8443, 443);

await webApp.start();
```

`.start()`는 지금까지 구성된 모든 설정으로 `docker run -d`를 실행하며, 이후 동일한 빌더에서 실행 중인 컨테이너에 `.exec()`로 명령어를 실행하거나 `.stop()`, `.restart()`, `.remove()`를 호출할 수 있습니다. 이들 중 하나를 호출하기 전까지는 아무것도 실행되지 않으며, 위 호출들은 구성을 누적하기만 합니다.

## 취소 및 소유권 {#cancellation-and-ownership}

다음 소유권 및 조정(reconciliation) 계약은 Xec 0.13.0에서 사용할 수 있습니다. 이전 0.12.0 패키지에서는 제공되지 않습니다.

실행(run) 모드는 먼저 컨테이너를 생성하여 변경 불가능한 전체 ID를 획득한 다음 stdout/stderr가 연결된 상태로 시작합니다. 일반 프로세스 핸들은 해당 식별자를 `handle.resource`(`type: 'docker-container'`, `id`)로 노출합니다. `handle.pid`는 컨테이너 프로세스가 아니라 로컬 Docker CLI를 식별합니다.

타임아웃, `AbortSignal`, `handle.kill()` 및 어댑터 해제는 로컬 전송과 소유한 컨테이너가 모두 종료될 때까지 대기합니다. Xec는 Docker의 상태를 확인하고, 아직 실행 중인 컨테이너에 대해 제한된 중지를 요청하며, 반환하기 전에 종료를 확인합니다. 중지는 요청된 시그널(기본값 SIGTERM)을 사용하며 Docker가 강제 종료로 에스컬레이션하기 전 1초의 유예 시간을 둡니다. SIGKILL에는 유예 시간이 없습니다. 정리는 단일 `managementTimeout` 예산(기본값 60초, 일반 관리 데드라인이 비활성화된 경우에도 사용됨)을 공유합니다. 상태 관찰, 중지 또는 제거 실패는 `nothrow`를 사용한 경우에도 오류로 유지됩니다. 명령어 타임아웃은 해당 확인 이후에만 종료 코드 124가 됩니다.

`autoRemove: false`는 중지된 컨테이너를 유지합니다. 시작이 승인되기 전에 중단된 경우 시작되지 않은 컨테이너는 제거되므로 대기 중이던 시작 작업이 취소를 빠져나갈 수 없습니다. 응답이 확인되지 않은(unacknowledged) `create`는 절대 시작을 승인하지 않으며, 해당 오류는 소유한 미시작 리소스가 조정되어 제거되었는지 아니면 정리가 확인되지 않았는지를 보고합니다. 동시에 다른 작업으로 교체된 이름은 절대 정리 대상이 되지 않습니다.

예약된 `sh.xec.execution` 레이블에는 생성 전 고유한 작업 UUID가 할당되며 사용자 옵션을 통해 전달할 수 없습니다. 생성 응답이 유실되면 Xec는 관리 데드라인 내에 해당 레이블을 조정하고, 전체 ID와 레이블을 검증한 뒤, 아직 시작되지 않은 소유 컨테이너만 제거합니다. 목록 조회 결과가 비어 있다고 해서 대기 중인 요청이 절대 완료되지 않음을 입증하지는 못합니다. 데몬을 사용할 수 없거나, 식별자가 모호하거나, 예기치 않게 실행 중인 리소스가 있거나, 데드라인이 소진된 경우 나중에 검사할 수 있도록 필요한 레이블과 함께 명시적 불확실성 오류를 반환하며, 인접한 다른 리소스를 임의로 선택하지 않습니다.

Exec 모드는 Xec가 수명을 소유하지 않는 기존 컨테이너를 대상으로 합니다. 로컬 전송을 중지하더라도 원격 명령어가 중지되었음이 **보장되지 않으며**, Xec는 exec 취소를 위해 전체 컨테이너를 중지하지 않습니다. 확실한 취소가 필요한 작업의 경우 장기 실행 서비스 내의 셸 래퍼 대신 필요한 네트워크 또는 볼륨 접근 권한을 갖춘 소유된 run 모드 컨테이너를 사용하십시오. SSH와 Kubernetes는 각자의 전송 계약을 유지하며 Docker의 소유권 보장을 획득하지 않습니다.

### 영속적 소유권 {#durable-ownership}

실행 전에 작업 의도를 영속화하십시오. `operationId`를 해당 UUID로 설정하고 `retry: { maxRetries: 0 }`을 지정합니다. `onResource(resource, signal)`은 생성 전 데몬 식별자와 함께, 그리고 시작 전 전체 컨테이너 ID와 함께 다시 한 번 await됩니다. 각 값을 동일한 저널에 영속화하십시오. 콜백이 거부(reject)되면 다음 효과가 방지되며, 전달된 signal은 명령어 데드라인을 강제합니다.

`ExecutionResource`는 `type`, `operationId`, `daemonId` 및 선택적 `id`만 포함합니다. 영속화된 값을 검증하려면 `assertExecutionResource`를 사용하십시오. `inspectExecution(resource)`는 읽기 전용입니다. `terminateExecution(resource)`는 검증된 소유 리소스만 중지하고 제거합니다. 둘 다 네이티브 데몬 ID를 검증하며, 컨텍스트가 변경되었거나 데몬에 연결할 수 없는 경우 부재를 입증할 수 없습니다. 전체 ID가 없는 미확인 생성 상태는 목록이 비어 있더라도 알 수 없음(unknown)으로 남습니다.

`ExecutionOutcomeUnknownError`는 `code: 'EXECUTION_OUTCOME_UNKNOWN'`, `kind: 'outcome-unknown'` 및 타입이 지정된 리소스 증거를 포함합니다. 조정이 끝날 때까지 작업의 수명 주기 펜스(fence)를 유지하십시오. 일반 run 모드가 반환되면 정리가 확인된 것이며, `autoRemove: true`인 경우 별도의 검사 요청 없이도 기록된 전체 ID가 존재하지 않음을 의미합니다.

작업 ID는 단일 시도를 식별합니다. 허용 여부 판단과 멱등성 재생은 인메모리 캐시가 아니라 호출자의 영속적 저널에 속합니다. 명시적 작업 ID가 지정된 자동 재시도는 거부됩니다. 다시 시도하려면 새 ID와 이전 결과에 대한 확인이 필요합니다. 기존 컨테이너 내부에서의 exec은 이러한 소유권 계약을 제공할 수 없습니다.

제약된 작업에는 변경 불가능한 로컬 이미지 ID, `pull: 'never'` 및 `resources: { cpus: 0.5, memoryBytes: 268435456, pidsLimit: 32 }`를 사용하십시오. 이러한 설정은 별도의 Docker 명령어 없이 일반 run 어댑터에 의해 강제됩니다.

## 볼륨 관리 {#volume-management}

### 볼륨 마운트 {#mounting-volumes}

```typescript
// Bind mount
const withBindMount = $.docker()
  .ephemeral('node:18')
  .volume('/local/path', '/container/path')
  .volume('/host/data', '/data', 'ro'); // read-only

// Named volume
const withNamedVolume = $.docker()
  .ephemeral('mysql:8')
  .volumes([
    'mysql-data:/var/lib/mysql',
    'mysql-config:/etc/mysql/conf.d'
  ]);
```

### 볼륨 작업 {#volume-operations}

```typescript
// Copy files to/from a container, via $.transfer's docker:// URLs
await $.transfer.copy('/local/config.json', 'docker://app:/app/config.json');
await $.transfer.copy('docker://app:/app/logs', '/local/backup/logs', { recursive: true });

// Create a named volume
await $.docker().volume('app-data').create();

// Check it exists / inspect it
const exists = await $.docker().volume('app-data').exists();
const info = await $.docker().volume('app-data').inspect();

// Remove a volume
await $.docker().volume('old-data').remove();
```

## 네트워크 구성 {#network-configuration}

### 네트워크 모드 {#network-modes}

```typescript
// Host network
const hostNetwork = $.docker().ephemeral('nginx').network('host');

// Custom network
const customNetwork = $.docker().ephemeral('api').network('my-app-network');

// No network
const isolated = $.docker().ephemeral('tool').network('none');
```

### 네트워크 관리 {#network-management}

```typescript
// Create a network
await $.docker().network('app-network').create({
  driver: 'bridge',
  subnet: '172.20.0.0/16',
  gateway: '172.20.0.1'
});

// Connect a running container to it
await $.docker().network('app-network').connect('web', {
  alias: ['web-service']
});

// Disconnect
await $.docker().network('app-network').disconnect('web');
```

## Docker Compose 통합 {#docker-compose-integration}

### Compose 프로젝트 작업 {#working-with-compose-projects}

```typescript
// $.docker() with no arguments returns the fluent API; .compose(file?) from there
const compose = $.docker().compose('docker-compose.yml').withProject('myapp');

// Start services
await compose.up(/* detached */ true, /* build */ true);

// Execute a command in a service
await compose.exec('web', 'npm run migrate');

// View logs
const webLogs = await compose.logs('web', /* follow */ false, /* tail */ 100);

// Stop services
await compose.down(/* removeVolumes */ true);
```

### Compose 작업 {#compose-operations}

```typescript
const compose = $.docker().compose('docker-compose.yml');

// Restart a service
await compose.restart('web');

// List running services
const running = await compose.ps();

// Build one or more services
await compose.build('web');
```

현재 compose 플루언트 API에는 `.scale(...)`이나 `.service(name)` 하위 타깃이 없습니다. 스케일링이 필요하면 원시 명령어로 `--scale`을 전달하고(`` $.docker().run`compose -f docker-compose.yml up -d --scale worker=3` ``), Compose가 컨테이너에 부여한 이름을 알고 나면 다른 컨테이너와 마찬가지로 `$.docker('<compose-project>_web_1')` 또는 `$.docker().container(name)`으로 단일 서비스에 접근하십시오.

## 컨테이너 수명 주기 {#container-lifecycle}

### 수명 주기 관리 {#lifecycle-management}

```typescript
const container = $.docker().ephemeral('app:latest').name('my-app');

// Start container
await container.start();

// Check status
const status = await container.status();
console.log(status.running, status.healthy);

// Restart
await container.restart();

// Remove
await container.remove();
```

플루언트 빌더에는 `.pause()`/`.unpause()`가 없습니다. 컨테이너를 일시 중지해야 할 경우 일반 명령어를 사용하십시오: `` $.docker().run`pause my-app` ``.

### 정상 종료 {#graceful-shutdown}

`DockerAdapter.stopContainer(nameOrId, timeoutSeconds)`와 `DockerContainer.stop(timeoutSeconds)`는 0에서 600초 사이의 선택적 정수 유예 기간을 받습니다. 0은 Docker에 즉시 중지하도록 요청합니다. 생략하면 Docker에 구성된 기본값이 유지됩니다. 어댑터는 명시적 유예 기간을 자체 `managementTimeout`(밀리초, 기본값 60,000)에 더하므로 자체 요청 데드라인이 요청된 종료 유예 기간을 중단시키지 않습니다. RPC 호출자는 두 간격과 전송 오버헤드를 모두 감당할 수 있는 충분한 시간을 허용해야 합니다. 명시적으로 `managementTimeout: 0`을 구성하면 요청 데드라인은 비활성화되지만 Docker 자체의 유예 기간은 비활성화되지 않습니다.

`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds })`는 관찰된 변경 불가능한 컨테이너 식별자를 제거하기 전에 동일한 중지 계약을 사용합니다. 전송 실패는 여전히 미확인 결과로 남으므로 재시도 전에 상태를 검사하십시오. 중지는 네이티브 수명 주기 작업이므로 외부 컨트롤러의 의도된 상태(desired state)를 변경하지 않습니다. Omnitron과 같은 컨트롤러는 스택이 실행 중으로 선언되어 있는 동안 컨테이너를 다시 시작할 수 있습니다.

### 헬스 체크 {#health-checks}

```typescript
const healthy = $.docker()
  .ephemeral('app')
  .name('app')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost/health'], {
    interval: '30s',
    timeout: '3s',
    retries: 3,
    startPeriod: '40s'
  });

await healthy.start();

// Wait for the container to be running and, since a healthcheck is
// configured, for it to report healthy
await healthy.waitForReady(60000);

// Check status directly
const status = await healthy.status();
if (!status.healthy) {
  console.error('Container unhealthy');
}
```

## 이미지 관리 {#image-management}

### 이미지 빌드 {#building-images}

```typescript
// Build from a Dockerfile
await $.docker()
  .build('./app', 'myapp:latest')
  .dockerfile('Dockerfile')
  .buildArg('NODE_VERSION', '18')
  .buildArg('ENV', 'production')
  .execute();

// Multi-stage build, targeting a specific stage
await $.docker()
  .build('.', 'app:prod')
  .dockerfile('Dockerfile.multi')
  .target('production')
  .execute();

// Control Docker's own build-progress output format
await $.docker()
  .build('.', 'app:dev')
  .progress('plain')
  .execute();
```

`.execute()`는 빌드를 실행하고 빌드된 태그로 resolve됩니다. 레이어별 진행률 콜백은 없으며, `.progress()`는 빌드 중 출력할 Docker 자체의 출력 형식(`auto`, `plain`, `tty`)만 선택합니다.

### 이미지 작업 {#image-operations}

```typescript
// Pull an image
await $.docker().pull('node:18-alpine');

// Tag and push, as plain docker commands — there's no dedicated wrapper
await $.docker().run`tag app:latest app:v1.0.0`;
await $.docker().run`push myregistry.com/app:latest`;

// Remove an image
await $.docker().rmi('old-app:v0.9.0');

// List images
const images = await $.docker().images();
```

## 로깅 {#logging}

```typescript
const container = $.docker().ephemeral('app').name('app');
await container.start();

// One-shot log retrieval
const logs = await container.logs({ tail: 50, timestamps: true });
console.log(logs);
```

플루언트 빌더의 `.logs({ follow: true })`는 자체적으로 종료되지 않는 `docker logs -f` 호출 전체를 여전히 대기하므로 실시간 팔로우(follow)에는 적합하지 않습니다. 로그가 도착하는 대로 스트리밍하려면 명령어를 직접 실행하고 Xec 자체의 스트리밍으로 처리하십시오:

```typescript
const container_name = 'app';
for await (const line of $`docker logs -f ${container_name}`) {
  console.log('LOG:', line);
}
```

통계(stats) 역시 전용 API가 없으므로 동일한 방식으로 `docker stats`를 실행하십시오:

```typescript
const container_name = 'app';
const stats = await $`docker stats --no-stream --format '{{json .}}' ${container_name}`.json();
console.log(stats);
```

## 고급 컨테이너 옵션 {#advanced-container-options}

임시(ephemeral) 빌더는 `docker run`이 노출하는 대부분의 기능(리소스 제한, 재시작 정책 및 몇 가지 보안 관련 플래그)을 지원합니다.

```typescript
const configured = $.docker()
  .ephemeral('app')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .privileged(false)
  .capAdd(['NET_ADMIN'])
  .capDrop(['ALL'])
  .labels({
    'com.example.app': 'web',
    'com.example.version': '1.0.0'
  });
```

레이블로 컨테이너를 조회할 때는 일반 명령어를 사용하십시오. Xec 측 필터 빌더는 없습니다: `` $.docker().run`ps --filter label=com.example.app=web` ``.

## 오류 처리 {#error-handling}

Docker 실패 시 `DockerError`(`container`, `operation` 및 `originalError` 포함) 또는 일반 `container` 대상 명령어의 경우 `CommandError`가 발생합니다. 두 오류 모두 `ExecutionError`를 확장하며 메시지를 파싱하는 대신 분기 처리에 사용할 수 있는 `kind`를 제공합니다:

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const container = $.docker('app');

try {
  await container`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Container does not exist');
    } else if (error.kind === 'connection-refused') {
      console.error('Docker daemon not accessible');
    }
  }
}
```

## 구현 세부 정보 {#implementation-details}

Docker 어댑터는 다음 파일들에 걸쳐 구현되어 있습니다:
- `packages/core/src/adapters/docker/index.ts` — 메인 어댑터 구현 및 저수준 compose/build 헬퍼
- `packages/core/src/adapters/docker/docker-fluent-api/` — 이 페이지 전반에 표시된 플루언트 API (`ephemeral()`, `container()`, `build()`, `compose()`, `network()`, `volume()`, `swarm()`)
- `packages/core/src/adapters/docker/docker-api.ts` — 내부적으로 사용되는 저수준 수명 주기 래퍼 `DockerContainer`

## 참고 항목 {#see-also}

- [SSH 어댑터](/ko/docs/core/execution-engine/adapters/ssh-adapter)
- [Kubernetes 어댑터](/ko/docs/core/execution-engine/adapters/k8s-adapter)
- [스트리밍](/ko/docs/core/execution-engine/features/streaming)
