---
title: "실행 API"
description: "모든 환경에서 명령을 실행하기 위한 핵심 인터페이스입니다"
slug: "/ko/docs/core/execution-engine/api/execution-api"
locale: "ko"
canonicalId: "core/execution-engine/api/execution-api"
canonicalSha256: "b173ab6b3b32d512"
---

# 실행 API {#execution-api}

핵심 실행 API는 일관되고 강력한 문법으로 모든 환경에서 명령을 실행하기 위한 기본 인터페이스를 제공합니다.

## 개요 {#overview}

실행 API(`packages/core/src/core/execution-engine.ts`)는 다음 기능을 제공합니다:

- 자연스러운 명령 실행을 위한 **템플릿 리터럴 문법**
- 조합 가능한 연산을 위한 **메서드 체이닝**
- 어댑터 간의 **환경 전환**
- 기본값과의 **설정 병합**
- 모니터링을 위한 **이벤트 발생**
- 타입 안전성을 갖춘 **결과 처리**

## 핵심 API {#core-api}

### 템플릿 리터럴 실행 {#template-literal-execution}

```typescript
import { $ } from '@xec-sh/core';

// Basic execution
const listing = await $`ls -la`.text();
console.log(listing);

// With variables
const file = 'document.txt';
await $`cat ${file}`;

// Multi-line commands
await $`
  cd /app
  npm install
  npm run build
`;
```

### ExecutionEngine 클래스 {#executionengine-class}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Create custom instance
const engine = new ExecutionEngine({
  shell: '/bin/zsh',
  cwd: '/home/user',
  env: {
    NODE_ENV: 'production'
  }
});

// A raw ExecutionEngine instance isn't callable as a template tag itself —
// only $ and the contexts it returns (from .local(), .ssh(), ...) are.
// Use .run() directly:
await engine.run`command`;
```

여기서 `shell`은 두 가지를 동시에 결정합니다. 하나는 명령을 실행할 셸이고, 다른 하나는 보간된 값을 어떤 문법에 맞춰 따옴표로 감쌀지입니다. Linux에서 `cmd.exe`를 지정하거나 Windows에서 `bash`를 지정하면 실제로 구문을 파싱할 셸에 맞춰 이스케이프가 적용되므로, 두 동작이 서로 어긋나는 일은 없습니다.

:::caution 0.11.0에서 변경됨
이전에는 생성자에 전달된 `shell`이 아무것도 설정하지 않았으며, `$.defaults({ shell })`와 명령별 `.shell(...)`만 적용되었습니다. 생성 시점에 설정한 뒤 다른 곳에서 우회 처리를 해두었다면 해당 우회 코드를 제거하세요.
:::

### 어댑터 선택 {#adapter-selection}

```typescript
// Local execution (default)
await $`local-command`;
await $.local()`explicit-local`;

// SSH execution
await $.ssh({ host: 'server', username: 'user' })`remote-command`;

// Docker execution
await $.docker({ container: 'app' })`container-command`;

// Kubernetes execution
await $.k8s({ pod: 'worker', namespace: 'default' })`pod-command`;
```

## 명령 구성 {#command-building}

### 문자열 보간 {#string-interpolation}

```typescript
// Safe interpolation
const userInput = "'; rm -rf /";
await $`echo ${userInput}`;  // Automatically escaped

// Array expansion
const files = ['file1.txt', 'file2.txt', 'file3.txt'];
await $`cat ${files}`;  // Expands to: cat file1.txt file2.txt file3.txt
```

객체를 플래그로 자동 변환하는 기능은 없습니다. 객체를 보간하면 JSON 문자열로 변환되므로 원하는 결과가 나오지 않는 경우가 많습니다. 플래그 목록은 직접 구성하세요:

```typescript
const options = { verbose: true, recursive: true };
const flags = [
  options.verbose && '--verbose',
  options.recursive && '--recursive',
].filter(Boolean);
await $`rsync ${flags} source/ dest/`;
```

### 명령 옵션 {#command-options}

단일 `.options()` 호출은 존재하지 않습니다. 각 옵션은 `ProcessPromise`의 체이닝 가능한 개별 메서드로 제공되며, 메서드로 노출되지 않은 옵션(예: `maxBuffer`)은 템플릿 태그가 실행되기 전에 엔진의 `.with()`에 필드로 전달합니다:

```typescript
// Chainable per-command options
const result = await $`command`
  .timeout(5000)
  .shell('/bin/bash')
  .env({ CUSTOM_VAR: 'value' });

