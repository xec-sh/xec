---
title: "비동기 패턴"
description: "Xec를 통한 동시성, 취소 및 의존성 스케줄링"
slug: "/ko/docs/scripting/patterns/async-patterns"
locale: "ko"
canonicalId: "scripting/patterns/async-patterns"
canonicalSha256: "2510fa2d4ac9b151"
---

# 명령 실행을 위한 비동기 패턴 {#async-patterns-for-command-execution}

Xec 명령은 await가 가능합니다. 프로세스 소유권 관리에는 실행 엔진을 사용하고, 결과를 조율할 때는 표준 프로미스 API를 사용하세요.

## 순차 실행과 병렬 실행 {#sequential-vs-parallel-execution}

### 순차 실행 {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
```

### 병렬 실행 {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm lint', 'pnpm typecheck'], {
  maxConcurrent: 2,
  timeout: 120_000,
});
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

### 순차 및 병렬 혼합 {#mixed-sequential-and-parallel}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .step('install', { run: 'pnpm install --frozen-lockfile' })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['test', 'lint'] })
  .run({}, { concurrency: 2 });
if (!result.success) process.exitCode = 1;
```

## 프로미스 제어 패턴 {#promise-control-patterns}

### 안정적인 실행을 위한 Promise.allSettled {#promiseallsettled-for-resilient-execution}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const outcomes = await Promise.allSettled(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`));
for (const [index, outcome] of outcomes.entries()) {
  if (outcome.status === 'fulfilled') console.log(hosts[index], outcome.value.stdout);
  else console.error(hosts[index], outcome.reason);
}
if (outcomes.some(outcome => outcome.status === 'rejected')) process.exitCode = 1;
```

이 패턴은 제출된 모든 작업이 완료될 때까지 기다립니다. `.nothrow()`를 사용하면 이행된(fulfilled) 프로미스에도 실패한 종료 코드가 포함될 수 있으므로 `result.ok`도 함께 확인하세요.

### 타임아웃을 위한 Promise.race {#promiserace-for-timeouts}

명령 제한 시간은 `.timeout()`을 통해 지정하세요. 타이머를 명령과 race하면 바깥쪽 프로미스만 결정되고 실제 명령은 계속 실행된 채 남게 됩니다.

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`.timeout('2m');
```

### 폴백 서버를 위한 Promise.any {#promiseany-for-fallback-servers}

읽기 작업은 중복 엔드포인트에 동시에 요청을 보낼 수 있습니다. 첫 번째 성공 결과를 받은 후에는 나머지 시도를 취소하고 종료를 대기하세요. 요청을 동시에 안전하게 실행할 수 있는 경우에만 이 패턴을 사용하세요.

```typescript
const endpoints = ['https://a.example.com/health', 'https://b.example.com/health'];
const controller = new AbortController();
const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
const requests = endpoints.map(async endpoint => {
  const response = await fetch(endpoint, { signal });
  if (!response.ok) throw new Error(`${endpoint} returned ${response.status}`);
  return response.text();
});
try {
  console.log(await Promise.any(requests));
} finally {
  controller.abort();
  await Promise.allSettled(requests);
}
```

## 동시성 제어 {#concurrency-control}

### 제한된 병렬 처리 {#limited-parallelism}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const commands = hosts.map(host => ({
  command: 'uptime',
  adapter: 'ssh' as const,
  adapterOptions: { type: 'ssh' as const, host, username: 'deploy' },
}));
const result = await $.parallel.settled(commands, { maxConcurrent: 2, timeout: 30_000 });
if (result.failed.length) throw new AggregateError(result.failed, 'Host checks failed');
```

### 배치 처리 {#batch-processing}

롤링 작업 큐에는 `maxConcurrent`를 사용하세요. 다음 그룹이 현재 그룹의 전체 결과에 의존할 때는 배치 장벽(barrier)이 유용합니다. 다른 그룹을 제출하기 전에 현재 그룹을 await하고 결과를 확인하세요.

## 비동기 이터레이터와 제너레이터 {#async-iterators-and-generators}

### 스트리밍 결과를 위한 비동기 제너레이터 {#async-generator-for-streaming-results}

