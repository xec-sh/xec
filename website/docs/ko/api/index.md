---
title: "API 레퍼런스"
description: "Xec 코어 및 CLI 패키지를 위한 전체 API 레퍼런스"
slug: "/ko/docs/api"
locale: "ko"
canonicalId: "api/index"
canonicalSha256: "1abd7afa1e787d4b"
---

# API 레퍼런스 {#api-reference}

## 개요 {#overview}

코어 실행 엔진(`@xec-sh/core`)과 CLI(`@xec-sh/cli`) 패키지를 포함한 Xec 생태계의 전체 API 레퍼런스입니다.

## 패키지 구조 {#package-structure}

### @xec-sh/core {#xec-shcore}
다양한 환경에서 범용 명령 실행을 제공하는 코어 실행 엔진입니다.

- [실행 엔진 API](./execution-engine.md) - 주요 실행 인터페이스
- [ProcessPromise API](./process-promise.md) - 명령 실행 결과
- [타입 레퍼런스](./types.md) - TypeScript 타입 정의

### @xec-sh/ssh {#xec-shssh}
SSH 프로토콜, 호스트 키 신뢰, 연결, 채널, SFTP 및 터널을 제공합니다. 코어는
SSH 어댑터에 이 패키지를 사용합니다. 명령 오케스트레이션이 아니라 연결이나
채널이 직접 필요할 때 가져와 사용하세요.

- [SSH 개요](../ssh/overview.md) - 연결 소유권 및 예제
- [보안](../ssh/security.md) - 신뢰, 암호화 및 제한 사항
- [ssh2와의 비교](../ssh/comparison.md) - 범위 및 API 차이점

### @xec-sh/ops {#xec-shops}
CLI가 얇은 래퍼로 감싸고 있는 운영 라이브러리로, 배포, 파이프라인,
워크플로, 상태 확인, 대상 검색 및 시크릿을 제공합니다.

- [운영](../ops/index.md) - 개요 및 진입점
- [배포](../ops/deploy.md), [파이프라인](../ops/pipeline.md), [워크플로](../ops/workflow.md)
- [상태 확인](../ops/health.md), [대상 검색](../ops/discovery.md), [시크릿](../ops/secrets.md)

### @xec-sh/cli {#xec-shcli}
Xec의 명령줄 인터페이스입니다.

- [명령 시스템](../commands/overview.md) - 명령 시스템 개요
- [CLI 레퍼런스](../commands/cli-reference.md) - 전체 CLI 레퍼런스
- [구성](../configuration/overview.md) - 구성 관리

### @xec-sh/loader {#xec-shloader}
TypeScript 변환, 모듈 리졸버, REPL 및 감시 모드를 포함한 스크립트 로딩입니다.
`xec run`을 통해 사용되며, 직접 가져와서 사용할 수도 있습니다.

- [첫 번째 스크립트](../scripting/basics/first-script.md) - 스크립트 실행하기
- [TypeScript 설정](../scripting/basics/typescript-setup.md) - 전역 객체용 타입 설정

### @xec-sh/kit {#xec-shkit}
프롬프트, 스피너, 테이블, 진행률 표시 및 색상을 제공하는 터미널 UI입니다.
스크립트에서 `kit` 전역 객체로 사용할 수 있습니다.

- [Kit](../kit/index.md) - 컴포넌트 및 사용법

### @xec-sh/testing {#xec-shtesting}
Docker 픽스처 관리, kind 클러스터, SSH 헬퍼 등의 테스트 유틸리티입니다.
런타임 의존성이 없으며 테스트 스위트에서만 사용됩니다.

패키지 간 의존 관계는 [아키텍처](../introduction/architecture.md)를 참조하세요.

## Core 내보내기 {#core-exports}

### 기본 함수 (`$`) {#main-function-}

```typescript
import { $ } from '@xec-sh/core';

// Template literal syntax
const result = await $`ls -la`;

// With target — string shorthands
const sshResult = await $.ssh('deploy@host:2222')`uptime`;
const k8sResult = await $.k8s('prod/api-pod:sidecar')`ls /app`;
const dockerResult = await $.docker('my-app')`ps aux`;

// With target — full options
const dockerResult2 = await $.docker({ container: 'my-app' })`ps aux`;
```

`$.ssh()`는 `[user@]host[:port]` 문자열 또는 옵션 객체(`Omit<SSHAdapterOptions, 'type'>`)를
받습니다. `$.k8s()`는 `[namespace/]pod[:container]` 문자열 또는 옵션 객체
(`Omit<KubernetesAdapterOptions, 'type'>`)를 받습니다. `$.docker()`는 컨테이너
이름 문자열, 옵션 객체를 받거나, 인수 없이 호출하면 대상에 바인딩된 엔진 대신
유창한(fluent) Docker API를 반환합니다.

### 프로그래밍 방식 실행 {#programmatic-execution}