// maxBuffer is set on the engine, not on the ProcessPromise
const result2 = await $.with({ maxBuffer: 10 * 1024 * 1024 })`command`;  // 10MB
```

## 환경 설정 {#environment-configuration}

### 작업 디렉터리 {#working-directory}

```typescript
// Change working directory
await $`pwd`.cwd('/tmp');  // Outputs: /tmp

// Chain with cd()
const project = $.cd('/project');
await project`npm install`;
await project`npm test`;

// Temporary directory change
import { within } from '@xec-sh/core';

await within('/tmp', async () => {
  await $`create-temp-files`;
});  // Returns to original directory
```

`within`은 엔진 메서드가 아닌 독립 함수이므로 `$.within`은 없습니다. 또한 단순한 `cwd` 문자열 대신 전체 설정 객체를 받을 수 있으며(`within({ cwd: '/tmp', defaultEnv: {...} }, fn)`), 비동기 콜백이 아닌 경우를 위한 동기 버전인 `withinSync`도 제공합니다.

### 환경 변수 {#environment-variables}

```typescript
// Set environment variables
await $`node script.js`.env({
  NODE_ENV: 'production',
  API_KEY: 'secret'
});

// Merge with existing
const production = $.env({ NODE_ENV: 'production' });
await production`npm start`;
```

`.env()`는 상속된 환경에 병합하는 역할만 합니다. 단일 `Record<string, string>` 인수만 받으며, 두 번째 옵션 인수나 환경을 완전히 교체·초기화하는 방법은 제공하지 않습니다.

### 셸 설정 {#shell-configuration}

```typescript
// Use specific shell
await $`echo $0`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`ls`.shell(false);
```

`.shell()`은 문자열(셸 경로 또는 이름)이나 불리언만 받을 수 있으며, 추가 셸 플래그를 전달하기 위한 객체 형식은 지원하지 않습니다. 대신 명령 자체에 포함하세요: `` await $`set -eo pipefail; complex-script` ``.

## 프로세스 제어 {#process-control}

### 시그널 및 종료 {#signals-and-termination}

```typescript
// Handle signals
const longRunning = $`sleep 100`;

// Send signal
setTimeout(() => longRunning.kill('SIGTERM'), 5000);

// Graceful shutdown
const server = $`node server.js`;
process.on('SIGINT', async () => {
  await server.kill('SIGTERM');
  await new Promise(resolve => setTimeout(resolve, 5000));
  await server.kill('SIGKILL');
});
```

### AbortController {#abort-controller}

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 10_000);
try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof Error && controller.signal.aborted) {
    console.log('Task cancelled');
  } else {
    throw error;
  }
} finally {
  clearTimeout(timer);
}
```

## 입출력 제어 {#inputoutput-control}

### 표준 입력 {#standard-input}

`stdin`은 메서드가 아니라 실시간으로 쓸 수 있는 스트림 프로퍼티입니다. 데이터가 이미 준비되어 있는지 아니면 스트리밍할 것인지에 따라 명령에 입력을 전달하는 방법은 두 가지입니다.

데이터가 이미 준비되어 있다면 템플릿 태그가 실행되기 전에 명령 설정의 일부로 전달하세요:

```typescript
// String input
await $.with({ stdin: 'Hello, World!' })`cat`;

// Buffer input
const data = Buffer.from([0x00, 0x01, 0x02]);
await $.with({ stdin: data })`process-binary`;

// Readable stream input
import { createReadStream } from 'fs';
await $.with({ stdin: createReadStream('input.txt') })`sort`;
```

또는 `.stdin`에 직접 쓸 수도 있습니다. 쓰기 작업은 버퍼링되었다가 명령이 시작되면 전달되므로 별도의 시작 단계가 필요하지 않습니다:

```typescript
const proc = $`cat`;
proc.stdin.write('Hello, ');
proc.stdin.write('World!');
proc.stdin.end();
await proc;

// Pipe from another command
await $`generate-data`.pipe($`process-data`);
```

### 표준 출력 {#standard-output}

```typescript
// Capture output
const result = await $`echo "test"`;
console.log(result.stdout);  // "test\n"

// Stream to file
import { createWriteStream } from 'fs';
const output = createWriteStream('output.txt');
await $`ls -la`.stdout(output);

// Inherit parent process streams — .interactive() sets stdout, stderr and
// stdin to 'inherit' together; stdin specifically isn't settable through
// .stdout()/.stderr()-style chaining since it's a property, not a method
await $`interactive-command`.interactive();

// The same as an engine: $.interactive() returns a configured engine, so a
// command that owns the terminal — npm login, vim, an ssh session — runs
// attached to it. Output goes to the user, not into result.stdout, and a
// human flow deserves no deadline:
await $.interactive()`npm login`.timeout(0);

// Ignore output
await $`noisy-command`
  .stdout('ignore')
  .stderr('ignore');
```

