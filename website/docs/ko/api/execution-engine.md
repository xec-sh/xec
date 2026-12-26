---
title: "실행 엔진 API"
description: "핵심 실행 엔진 API 레퍼런스"
slug: "/ko/docs/api/execution-engine"
locale: "ko"
canonicalId: "api/execution-engine"
canonicalSha256: "582ba6f24a78bca2"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/core/process-context.ts
  - packages/core/src/adapters/base-adapter.ts
---

# 실행 엔진 API {#execution-engine-api}

## 구현 참조 {#implementation-reference}

**소스 파일:**
- `packages/core/src/core/execution-engine.ts` - 메인 엔진 구현
- `packages/core/src/core/process-context.ts` - ProcessPromise 생성 및 상태 관리
- `packages/core/src/adapters/base-adapter.ts` - 기본 어댑터 인터페이스(내부용 — 내보내지 않음)

## ExecutionEngine 클래스 {#class-executionengine}

실행 엔진은 로컬, SSH, Docker 및 Kubernetes 어댑터를 통해 명령을 실행합니다. `$`는 호출 가능한 엔진입니다. `new ExecutionEngine(config)`는 템플릿 태그인 `.run`과 명령 객체를 받는 `.execute()`를 제공합니다. `createCallableEngine()`은 동일한 인스턴스를 호출 가능한 태그 형태로 노출합니다.

### 생성자 {#constructor}

```typescript
import { createCallableEngine, ExecutionEngine, type ExecutionEngineConfig } from '@xec-sh/core';

const config = {
  defaultCwd: process.cwd(),
  defaultTimeout: '30s',
  defaultEnv: { NODE_ENV: 'development' },
  captureCallSite: true,
  maxBuffer: 4 * 1024 * 1024,
} satisfies ExecutionEngineConfig;

const engine = createCallableEngine(new ExecutionEngine(config));
try {
  console.log(await engine`node --version`.text());
} finally {
  await engine.dispose();
}
```

두 번째 생성자 인자를 사용하면 파생 엔진이 새 어댑터를 생성하는 대신 기존 어댑터 맵(및 활성 연결 풀)을 재사용할 수 있습니다. 이 방식을 통해 `.with()`, `.cd()`, `.env()` 등의 체이닝 메서드가 낮은 비용으로 동작하고 체인 전반에서 SSH 연결을 유지할 수 있습니다.

### 설정 업데이트 {#configuration-updates}

생성자와 `engine.config.set()`은 동일한 별칭(`env` / `defaultEnv`, `cwd` / `defaultCwd`, `shell` / `defaultShell`, `timeout` / `defaultTimeout`)을 허용합니다. 기간(duration)은 밀리초 단위로 정규화됩니다. 두 표기가 모두 제공되면 `default*` 값이 우선하며, 환경 변수 맵은 병합될 때 중복 키에 대해 `defaultEnv` 값이 우선 적용됩니다.