```typescript
import { $ } from '@xec-sh/core';

async function* inspectHosts(hosts: string[]) {
  for (const host of hosts) {
    const result = await $.ssh(`deploy@${host}`)`uptime`.timeout('30s').nothrow();
    yield { host, result };
  }
}
for await (const { host, result } of inspectHosts(['web1.example.com'])) {
  console.log(host, result.ok);
}
```

### 진행률 업데이트를 위한 비동기 이터레이터 {#async-iterator-for-progress-updates}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`pnpm build`.timeout('5m')) {
  console.log(line);
}
```

이터레이터는 완성된 출력 줄을 방출합니다. 명령에서 발생한 예외는 소비자에게 그대로 전파됩니다.

## 이벤트 기반 비동기 패턴 {#event-driven-async-patterns}

### 장기 작업을 위한 Event Emitter {#event-emitter-for-long-operations}

Pipeline은 타입이 지정된 시작, 출력 및 완료 이벤트를 제공합니다. 태스크 진행 상황에는 옵저버를 사용하세요. 옵저버가 실패하면 Pipeline은 실행을 취소하고 프로미스를 거부합니다.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('build')
  .step('build', { run: 'pnpm build', timeout: 300_000 })
  .run({}, {
    onEvent(event) {
      if (event.type === 'step-output') process.stdout.write(event.text);
    },
  });
if (!result.success) process.exitCode = 1;
```

## 큐 관리 {#queue-management}

### 우선순위 큐 {#priority-queue}

유한한 작업 목록의 경우 `$.parallel`에 제출하기 전에 우선순위로 명령 설명을 정렬하세요. 스케줄러는 동시성 제한 내에서 전달 순서를 유지합니다. 이미 실행 중인 작업의 우선순위를 재조정하려면 애플리케이션별 스케줄링이 필요합니다.

## 비동기 조정 패턴 {#async-coordination-patterns}

### 리소스 제한을 위한 세마포어 {#semaphore-for-resource-limiting}

단일 리소스를 두고 경쟁하는 작업에는 하나의 스케줄러를 공유하세요. `$.parallel`을 별도로 호출하면 각각 독립적인 제한을 갖습니다. 프로세스 간 임계 구역에는 [Ops](../../ops/index.md)의 커널 기반 `withFileLock` 유틸리티를 사용할 수 있습니다.

### 장벽 동기화 {#barrier-synchronization}

여러 `dependsOn` 항목을 가진 Pipeline 단계는 해당 의존성들이 모두 성공적으로 완료된 후 실행 가능 상태가 됩니다. 실패가 발생하면 의존하는 작업은 건너뛰어지며 최종 결과에 그대로 표시됩니다.

## 비동기 파이프라인 {#async-pipelines}

### Pipeline 빌더 {#pipeline-builder}

명령 그래프에는 [Pipeline](../../ops/pipeline.md)을, 타입이 지정된 애플리케이션 데이터를 전달하는 태스크에는 [Workflow](../../ops/workflow.md)를 사용하세요. 둘 다 실행 전에 의존성을 검증합니다. 함수 콜백은 전달된 취소 시그널을 준수해야 합니다.

## 비동기 스트림 처리 {#async-stream-processing}

### 명령 출력용 변환 스트림 {#transform-stream-for-command-output}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';

await $`pnpm build`
  .timeout('5m')
  .stdout(createWriteStream('build.log', { mode: 0o600 }))
  .stderr(process.stderr);
```

로컬 어댑터는 쓰기 가능한 스트림의 배압(backpressure)과 완료를 준수합니다. 줄 단위 변환과 취소에 대해서는 [스트리밍](./streaming.md)을 참고하세요.

## 전체 비동기 워크플로 예제 {#complete-async-workflow-example}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('verify')
  .task('revision', async ctx => (await ctx.exec`git rev-parse HEAD`).stdout.trim())
  .task('test', async ctx => {
    ctx.log(`Testing ${String(ctx.taskOutput('revision'))}`);
    return ctx.exec`pnpm test`;
  }, { dependsOn: ['revision'], timeout: 300_000 })
  .run();
if (!result.success) process.exitCode = 1;
```