### 표준 오류 {#standard-error}

```typescript
// Capture stderr
const result = await $`command 2>&1`;
console.log('Errors:', result.stderr);

// Redirect stderr to stdout
await $`command 2>&1`.stdout(process.stdout);
```

`.stdout()`과 `.stderr()`는 `'pipe' | 'ignore' | 'inherit'` 또는 `Writable`을 받으며, 줄 단위 콜백 함수는 받지 않습니다. stdout과 stderr가 도착하는 대로 각각 줄 단위로 처리하려면 실행 중인 프로세스 핸들에서 실시간 스트림을 읽으세요:

```typescript
const proc = $`test-command`;
const handle = await proc.spawned;
handle.stdout?.on('data', (chunk) => console.log('OUT:', chunk.toString()));
handle.stderr?.on('data', (chunk) => console.error('ERR:', chunk.toString()));
await proc;
```

stdout만 처리하는 경우에는 비동기 이터레이터가 더 간단합니다:
`for await (const line of $\`test-command\`)` — 줄이 도착하는 대로 스트리밍하지만 stdout만 다룰 수 있습니다.

## 결과 처리 {#result-handling}

### 결과 객체 {#result-object}

```typescript
// Result structure
interface ExecutionResult {
  stdout: string;
  stderr: string;
  stdall: string;       // stdout and stderr merged in arrival order
  exitCode: number;
  signal?: string;
  ok: boolean;          // exitCode === 0 && !signal
  cause?: string;        // set when !ok: 'signal: SIGTERM' or 'exitCode: 1'
  command: string;
  duration: number;
  startedAt: Date;
  finishedAt: Date;
  adapter: string;
  host?: string;         // set for SSH
  container?: string;    // set for Docker/Kubernetes
  text(): string;
  json<T = any>(): T;
  lines(): string[];
  buffer(): Buffer;      // exact bytes, binary-safe
  toMetadata(): object;
  throwIfFailed(): void;
}

const result = await $`echo "test"`;
console.log({
  output: result.stdout,
  errors: result.stderr,
  success: result.ok,
  time: result.duration
});
```

`killed` 필드는 없습니다. 시그널로 종료된 프로세스는 `signal`과 `ok`로 구분할 수 있습니다(`exitCode`가 `0`으로 나타나더라도 시그널이 발생하면 `ok`는 항상 `false`입니다).

### 오류 처리 {#error-handling}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error('Command failed:', error.exitCode);
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.error('Configuration file is unavailable');

const checked = await $`test -s config.json`.nothrow();
switch (checked.exitCode) {
  case 0: console.log('Configuration contains data'); break;
  case 1: console.log('Configuration is missing or empty'); break;
  default: throw new Error(`Unexpected check status ${checked.exitCode}`);
}
```

## 이벤트 시스템 {#event-system}

### 명령 이벤트 {#command-events}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

// Listen for execution events
$.on('command:start', ({ command, adapter }) => {
  console.log(`Starting: ${command} (${adapter})`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed in ${duration}ms with code ${exitCode}`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

`command:output` 이벤트는 없으며, `command:start`에는 `id`가 포함되지 않습니다. 모든 이벤트에 공통으로 포함되는 `timestamp`와 `adapter` 외에 `command`, `args`, `cwd`, `shell`, `envKeys`(환경 변수 *이름*만 포함되며 값은 포함되지 않음)만 전달됩니다.

### 사용자 지정 이벤트 {#custom-events}

```typescript
import { EventEmitter } from 'node:events';
import { $ } from '@xec-sh/core';

const workflow = new EventEmitter<{ progress: [event: { phase: string }] }>();
const report = (event: { phase: string }) => console.log(event.phase);
workflow.on('progress', report);
try {
  workflow.emit('progress', { phase: 'build' });
  await $`pnpm build`;
  workflow.emit('progress', { phase: 'complete' });
} finally {
  workflow.off('progress', report);
}
```

## 유틸리티 메서드 {#utility-methods}

### 텍스트 처리 {#text-processing}

