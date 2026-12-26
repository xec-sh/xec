---
title: "스트리밍 패턴"
description: "Xec를 통한 실시간 출력, 배압, 취소 및 제한된 처리"
slug: "/ko/docs/scripting/patterns/streaming"
locale: "ko"
canonicalId: "scripting/patterns/streaming"
canonicalSha256: "3ff4e95adc5648bd"
---

# 스트림 처리 패턴 {#stream-processing-patterns}

Xec는 명령 실행과 취소를 담당합니다. 그 출력은 증분 처리를 위해 Node 스트림 및 비동기 이터레이터에 연결됩니다.

## `.pipe()`의 실제 동작 방식 {#how-pipe-actually-behaves}

`ProcessPromise.pipe()`는 완료된 명령을 기다렸다가 수집된 출력을 전달합니다. 호출하기 전에 명령을 설정하세요.

```typescript
import { $ } from '@xec-sh/core';

await $`git status --short`.timeout('10s').pipe(process.stdout);
```

실시간 출력이 필요하면 `.stdout()` 및 `.stderr()`를 설정하거나, 명령의 비동기 이터레이터를 소비하거나, `await command.spawned`를 통해 읽기 가능한 스트림에 접근하세요. 로그를 무기한으로 추적하는 명령에는 마감 시간이나 `AbortSignal`을 사용하세요.

## 기본 출력 스트리밍 {#basic-output-streaming}

### 콘솔로 스트리밍 {#streaming-to-console}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(process.stdout)
  .stderr(process.stderr)
  .timeout('5m');
```

명령은 프로세스 완료와 출력 전달이 끝난 후 해결(resolve)됩니다. 0이 아닌 종료 코드는 거부(reject)됩니다. 전역 출력 스트림은 열린 상태로 유지됩니다.

### 파일로 스트리밍 {#streaming-to-files}

```typescript
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(createWriteStream('build.log', { flags: 'a' }))
  .stderr(process.stderr)
  .timeout('5m');
```

로컬 어댑터는 전달된 파일 대상을 종료(end)하고 완료를 기다립니다. 동시 실행되는 명령에는 별도의 대상을 지정하거나, 쓰기를 직렬화하는 명시적인 단일 소유자를 사용하세요.

## 실시간 로그 처리 {#real-time-log-processing}

### 로그 파싱 및 필터링 {#log-parsing-and-filtering}

```typescript
import { $ } from '@xec-sh/core';

const command = $`journalctl --user -u worker -o json -f`
  .signal(AbortSignal.timeout(60_000));
for await (const line of command) {
  const event: unknown = JSON.parse(line);
  if (typeof event === 'object' && event !== null && 'MESSAGE' in event) {
    console.log(event.MESSAGE);
  }
}
```

이터레이터는 청크 경계에 걸친 UTF-8 문자와 완전한 줄 경계를 보존합니다. JSON 파싱 오류는 전파됩니다. 루프를 빠져나오면 명령이 취소되고 완료될 때까지 기다립니다.

### 다중 소스 로그 집계 {#multi-source-log-aggregation}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const signal = AbortSignal.timeout(30_000);
const readers = hosts.map(async host => {
  for await (const line of $.ssh(`deploy@${host}`)`journalctl --user -n 100`.signal(signal)) {
    console.log(JSON.stringify({ host, receivedAt: new Date().toISOString(), line }));
  }
});
const outcomes = await Promise.allSettled(readers);
const failures = outcomes.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
if (failures.length) throw new AggregateError(failures, 'Log collection failed');
```

각 소스는 자체 순서를 유지합니다. 여러 머신에 걸쳐 이벤트를 재구성할 때는 수신 타임스탬프와 함께 소스 타임스탬프를 기록하세요.

## 스트림 변환 {#stream-transformation}

### 데이터 변환 파이프라인 {#data-transformation-pipeline}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

const command = $`git log --format=%s -100`.timeout('10s');
await pipeline(
  Readable.from(command),
  async function* (lines) {
    for await (const line of lines) yield `[commit] ${String(line)}\n`;
  },
  createWriteStream('commits.log'),
);
```

Node의 pipeline은 대상 오류를 전파하고 입력을 닫습니다. Xec의 이터레이터는 연결된 프로세스 수명을 해당 파이프라인에 연결된 상태로 유지합니다.

### JSON 스트림 처리 {#json-stream-processing}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await pipeline(
  Readable.from($`journalctl --user -o json -n 100`.timeout('10s')),
  async function* (lines) {
    for await (const line of lines) {
      const event: unknown = JSON.parse(String(line));
      yield JSON.stringify({ receivedAt: new Date().toISOString(), event }) + '\n';
    }
  },
  createWriteStream('events.ndjson'),
);
```

