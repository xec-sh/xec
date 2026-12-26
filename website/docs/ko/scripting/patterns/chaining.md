---
title: "체이닝 패턴"
description: "공개 Xec API로 실행 설정, 파이프라인 및 결과 변환을 조합합니다"
slug: "/ko/docs/scripting/patterns/chaining"
locale: "ko"
canonicalId: "scripting/patterns/chaining"
canonicalSha256: "6c9c56e2267498e4"
---

# 메서드 체이닝 패턴 {#method-chaining-patterns}

명령어를 시작하기 전에 구성하고, 결과를 대기(await)한 다음, 결과를 변환합니다. 공유 엔진은 여러 명령어에 걸쳐 기본값을 전달합니다. Pipeline과 Workflow는 여러 단계 간의 의존성을 기술합니다.

## 기본 메서드 체이닝 {#basic-method-chaining}

### ProcessPromise 체인 메서드 {#processpromise-chain-methods}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`pnpm test`
  .cwd('./app')
  .env({ CI: 'true' })
  .timeout('2m')
  .quiet();
console.log(result.exitCode);
```

각 명령어는 한 번만 실행됩니다. 동일한 `ProcessPromise`를 반복해서 await하면 같은 실행 결과를 관찰하게 됩니다. await하거나 `.spawned`를 읽거나 결과를 파이프(pipe)하기 전에 수정자(modifier)를 적용하십시오.

### 조건부 체이닝 {#conditional-chaining}

```typescript
import { $ } from '@xec-sh/core';

const command = $`pnpm test`.timeout(process.env.CI ? '5m' : '2m');
if (process.env.CI) command.env({ CI: 'true' });
await command;
```

## 빌더 패턴 체인 {#builder-pattern-chains}

### 명령어 빌더 {#command-builder}

`.cd()`, `.env()`, `.timeout()`으로 구성된 엔진은 재사용 가능한 기본값을 제공합니다. 명령어별 수정자로 이를 재정의할 수 있습니다.

```typescript
import { $ } from '@xec-sh/core';

const app = $.cd('./app').env({ NODE_ENV: 'test' }).timeout('2m');
await app`pnpm lint`;
await app`pnpm test`.timeout('5m');
```

### 파이프라인 빌더 {#pipeline-builder}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('test', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'] })
  .run({}, { concurrency: 2 });

if (!result.success) throw new Error('Verification failed');
```

Pipeline은 실행 전에 의존성을 검증합니다. 결과에는 실패, 건너뜀(skipped) 및 취소된 단계가 포함됩니다. 호출자는 계속 진행할지 결정할 때 반드시 `success`를 검사해야 합니다.

## 함수형 체이닝 {#functional-chaining}

### Pipe 함수 합성 {#pipe-function-composition}

완료된 출력을 일반 타입 함수로 변환합니다.

```typescript
import { $ } from '@xec-sh/core';

const branches = (await $`git branch --format=${'%(refname:short)'}`.lines())
  .map(branch => branch.trim())
  .filter(Boolean)
  .sort();
console.log(branches);
```

### 체이닝 가능한 래퍼 {#chainable-wrapper}

공개 엔진을 사용하여 애플리케이션 디렉터리를 한 번만 바인딩하십시오. 작은 도메인 함수가 `ProcessPromise`를 반환하도록 하면 호출자가 `.timeout()`, `.signal()`, `.nothrow()`를 그대로 활용할 수 있습니다.

```typescript
import { $ } from '@xec-sh/core';

function checkProject(directory: string) {
  return $.cd(directory)`pnpm typecheck`;
}
await checkProject('./app').timeout('2m');
```

## 복합 체인 패턴 {#complex-chain-patterns}

### 분기 체인 {#branching-chains}

```typescript
import { $ } from '@xec-sh/core';

const branch = await $`git branch --show-current`.text();
if (branch.trim() === 'main') {
  await $`pnpm test`;
} else {
  await $`pnpm typecheck`;
}
```

### 체인 라우터 {#chain-router}

애플리케이션이 허용하는 명령어 목록에 대해 외부 선택값을 검증하십시오. 스크립트 텍스트는 애플리케이션이 직접 소유하도록 유지하십시오.

```typescript
import { $ } from '@xec-sh/core';

const commands = new Map([
  ['test', 'pnpm test'],
  ['build', 'pnpm build'],
]);
const command = commands.get(process.argv[2] ?? 'test');
if (!command) throw new Error('Choose test or build');
await $.exec(command).timeout('5m');
```

## 비동기 체인 패턴 {#async-chain-patterns}

### 순차 체인 {#sequential-chain}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

기본 명령어 동작은 실패 종료 시 예외를 던집니다. 따라서 설치가 실패하면 다음 문장이 실행되지 않습니다.

### 병렬 체인 {#parallel-chain}

스케줄러가 각 명령어의 시작 시점을 제어할 수 있도록 명령어 설명을 제출하십시오.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(
  ['pnpm typecheck', 'pnpm lint', 'pnpm test'],
  { maxConcurrent: 2, timeout: 300_000 },
);
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

이미 시작된 프로미스는 스케줄러가 받기 전에 리소스를 소비합니다. 동시성 제한이 디스패치를 제어해야 할 때는 문자열이나 `Command` 객체를 전달하십시오.

## 변환 체인 {#transformation-chains}

### 결과 변환기 체인 {#result-transformer-chain}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git status --porcelain`.quiet();
const paths = result.stdout.split(/\r?\n/).filter(Boolean).map(line => line.slice(3));
console.log({ changedFiles: paths.length, paths });
```

`ProcessPromise.pipe()`는 완료 후 버퍼링된 명령어 출력을 변환합니다. 실시간 출력에는 `.stdout()`, `.stderr()` 또는 비동기 라인 이터레이터를 사용합니다. [스트림 처리](./streaming.md)를 참고하십시오.

## 전체 체이닝 예제 {#complete-chaining-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('package')
  .env({ CI: 'true' })
  .step('install', { run: 'pnpm install --frozen-lockfile', timeout: 180_000 })
  .step('types', { run: 'pnpm typecheck', dependsOn: ['install'], timeout: 120_000 })
  .step('test', { run: 'pnpm test', dependsOn: ['install'], timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'], timeout: 180_000 })
  .run({}, {
    concurrency: 2,
    onEvent(event) {
      if (event.type === 'step-complete') console.log(event.step, event.result.success);
    },
  });

if (!result.success) process.exitCode = 1;
```