```typescript
// Get output as text (trimmed)
const text = await $`echo "  text  "`.text();
console.log(text);  // "text" (no whitespace)

// Get output lines
const lines = await $`ls -1`.lines();
lines.forEach(line => console.log(`File: ${line}`));

// Get as JSON
const json = await $`echo '{"key": "value"}'`.json();
console.log(json.key);  // "value"
```

### 불리언 검사 {#boolean-checks}

`.succeeds()`나 `.fails()`는 없으므로 `.nothrow()`를 사용한 뒤 `.ok`를 확인하세요:

```typescript
// Check if command succeeds
if ((await $`test -f file.txt`.nothrow()).ok) {
  console.log('File exists');
}

// Check if command fails
if (!(await $`test -f missing.txt`.nothrow()).ok) {
  console.log('File does not exist');
}

// Silent check (no output)
const exists = (await $`which node`.quiet().nothrow()).ok;
```

## 성능 옵션 {#performance-options}

### 타임아웃 관리 {#timeout-management}

```typescript
// Simple timeout
await $`slow-command`.timeout(5000);  // 5 seconds

// Duration strings work too
await $`slow-command`.timeout('5s');

// Timeout with custom signal
await $`server`.timeout(10000, 'SIGTERM');
```

`.timeout()`은 지속 시간(밀리초 또는 `'30s'` 같은 문자열)과 선택적 시그널을 받으며, 객체 형식은 지원하지 않습니다. 동일한 지속 시간 문자열은 `.timeout()`뿐만 아니라 `Command` 설정이 허용되는 모든 곳에서 일반 `timeout` 옵션으로 사용할 수 있습니다: `` $.with({ timeout: '30s' })`server` ``.

### 버퍼 제한 {#buffer-limits}

`maxBuffer`는 `ProcessPromise` 메서드가 아니라 `Command` 설정 필드이므로 템플릿 태그가 실행되기 전에 `.with()`를 통해 설정합니다. 이 제한을 초과하면 출력을 조용히 잘라내는 대신 `MaxBufferExceededError`를 발생시킵니다.

```typescript
// Set max buffer size
await $.with({ maxBuffer: 100 * 1024 * 1024 })`generate-output`;  // 100MB

// Streaming avoids buffering altogether
await $`infinite-output`.stdout(process.stdout);
```

### 병렬 실행 {#parallel-execution}

```typescript
// Execute commands in parallel
const results = await Promise.all([
  $`command1`,
  $`command2`,
  $`command3`
]);

// With a concurrency limit — parallel() is exported by @xec-sh/core, no
// extra dependency needed
import { parallel } from '@xec-sh/core';

const commands = ['cmd1', 'cmd2', 'cmd3', 'cmd4'];
const { succeeded, failed } = await parallel(commands, { maxConcurrent: 2 });
```

## 모범 사례 {#best-practices}

### 권장 사항 ✅ {#dos-}

```typescript
// ✅ Use template literals for safety
const userInput = "dangerous';rm -rf /";
await $`echo ${userInput}`;  // Safe

// ✅ Handle errors appropriately
const result = await $`risky-command`.nothrow();
if (!result.ok) {
  // Handle failure
}

// ✅ Set timeouts for network operations
await $`curl https://api.example.com`.timeout(10000);

// ✅ Use events for monitoring
$.on('command:error', (e) => console.error(e));
```

### 주의 사항 ❌ {#donts-}

값은 템플릿 태그를 통해 보간하고, 명령 프로미스는 완료될 때까지 유지하며, 버퍼링되는 출력은 `maxBuffer`로 제한하세요. `finally`에서 리소스를 닫고, 실패한 작업을 보고할 때는 원인(`cause`)을 보존하세요.

## 구현 세부 정보 {#implementation-details}

실행 API는 다음 위치에 구현되어 있습니다:
- `packages/core/src/core/execution-engine.ts` - 메인 엔진, 어댑터 선택, 체이닝 메서드
- `packages/core/src/core/process-context.ts` - `ProcessPromise` 생성 및 체이닝 가능한 메서드
- `packages/core/src/core/result.ts` - `ExecutionResult`
- `packages/core/src/utils/shell-escape.ts` - 템플릿 리터럴 보간 및 이스케이프

## 참고 항목 {#see-also}

- [템플릿 리터럴](/ko/docs/core/execution-engine/template-literals)
- [체이닝](/ko/docs/core/execution-engine/api/chaining)
- [조합](/ko/docs/core/execution-engine/api/composition)
- [오류 처리](/ko/docs/core/execution-engine/features/error-handling)