`$.run`과 `$.raw`는 태그된 템플릿(tagged template)입니다. 일반 함수처럼 호출하면
(`$.run('echo hello')`) 실행 전에 거부됩니다. 신뢰할 수 있는 명령 텍스트에는 `$.exec()`를
사용하고, 명시적인 실행 파일 인수가 필요할 때는 `Command` 객체를 사용하세요.

```typescript
import { $ } from '@xec-sh/core';

// Full control via a Command object
const result = await $.execute({
  command: 'npm install',
  cwd: '/project',
  timeout: 60000,
});

// Command already assembled in a variable
const cmd = 'echo hello';
await $.exec(cmd);

// Interpolated values represent arguments
const message = 'hello; this remains one argument';
await $`printf '%s\n' ${message}`;
```

### 타입 정의 {#type-definitions}

```typescript
import type {
  ProcessPromise,
  ExecutionResult,
  Command,
  AdapterType,
  SSHAdapterOptions,
  DockerAdapterOptions,
  KubernetesAdapterOptions,
  CallableExecutionEngine,
  SSHExecutionContext,
  K8sExecutionContext,
  K8sPod,
  DockerOptions,
  RetryOptions,
  PipeTarget,
} from '@xec-sh/core';
```

## 빠른 참조 {#quick-reference}

### 실행 메서드 {#execution-methods}

| 메서드 | 설명 | 반환값 |
|--------|-------------|---------|
| `` $`command` `` | 템플릿 리터럴 실행 | `ProcessPromise` |
| `$.execute(command)` | `Command` 객체 실행 | `Promise<ExecutionResult>` |
| `$.ssh(target)` | SSH 실행 컨텍스트 (단축 문자열 또는 옵션) | `SSHExecutionContext` |
| `$.docker(container)` | Docker 실행 컨텍스트 (컨테이너 이름 문자열 또는 옵션 객체) | `ExecutionEngine` |
| `$.docker()` | 유창한 Docker API | `DockerFluentAPI` |
| `$.k8s(target?)` | Kubernetes 실행 컨텍스트 (단축 문자열, 옵션 또는 빈 값) | `K8sExecutionContext` |
| `$.local()` | 로컬 실행 컨텍스트 | `ExecutionEngine` |
| `$.with(config)` | 병합된 구성을 가진 파생 엔진 | `ExecutionEngine` |

### ProcessPromise 메서드 {#processpromise-methods}

| 메서드 | 설명 | 반환값 |
|--------|-------------|---------|
| `.pipe(target)` | 출력을 명령, 스트림 또는 함수로 파이프 | `ProcessPromise` |
| `.nothrow()` | 0이 아닌 종료 코드에서 예외를 발생시키지 않음 | `ProcessPromise` |
| `.quiet()` | 출력 억제 | `ProcessPromise` |
| `.timeout(ms, signal?)` | 타임아웃 설정 | `ProcessPromise` |
| `.signal(abortSignal)` | AbortSignal 연결 | `ProcessPromise` |
| `.cwd(path)` | 작업 디렉터리 설정 | `ProcessPromise` |
| `.env(vars)` | 환경 변수 설정 | `ProcessPromise` |
| `.shell(shell)` | 셸 선택 (문자열 또는 불리언) | `ProcessPromise` |
| `.interactive()` | 대화형 명령을 위해 stdio 상속 | `ProcessPromise` |
| `.stdout(stream)` / `.stderr(stream)` | 출력 스트림 리디렉션 | `ProcessPromise` |
| `.cache(options?)` | 결과 캐시 | `ProcessPromise` |
| `.kill(signal?)` | 프로세스 종료 | `void` |
| `.text()` | 공백이 제거된 텍스트 출력 가져오기 | `Promise<string>` |
| `.json()` | JSON 출력 파싱 | `Promise<T>` |
| `.lines()` | 출력 줄 목록 가져오기 | `Promise<string[]>` |
| `.buffer()` | 텍스트에서 다시 인코딩된 `Buffer`로 출력 가져오기 | `Promise<Buffer>` |

`stdin`은 메서드가 아니라 속성(`NodeJS.WritableStream`)입니다. 또한 `ProcessPromise`는
비동기 이터러블(async-iterable)이므로 명령이 끝날 때까지 기다리지 않고 도착하는 대로
줄을 스트리밍할 수 있습니다(`for await (const line of $`cmd`)`).
`ProcessPromise.buffer()`는 이미 디코딩된 `stdout` 문자열을 다시 인코딩하므로
바이너리 출력에는 안전하지 않습니다. 명령이 기록한 정확한 바이트를 얻으려면
대기(await)한 `ExecutionResult`에서 `.buffer()`를 호출하세요(`(await $`cmd`).buffer()`).

### 어댑터 옵션 타입 {#adapter-option-types}