`config.set()`은 상태를 변경하기 전에 전체 업데이트를 검증하고 환경 변수 키를 병합하며 호출자의 원본 객체는 변경하지 않습니다. `config.get()`은 일반 설정 데이터의 스냅샷을 반환합니다. 이후 실행되는 명령은 `encoding`, `maxBuffer`, 0이 아닌 종료 코드 정책을 포함해 해석된 자체 기본값을 전달받습니다. 이미 실행 중인 명령은 원래 스냅샷을 유지하며, 파생 엔진은 연결을 공유하면서도 자체 기본값을 유지합니다.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ timeout: '30s', env: { APP_ENV: 'development' } });
try {
  engine.config.set({ timeout: '10s', encoding: 'utf8', maxBuffer: 1024 * 1024 });
  const result = await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

어댑터 설정은 엔진을 생성할 때 고정됩니다. `config.set({ adapters: ... })`는 업데이트의 어떤 부분도 적용하기 전에 거부됩니다. 연결 풀, 클러스터 ID 또는 전송 정책을 변경하려면 필요한 어댑터 설정을 지정해 새 엔진을 생성하세요. `config.set()`은 공유 연결을 암묵적으로 재구성하지 않습니다. 명령별 설정은 `.with()`와 `execute()`를 통해 계속 사용할 수 있습니다.

### 정확한 API 페이로드 {#exact-api-payloads}

캡처된 출력은 기본적으로 민감 정보가 마스킹(redaction)됩니다. 구조화된 API 데이터를 다루려면 명령별로 `redactOutput: false` 스냅샷을 사용하세요. 이 설정은 정확한 `stdout`, `stderr`, `stdall` 및 디코딩된 JSON을 그대로 보존합니다. 오류 객체, 진단 이벤트 및 진행 메시지는 자격 증명 마스킹을 유지합니다. 부모 엔진은 기존 기본값을 그대로 유지합니다. 네이티브 프로세스 스트림과 호출자가 제공한 쓰기 가능 대상에는 원본 바이트가 전달됩니다.

```typescript
import { $ } from '@xec-sh/core';

const response = await $.with({ redactOutput: false })`docker inspect my-app`;
const containers = response.json<unknown[]>();
console.log(containers.length);
```

마스킹은 스키마 검증기가 아니라 진단용 변환입니다. 예를 들어 `token`이라는 JSON 필드는 자격 증명일 수도 있고 애플리케이션 데이터일 수도 있으므로, Xec이 그 의미를 추론할 수는 없습니다. 머신 판단에는 정확한 페이로드 모드를 사용하고, API 경계에서 디코딩된 값을 검증한 뒤 진단에 필요한 필드만 로깅하세요. 마스킹되지 않은 전체 Docker 검사(inspection) 결과를 출력하지 마세요. 환경 변수 자격 증명이 포함될 수 있습니다.

### 메서드 {#methods}

#### execute() {#execute}

완전히 지정된 `Command` 객체를 직접 실행합니다. 가장 저수준의 진입점이며, 다른 모든 실행 메서드가 최종적으로 호출하는 메서드입니다.

`execute(command: Command): Promise<ExecutionResult>`

**매개변수:**
- `command` - `Command` 객체([타입 레퍼런스](./types.md) 참고). 최소한 `command: string`이 필요합니다.

**반환값:** `Promise<ExecutionResult>` — `ProcessPromise`가 아닌 일반 프로미스입니다. 여기에는 `.nothrow()`/`.pipe()`/`.timeout()` 체이닝이 없으며, 이러한 체이닝은 아래의 태그드 템플릿 및 `.exec()` 형식에 속합니다.

**예시:**
```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
const result = await engine.execute({ command: 'ls -la' });
console.log(result.stdout);
```

`Command` 객체 대신 단순 문자열을 전달하면 동작하지 않습니다. 어댑터가 `command.command`를 읽는데 문자열에서는 이 값이 `undefined`이므로 호출이 실패합니다. 이미 문자열 형태의 명령을 가지고 있다면 대신 전체 `ProcessPromise`를 반환하는 `$.exec(command, options)`를 사용하세요:

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec('ls -la').nothrow();
```

#### ssh() {#ssh}

SSH 호스트를 대상으로 지정합니다. 단순한 `ExecutionEngine`이 아니라 `SSHExecutionContext`를 반환합니다. 아래에 나열된 전체 엔진 인터페이스 외에도 SSH 전용 멤버(`.tunnel()`, `.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()`)를 제공합니다.

`ssh(target: string | Omit<SSHAdapterOptions, 'type'>): SSHExecutionContext`

**매개변수:**
- `target` - `[user@]host[:port]` 약식 표기 또는 옵션 객체(필드 이름은 `user`가 아니라 `username`입니다)

**반환값:** `SSHExecutionContext`

**예시:**
```typescript
import { $ as engine } from '@xec-sh/core';

const sshEngine = engine.ssh('deploy@server.example.com');
await sshEngine`uptime`;

// With detailed target
const sshEngine2 = engine.ssh({
  host: 'server.example.com',
  username: 'deploy',
  port: 2222,
  privateKey: '/path/to/key'
});
```

#### docker() {#docker}

Docker 컨테이너를 대상으로 지정하거나 플루언트 API로 컨테이너를 구성합니다.

`docker(container: string): ExecutionEngine;`

`docker(options: Omit<DockerAdapterOptions, 'type'>): ExecutionEngine;`

`docker(): DockerFluentAPI;`

**매개변수:**
- `container` - 컨테이너 이름/ID 또는 옵션 객체. 인자를 모두 생략하면 플루언트 API(`.compose()`, `.network()`, `.volume()`, `.swarm()`, `.pull()`, `.ps()`, …)가 반환됩니다.

**반환값:** 컨테이너를 지정하면 `ExecutionEngine`, 인자 없이 호출하면 `DockerFluentAPI`를 반환합니다.

**예시:**
```typescript
import { $ as engine } from '@xec-sh/core';

const dockerEngine = engine.docker('my-app');
await dockerEngine`npm test`;

// With detailed target (field is `workdir`, not `workingDir`)
const dockerEngine2 = engine.docker({
  container: 'my-app',
  user: 'node',
  workdir: '/app'
});
```

#### k8s() {#k8s}

Kubernetes 파드를 대상으로 지정하거나 `.pod(name)`으로 대상을 구성합니다. `kubernetes()` 별칭은 없으며 `k8s()`가 유일한 표기입니다.

`k8s(target?: string | Omit<KubernetesAdapterOptions, 'type'>): K8sExecutionContext`

**매개변수:**
- `target` - `[namespace/]pod[:container]` 약식 표기, 옵션 객체, 또는 `.pod(name)`으로 대상을 플루언트하게 구성하려는 경우 생략 가능

**반환값:** `K8sExecutionContext`

**예시:**
```typescript
import { $ as engine } from '@xec-sh/core';

const k8sEngine = engine.k8s('app-pod');
await k8sEngine`ls /app`;

// With detailed target
const k8sEngine2 = engine.k8s({
  pod: 'app-pod',
  container: 'main',
  namespace: 'production',
  context: 'prod-cluster'
});

// Or reach a pod's extras (portForward, logs, copyTo/copyFrom) explicitly:
const pod = engine.k8s({ pod: 'app-pod', namespace: 'production', context: 'prod-cluster' }).pod('app-pod');
```

#### local() {#local}

로컬 실행 컨텍스트를 생성합니다.

`local(): ExecutionEngine`

**반환값:** `ExecutionEngine` - 로컬 컨텍스트가 적용된 새 엔진

**예시:**
```typescript
import { $ as engine } from '@xec-sh/core';

const localEngine = engine.local();
await localEngine`npm install`;
```

#### cd() {#cd}

새 작업 디렉터리를 가진 파생 엔진을 생성합니다. `~`와 상대 경로를 현재 작업 디렉터리 기준으로 해석하며 `engine`을 변경하지 않습니다.

`cd(path: string): ExecutionEngine`

**매개변수:**
- `path` - 절대 경로, 상대 경로 또는 `~`로 시작하는 디렉터리 경로

**반환값:** `ExecutionEngine` - 해석된 작업 디렉터리가 적용된 새 엔진

**예시:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine.cd('/project')`npm run build`;
```

#### env() {#env}

환경 변수를 설정합니다.

`env(variables: Record<string, string>): ExecutionEngine`

**매개변수:**
- `variables` - 환경 변수 객체

**반환값:** `ExecutionEngine` - 환경 변수가 적용된 엔진

**예시:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .env({ NODE_ENV: 'production' })`npm start`;
```

#### timeout() {#timeout}

실행 타임아웃을 설정합니다.

`timeout(duration: number | string): ExecutionEngine`

**매개변수:**
- `duration` - 밀리초 단위 숫자 또는 `'30s'`, `'5m'`와 같은 기간 문자열

**반환값:** `ExecutionEngine` - 타임아웃이 적용된 엔진

**예시:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .timeout('60s')`long-running-task`;
```

#### parallel {#parallel}

동시성 제한을 두고 여러 명령을 실행합니다. 이 멤버는 호출 가능한 메서드가 아니라 **속성**이므로 `engine.parallel(...)` 형태로 호출하면 오류가 발생합니다. 대신 소속 메서드 중 하나를 호출하세요.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
type ParallelOptions = Parameters<typeof engine.parallel.settled>[1];
const options = { maxConcurrent: 2 } satisfies ParallelOptions;
const results = await engine.parallel.settled(['npm test', 'npm run lint'], options);
console.log(results.succeeded.length, results.failed.length);
```

| 메서드 | 결과 |
| --- | --- |
| `all(commands, options?)` | 성공한 결과 배열, 실패한 명령이 있으면 거부됨 |
| `settled(commands, options?)` | `succeeded`와 `failed`로 그룹화된 결과 |
| `race(commands)` | 가장 먼저 완료(settled)된 명령 |
| `map(items, fn, options?)` | 매핑된 명령들의 그룹화된 결과 |
| `filter(items, fn, options?)` | 명령이 성공한 항목만 필터링 |
| `some(commands, options?)` | 하나 이상의 명령이 성공했는지 여부 |
| `every(commands, options?)` | 모든 명령이 성공했는지 여부 |

`ParallelOptions.maxConcurrent`는 동시에 실행할 최대 개수를 제한합니다(설정하지 않으면 무제한). `ParallelResult`는 종료 코드에 따라 명령을 `succeeded`와 `failed`로 분류합니다. `.nothrow()`가 적용되어 0이 아닌 코드로 종료된 명령은 예외를 던지지 않고 `ExecutionResult`를 담은 채 `failed`에 포함됩니다.

**예시:**
```typescript
import { $ as engine } from '@xec-sh/core';

const { succeeded, failed } = await engine.parallel.settled(
  ['npm test', 'npm run lint', 'npm run type-check'],
  { maxConcurrent: 2 }
);
```

기본 `$` 엔진에서 명령 배치를 실행하는 일반적인 경우에는 독립형 `parallel()` 내보내기를 사용하는 것이 더 간결합니다:

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel(['npm test', 'npm run lint'], { maxConcurrent: 2 });
```

### 실행 파일 조회 {#executable-lookup}

`await $.which(name)`은 선택한 대상에서 첫 번째 실행 파일 경로를 반환하거나, 조회 결과 해당 파일이 없는 것으로 확인되면 `null`을 반환합니다. `await $.isCommandAvailable(name)`은 동일한 관측 결과를 사용하여 불리언 값을 반환합니다. 두 메서드 모두 취소, 타임아웃, 인증 실패 및 사용할 수 없는 전송 오류를 그대로 전파합니다. 대상에 연결할 수 없다는 사실은 해당 명령이 없다는 증거가 아닙니다. 로컬 Windows에서는 `where.exe`를 사용하며, POSIX 대상은 셸을 통해 `which` 결과를 확인합니다. 두 경우 모두 이름은 리터럴 인자로 전달되며, 실패한 원격 전송이 실행 파일 부재로 둔갑하지 않습니다.

## ProcessPromise API {#processpromise-api}

`` $`cmd` ``와 `.exec()`가 반환하는 체이닝 가능한 지연(lazy) 프로미스입니다. `await`하거나 반복(iterate)하거나 `.start()`/`.spawned`/`.child`/`.pid` 중 하나를 읽기 전까지는 아무 작업도 실행되지 않습니다.

### 속성 {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
type ProcessHandle = Awaited<ProcessPromise['spawned']>;
```

여기서 `stdout`/`stderr`는 속성이 **아니라** 출력 대상을 설정하는 구성 메서드(`.stdout(stream)`, 아래 참고)입니다. 실행 중인 명령의 실시간 스트림을 읽으려면 `.child.stdout` / `.child.stderr`를 사용하거나 먼저 `.spawned`를 `await`하세요.

### 정확한 API 페이로드 {#exact-api-payloads-1}

`ProcessPromise`를 `await`할 때도 동일한 [명령별 페이로드 정책](#exact-api-payloads)을 사용하세요. 해결된(resolved) 결과 객체가 캡처된 바이트를 소유하며, 지연 프로미스는 실행 방식과 스트림 대상을 구성합니다.

### 메서드 {#methods-1}

#### pipe() {#pipe}

명령의 출력을 다른 명령, 스트림 또는 함수로 파이핑합니다.

`pipe(target: PipeTarget, ...args: unknown[]): ProcessPromise`

`PipeTarget`은 템플릿 리터럴, 명령 문자열, `Command` 객체, 다른 `ProcessPromise`, `Transform` 또는 `Writable` 스트림, 줄 처리 함수 `(line: string) => void`, 또는 조건부 함수 `(result: ExecutionResult) => Command | string | null`을 허용합니다.

**예시:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

await $`cat file.txt`.pipe($`grep pattern`);
await $`cat file.txt`.pipe(fs.createWriteStream('out.txt'));
```

#### nothrow() {#nothrow}

0이 아닌 종료 코드에서 예외를 던지지 않습니다.

`nothrow(): ProcessPromise`

**예시:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.log('File does not exist');
}
```

#### quiet() {#quiet}

출력을 억제합니다.

`quiet(): ProcessPromise`

**예시:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

#### timeout() {#timeout-1}

지정된 시간이 지나면 명령을 실패 처리합니다.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**예시:**
```typescript
import { $ } from '@xec-sh/core';

