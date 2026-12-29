---
sidebar_position: 3
sidebar_label: "파이프라인"
title: "CI/CD 파이프라인 엔진"
description: "Pipeline 클래스를 사용한 순차 및 병렬 스텝 실행"
slug: "/ko/docs/ops/pipeline"
locale: "ko"
canonicalId: "ops/pipeline"
canonicalSha256: "5a4ca4271de47010"
---

# 파이프라인 엔진 {#pipeline-engine}

의존성 DAG, 매트릭스 빌드, 조건부 실행 및 재시도를 지원하는 다단계 CI/CD 파이프라인을 정의합니다.

## 기본 파이프라인 {#basic-pipeline}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .env({ NODE_ENV: 'test' })
  .step('install', { run: 'pnpm install' })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['lint', 'test'] })
  .run();

console.log(result.summary); // { total: 4, passed: 4, failed: 0, skipped: 0 }
```

## 주요 기능 {#features}

### 의존성 {#dependencies}
스텝은 선행 의존성 스텝이 완료된 경우에만 실행됩니다.

```typescript
import { Pipeline } from '@xec-sh/ops';

await Pipeline.create('build')
  .step('a', { run: 'echo a' })
  .step('b', { run: 'echo b', dependsOn: ['a'] })
  .step('c', { run: 'echo c', dependsOn: ['a'] })  // b and c can run in parallel
  .step('d', { run: 'echo d', dependsOn: ['b', 'c'] }) // waits for both
  .run({}, { concurrency: 2 });
```

### 매트릭스 빌드 {#matrix-builds}
각 매개변수 조합에 대해 동일한 스텝을 실행합니다. 매트릭스 값은 환경 변수로 전달됩니다. 변형(variant)마다 다른 Node 버전이나 운영 체제가 필요한 경우 명령어에서 일치하는 런타임 또는 원격 타깃을 명시적으로 선택하세요.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('test', {
    run: 'pnpm test',
    matrix: {
      node: ['22', '24'],
      os: ['linux', 'macos'],
    },
  })
  // Creates four parameter combinations on the current executor.
  .run();
```

### 명령어 환경 변수 {#command-environment}

기본적으로 명령어는 파이프라인, 실행(run), 매트릭스 변형, 스텝, 그리고 명령어에 선언된 변수를 해당 순서대로 전달받습니다. SSH 타깃에 값을 전달하려면 스텝의 `env`를 사용하세요. 로컬 명령어는 로컬 프로세스 환경도 상속합니다. 조건 함수와 함수 스텝은 로컬에서 실행되며 `ctx.env`를 통해 호스트 변수를 읽을 수 있습니다.

**0.13.0 API**에서는 로컬 `Command` 객체에 `envMode: 'replace'` 옵션이 추가되었습니다. 이 경우 해당 명령어의 `env`만 자식 프로세스에 전달되며, `env`를 생략하면 빈 맵이 전달됩니다. 파이프라인/실행/매트릭스/스텝 변수, 엔진 기본값, 주변(ambient) 환경 변수 및 `preferLocal` PATH 추가 항목은 제외됩니다. 실행 파일을 이름으로 해석해야 할 때는 `PATH`를 명시적으로 제공하세요. 셸이나 실행된 도구가 자체 변수를 생성할 수는 있으며, 이 옵션은 OS 샌드박스가 아니라 프로세스 입력을 제어합니다. 원격 어댑터는 SSH 세션, 컨테이너 또는 파드의 환경을 지웠다고 주장하는 대신 replacement 모드를 거부합니다. 이는 YAML 태스크 필드가 아니라 라이브러리 명령어 옵션입니다. 기본 병합 동작은 변경되지 않았습니다.

### 조건부 실행 {#conditional-execution}
런타임 조건에 따라 스텝을 건너뜁니다.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('deploy', {
    run: 'pnpm deploy',
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'feature' }); // skipped
```

### 재시도 {#retry}
현재 소스에서는 실행을 시작하기 전에 모든 스텝을 검증합니다. 시도 횟수에는 양의 안전한 정수를, 스텝 타임아웃에는 밀리초 단위의 양의 정수를, 재시도 대기 시간에는 0 이상의 값을 지정하세요. 명령어에 지정한 `run.timeout`은 스텝 타임아웃보다 우선하며 `'1.5s'`와 같은 Core의 시간 표기도 지원합니다. 명령어에 0을 지정하면 해당 명령어의 실행 시간 제한이 해제됩니다. 타임아웃과 대기 시간의 상한은 각각 2,147,483,647밀리초입니다.

반복 실행해도 안전한 부수 효과를 가진 스텝에만 재시도를 사용하세요. 이 정책은 실패한 스텝을 다시 실행할 뿐, 이전에 불확실해진 원격 실행 효과를 조정(reconcile)하지는 않습니다.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('e2e', {
    run: 'pnpm test:e2e',
    retry: { maxAttempts: 3, delay: 5000 },
  })
  .run();
```

