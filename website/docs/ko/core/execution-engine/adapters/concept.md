---
sidebar_label: "개념"
title: "어댑터 개념"
description: "Xec 환경 전반에서 공유되는 실행, 생명주기 및 결과 계약"
slug: "/ko/docs/core/execution-engine/adapters/concept"
locale: "ko"
canonicalId: "core/execution-engine/adapters/concept"
canonicalSha256: "087d05bf81a3238c"
---

# 어댑터 개념 {#adapter-concept}

어댑터는 실행 엔진을 특정 환경에 연결합니다. 명령은 공통의 결과, 취소 및 진단 계약을 유지하며, 각 어댑터는 대상 환경에 필요한 전송(transport)과 프로세스 생명주기를 소유합니다.

## 어댑터 시스템 아키텍처 {#adapter-system-architecture}

```mermaid
flowchart TD
    Engine["ExecutionEngine"] --> Base["Shared adapter contract"]
    Base --> Local["Local processes"]
    Base --> SSH["SSH sessions"]
    Base --> Docker["Docker workloads"]
    Base --> Kubernetes["Kubernetes workloads"]
```

## 기본 어댑터 클래스 {#base-adapter-class}

`BaseAdapter`는 구체적인 어댑터들이 공유하는 내부 구현입니다. 명령 기본값을 병합하고, 결과를 생성하며, 진단 정보의 민감 정보를 마스킹하고, 스트림 처리를 제공합니다. 공개 패키지는 엔진과 구체적인 어댑터 클래스를 내보냅니다. 일반적인 명령 실행을 위해서는 엔진을 설정해 사용하세요.

### 어댑터 설정 {#adapter-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  defaultTimeout: '30s',
  defaultCwd: process.cwd(),
  maxBuffer: 4 * 1024 * 1024,
});
const run = createCallableEngine(engine);
try {
  console.log(await run`node --version`.text());
} finally {
  await engine.dispose();
}
```

## 실행 생명주기 {#execution-lifecycle}

### 1. 어댑터 선택 {#1-adapter-selection}

대상 API나 명령의 타입이 지정된 어댑터 옵션을 사용해 환경을 선택합니다. 일반 `$` 명령은 로컬 어댑터를 사용합니다.

```typescript
import { $ } from '@xec-sh/core';

await $.ssh({ host: 'server', username: 'deploy' })`uname -s`;
await $.with({
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' },
})`uname -s`;
await $`node --version`;
```

### 2. 명령 준비 {#2-command-preparation}

명령별 설정값은 기본값을 재정의합니다. 설정 메서드는 요청된 설정이 적용되고 공유 어댑터 리소스를 유지하는 대상을 반환합니다.

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd(process.cwd()).env({ NODE_ENV: 'production' }).timeout('5m');
await build`npm run build`;
```

### 3. 실행 {#3-execution}

엔진은 명령, 인수 및 실행 옵션과 함께 선택된 어댑터를 호출합니다. 로컬 실행 파일의 경우 `shell: false`를 사용하면 인수가 개별 값으로 보존됩니다.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec(process.execPath, {
  args: ['--version'],
  shell: false,
  timeout: '5s',
});
console.log(result.text());
```

### 4. 결과 처리 {#4-result-processing}

완료된 모든 명령은 `ExecutionResult`를 반환합니다. `ok` 속성은 종료 코드와 종료 시그널을 모두 고려합니다.

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return { ok: result.ok, exitCode: result.exitCode, signal: result.signal, duration: result.duration };
}
console.log(summarize(await $`node --version`));
```

## 어댑터 유형 {#adapter-types}

### LocalAdapter {#localadapter}

로컬 어댑터는 운영체제 프로세스와 해당 표준 스트림을 소유합니다.

```typescript
import { $ } from '@xec-sh/core';
await $.local()`node --version`;
```

### SSHAdapter {#sshadapter}