await $`slow-command`.timeout('5s');
```

#### signal() {#signal}

`AbortSignal`을 연결합니다. 중단하면 프로세스가 종료되며, `await` 호출은 일반 `AbortError`가 아니라 `CommandError`(시그널에 의한 종료)로 거부됩니다.

`signal(signal: AbortSignal): ProcessPromise`

**예시:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

#### cwd() {#cwd}

이 실행에 대한 작업 디렉터리를 설정합니다.

`cwd(path: string): ProcessPromise`

**예시:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm build`.cwd('/project');
```

#### env() {#env-1}

이 실행에 대한 환경 변수를 설정합니다.

`env(variables: Record<string, string>): ProcessPromise`

**예시:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm start`.env({ PORT: '3000' });
```

#### start() {#start}

`await`하지 않고 실행을 시작합니다. 명령이 끝나기 전에 `.child`/`.spawned`/`.pid`에 접근해야 할 때 유용합니다.

`start(): ProcessPromise`

**예시:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
```

#### cache() {#cache}

이 단일 명령의 결과를 캐시합니다. `command + cwd + env + target`을 키로 사용하므로, 서로 다른 호스트나 컨테이너에서 실행된 같은 명령이 충돌하지 않습니다.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**예시:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

#### kill() {#kill}

프로세스뿐만 아니라 해당 프로세스가 생성한 모든 하위 프로세스(직접 자식 프로세스만이 아닌 전체 프로세스 트리)를 종료합니다.