```typescript
// SSH (programmatic API uses `username`; YAML target config uses `user`)
interface SSHAdapterOptions {
  type: 'ssh';
  host: string;
  username: string;
  port?: number;
  privateKey?: string | Buffer;
  passphrase?: string;
  password?: string;
  sudo?: {
    enabled: boolean;
    password?: string;
    user?: string;
    passwordMethod?: 'stdin' | 'askpass' | 'echo' | 'secure';
  };
}

// Docker
interface DockerAdapterOptions {
  type: 'docker';
  container: string;
  user?: string;
  workdir?: string;
  tty?: boolean;
  runMode?: 'exec' | 'run';
  image?: string;
  volumes?: string[];
  autoRemove?: boolean;
}

// Kubernetes
interface KubernetesAdapterOptions {
  type: 'kubernetes';
  pod: string;
  container?: string;
  namespace?: string;
  execFlags?: string[];
  tty?: boolean;
  stdin?: boolean;
}
```

### Command 객체 {#command-object}

`$.execute()`는 `Command`를 받습니다:

```typescript
import { $, type Command } from '@xec-sh/core';

const command = {
  command: process.execPath,
  args: ['--version'],
  shell: false,
  cwd: process.cwd(),
  timeout: '10s',
  maxBuffer: 1024 * 1024,
} satisfies Command;
console.log((await $.execute(command)).stdout);
```

## 오류 처리 {#error-handling}

### 오류 타입 {#error-types}

`@xec-sh/core`에서 내보내는 오류 클래스는 다음과 같습니다:

```typescript
import { $ } from '@xec-sh/core';

import {
  ExecutionError,
  CommandError,
  ConnectionError,
  TimeoutError,
  AdapterError,
  DockerError,
  KubernetesError,
  RetryError,
} from '@xec-sh/core';

try {
  await $`command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Stderr:', error.stderr);
  }
}
```

### 실패 원인 분류 {#why-a-failure-failed}

모든 `ExecutionError`는 안정적이고 기계가 읽을 수 있는 분류인 `kind`와
`recoverable` 플래그를 포함합니다. 버전이나 도구에 따라 바뀔 수 있는 메시지 텍스트 대신
이 값들을 기준으로 분기하세요.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

import { classifyFailure, isRecoverable, type FailureKind } from '@xec-sh/core';

try {
  await $.docker({ container: 'api' })`./migrate.sh`;
} catch (error) {
  if (error instanceof ExecutionError && error.recoverable) {
    // The daemon went away mid-flight; a fresh connection may succeed.
    console.error('Transport recovery is available:', error.kind);
    // Reconcile the migration outcome before deciding whether to run it again.
  }
}
```

`kind`는 `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`,
`connection-refused`, `authentication`, `not-found`, `permission-denied`,
`invalid-usage`, `host-key-mismatch`, `unknown` 중 하나입니다. 이 중 `connection-lost`와
`connection-refused`만 `recoverable`로 보고됩니다. 거부된 자격 증명이나 존재하지 않는
컨테이너를 다시 시도하면 오류만 반복되며, 기록된 키와 더 이상 일치하지 않는 호스트 키는
상대방이 위장된 호스트일 수 있으므로 절대로 자동으로 재시도해서는 안 됩니다.

`classifyFailure(error)`는 직접 셸로 실행한 도구의 원시 stderr 문자열을 포함하여
모든 throw된 값에 동일한 규칙을 적용합니다.

### 결과 패턴 {#result-pattern}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow for Result pattern
const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr);
}
```

## 고급 사용법 {#advanced-usage}

### SSH 연결 재사용 {#ssh-connection-reuse}

SSH 어댑터는 연결을 자동으로 풀링하므로 동일한 호스트에 대한 반복 명령은
하나의 연결을 재사용합니다. 별도로 관리해야 할 풀 객체가 없습니다:

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh('deploy@server.example.com');

// All of these share a pooled connection
await server`uptime`;
await server`df -h`;
await server`systemctl status app`;
```

### 스트림 처리 {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

// Stream output line by line
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

### 병렬 실행 {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];

const results = await Promise.all(
  targets.map(host =>
    $.ssh(host)`uptime`.nothrow()
  )
);

results.forEach((result, i) => {
  console.log(`${targets[i]}: ${result.stdout}`);
});
```

`Promise.all`은 모든 명령을 한꺼번에 실행합니다. `parallel()`은 동시성 상한을 추가하고
종료 코드에 따라 명령을 `succeeded`와 `failed`로 분류하므로, `.nothrow()`가 적용된
실패는 전체 배치를 거부(reject)하는 대신 `ExecutionResult`로 `failed`에 담깁니다:

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];
const { succeeded, failed } = await parallel(
  targets.map(host => $.ssh(host)`uptime`.nothrow()),
  { maxConcurrent: 5 }
);
```

## 관련 문서 {#related-documentation}

- [실행 엔진](./execution-engine.md) - 상세 엔진 API
- [ProcessPromise](./process-promise.md) - 프로미스 체인 API
- [타입](./types.md) - TypeScript 정의
- [구성](../configuration/overview.md) - 구성 시스템
- [명령](../commands/overview.md) - 명령 레퍼런스
- [예제](../scripting/basics/first-script.md) - 사용 예제
