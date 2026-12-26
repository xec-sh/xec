---
title: "스트리밍"
description: "명령어 출력이 도착하는 즉시 스트리밍하기"
slug: "/ko/docs/core/execution-engine/features/streaming"
locale: "ko"
canonicalId: "core/execution-engine/features/streaming"
canonicalSha256: "3c12b7b63fc80b2c"
---

# 스트리밍 {#streaming}

Xec 실행 엔진은 명령어 출력을 완료될 때까지 버퍼링하지 않고 도착하는 즉시 스트리밍하며, 해당 출력을 다른 명령어, 줄 처리 함수 또는 Node.js 스트림으로 파이프할 수 있습니다.

## 개요 {#overview}

스트리밍 지원(`packages/core/src/core/process-context.ts`,
`packages/core/src/core/pipe-implementation.ts`)은 다음 기능을 제공합니다:

- `for await`를 사용한 **실시간 줄 단위 순회**
- 다른 명령어, 줄 처리 함수, `Transform` 또는 `Writable`로의 **파이프 연산**
- stdout과 stderr의 도착 순서를 유지하는 **통합 출력**(`stdall`)
- 사용자 정의 스트림 파이프라인을 구축하기 위한 **라이브 프로세스 접근**(`.spawned`/`.child`)

## 기본 스트리밍 {#basic-streaming}

### 줄 단위 순회 {#line-by-line-iteration}

```typescript
import { $ } from '@xec-sh/core';

// Stream output in real time, as lines arrive — not buffered until the
// command finishes, which is what makes this useful for a follow like
// `tail -f`
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('LOG:', line);
}
```

이 방식은 stdout만 순회합니다.

### 줄 콜백 {#line-callbacks}

```typescript
import { $ } from '@xec-sh/core';

await $`long-running-process`.pipe((line: string) => {
  process.stdout.write(`[OUT] ${line}\n`);
});
```

`.stdout((line) => ...)`와 `.stderr((line) => ...)`는 이렇게 동작하지 **않습니다** — `.stdout()`과 `.stderr()`는 대상 스트림, 스트림 모드 또는 청크 콜백을 받습니다. `.pipe(fn)`이 stdout을 줄 단위로 묶어 전달합니다.

### 파일로 스트리밍 {#stream-to-file}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const output = createWriteStream('build.log', { flags: 'a' });
try {
  await $`pnpm build`.stdout(output).stderr(process.stderr);
} finally {
  output.end();
  await finished(output);
}
```

## 파이프 연산 {#pipe-operations}

### 명령어 파이핑 {#command-piping}

```typescript
import { $ } from '@xec-sh/core';

const filtered = $`cat data.json`.pipe($`jq '.items[]'`);
const result = await filtered.pipe($`sort -n`);
console.log(result.stdout);
```

파이프라인 대상은 지연 `ProcessPromise`, 명령어 문자열, 명령어 객체 또는 태그된 템플릿이 될 수 있습니다. 파이프라인을 실행하기 전에 각 명령어를 구성하세요. 완료된 결과에는 출력과 메타데이터가 포함됩니다.

### 크로스 환경 파이핑 {#cross-environment-piping}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'web-1.example.com', username: 'deploy' });
await $`printf %s ${'configuration'}`.pipe(remote`cat > /srv/app/config.txt`);
```

대상은 자체 어댑터와 옵션을 유지합니다. 대용량 파일이나 바이너리 파일에는 전송 API를 사용하세요. 명령어 파이프라인은 어댑터와 파이프라인 구현에 따라 출력을 버퍼링할 수 있습니다.

## 변환 스트림 {#transform-streams}

### 데이터 변환 {#data-transformation}

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

// Wire the transform's own output first — .stdout() hands it the raw
// output, it does not also arrange where the transformed output goes
uppercase.pipe(process.stdout);
await $`echo "hello world"`.stdout(uppercase);  // Outputs: HELLO WORLD
```

`@xec-sh/core`에서 내보내는 `pipeUtils`에는 이를 위한 몇 가지 기본 제공 변환이 포함되어 있습니다: `pipeUtils.toUpperCase()`, `pipeUtils.grep(pattern)`, `pipeUtils.replace(search, replacement)`, 그리고 `pipeUtils.tee(...destinations)`(각 청크를 모든 대상에 기록한 뒤 그대로 통과시킵니다).

```typescript
import { pipeUtils } from '@xec-sh/core';

