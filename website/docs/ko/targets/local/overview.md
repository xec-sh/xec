---
sidebar_position: 1
title: "로컬 대상 개요"
description: "로컬 명령 실행 및 셸 환경 관리"
slug: "/ko/docs/targets/local/overview"
locale: "ko"
canonicalId: "targets/local/overview"
canonicalSha256: "5dce1d8c754fe0a2"
---

# 로컬 대상 개요 {#local-target-overview}

로컬 대상은 Node, Bun 및 Deno에서 지원되는 `node:child_process` API를 통해 스크립트를 실행 중인 머신에서 직접 명령을 실행합니다. 기본 대상이므로 사용하기 위해 별도의 설정이 필요하지 않습니다.

```typescript
import { $ } from '@xec-sh/core';

const greeting = await $`echo "Hello, World!"`.text();
console.log(greeting); // "Hello, World!"
```

## 대상 설정 {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash   # optional: path to a shell binary, or false to skip the shell
    env:
      NODE_ENV: development
    cwd: /project
```

모든 필드는 선택 사항이며, `local`은 `timeout`, `encoding`, `maxBuffer`, `throwOnNonZeroExit`도 허용합니다. `shell`에는 불리언 값 또는 단일 실행 파일의 경로를 지정할 수 있으며 추가 인자는 포함할 수 없습니다([셸 설정](./shell-config.md) 참고).

## 실행 모델 {#execution-model}

`LocalAdapter`는 Node, Bun 및 Deno 전반에서 동일한 단일 프로세스 구현을 사용합니다. 해당 실행 파일로 스크립트를 시작하여 런타임을 선택하세요. Xec 0.12에서는 `preferBun`과 `forceImplementation`이 제거되었습니다. 별도의 Bun 경로는 전체 취소 및 출력 계약을 구현하지 않았기 때문입니다.

OS 수준 옵션은 엔진을 생성할 때 설정합니다:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,
      gid: 1000,
      killSignal: 'SIGTERM',
      forceKillAfterDelay: 1000,
    },
  },
});
```

`uid`와 `gid`는 Unix에서 적용됩니다. 취소, 프로세스 트리 종료, 출력 크기 제한 및 완료 처리는 지원되는 모든 런타임에서 동일한 수명 주기를 따릅니다. 완료된 로컬 취소는 네이티브 종료 코드나 시그널과 무관하게 `aborted: true`를 보고합니다.

## 환경 변수 {#environment-variables}

명령은 `process.env`를 상속받으며, `env`로 전달한 값은 키 단위로 그 위에 덮어씌워집니다. 완전히 비어 있는 환경으로 명령을 실행하는 방법은 없습니다.

```typescript
await $`echo $HOME`; // current HOME

await $.env({ NODE_ENV: 'production' })`npm run build`; // persists on the returned engine

await $.with({ env: { DEBUG: 'app:*' } })`node app.js`; // this command only
```

## 작업 디렉터리 {#working-directory}

```typescript
$.pwd();                       // directory the engine currently uses
const proj = $.cd('/project'); // returns a new engine rooted there
await proj`npm install`;

await $`pwd`.cwd('/tmp'); // override for a single command -> /tmp

import { within } from '@xec-sh/core';
await within('/project', async () => {
  await $`npm install`;
  await $`npm test`;
}); // reverts afterward
```

## 출력 읽기 {#reading-output}

```typescript
const result = await $`ls -la`;
result.stdout;  // string
result.stderr;  // string
result.stdall;  // stdout and stderr merged in the order they arrived
result.exitCode;
result.ok;      // exitCode === 0 && no signal
```

대기 중인 명령에서 직접 사용할 수 있는 편의 읽기 메서드입니다:

```typescript
await $`echo hi`.text();          // trimmed stdout
await $`echo '{"a":1}'`.json();
await $`printf 'a\nb\n'`.lines(); // ['a', 'b']
```

바이너리 출력에는 다시 인코딩된 문자열이 아니라 기록된 정확한 바이트를 반환하는 `await`된 결과의 `.buffer()`가 필요합니다:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

오래 실행되는 명령의 출력을 실행 중에 한 줄씩 스트리밍합니다:

```typescript
for await (const line of $`tail -f app.log`) {
  console.log(line);
}
```

다른 명령이나 스트림으로 파이핑합니다:

```typescript
await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`npm install`.pipe(process.stdout);

import { createWriteStream } from 'node:fs';
await $`echo content`.pipe(createWriteStream('output.txt'));
```

입력을 전달합니다:

```typescript
await $.with({ stdin: 'hello\n' })`cat`;

import { createReadStream } from 'node:fs';
await $.with({ stdin: createReadStream('input.txt') })`wc -l`;
```

## 실시간 프로세스 접근 {#live-process-access}

`` $`cmd` ``는 지연 실행(lazy)되므로 `await`하거나 시작하거나 아래의 실시간 접근자 중 하나를 읽기 전까지는 아무것도 실행되지 않습니다.

```typescript
const p = $`sleep 100`;
p.start(); // begins running, without awaiting

const handle = await p.spawned; // resolves once the process exists
p.pid;     // process id (starts the command if it hasn't already)
p.child;   // ProcessHandle: pid, stdin, stdout, stderr, kill()

p.stdin.write('input\n'); // writable immediately; buffered until the process exists
p.stdin.end();

p.kill('SIGTERM'); // signals the whole process tree, not just the direct child
await p.nothrow();
```

POSIX에서는 명령이 기본적으로 자체 프로세스 그룹에서 실행되며(재정의하지 않는 한 `detached: true`), `.kill()`은 해당 그룹뿐만 아니라 그룹을 벗어난 모든 하위 프로세스에도 시그널을 보냅니다. 따라서 `sh -c 'node server.js'` 같은 셸 래퍼가 자신이 시작한 프로세스를 고아 상태로 남길 수 없습니다.

## 타임아웃 {#timeouts}

```typescript
await $`npm install`.timeout(60000);
await $`npm install`.timeout('60s');
```

명령은 기본적으로 30초 후에 타임아웃됩니다. 타임아웃이 발생하면 `TimeoutError`로 거부되고, 위와 같이 생성 시 설정한 어댑터의 `killSignal`(기본값 `SIGTERM`)을 사용해 프로세스 트리를 종료합니다.

## 오류 {#errors}

0이 아닌 종료 코드는 기본적으로 `CommandError`(`exitCode`, `signal`, `stdout`, `stderr`, `command`, `duration`)를 던집니다. 명령별로 `.nothrow()`를 사용해 예외 발생을 비활성화할 수 있습니다:

```typescript
const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

종료 코드의 의미와 일반적인 실패 원인은 [문제 해결](./troubleshooting.md)을 참고하세요.

## 관련 문서 {#related-documentation}

- [셸 설정](./shell-config.md) - 셸 선택, 인용 처리, 방언(dialect)
- [로컬 문제 해결](./troubleshooting.md) - 일반적인 문제와 해결 방법
- [실행 엔진](../../core/execution-engine/overview.md) - 핵심 실행 아키텍처
- [로컬 어댑터 API](../../core/execution-engine/adapters/local-adapter.md) - API 레퍼런스
