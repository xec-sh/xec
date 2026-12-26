---
sidebar_position: 4
sidebar_label: "워크플로"
title: "DAG 워크플로 엔진"
description: "검증된 종속성, 데이터 전달 및 취소 기능을 갖춘 비동기 작업"
slug: "/ko/docs/ops/workflow"
locale: "ko"
canonicalId: "ops/workflow"
canonicalSha256: "af01201b244c79c0"
---

# 워크플로 엔진 {#workflow-engine}

`Workflow`는 비동기 작업을 실행하고 반환값을 종속 작업에 전달하며 각 작업의 결과를 보고합니다. 작업을 호출하기 전에 중복 이름, 알 수 없는 종속성, 순환, 타임아웃 및 재시도 정책을 검증합니다.

## 기본 워크플로 {#basic-workflow}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => {
    await ctx.exec`pnpm build`;
    return { artifact: 'dist/' };
  })
  .task('test', async ctx => {
    await ctx.exec('pnpm test');
  }, { dependsOn: ['build'] })
  .task('deliver', async ctx => {
    const { artifact } = ctx.taskOutput('build') as { artifact: string };
    await ctx.exec`rsync -az -- ${artifact} deploy@example.com:/srv/app/`;
  }, { dependsOn: ['test'] })
  .run({ env: { NODE_ENV: 'production' } });

console.log(result.success, result.tasks);
```

`ctx.exec`는 Core 실행 엔진을 사용합니다. 템플릿은 치환된 값을 이스케이프하며, 문자열은 신뢰할 수 있는 셸 소스로 취급됩니다. 둘 다 비동기입니다. 0이 아닌 종료 코드는 작업을 실패로 처리합니다. 0.12.0에서는 `ctx.exec(command).stdout`과 같은 동기 읽기를 `(await ctx.exec(command)).stdout`으로 바꾸세요.

예상된 0이 아닌 종료 코드를 검사하려면 `throwOnNonZeroExit: false`가 설정된 일반 Core `Command`를 전달하세요:

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('check')
  .task('revision', async ctx => {
    const answer = await ctx.exec({
      command: 'git', args: ['rev-parse', '--verify', 'HEAD'], shell: false,
      throwOnNonZeroExit: false,
    });
    return { initialized: answer.exitCode === 0 };
  }).run();
console.log(result.tasks);
```

`ctx.exec`로 시작된 모든 명령은 해당 작업 시도에 속합니다. 실수로 await하지 않은 명령 프로미스를 포함해 모든 명령이 끝날 때까지 완료를 기다립니다. 예기치 않은 명령 실패는 해당 시도를 무효화하므로, 실패가 예상되는 결과인 경우 명시적인 비예외(nonthrowing) 명령을 사용하세요.

## 데이터 전달 {#data-passing}

`ctx.taskOutput(name)`은 성공한 작업의 값을 `unknown`으로 반환합니다. 해당 작업들이 공유하는 계약에 맞게 타입을 좁혀 사용하세요. `ctx.vars`는 실행의 공유 애플리케이션 상태이고, `ctx.env`는 환경 및 선언된 재정의 값을 노출합니다. 이것들이 종속성 선언을 대체하지는 않습니다.

실패한 작업은 하위 작업의 실행을 차단합니다. 독립적인 분기는 계속 완료될 수 있습니다. `when` 조건이 거짓이면 해당 작업은 실패로 취급되지 않고 건너뜀(skipped) 처리됩니다.

## 병렬 실행 {#parallel-execution}

`parallel: true`가 설정된 준비된 작업은 동시에 실행되며, 그 외 준비된 작업은 순차적으로 실행됩니다. 종속성을 선언하면 입력이 확정되기 전에 작업이 시작되는 것을 방지할 수 있습니다.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('checks')
  .task('install', async ctx => { await ctx.exec`pnpm install --frozen-lockfile`; })
  .task('tests', async ctx => { await ctx.exec`pnpm test`; }, { dependsOn: ['install'], parallel: true })
  .task('types', async ctx => { await ctx.exec`pnpm typecheck`; }, { dependsOn: ['install'], parallel: true })
  .task('build', async ctx => { await ctx.exec`pnpm build`; }, { dependsOn: ['tests', 'types'] })
  .run();
console.log(result.summary);
```

## 조건부 실행 {#conditional-execution}

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('preview')
  .task('inspect', async ctx => { await ctx.exec`git status --short`; }, {
    when: ctx => ctx.env['INSPECT'] === 'true',
  }).run({ env: { INSPECT: 'true' } });
```

## 오류 처리 {#error-handling}

### 전역 실패 핸들러 {#global-failure-handler}

구성된 `onFailure` 핸들러는 작업들이 모두 정산(settle)된 후 한 번 실행됩니다. 이 핸들러는 새로 제한된 정리 범위를 가지므로, 원래 실행이 취소되더라도 요청된 정리 작업이 차단되지 않습니다. 이 핸들러의 실패는 `failureHandlerError`로 기록되며 원래 작업 오류를 대체하지 않습니다.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => { await ctx.exec`pnpm build`; })
  .onFailure(async (ctx, error) => {
    ctx.log(`Build failed: ${error.message}`);
  }).run();
console.log(result.failureHandlerError);
```

### 오류 발생 시 계속 진행 {#continue-on-error}

`continueOnError: true`를 설정하면 작업이 실패한 후에도 종속 작업이 계속 진행할 수 있습니다. 해당 작업의 결과는 `status: 'failed'`와 `continued: true`로 남으며, 요약에서도 실패로 집계됩니다. 실행은 이렇게 명시적으로 허용된 실패를 포함하여 성공할 수 있습니다. 단, 취소는 절대 허용된 실패로 취급되지 않습니다.

### 재시도 {#retry}

`retry`는 첫 번째 시도를 포함한 최대 시도 횟수입니다. 재시도는 이전 콜백과 해당 명령들이 모두 완료된 후에만 시작됩니다. 반복 실행해도 안전한 작업에만 설정하세요.

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('network-check')
  .task('probe', async ctx => {
    const response = await fetch('https://example.com/health', { signal: ctx.signal });
    await response.body?.cancel();
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  }, { timeout: 5000, retry: 3 })
  .run();
```

## 취소 {#cancellation}

`run`에 `signal`을 전달하세요. Core 명령은 이 시그널과 시도 기한(deadline)을 상속합니다. 함수 작업은 자신의 비동기 작업에 `ctx.signal`을 전달하고 반환하기 전에 정리를 마쳐야 합니다. 타임아웃이 발생한다고 해서 완료되지 않은 JavaScript 실행이 즉시 사라지는 것은 아닙니다. 실행기는 콜백이 끝날 때까지 기다리며, 콜백이 아직 실행 중일 때는 재시도를 시작하지 않습니다.
