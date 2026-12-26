---
title: "ProcessPromise API"
description: "명령 실행을 위한 체이닝 가능한 프로미스 인터페이스"
slug: "/ko/docs/api/process-promise"
locale: "ko"
canonicalId: "api/process-promise"
canonicalSha256: "01d047582c9d279c"
source_files:
  - packages/core/src/core/process-context.ts
  - packages/core/src/core/result.ts
  - packages/core/src/types/process.ts
---

# ProcessPromise API {#processpromise-api}

## 구현 참조 {#implementation-reference}

**소스 파일:**
- `packages/core/src/core/process-context.ts` - 모든 ProcessPromise 메서드를 생성하고 연결합니다
- `packages/core/src/core/result.ts` - ProcessPromise가 이행(resolve)하는 `ExecutionResult`를 정의합니다
- `packages/core/src/types/process.ts` - `ProcessPromise` 및 `ProcessHandle` 타입을 정의합니다

## 클래스: ProcessPromise {#class-processpromise}

명령을 나타내는 체이닝 가능하고 지연 실행(lazy)되는 프로미스입니다. `await`로 기다리거나, `for await`로 순회하거나, `.start()` / `.spawned` / `.child` / `.pid` 중 하나를 읽기 전까지는 아무것도 실행되지 않습니다. `Promise<ExecutionResult>` 인터페이스를 구현합니다. `` $`cmd` `` 또는 `$.exec()`로 명령을 생성하고 결과를 `await`하세요.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

const command: ProcessPromise = $`node --version`;
const result = await command;
console.log(result.text());
```

### 속성 {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
```

`stdout`과 `stderr`는 `ProcessPromise`의 스트림 속성이 **아닙니다**. 해당 이름은 아래의 설정(configurator) 메서드가 사용합니다. 도착하는 출력을 실시간으로 읽으려면 `.child.stdout` / `.child.stderr`를 사용하거나(`.spawned`가 이행된 후 사용 가능), 프로미스 자체를 `for await`로 순회하세요.

## 체이닝 메서드 {#chaining-methods}

### pipe() {#pipe}

명령의 출력을 다른 곳으로 파이프(pipe)합니다.

`pipe(target: PipeTarget, ...values: unknown[]): ProcessPromise`

**매개변수:**
- `target` - 명령 문자열, 다른 `ProcessPromise`, `Command` 객체, `Transform`/`Writable` 스트림, 줄 단위 처리 함수 `(line: string) => void`, 조건부 함수 `(result: ExecutionResult) => Command | string | null`, 또는 템플릿 리터럴(`.pipe` 자체를 태그로 호출)
- `values` - 템플릿 리터럴로 호출할 때 보간되는 값

**반환값:** 파이프된 명령에 대한 새 `ProcessPromise`

**예제:**
```typescript
import { $ } from '@xec-sh/core';

// Simple pipe
await $`cat file.txt`.pipe('grep pattern');

// Multiple pipes
await $`printf 'b\na\nb\n'`
  .pipe('sort')
  .pipe('uniq');

// With template literals — .pipe itself is a tag
const pattern = 'error';
await $`journalctl -u app`.pipe`grep ${pattern}`;
```

보간된 값은 기본 태그와 마찬가지로 대상 셸에 맞게 이스케이프됩니다. 위 예제의 `pattern`에 어떤 값이 들어 있든 `grep`에는 하나의 인수로 전달됩니다. 셸이 직접 해석해야 하는 구문을 전달하려면 일반 문자열을 사용하세요.

:::caution 0.11.0에서 변경됨
0.11.0 이전에는 태그된 형식에서 보간 값을 이스케이프하지 **않고** 그대로 이어 붙였기 때문에, `;` 또는 `|`가 포함된 값이 셸 구문으로 해석되었습니다. 이를 이용해 파이프라인을 구성하던 경우에는 명령을 문자열로 대신 전달하세요.
:::

### nothrow() {#nothrow}