필드를 사용하기 전에 디코딩된 각 레코드를 애플리케이션의 스키마로 검증하세요. 잘못된 형식의 입력은 소스 및 위치와 함께 보고하세요.

## 진행률 모니터링 {#progress-monitoring}

### 진행률 스트림 {#progress-stream}

```typescript
import { $ } from '@xec-sh/core';
import { spinner } from '@xec-sh/kit';

const activity = spinner();
let bytes = 0;
activity.start('Building');
try {
  await $`pnpm build`.timeout('5m').stdout(chunk => {
    bytes += Buffer.byteLength(chunk);
    activity.message(`Building · ${bytes} output bytes`);
  });
  activity.stop('Build complete');
} catch (error) {
  activity.error('Build failed');
  throw error;
}
```

백분율은 생산자가 의미 있는 총량을 제공하는 경우에만 사용하세요. 출력 바이트 수는 관찰된 활동을 나타냅니다.

## 병렬 스트림 처리 {#parallel-stream-processing}

### 다중 스트림 프로세서 {#multi-stream-processor}

독립적인 명령의 경우 `$.parallel.settled()`는 동시성 제한, 취소 및 허용된 각 명령에 대한 결과를 제공합니다. 단일 스트림을 변환하는 경우에는 다음 그룹을 소비하기 전에 각 제한된 그룹을 await하세요. 변환 완료 순서가 입력 순서와 달라질 수 있을 때는 순서를 명시적으로 보존하세요.

## 버퍼링 및 배칭 {#buffering-and-batching}

### 배치 스트림 프로세서 {#batch-stream-processor}

```typescript
import { appendFile } from 'node:fs/promises';
import { $ } from '@xec-sh/core';

let batch: string[] = [];
for await (const line of $`git log --format=%H -1000`.timeout('30s')) {
  batch.push(line);
  if (batch.length === 100) {
    await appendFile('commits.txt', batch.join('\n') + '\n');
    batch = [];
  }
}
if (batch.length) await appendFile('commits.txt', batch.join('\n') + '\n');
```

소비자는 최대 100줄만 보관합니다. 무제한 생산자의 경우 줄 길이와 출력 보관량도 함께 제한하세요. 실행 엔진의 `maxBuffer`는 수집된 명령 출력을 제한하고 오버플로를 보고합니다. 해당 캡처 예산을 초과하는 바이트 스트림에는 직접 쓰기 가능한 대상이 적합합니다.

## 스트림에서의 오류 처리 {#error-handling-in-streams}

### 복원력 있는 스트림 파이프라인 {#resilient-stream-pipeline}

프로세스 결과와 변환 오류를 모두 보존하세요. 새 명령과 대상으로 읽기를 재시도하세요. 완료된 파일은 생산자와 작성자가 모두 성공한 후에만 원자적 이름 변경(atomic rename)으로 게시하세요. 부분 출력 파일은 미완료 상태를 유지해야 합니다.

## 전체 스트리밍 예제 {#complete-streaming-example}

이 유한 내보내기는 각 로그 레코드를 검증하고 전체 스트림이 성공한 후에만 출력을 게시합니다.

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { $ } from '@xec-sh/core';

const directory = await mkdtemp(resolve('.log-export-'));
const temporary = join(directory, 'events.ndjson');
let lineNumber = 0;
try {
  await pipeline(
    Readable.from($`journalctl --user -o json -n 1000`.timeout('30s')),
    async function* (lines) {
      for await (const line of lines) {
        lineNumber++;
        const event: unknown = JSON.parse(String(line));
        if (typeof event !== 'object' || event === null || !('MESSAGE' in event)) {
          throw new Error(`Invalid journal event at line ${lineNumber}`);
        }
        yield JSON.stringify(event) + '\n';
      }
    },
    createWriteStream(temporary, { flags: 'wx', mode: 0o600 }),
  );
  await rename(temporary, resolve('events.ndjson'));
} finally {
  await rm(directory, { recursive: true, force: true });
}
```
