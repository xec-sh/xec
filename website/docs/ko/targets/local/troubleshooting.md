---
sidebar_position: 3
title: "로컬 대상 문제 해결"
description: "로컬 명령 실행 시 발생하는 일반적인 문제와 해결 방법"
slug: "/ko/docs/targets/local/troubleshooting"
locale: "ko"
canonicalId: "targets/local/troubleshooting"
canonicalSha256: "be030a803a13e634"
---

# 로컬 대상 문제 해결 {#local-target-troubleshooting}

## 명령을 찾을 수 없음 {#command-not-found}

기본 셸(`shell: true`)을 사용할 때 명령이 없으면 JavaScript 예외가 바로 발생하는 것이 아니라, 셸이 실행된 후 명령을 찾지 못해 종료 코드 127로 종료됩니다:

```typescript
import { CommandError } from '@xec-sh/core';

try {
  await $`does-not-exist`;
} catch (error) {
  if (error instanceof CommandError) {
    error.exitCode; // 127
    error.stderr;   // "...: does-not-exist: command not found" (wording varies by shell)
    error.message;  // already includes "127 (command not found)"
  }
}
```

`CommandError`는 일반적인 종료 코드를 조회하여 메시지에 그 의미를 추가하므로, 자주 발생하는 코드(127, 126, 137, 139 등; 전체 목록은 [아래](#exit-codes) 참조)를 위해 별도의 조회 테이블을 만들 필요가 없습니다.

```typescript
const path = await $.which('command-name');       // null if not found
await $.env({ PATH: `/usr/local/bin:${process.env.PATH}` })`command-name`;
await $`/usr/local/bin/command-name`;              // full path
```

macOS에서는 `/opt/homebrew/bin` 아래의 Homebrew 바이너리가 `PATH`에 아직 추가되지 않은 경우에도 같은 문제가 자주 발생합니다. 다운로드한 스크립트는 실행하기 전에 격리(quarantine) 속성을 제거해야 할 수도 있습니다: `` await $`xattr -d com.apple.quarantine ./script.sh` ``.

## 권한 거부됨 {#permission-denied}

종료 코드 126은 파일이 존재하지만 실행 권한이 없음을 의미합니다:

```typescript
await $`chmod +x ./script.sh`;
await $`./script.sh`;

// Or invoke the interpreter directly, which doesn't need +x
await $`bash script.sh`;
```

## 작업 디렉터리가 존재하지 않음 {#working-directory-does-not-exist}

```typescript
import { existsSync, mkdirSync } from 'node:fs';

if (!existsSync('/project')) mkdirSync('/project', { recursive: true });
await $.cd('/project')`npm install`;
```

존재하지 않는 `cwd`는 사전 검사가 아니라 프로세스가 생성(spawn)될 때 실패하므로, 별도의 "잘못된 디렉터리" 오류가 아니라 스폰 실패 오류로 나타납니다.

## 셸 구문 오류 {#shell-syntax-errors}

Bash 전용 구문(`[[ ]]`, 배열)은 `/bin/sh`에서 실패합니다. POSIX 호환 대안은 [이식성](./shell-config.md#portability)을 참조하세요.

## 환경 변수 {#environment-variables}

명령은 항상 `process.env`를 상속하며 `env`는 그 위에 추가 키를 덧씌웁니다. 완전히 빈 환경으로 명령을 시작할 수는 없습니다.

```typescript
await $`echo $HOME`;                            // inherited
await $.env({ MY_VAR: 'value' })`echo $MY_VAR`;  // added
```

기대한 변수가 설정되지 않았다면 셸 시작 시 유지되는지 확인하세요. [시작 파일](./shell-config.md#startup-files)을 참조하세요.

## 버퍼 및 인코딩 {#buffer-and-encoding}

프로세스 전체에 `maxBuffer`를 설정하거나, 다른 상한이 필요한 명령을 위해 파생된 엔진에 설정하세요:

```typescript
import { $, configure } from '@xec-sh/core';

configure({ maxBuffer: 100 * 1024 * 1024 });   // every command after this

const generous = $.with({ maxBuffer: 500 * 1024 * 1024 });
await generous`pg_dump mydb`;                   // only this one
```

`encoding`은 엔진 수준 설정이므로 `configure()`를 통해 설정합니다.

`maxBuffer`(기본값 10MB)를 초과하면 프로세스를 종료하고 차단되기 전까지 수집된 데이터를 담아 `MaxBufferExceededError`로 거부(reject)됩니다:

```typescript
import { MaxBufferExceededError } from '@xec-sh/core';

try {
  await $`cat huge-file`;
} catch (error) {
  if (error instanceof MaxBufferExceededError) {
    error.limit;          // bytes
    error.partialStdout;  // output collected before the kill
  }
}
```

`result.stdout`은 항상 디코딩된 텍스트이므로 임의의 바이트 데이터에서는 손실이 발생할 수 있습니다. 바이너리 출력의 경우 await한 결과에서 `.buffer()`를 읽으면 기록된 정확한 바이트를 반환합니다:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

## 타임아웃 {#timeouts}

명령은 기본적으로 30초 후에 타임아웃됩니다:

```typescript
await $`slow-command`.timeout(0);      // disable
await $`slow-command`.timeout('5m');   // duration string
await $`slow-command`.timeout(300000); // same, in milliseconds

import { TimeoutError } from '@xec-sh/core';

try {
  await $`potentially-slow-command`.timeout(5000);
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
}
```

타임아웃은 엔진이 생성될 때 한 번 구성된 어댑터의 `killSignal`(기본값 `SIGTERM`)을 사용하여 전체 프로세스 트리(아래 참조)를 종료합니다. 로컬 실행에서는 `.timeout(duration, signal)`의 두 번째 인수를 참조하지 않습니다.

## 명령 및 하위 프로세스 종료 {#killing-a-command-and-its-children}

로컬 명령은 기본적으로 자체 프로세스 그룹에서 실행됩니다. `.kill()`은 직접 호출되든 타임아웃이나 `maxBuffer` 초과로 호출되든 해당 그룹 전체와 거기서 벗어난 하위 프로세스까지 시그널을 보내므로, 셸 래퍼(`sh -c 'node server.js'`)가 자신이 시작한 프로세스를 고아(orphan) 상태로 남길 수 없습니다:

```typescript
const p = $`long-running-build`;
process.on('SIGINT', () => p.kill('SIGTERM'));
```

## 종료 코드 {#exit-codes}

`CommandError.exitCode`는 원시 종료 코드이며, 오류 메시지가 이미 일반적인 코드를 설명해 줍니다:

| 코드 | 의미 |
|------|---------|
| 2 | 셸 내장 명령 오용 |
| 126 | 파일은 찾았으나 실행 불가 |
| 127 | 명령을 찾을 수 없음 |
| 130 | SIGINT (Ctrl-C) |
| 134 | SIGABRT |
| 137 | SIGKILL, 주로 OOM 킬(kill) |
| 139 | 세그멘테이션 오류 (segmentation fault) |
| 141 | SIGPIPE, 읽기 측이 먼저 닫힘 |
| 143 | SIGTERM |

## 오류 유형 {#error-types}

| 클래스 | 발생 조건 |
|-------|-------------|
| `CommandError` | 0이 아닌 종료 코드 — `.exitCode`, `.signal`, `.stdout`, `.stderr`, `.command`, `.duration` 포함 |
| `TimeoutError` | `.timeout()` 시간 경과 |
| `MaxBufferExceededError` | stdout/stderr가 `maxBuffer` 초과 |
| `AdapterError` | 프로세스를 전혀 생성할 수 없음 (잘못된 `cwd`, 잘못된 셸 경로 등) |

모든 오류 클래스는 `ExecutionError`를 확장하며, 메시지 문구에 의존하지 않고 분기할 수 있는 안정적인 `.kind`(예: `'command-failed'`, `'timeout'`)와 `.recoverable` 플래그를 제공합니다.

```typescript
import { CommandError, TimeoutError } from '@xec-sh/core';

try {
  await $`deploy.sh`;
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
  else if (error instanceof CommandError) { /* ... */ }
  else throw error;
}
```

예외를 완전히 건너뛰려면 `.nothrow()`를 사용하세요:

```typescript
const result = await $`deploy.sh`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## 명령 디버깅 {#debugging-a-command}

실행되는 모든 명령을 출력(echo)합니다:

```typescript
$.verbose = true; // writes "$ <command>" to stderr, credentials masked
```

`result.stdall`은 stdout과 stderr가 실제로 도착한 순서대로 병합하여 제공하므로, 어느 단계에서 특정 줄을 출력했는지가 중요할 때(별도의 `stdout`/`stderr` 문자열에서는 알 수 없는 정보) 유용합니다:

```typescript
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

스크립트가 실행하는 모든 내용을 기록하는 등 명령 수명 주기 이벤트를 수신 대기합니다:

```typescript
$.on('command:start', ({ command, cwd }) => console.log('>', command, cwd));
$.on('command:complete', ({ command, exitCode, duration }) =>
  console.log('<', command, exitCode, `${duration}ms`));
$.on('command:error', ({ command, error }) => console.error('!', command, error));
```

실패한 명령의 오류 메시지에는 이미 호출된 위치(`at file.ts:42`)가 표시되므로 별도로 호출 스택 추적을 구현할 필요가 없습니다.

명령이 끝난 후가 아니라 실행되는 동안 관찰해야 하는 경우 [실시간 프로세스 액세스](./overview.md#live-process-access)를 참조하세요. `.spawned`, `.child`, `.pid`를 통해 완료를 기다리지 않고도 실제 stdout/stderr 스트림과 pid를 얻을 수 있습니다.

## 관련 문서 {#related-documentation}

- [로컬 개요](./overview.md) - 로컬 실행 기본 사항
- [셸 구성](./shell-config.md) - 셸 설정 및 따옴표 처리
- [오류 처리](../../scripting/patterns/error-handling.md) - 오류 처리 패턴
- [디버깅 가이드](../../guides/development/debugging.md) - 고급 디버깅