### 오류 시 계속 진행 {#continue-on-error}
실패를 허용할 수 있는 경우에만 `continueOnError`를 사용하세요. 이 옵션이 설정된 스텝은 의존성 스텝이 실패한 뒤에도 실행될 수 있습니다. 자체 시도마저 실패하면 파이프라인은 오류와 함께 `continued: true`를 기록하고 의존성 검사에서는 해당 스텝을 성공한 것으로 간주합니다. 취소(cancellation)는 여전히 실행을 중단합니다.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('lint', {
    run: 'pnpm lint',
    continueOnError: true,
  })
  .run();
```

### 함수 스텝 {#function-steps}
셸 명령어 대신 TypeScript 함수를 사용합니다.

```typescript
import * as fs from 'node:fs/promises';
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('validate', {
    run: async (ctx) => {
      const config = JSON.parse(await fs.readFile('config.json', { encoding: 'utf8', signal: ctx.signal }));
      if (!config.version) throw new Error('Missing version');
    },
  })
  .run();
```

## 컨텍스트 {#context}

조건 함수와 함수 스텝에서는 파이프라인 컨텍스트를 사용할 수 있습니다.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('release')
  .env({ CI: 'true' })
  .step('deploy', {
    run: async (ctx) => {
      console.log(ctx.env['CI']);        // 'true'
      console.log(ctx.branch);        // from run() options
      console.log(ctx.outputs);       // step outputs
    },
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'main', commit: 'abc123' });
```

## 관측 가능하고 취소 가능한 실행 {#observable-cancellable-execution}

명령어는 비동기 Xec 엔진을 사용합니다. 독립적인 스텝 그룹을 병렬로 실행하려면 `concurrency`를 명시적으로 설정하세요(기본값은 1). 매트릭스 변형들은 소속 그룹의 슬롯을 공유하며 순차적으로 실행됩니다. 실행 전 전체 그래프가 검증되므로 중복된 이름, 알 수 없는 의존성 및 순환 참조는 오류로 처리됩니다.

```typescript
import { Pipeline } from '@xec-sh/ops';

const controller = new AbortController();
const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck' })
  .step('tests', { run: 'pnpm test' })
  .run({}, {
    concurrency: 2,
    signal: controller.signal,
    outputLimit: 64 * 1024,
    onEvent: async (event) => {
      // step-start, step-output and step-complete, with timestamps and attempts.
      // Await your journal here: observer failures cancel and reject the run.
      console.log(event);
    },
  });
console.log(result.status); // success | failed | cancelled
```

각 스텝은 스트림별로 크기 제한이 있는 UTF-8 출력 끝부분(tail)을 보관하며, `outputTruncated`는 생략된 내용이 있는지 여부를 나타냅니다. 스트림 옵저버(observer)는 역압(backpressure)이 적용된 상태로 모든 청크를 수신합니다. 출력을 많이 생성하는 명령어라도 보관된 로그가 가득 찼다는 이유만으로 실패하지는 않습니다. 출력을 영구 저장하거나 마스킹(redact)하는 작업은 호스트의 자체 정책에 따라 처리하세요.

**현재 소스에서** 실패한 스텝은 자신보다 먼저 선언된 종속 스텝들까지 건너뛰기(skip)를 전파합니다. 보관된 출력 끝부분에는 온전한 문자만 포함되며, 마지막 문자가 바이트 제한을 초과하는 경우 비어 있을 수 있습니다. 두 출력 스트림(`stdout`, `stderr`)은 옵저버에게 동시에 알림을 보낼 수 있습니다. 한쪽 스트림이 조기에 닫히더라도 스텝 완료는 양쪽 스트림과 대기 중인 콜백이 모두 끝날 때까지 기다립니다. 첫 번째로 발생한 옵저버 오류는 해당 실행을 거부(reject)합니다.

