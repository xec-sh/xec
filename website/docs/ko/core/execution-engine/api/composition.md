---
title: "조합"
description: "실행 기본 요소를 조합하여 워크플로를 구축하는 방법"
slug: "/ko/docs/core/execution-engine/api/composition"
locale: "ko"
canonicalId: "core/execution-engine/api/composition"
canonicalSha256: "938ff5fc2ee2c370"
---

# 조합 {#composition}

조합(Composition)을 사용하면 단순하고 재사용 가능한 컴포넌트를 결합하여 정교한 자동화 패턴의 복잡한 실행 워크플로를 구축할 수 있습니다.

## 개요 {#overview}

타입이 지정된 대상 컨텍스트, 지연 명령(lazy command), 파이프 및 제한된 병렬 배치를 조합할 수 있습니다. 의존성이 있는 워크플로에는 Xec 작업을 재사용하세요. 아래의 각 예제에서는 필요한 입력값을 자체적으로 정의합니다.

## 함수 조합 {#function-composition}

### 기본 조합 {#basic-composition}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function production(engine: CallableExecutionEngine) {
  return engine.env({ NODE_ENV: 'production' }).timeout('2m');
}
await production($)`pnpm build`;
```

### 명령 팩토리 {#command-factories}

```typescript
// Create reusable command factories
function createBuildCommand(env: string) {
  return $`npm run build`
    .env({ NODE_ENV: env })
    .timeout(60000)
    .cwd('/app');
}

// Use factories
await createBuildCommand('production');
await createBuildCommand('staging');

// Parameterized factories
function createDeployCommand(options: {
  environment: string;
  region: string;
  version: string;
}) {
  return $`deploy.sh`
    .env({
      ENVIRONMENT: options.environment,
      AWS_REGION: options.region,
      VERSION: options.version
    })
    .timeout(300000);
}
```

## 파이프라인 조합 {#pipeline-composition}

### 선형 파이프라인 {#linear-pipelines}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(input: string) {
  let pipeline: ProcessPromise = $.with({ stdin: input })`jq '.items[] | select(.active)'`;
  pipeline = pipeline.pipe($`jq -s length`);
  return pipeline.json<number>();
}

console.log(await runPipeline(JSON.stringify({ items: [{ active: true }] })));
```

### 분기 파이프라인 {#branching-pipelines}

```typescript
import { $ } from '@xec-sh/core';

const input = JSON.stringify({ items: [1, 2, 3] });
const [formatted, count] = await Promise.all([
  $.with({ stdin: input })`jq .`.text(),
  $.with({ stdin: input })`jq '.items | length'`.json<number>(),
]);
console.log(formatted, count);
```

## 병렬 조합 {#parallel-composition}

### 동시 실행 {#concurrent-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const servers = ['web-1.example.com', 'web-2.example.com'];
const probes = servers.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow());
const outcomes = await parallel(probes, { maxConcurrent: 3 });
outcomes.results.forEach((result, index) => console.log(servers[index], result));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Service checks failed');
```

### 팬아웃/팬인 {#fan-outfan-in}

```typescript
import { $, parallel, type ProcessPromise } from '@xec-sh/core';

async function sumBatches(values: number[]) {
  const batches: ProcessPromise[] = [];
  for (let offset = 0; offset < values.length; offset += 10) {
    batches.push($.with({ stdin: JSON.stringify(values.slice(offset, offset + 10)) })`jq add`);
  }
  const outcomes = await parallel(batches, { maxConcurrent: 4 });
  if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Batch failed');
  return outcomes.succeeded.reduce((total, result) => total + result.json<number>(), 0);
}

console.log(await sumBatches([1, 2, 3]));
```

## 순차 조합 {#sequential-composition}

### 순서가 지정된 작업 {#ordered-operations}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

### 의존성 작업 {#dependent-operations}

```typescript
import { $ } from '@xec-sh/core';

const revision = (await $`git rev-parse HEAD`.text()).trim();
await $`pnpm build`.env({ SOURCE_REVISION: revision });
await $`pnpm test`;
```

## 조건부 조합 {#conditional-composition}

### 런타임 분기 {#runtime-branching}

```typescript
import { $ } from '@xec-sh/core';

async function check(options: { build: boolean; integration: boolean }) {
  if (options.build) await $`pnpm build`;
  await $`pnpm test:unit`;
  if (options.integration) await $`pnpm test:integration`;
}
await check({ build: true, integration: process.env.CI === 'true' });
```

### 전략 패턴 {#strategy-pattern}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type Target = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;
const inspect = (target: Target) => target`node --version`.text();

console.log(await inspect($.local()));
console.log(await inspect($.ssh({ host: 'worker.example.com', username: 'deploy' })));
console.log(await inspect($.docker('worker')));
```

## 고차 조합 {#higher-order-compositions}

### 명령 데코레이터 {#command-decorators}

```typescript
import { $ } from '@xec-sh/core';

async function measure<T>(name: string, command: PromiseLike<T>): Promise<T> {
  const started = performance.now();
  try {
    return await command;
  } finally {
    console.log(name, performance.now() - started);
  }
}
await measure('build', $`pnpm build`);
```

### 모나딕 조합 {#monadic-composition}

```typescript
import { $ } from '@xec-sh/core';

const config = await $`cat config.json`.json<{ database: { host: string } }>();
console.log(config.database.host);
```

출력 메서드는 `then`, `catch` 및 `finally`와 조합할 수 있는 프로미스를 반환합니다. 제네릭 JSON 타입은 예상되는 데이터 구조를 설명합니다. 신뢰할 수 없는 소스의 데이터는 사용하기 전에 반드시 검증하세요.

## 워크플로 조합 {#workflow-composition}

### 복잡한 워크플로 {#complex-workflows}

```yaml
tasks:
  install:
    command: pnpm install --frozen-lockfile
  build:
    dependsOn: [install]
    command: pnpm build
  test:
    dependsOn: [build]
    command: pnpm test
  check:
    dependsOn: [test]
    command: pnpm lint
```

## 모범 사례 {#best-practices}

### 권장 사항 ✅ {#dos-}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configureBuild(engine: CallableExecutionEngine, cwd: string) {
  return engine.cd(cwd).env({ NODE_ENV: 'production' }).timeout('2m');
}

await configureBuild($, '/srv/app')`pnpm build`;
```

### 주의 사항 ❌ {#donts-}

의존성 순서는 Xec 작업에 두고, 데이터 변환은 작은 타입 지정 함수로 유지하세요. 명령 실패를 그대로 보존하고 실패한 작업을 명확히 식별해야 합니다. 전송 결과를 알 수 없는 상태에서 배포를 다시 실행하려면 먼저 실제 상태를 확인해야 합니다.

## 구현 세부 정보 {#implementation-details}

명령 구성, 파이프라인 실행 및 결과 처리는 코어 엔진에서 구현됩니다. 의존성 스케줄링은 Xec 작업의 역할입니다. 위의 작업 그래프는 `xec run check`로 실행할 수 있습니다.

## 참고 항목 {#see-also}

- [실행 API](/ko/docs/core/execution-engine/api/execution-api)
- [체이닝](/ko/docs/core/execution-engine/api/chaining)
- [병렬 실행](/ko/docs/core/execution-engine/performance/parallel-execution)
- [오류 처리](/ko/docs/core/execution-engine/features/error-handling)