0이 아닌 종료 코드에서 예외를 던지지 않도록 방지합니다.

`nothrow(): ProcessPromise`

**반환값:** 오류 시 예외를 던지지 않는 ProcessPromise

**예제:**
```typescript
import { $ } from '@xec-sh/core';

// Check if file exists without throwing
const result = await $`test -f file.txt`.nothrow();
if (result.ok) {
  console.log('File exists');
} else {
  console.log('File does not exist');
}
```

### quiet() {#quiet}

터미널로의 stdout/stderr 출력을 억제합니다(출력은 여전히 결과 객체에 캡처됩니다).

`quiet(): ProcessPromise`

**반환값:** 출력이 억제된 ProcessPromise

**예제:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

`.verbose()` 체이닝 메서드는 없습니다. 그에 해당하는 기능은 최상위 `$`의 설정자(setter)인 `$.verbose = true`(실행 전 시크릿이 마스킹된 상태로 각 명령을 stderr에 출력) 또는 모든 엔진 인스턴스의 `.config.set({ verbose: true })`입니다.

### timeout() {#timeout}

지정된 시간이 지나면 명령을 실패 처리합니다.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**매개변수:**
- `duration` - 밀리초 단위 숫자, 또는 `'30s'`, `'5m'` 같은 기간 문자열
- `timeoutSignal` - 타임아웃 시 전송할 시그널(기본값: `'SIGTERM'`)

**반환값:** 타임아웃이 설정된 ProcessPromise

타임아웃이 발생하면 명령은 거부(reject)됩니다. 어댑터 전반에서 분류된 원인을 처리하려면 `ExecutionError.kind`를 기준으로 분기하세요. Node 로컬 어댑터는 `TimeoutError`를 보존합니다. 프로세스 종료 확인 실패에는 별도의 전용 오류가 있습니다.


```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`slow-command`.timeout('5s');
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out');
  }
}
```

**예제:**
```typescript
import { $ } from '@xec-sh/core';

// Timeout after 5 seconds
await $`slow-command`.timeout('5s');

// Custom signal on timeout
await $`server`.timeout('10s', 'SIGKILL');
```

## 환경 메서드 {#environment-methods}

### cwd() {#cwd}

작업 디렉터리를 설정합니다.

`cwd(path: string): ProcessPromise`

**매개변수:**
- `path` - 작업 디렉터리 경로

**반환값:** 작업 디렉터리가 설정된 ProcessPromise

**예제:**
```typescript
import { $ } from '@xec-sh/core';

// Run in specific directory
await $`npm run build`.cwd('/project');

// Chain with other methods
await $`git pull`
  .cwd('/repo')
  .quiet()
  .timeout('30s');
```

### env() {#env}

환경 변수를 설정합니다.

`env(variables: Record<string, string>): ProcessPromise`

**매개변수:**
- `variables` - 환경 변수 객체

**반환값:** 환경 변수가 설정된 ProcessPromise

**예제:**
```typescript
import { $ } from '@xec-sh/core';

// Set environment variables
await $`npm start`.env({
  NODE_ENV: 'production',
  PORT: '3000'
});

// Add a required value to the inherited process environment
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
await $`deploy`.env({ API_KEY: apiKey });
```

### shell() {#shell}

실행에 사용할 셸을 설정합니다.

`shell(shell: string | boolean): ProcessPromise`

**매개변수:**
- `shell` - 셸 경로, 또는 셸 없이 실행하려면 `false`

**반환값:** 셸이 설정된 ProcessPromise

**예제:**
```typescript
import { $ } from '@xec-sh/core';

// Use specific shell
await $`echo $SHELL`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`node script.js`.shell(false);
```

## 입출력 메서드 {#inputoutput-methods}

### stdin {#stdin}

메서드가 아니라 즉시 사용할 수 있는 쓰기 가능한 스트림(writable stream) 속성입니다. 쓰기 작업은 버퍼링되었다가 실제로 프로세스가 생성(spawn)되면 전달되므로 `.start()`를 먼저 호출할 필요가 없습니다.