`kill(signal?: NodeJS.Signals): void`

#### stdin {#stdin}

메서드가 아니라 쓰기 가능한 스트림 속성입니다. 쓰기 작업은 버퍼링되었다가 프로세스가 스폰되면 전달되므로 먼저 `.start()`를 호출할 필요가 없습니다.

`readonly stdin: NodeJS.WritableStream`

**예시:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
const result = await p;
```

#### lines() {#lines}

출력을 줄 단위 문자열 배열로 가져옵니다.

`lines(): Promise<string[]>`

**예시:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

#### json() {#json}

앞뒤 공백을 제거한 출력을 JSON으로 파싱합니다.

`json<T = any>(): Promise<T>`

**예시:**
```typescript
import { $ } from '@xec-sh/core';

const data = await $`cat package.json`.json();
console.log(data.name, data.version);
```

#### text() {#text}

앞뒤 공백을 제거한 출력을 문자열로 가져옵니다.

`text(): Promise<string>`

**예시:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
```

#### buffer() {#buffer}

출력을 `Buffer`로 가져옵니다. `await`하지 않은 `ProcessPromise`에서 이 메서드를 직접 호출하면 이미 디코딩된 `stdout` 문자열을 다시 인코딩하므로 바이너리 출력에는 **안전하지 않습니다**. 명령이 기록한 정확한 바이트를 얻으려면 대신 `await`된 `ExecutionResult`에서 `.buffer()`를 호출하세요:

`buffer(): Promise<Buffer>`

**예시:**
```typescript
import { $ } from '@xec-sh/core';

const lossyBuffer = await $`cat image.png`.buffer();       // not binary-safe
const exactBuffer = (await $`cat image.png`).buffer();     // binary-safe
```

### 비동기 반복 {#async-iteration}

반복(iteration)은 소비자가 한 줄을 처리하는 동안 백프레셔(backpressure)를 적용합니다. 캡처된 명령 출력에는 여전히 `maxBuffer` 제한이 적용됩니다. `.nothrow()`를 요청하지 않은 경우, 모든 출력 줄이 전달된 뒤에 정상적인 0이 아닌 종료 코드가 보고됩니다. 루프를 `break`로 빠져나오면 해당 명령을 중지하고 완료를 기다립니다. 정리(cleanup) 확인에 실패하면 성공적인 중지로 보고하지 않고 오류를 거부합니다. 로컬 취소는 프로세스 종료 및 출력 정리가 확인된 후 결과와 `CommandError`에 `aborted: true`로 기록됩니다. 이는 프로세스 트리를 중지할 때 POSIX 시그널 없이 종료 코드 1이 발생할 수 있는 Windows의 일반 실패와도 구별됩니다. 네이티브 종료 코드와 시그널은 그대로 유지되며, 중단된 명령은 종료 핸들러가 0으로 종료되더라도 `ok`가 `false`가 됩니다.