SSH 대상은 연결 재사용, 검증된 호스트 신원, 파일 전송 및 터널을 지원합니다. 애플리케이션은 자격 증명과 호스트 검증 정책을 설정된 대상에 바인딩해야 합니다.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh({ host: 'server.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote`uname -s`;
```

### DockerAdapter {#dockeradapter}

컨테이너 대상은 기존 컨테이너 내부에서 명령을 실행합니다. 플루언트(fluent) Docker API는 서비스 생명주기 및 이미지 빌드 작업도 제공합니다.

```typescript
import { $ } from '@xec-sh/core';
await $.docker('app')`node --version`;
console.log(await $.docker().container('app').status());
```

### KubernetesAdapter {#kubernetesadapter}

파드(pod)와 함께 클러스터 컨텍스트 및 네임스페이스를 고정합니다. 파드 작업은 명령, 로그, 파일 복사 및 포트 포워딩 전반에서 해당 대상을 공유합니다.

```typescript
import { $ } from '@xec-sh/core';
const target = $.k8s({ pod: 'app-0', namespace: 'staging', context: 'staging' });
await target`node --version`;
console.log(await target.pod('app-0').logs({ tail: 20 }));
```

### 원격 Docker(SSH 조합을 통한 실행) {#remote-docker-via-ssh-composition}

원격 호스트의 SSH 대상을 통해 Docker 명령을 실행합니다.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh('deploy@server.example.com');
await remote`docker exec app node --version`;
```

## 공통 어댑터 기능 {#common-adapter-capabilities}

### 스트림 처리 {#stream-processing}

명령을 시작하기 전에 출력 콜백을 연결하세요. 프로미스는 여전히 `await`할 수 있으며 최종 실행 결과를 보존합니다.

```typescript
import { $ } from '@xec-sh/core';
await $`npm run build`.stdout(chunk => { process.stdout.write(chunk); });
```

### 민감 데이터 마스킹 {#sensitive-data-masking}

레이블이 지정되지 않은 출력에 나타날 수 있는 자격 증명을 등록하세요. 공유 경계는 진단 정보에서 등록된 값과 인식된 자격 증명 패턴을 마스킹합니다.

```typescript
import { registerSecret } from '@xec-sh/core';
const secret = process.env.SERVICE_TOKEN;
if (!secret || !registerSecret(secret)) throw new Error('A valid SERVICE_TOKEN is required');
```

### 타임아웃 처리 {#timeout-handling}

어댑터는 명령의 제한 시간, 취소 및 종료 보고를 소유합니다.

```typescript
import { $, ExecutionError } from '@xec-sh/core';
try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### 어댑터 이벤트 {#adapter-events}

엔진에서 타입이 지정된 이벤트를 구독합니다.

```typescript
import { $ } from '@xec-sh/core';
$.on('command:complete', event => {
  console.log(event.adapter, event.exitCode, event.duration);
});
$.on('ssh:disconnect', event => {
  console.error(event.host, event.reason);
});
await $`node --version`;
```

## 나만의 어댑터 만들기 {#creating-your-own-adapter}

공개 `registerAdapter` 메서드는 엔진의 어댑터 계약을 인수로 받습니다. `BaseAdapter`는 현재 내부 구현으로 남아 있으므로, 서드파티 구현이 보호된(protected) 동작을 상속하려면 공개 확장 계약이 필요합니다. 명령줄 클라이언트가 있는 대상이라면 기존 로컬 또는 SSH 실행 경로를 사용하세요. 패키지 내 새 어댑터는 공통 구현을 통해 취소, 정확한 명령 결과, 자격 증명 마스킹 및 소유 리소스 정리를 반드시 보존해야 합니다.

## 리소스 관리 {#resource-management}

### 연결 풀 {#connection-pools}

하나의 SSH 어댑터가 자체 연결 풀을 소유합니다. 호환되는 호스트, 계정 및 자격 증명 설정을 대상으로 하는 명령은 해당 풀을 재사용합니다. 엔진을 생성할 때 풀 제한을 설정하세요.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const engine = new ExecutionEngine({
  adapters: { ssh: { connectionPool: {
    enabled: true, maxConnections: 10, idleTimeout: 60_000, keepAlive: true,
  } } },
});
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

### 지연 초기화 {#lazy-initialization}

대상 컨텍스트를 생성하는 것은 작업의 목적지를 기술하는 일입니다. 연결은 명령이나 대상 작업이 시작될 때 획득됩니다. 모든 작업을 `await`한 다음 소유 엔진을 폐기(dispose)하여 전송 리소스가 닫히도록 하세요.

## 오류 처리 {#error-handling}

### 오류 유형 {#error-types}

복구 결정에는 내보내진 오류 클래스와 `ExecutionError.kind`를 사용하세요. 실행이 시작된 후 연결이 끊기면 원격 작업의 결과가 알 수 없는 상태(unknown outcome)가 될 수 있습니다.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';
try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode, error.stderr);
  else if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### 처리 전략 {#handling-strategies}

읽기 전용 준비 상태(readiness) 확인 명령은 공유된 제한적 재시도(bounded retry) API를 사용할 수 있습니다. 상태를 변경하는 작업은 다시 시도하기 전에 영속화된 결과를 먼저 확인하세요.

```typescript
import { $, retry } from '@xec-sh/core';
await retry(() => $`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`, {
  maxRetries: 3,
  isRetryable: result => [7, 22, 28].includes(result.exitCode),
});
```

## 성능 {#performance}

### 어댑터 메트릭 {#adapter-metrics}

엔진 이벤트에서 명령 측정값을 수집하고, SSH 메트릭 이벤트에서 풀 측정값을 수집하세요.

```typescript
import { $ } from '@xec-sh/core';
let completed = 0;
let totalDuration = 0;
$.on('command:complete', event => {
  completed++;
  totalDuration += event.duration;
  console.log({ completed, meanDuration: totalDuration / completed });
});
$.on('ssh:pool-metrics', event => { console.log(event.metrics); });
await $`node --version`;
```

### 최적화 {#optimizations}

엔진을 재사용하고, 가용 리소스에 맞게 병렬 처리를 제한하며, 출력을 선언된 버퍼 한도 내로 유지하세요. 애플리케이션의 상태 및 최신성 요구 사항상 재사용이 유효한 관측 결과만 캐시하세요.

## 결론 {#conclusion}

공통 실행 계약을 통해 애플리케이션은 환경을 선택하면서도 타입이 지정된 결과, 생명주기 소유권 및 진단 기능을 그대로 유지할 수 있습니다. 해당 계약을 통해 작업을 조합하고, 애플리케이션별 복구 로직은 애플리케이션 경계에 두세요.