`readonly stdin: NodeJS.WritableStream`

**예제:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// String input
const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
await p;

// Stream input
const sorted = $`sort`;
fs.createReadStream('input.txt').pipe(sorted.stdin);
console.log((await sorted).stdout);
```

입력 전체를 미리 제공하려면 `.exec()` / `execute()`를 통해 `Command`의 일부로 전달하거나 위처럼 쓰고 닫기(`.end()`)를 호출하세요. 값을 인수로 받는 `.stdin(input)` 체이닝 메서드는 없습니다.

### kill() {#kill}

프로세스와 그 프로세스가 생성한 모든 하위 프로세스를 종료합니다. 로컬, Docker 및 Kubernetes에서는 직계 자식 프로세스뿐만 아니라 프로세스 트리 전체에 시그널을 보내므로 `sh -c 'node server.js'`가 서버를 고아(orphan) 프로세스로 남기지 않습니다.

`kill(signal?: NodeJS.Signals): void`

**매개변수:**
- `signal` - 전송할 시그널(기본값: `'SIGTERM'`)

**예제:**
```typescript
import { $ } from '@xec-sh/core';

const proc = $`node -e 'setInterval(() => {}, 1000)'`.nothrow().start();
await proc.spawned;
proc.kill('SIGTERM');
const result = await proc;
console.log(result.signal, result.exitCode);
```

### start() / spawned / child / pid {#start--spawned--child--pid}

명령은 지연 실행됩니다. 프로미스를 `await`하거나 순회하거나, 이 항목 중 하나에 접근하기 전까지는 아무것도 실행되지 않습니다.

`start(): ProcessPromise`

`readonly spawned: Promise<ProcessHandle>`

`readonly child?: ProcessHandle`

`readonly pid?: number`

`start()`는 결과를 기다리지 않고 실행을 시작합니다. `.spawned`는 명령이 실제로 실행 중일 때 이행됩니다(프로세스 생성은 비동기이며, SSH "프로세스"는 먼저 연결이 필요합니다). `.child`와 `.pid`는 암묵적으로 `.start()`를 호출하는 동기 읽기 속성이므로, 둘 중 하나에 접근하면 부수 효과로 실행이 시작됩니다.

`ProcessHandle`(`.child`의 타입이자 `.spawned`가 이행하는 값)은 모든 환경에서 일관된 형태를 가집니다.

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessHandle = Awaited<ProcessPromise['spawned']>;

function reportHandle(handle: ProcessHandle) {
  console.log(handle.pid);
  handle.stdout?.on('data', chunk => console.log(chunk.toString()));
}
```

**예제:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
handle.stdout?.on('data', chunk => console.log(chunk.toString()));
```

## 출력 메서드 {#output-methods}

### lines() {#lines}

명령이 완료되면 출력을 줄 배열로 가져옵니다. 이는 비동기 이터러블이 아니라 일반 프로미스이므로 반환값에 직접 `for await`를 사용할 수 없습니다.

`lines(): Promise<string[]>`

**예제:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

줄은 `\n` 또는 `\r\n`으로 끝나며, 줄 끝 문자는 절대 줄에 포함되지 않습니다. Windows에서 실행한 명령이나 어디서든 호출한 Windows 도구도 POSIX 환경과 동일한 배열을 반환합니다. 단독 `\r`은 그대로 유지되는데, 이는 진행률 표시줄이 줄의 시작으로 돌아갈 때 쓰는 문자이지 줄바꿈이 아니기 때문입니다.

명령이 끝난 뒤가 아니라 줄이 도착하는 즉시 처리하려면 `ProcessPromise` 자체를 순회하세요. 아래의 [비동기 순회](#async-iteration)를 참고하세요.

### json() {#json}

앞뒤 공백을 제거한 출력을 JSON으로 파싱합니다.

`json<T = any>(): Promise<T>`

**타입 매개변수:**
- `T` - 예상되는 JSON 타입

**반환값:** 파싱된 JSON으로 이행되는 프로미스

**예제:**
```typescript
import { $ } from '@xec-sh/core';