`ProcessPromise`는 비동기 반복 가능(async-iterable)하므로 명령이 끝날 때까지 기다리지 않고 줄이 도착하는 대로 스트리밍합니다. 따라서 follow 스타일의 명령에 적합합니다:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Line:', line);
}
```

## 실행 결과 {#execution-result}

`await`된 `ProcessPromise`(또는 `execute()`)가 반환하는 결과 객체입니다.

```typescript
import type { ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return {
    succeeded: result.ok,
    exitCode: result.exitCode,
    signal: result.signal,
    output: result.stdall,
    durationMs: result.duration,
    metadata: result.toMetadata(),
  };
}
```

## 오류 처리 {#error-handling}

### ExecutionError 및 CommandError {#executionerror-and-commanderror}

`ExecutionError`는 실행 및 어댑터 오류의 기본 클래스입니다. 메시지 텍스트 대신 실패 *원인*에 따라 분기할 수 있도록 안정적인 `kind: FailureKind`와 `recoverable` 게터를 제공합니다.

```typescript
import type { ExecutionError } from '@xec-sh/core';

type FailureDetails = Pick<ExecutionError, 'kind' | 'code' | 'details' | 'recoverable'>;
```

`CommandError`는 명령이 0이 아닌 코드로 종료될 때 실제로 던져지는 오류 클래스입니다. `ExecutionError`를 확장하며 호출자가 가장 자주 참조하는 필드들을 추가합니다:

```typescript
import type { CommandError } from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
```

**예시:**
```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Stderr:', error.stderr);
  }
}
```

전체 `FailureKind` 목록과 기타 오류 클래스(`TimeoutError`, `MaxBufferExceededError`, `RetryError`, `AdapterError`, `ConnectionError`, `DockerError`, `KubernetesError`)는 [타입 레퍼런스](./types.md)를 참고하세요.

## 고급 기능 {#advanced-features}

### 연결 풀링 {#connection-pooling}

SSH 연결은 어댑터별로 풀링되어 자동으로 재사용됩니다. 풀을 조정하려면 SSH 어댑터를 직접 구성하세요:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300000,     // 5 minutes
        keepAlive: true,
        autoReconnect: true
      }
    }
  }
});

// Connections are reused automatically
for (let i = 0; i < 100; i++) {
  await engine.ssh('server')`echo test`;
}
```

### 스트림 처리 {#stream-processing}

명령이 끝날 때까지 기다렸다가 배열을 반환하는 `.lines()` 대신, 비동기 반복자를 통해 출력이 도착하는 즉시 처리하세요:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

실행 중인 스트림에 더 저수준으로 접근하려면 명령이 시작된 후 `.child`를 사용하세요:

```typescript
import { $ } from '@xec-sh/core';

const p = $`tail -f /var/log/app.log`.start();
const handle = await p.spawned;
handle.stdout?.on('data', chunk => console.log('Log:', chunk.toString()));
```

### 중단 시그널 {#abort-signal}

장기 실행 작업을 취소할 수 있습니다. 명령은 전달된 시그널로 인해 종료되므로 거부되는 오류는 일반 `AbortError`가 아니라 `CommandError`입니다:

```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after 5 seconds
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

## 성능 특성 {#performance-characteristics}

명령 생성은 지연 방식으로 동작합니다. 파생 엔진은 어댑터 인스턴스와 SSH 연결 풀을 공유합니다. `maxBuffer`는 캡처되는 출력 크기를 제한하며, `parallel`은 동시성 제한을 제공합니다. 실행 오버헤드는 애플리케이션에서 사용하는 빌드된 패키지, 대상 셸 및 전송 계층으로 직접 측정하세요. 연결 지연 시간과 자식 프로세스 메모리는 해당 환경에 따라 달라집니다.

## 관련 문서 {#related-documentation}

- [Process Promise](./process-promise.md) - 상세한 ProcessPromise API
- [타입 레퍼런스](./types.md) - TypeScript 타입 정의
- [설정](../configuration/overview.md) - 설정 시스템
- [명령어](../commands/overview.md) - 명령어 레퍼런스
- [예시](../scripting/basics/command-execution.md) - 사용 예시