const grep = pipeUtils.grep(/ERROR/);
grep.pipe(process.stdout);
await $`cat app.log`.stdout(grep);
```

### 줄 처리 {#line-processing}

줄 단위 처리에는 직접 작성한 `Transform`보다 위에 나온 `.pipe(fn)`이 더 간단하며 이미 줄 단위로 올바르게 버퍼링됩니다. 원시 `Transform`의 `transform()` 콜백은 임의의 청크를 수신하므로 내부에서 `\n`으로 분할하면 한 줄이 두 번의 호출에 걸쳐 쪼개질 수 있습니다. `.pipe(fn)`에는 이러한 문제가 없습니다:

```typescript
await $`tail -f app.log`.pipe((line: string) => {
  if (line.includes('ERROR')) {
    console.log(`[${new Date().toISOString()}] ${line}`);
  }
});
```

## 다중 스트림 관리 {#multi-stream-management}

### 개별 스트림 처리 {#separate-stream-handling}

```typescript
// Handle stdout and stderr with separate callbacks
await $`npm test`
  .pipe((line: string) => console.log(`✓ ${line}`));
  // .pipe() only attaches to stdout — see stdall below for a
  // stderr-inclusive view
```

stdout과 stderr이 도착하는 즉시 각각 다르게 반응하려면 라이브 프로세스 핸들에서 직접 읽으세요:

```typescript
const p = $`npm test`;
const handle = await p.spawned;
handle.stdout?.on('data', (chunk) => console.log(`✓ ${chunk}`));
handle.stderr?.on('data', (chunk) => console.error(`✗ ${chunk}`));
await p;
```

### 통합 출력 {#combined-output}

```typescript
// stdout and stderr merged in the order they actually arrived — the full
// picture of which step was running when something printed
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

## 로그 스트리밍 {#log-streaming}

### 실시간 로그 {#real-time-logs}

```typescript
// Stream Docker logs (the docker CLI, piped through a line processor)
await $`docker logs -f --tail 100 --timestamps my-container`
  .pipe((line: string) => {
    const [timestamp, ...message] = line.split(' ');
    console.log({ timestamp, message: message.join(' ') });
  });

// Stream Kubernetes logs — K8sPod.follow, reached through .pod()
const stream = await $.k8s({ namespace: 'production' }).pod('my-pod').follow(line => {
  process.stdout.write(`[K8S] ${line}`);
}, { container: 'app' });
try { await stream.completion; } finally { await stream.stop(); }
```

### 다중 소스 로그 수집 {#multi-source-log-aggregation}

```typescript
// Aggregate logs from multiple SSH hosts
async function aggregateLogs(sources: string[]) {
  await Promise.all(sources.map(source =>
    $.ssh(source)`tail -f /var/log/app.log`
      .pipe((line: string) => {
        console.log(`[${source}] ${line}`);
      })
  ));
}

await aggregateLogs(['server1', 'server2', 'server3']);
```

## 커스텀 파이프라인 구축 {#building-a-custom-pipeline}

명령어가 실행 중일 때 `.spawned`는 실제 Node.js `stdout`/`stderr`/`stdin` 스트림을 가진 라이브 `ProcessHandle`로 확인됩니다. 이는 `.pipe()`/`.stdout()`가 직접 다루지 않는 기능을 위해 Node 자체의 스트림 API(`pause()`/`resume()`, `pipeline()`, 사용자 정의 `highWaterMark` 등)에 접근하는 방법입니다:

```typescript
import { pipeline } from 'stream/promises';
import { createWriteStream } from 'fs';

const p = $`gunzip -c archive.tar.gz`;
const handle = await p.spawned;

await pipeline(
  handle.stdout!,
  createWriteStream('archive.tar')
);

await p;
```

```typescript
// Pause and resume a live stream
const p = $`tail -f /var/log/syslog`;
const handle = await p.spawned;

setTimeout(() => { handle.stdout?.pause(); console.log('paused'); }, 5000);
setTimeout(() => { handle.stdout?.resume(); console.log('resumed'); }, 10000);
```

## 스트림의 오류 처리 {#error-handling-in-streams}

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`journalctl --since '5 minutes ago'`.stdout(process.stdout);
} catch (error) {
  throw new Error('Journal stream failed', { cause: error });
}
```

## 모범 사례 {#best-practices}

### 권장 사항 ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const destination = createWriteStream('output.txt');
try {
  await $`generate-data`.stdout(destination);
} finally {
  destination.end();
  await finished(destination);
}
```

### 피해야 할 사항 ❌ {#donts-}

실행을 await하기 전에 대상을 선택하세요. 완료 상태와 대상 오류를 추적하고, `finally`에서 소유한 스트림을 해제하며, 어댑터의 버퍼링 동작에 맞게 출력 제한을 유지하세요. 반환된 `ExecutionResult`는 완료된 명령어를 나타냅니다.

## 구현 세부 정보 {#implementation-details}

스트리밍은 다음 위치에 구현되어 있습니다:
- `packages/core/src/core/process-context.ts` - 줄 순회(`for await`), `.spawned`/`.child`
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()` 및 `pipeUtils`
- `packages/core/src/types/process-handle.ts` - 통합 라이브 프로세스 핸들

## 참고 항목 {#see-also}

- [실행 API](/ko/docs/core/execution-engine/api/execution-api)
- [파이프 연산](/ko/docs/core/execution-engine/api/chaining)
- [파일 연산](/ko/docs/core/execution-engine/features/file-operations)
- [성능 최적화](/ko/docs/core/execution-engine/performance/optimization)