// Parse JSON output
const data = await $`cat package.json`.json();
console.log(data.name, data.version);

// With type
interface Config {
  host: string;
  port: number;
}
const config = await $`cat config.json`.json<Config>();
```

### text() {#text}

앞뒤 공백을 제거한 출력을 문자열로 가져옵니다.

`text(): Promise<string>`

**반환값:** 출력 텍스트로 이행되는 프로미스

**예제:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
console.log(content);
```

### buffer() {#buffer}

출력을 `Buffer`로 가져옵니다. `await`하기 전에 `ProcessPromise`에서 직접 이 방식으로 호출하면 이미 디코딩된 `stdout` 문자열을 다시 인코딩하므로 바이너리 데이터에는 **안전하지 않습니다**.

`buffer(): Promise<Buffer>`

**예제:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

const lossy = await $`cat image.png`.buffer();          // corrupts binary output
const exact = (await $`cat image.png`).buffer();        // the awaited result's buffer() — binary-safe
fs.writeFileSync('copy.png', exact);
```

### cache() {#cache}

이 단일 명령의 결과를 캐시합니다. 명령 + 작업 디렉터리 + 환경 + 대상(호스트/컨테이너/파드)을 키로 사용하므로 서로 다른 머신에서 실행한 동일한 명령이 충돌하지 않습니다.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**매개변수:**
- `options.key` - 계산된 캐시 키를 재정의합니다
- `options.ttl` - 밀리초 단위 유효 시간(기본값: 60000)
- `options.invalidateOn` - 실행 성공 시 무효화할 다른 캐시 키에 일치시키는 glob 스타일 패턴

**예제:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

## 고급 메서드 {#advanced-methods}

### retry {#retry}

`ProcessPromise`에는 `.retry()` 메서드가 없습니다. 대신 동일한 `RetryOptions`를 받는 두 가지 실제 대안이 있습니다.

```typescript
import type { RetryOptions } from '@xec-sh/core';

const options = {
  maxRetries: 3,
  initialDelay: 100,
  maxDelay: 30_000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => result.exitCode === 75,
  onRetry: (attempt, result, nextDelay) => console.log(attempt, result.exitCode, nextDelay),
} satisfies RetryOptions;
```

독립 실행형 `retry()` 내보내기 함수는 단일 호출을 감싸고 `CommandError`를 던지는 동안 재시도합니다(`CommandError`가 아닌 예외는 버그로 간주되어 즉시 전파됩니다). 재시도 횟수가 소진되면 모든 시도의 결과를 담은 `RetryError`를 던집니다.

```typescript
import { $ } from '@xec-sh/core';

import { retry } from '@xec-sh/core';

const result = await retry(() => $`flaky-command`, { maxRetries: 5, initialDelay: 1000 });
```

`$.retry(options)`는 **엔진** 체이닝 메서드로, `ProcessPromise` 메서드가 아니라 해당 엔진을 통해 실행되는 모든 명령에 재시도를 적용하는 새 엔진을 반환합니다.

```typescript
import { $ } from '@xec-sh/core';

await $.retry({ maxRetries: 5 })`network-request`;
```

### signal() {#signal}

중단 시그널(abort signal)을 제공합니다.

`signal(signal: AbortSignal): ProcessPromise`

**매개변수:**
- `signal` - 취소를 위한 AbortSignal

**예제:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after timeout
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  // Aborting kills the process, so this is a CommandError carrying the
  // signal it died from — not a generic AbortError.
  if (error instanceof CommandError && error.signal) {
    console.log('Cancelled:', error.signal);
  }
}
```

## 비동기 순회 {#async-iteration}