완료 알림을 받는 옵저버에는 스냅샷이 전달됩니다. 이를 수정해도 기록된 출력이나 의존성 검사에는 영향을 주지 않습니다. `step-start` 옵저버의 처리가 끝나기를 기다리는 동안 컨텍스트나 실행 옵션을 통해 취소하면 해당 시도는 시작되지 않습니다.

문자열 명령어는 셸을 사용합니다. `Command` 객체는 기본적으로 직접 실행(direct execution)을 사용하므로, 값을 코드가 아닌 데이터로 유지해야 할 때는 `{ command: process.execPath, args: ['script.mjs', userInput] }` 형태를 사용하세요. `execute`를 통해 호스트의 기존 Xec 엔진을 전달할 수 있습니다.

호스트가 Core의 실행 결과 전체를 반환하면 현재 소스에서는 종료 코드와 함께 `ok`, `signal`, `aborted`도 확인합니다. 출력 스트림이 일찍 닫혀도 종료 시그널은 스텝에 기록됩니다. 명령어가 취소를 보고하면 해당 스텝을 재시도하거나 성공으로 처리해 계속 진행하지 않습니다. `Command` 객체 자체의 `signal`은 실행 전과 실행 중, 재시도 대기 시간 내내 유효합니다. 이 시그널로 중단을 요청하면 해당 스텝은 취소되지만 독립적인 스텝은 계속 실행할 수 있습니다.

취소가 요청되면 추가 스텝의 수락을 중단하고 활성 실행기가 종료될 때까지 기다립니다. 함수 스텝은 `ctx.signal`에 협조해야 합니다. JavaScript 함수는 호스트 내부에서 안전하게 강제 종료할 수 없기 때문입니다. 사용자가 작성한 스크립트의 경우 아래의 별도 프로세스 API를 사용하세요. 원격 취소는 SSH 채널에 시그널을 보내지만, 데몬화되었거나 시그널을 무시한 원격 작업이 실제로 중지되었는지는 보장할 수 없습니다. 효과를 재시도하기 전에 상태를 확인하세요. 재시도에는 멱등성(idempotent)을 갖춘 스텝이 필요합니다. `cache`는 여전히 예약된 필드로 남아 있으며 실행 결과를 캐싱하지 않습니다.

## 별도 프로세스의 TypeScript 스크립트 {#typescript-scripts-in-a-separate-process}

```typescript
import { Pipeline, prepareScript } from '@xec-sh/ops';

const script = await prepareScript(
  'const result = await $target`uname -s`; console.log(result.stdout);',
  { cwd: process.cwd(), params: { environment: 'staging' } },
);
try {
  const result = await Pipeline.create('inspect')
    .step('script', { run: script.command, timeout: 30_000 })
    .run();
  if (!result.success) throw new Error(result.steps[0]?.stderr);
} finally {
  await script.dispose();
}
```

`prepareScript`는 기존 로더를 통해 TypeScript를 컴파일하고, 호출자 프로세스 내부에서 소스를 평가하지 않고 Xec용 명령어를 제공합니다. 스크립트는 `$`, `$target`, `params`, `args`, `argv`, `__filename`, `__dirname`을 전달받습니다. `$`는 로컬 호스트를 가리킵니다. `target: { type: 'ssh', host, username, hostKeyChecking: 'strict' }`를 지정하면 `$target`은 해당 SSH 호스트를 가리키며, 스크립트 오케스트레이션과 JavaScript 파일 시스템 작업은 여전히 로컬에서 실행됩니다.

소스는 `cwd` 아래의 비공개 임시 디렉터리에 보관되므로 일반적인 프로젝트 모듈 해석이 가능합니다. 의존성은 이미 설치되어 있어야 합니다. 취소가 발생한 경우를 포함하여 명령어 처리가 끝난 후에는 반드시 `dispose()`를 호출하세요. 호스트가 비정상 종료(crash)하면 관리자가 정리해야 하는 임시 디렉터리가 남을 수 있습니다. 매개변수와 SSH 자격 증명은 명령어 인자가 아닌 `stdin`을 통해 전달되며, 자격 증명 파일은 생성되지 않습니다. 이는 프로세스 격리일 뿐 **보안 샌드박스가 아닙니다**. 스크립트는 호출한 OS 사용자의 권한을 그대로 가집니다. 에이전트가 작성했거나 신뢰할 수 없는 코드에는 외부 샌드박스와 별도로 인가된 실행 경계가 필요합니다.