`ProcessPromise` 자체는 비동기 이터러블(async-iterable)이므로 명령이 끝날 때까지 기다리지 않고 도착하는 대로 줄 단위로 스트리밍합니다. 덕분에 tail/follow 스타일의 명령에서도 바로 동작합니다.

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f log.txt`) {
  console.log('Log:', line);
}
```

`.stdout(customWritable)`은 출력을 해당 쓰기 가능한 스트림으로 보냅니다. 텍스트 청크를 소비할 때는 콜백을 사용하고, 프로세스를 쓰기 가능한 대상에 연결할 때는 `.pipe(writable)`을 사용하세요. 스트림 동작은 명령을 시작하기 전에 설정해야 합니다. 명령 결과는 해당 대상의 캡처 정책을 반영합니다.

## 결과 속성 {#result-properties}

### ExecutionResult {#executionresult}

`await`된 `ProcessPromise`가 이행되어 반환하는 객체입니다.

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const result: ExecutionResult = await $`node --version`;
console.log(result.text(), result.duration, result.startedAt, result.finishedAt);
const bytes: Buffer = result.buffer();
```

**예제:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`echo hello`.nothrow();

console.log(result.stdout);    // "hello\n"
console.log(result.stderr);    // ""
console.log(result.exitCode);  // 0
console.log(result.ok);        // true
console.log(result.duration);  // e.g. 15
```

`ExecutionResult`는 완료된 출력에 대한 공개 계약입니다. `.buffer()` 메서드는 캡처된 원본 바이트를 노출하며, `.text()`, `.json()` 및 `.lines()`는 디코딩된 뷰를 제공합니다.

## 오류 처리 {#error-handling}

### CommandError {#commanderror}

명령이 0이 아닌 상태로 종료될 때 발생합니다(`nothrow()`를 사용한 경우 제외). `ProcessError` 클래스는 존재하지 않으며, 실제 이름은 `CommandError`이고 기본 클래스 `ExecutionError`를 확장합니다.

```typescript
import type { CommandError } from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
```

**예제:**
```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Error output:', error.stderr);
    console.log('Duration:', error.duration, 'ms');
  }
}
```

## 성능 특성 {#performance-characteristics}

지연 생성(lazy construction)을 통해 실행 전에 명령을 구성할 수 있습니다. 워크로드에서 사용하는 어댑터와 캡처 정책을 기준으로 처리량과 메모리를 측정하세요. 기본 `maxBuffer` 상한은 `Command` 수준에서 설정되어 있지 않아(잘림 없음) 명시적으로 설정하지 않는 한 제한되지 않으며, 설정된 경우 상한을 초과하면 조용히 자르는 대신 `MaxBufferExceededError`를 던집니다.

## 사용 패턴 {#usage-patterns}

### 순차 실행 {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

// Chain commands sequentially
await $`npm install`;
await $`npm test`;
await $`npm run build`;
```

### 병렬 실행 {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

// Install before starting independent checks
await $`npm install`.quiet();
const [build, lint, test] = await Promise.all([
  $`npm run build`.quiet(),
  $`npm run lint`.nothrow(),
  $`npm test`.timeout('60s')
]);
```

### 오류 복구 {#error-recovery}

```typescript
import { $ } from '@xec-sh/core';

// Try primary, fallback to secondary
const result = await $`primary-command`.nothrow();
if (!result.ok) {
  await $`fallback-command`;
}
```

### 스트림 처리 {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// Process a live stream of filenames as they're found
for await (const file of $`find . -name "*.log"`) {
  const { size } = await fs.promises.stat(file);
  console.log(`${file}: ${size} bytes`);
}
```

## 관련 문서 {#related-documentation}

- [실행 엔진](./execution-engine.md) - ProcessPromise를 생성하는 엔진
- [타입](./types.md) - TypeScript 타입 정의
- [오류 처리](../guides/advanced/error-handling.md) - 오류 처리 패턴
- [스트림 처리](../scripting/patterns/streaming.md) - 스트림 패턴
