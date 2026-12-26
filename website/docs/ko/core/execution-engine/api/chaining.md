---
title: "체이닝"
description: "실행 엔진에서의 유창한 메서드 체이닝"
slug: "/ko/docs/core/execution-engine/api/chaining"
locale: "ko"
canonicalId: "core/execution-engine/api/chaining"
canonicalSha256: "93d82661ce44b847"
---

# 체이닝 {#chaining}

메서드 체이닝은 여러 작업을 하나의 표현식으로 연결하여 읽기 쉽고 유창한(fluent) 명령어 조합을 가능하게 합니다.

## 개요 {#overview}

체이닝 지원(`packages/core/src/core/process-context.ts`)은 다음을 제공합니다:

- 읽기 쉬운 코드를 위한 **유창한 인터페이스(Fluent interface)**
- 부수 효과를 방지하는 **불변 작업(Immutable operations)**
- IntelliSense를 지원하는 **타입 안전 체이닝**
- 런타임 값에 기반한 **조건부 체이닝**
- 복잡한 흐름을 위한 **파이프라인 조합**
- 체인을 통한 **오류 전파**

## 기본 체이닝 {#basic-chaining}

### 메서드 체이닝 {#method-chaining}

```typescript
import { $ } from '@xec-sh/core';

// Chain multiple methods
await $`command`
  .cwd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(10000)
  .quiet();

// Each method returns a new instance
const base = $`npm install`;
const production = base.env({ NODE_ENV: 'production' });
const development = base.env({ NODE_ENV: 'development' });
```

`ProcessPromise`에는 `.retry()`가 없습니다. 재시도는 전체 실행을 감싸 `execute()`를 다시 실행해야 하므로 이미 생성된 명령어가 아니라 엔진을 설정합니다. 템플릿 태그 앞에 적용하세요: `` $.retry({ maxRetries: 3 })`command` ``.

### 설정 체이닝 {#configuration-chaining}

```typescript
// Build complex configurations. maxBuffer isn't a ProcessPromise method —
// set it on the engine with .with() before the template tag runs. There is
// no process-priority control (no .nice()).
const result = await $.with({ maxBuffer: 50 * 1024 * 1024 })`build.sh`
  .cwd('/project')
  .env({
    NODE_ENV: 'production',
    API_URL: 'https://api.example.com'
  })
  .timeout(60000)
  .shell('/bin/bash')
  .nothrow();
```

## 파이프 체이닝 {#pipe-chaining}

### 명령어 파이프 {#command-pipes}

```typescript
// Pipe commands together
await $`cat data.json`
  .pipe($`jq '.items[]'`)
  .pipe($`grep "active"`)
  .pipe($`sort`)
  .pipe($`uniq -c`);

// Store intermediate results
const filtered = $`cat large-file.txt`
  .pipe($`grep ERROR`);

const sorted = filtered
  .pipe($`sort -k2`);

const result = await sorted
  .pipe($`head -100`);
```

### 크로스 환경 파이프 {#cross-environment-pipes}

```typescript
// Pipe across different adapters
await $.ssh('server')`cat remote-file.txt`
  .pipe($.docker({ container: 'processor' })`python process.py`)
  .pipe($`gzip > output.gz`);

// Complex pipeline
await $.k8s('pod')`kubectl logs -f`
  .pipe($`grep ERROR`)
  .pipe($.ssh('log-server')`cat >> /var/log/errors.log`);
```

## 스트림 체이닝 {#stream-chaining}

### 출력 스트림 체인 {#output-stream-chains}

`.stdout(stream)`은 단일 `Writable`을 받습니다. 여러 번 호출해도 파이프라인이 구성되지 않고 이전 대상만 교체되어, 앞선 스트림에는 아무것도 전달되지 않습니다. 여러 변환(transform)을 거쳐 출력을 라우팅하려면 먼저 Node 스트림들을 직접 파이프한 뒤 그 체인의 시작 부분을 한 번의 `.stdout()` 호출에 전달하세요:

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

const addTimestamp = new Transform({
  transform(chunk, encoding, callback) {
    const timestamp = new Date().toISOString();
    callback(null, `[${timestamp}] ${chunk}`);
  }
});

uppercase.pipe(addTimestamp).pipe(process.stdout);
await $`tail -f app.log`.stdout(uppercase);
```

### 두 스트림 모두 처리하기 {#handling-both-streams}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`
  .stdout(chunk => { process.stdout.write(chunk); })
  .stderr(chunk => { process.stderr.write(chunk); });
```

이 콜백들은 청크(chunk)를 받습니다. stdout 줄 단위 처리가 필요하면 `.pipe((line: string) => ...)`를 사용하고, Node 스트림 컨슈머가 필요하면 프로세스 핸들을 사용하세요.

## 조건부 체이닝 {#conditional-chaining}

### 런타임 조건 {#runtime-conditions}

```typescript
// Conditional method application
const isProduction = process.env.NODE_ENV === 'production';
const command = $`deploy.sh`;

const configured = isProduction
  ? command.env({ NODE_ENV: 'production' }).timeout(300000)
  : command.env({ NODE_ENV: 'development' }).timeout(60000);

await configured;

// Chain with conditionals
function buildCommand(options: any) {
  let cmd = $`build`;
  
  if (options.verbose) cmd = cmd.env({ VERBOSE: '1' });
  if (options.debug) cmd = cmd.env({ DEBUG: '1' });
  if (options.timeout) cmd = cmd.timeout(options.timeout);
  
  return cmd;
}
```

### 동적 체이닝 {#dynamic-chaining}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let command: ProcessPromise = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.USE_CACHE === '1') command = command.env({ USE_CACHE: '1' });
if (process.env.VERBOSE === '1') command = command.env({ VERBOSE: '1' });
await command.timeout(60_000);
```

## 오류 체인 처리 {#error-chain-handling}

### 오류 복구 체인 {#error-recovery-chains}

```typescript
// Chain error handlers
await $`primary-command`
  .catch(() => $`fallback-command`)
  .catch(() => $`emergency-command`)
  .catch(() => {
    console.error('All commands failed');
    process.exit(1);
  });

// With specific error handling — retry configures the engine, so it's
// applied before the template tag rather than chained after it
await $.retry({ maxRetries: 3 })`risky-operation`
  .timeout(5000)
  .nothrow()
  .then(result => {
    if (!result.ok) {
      return $`recovery-operation`;
    }
    return result;
  });
```

### Try-Chain 패턴 {#try-chain-pattern}

```typescript
// Try multiple approaches
async function executeWithFallbacks(target: string) {
  const attempts = [
    () => $.ssh(target)`command`,
    () => $.docker({ container: target })`command`,
    () => $`command`
  ];
  
  for (const attempt of attempts) {
    const result = await attempt().nothrow();
    if (result.ok) return result;
  }
  
  throw new Error('All attempts failed');
}
```

## 변환 체인 {#transformation-chains}

### 출력 변환 {#output-transformations}

```typescript
import { $ } from '@xec-sh/core';

type Item = { name: string; active: boolean };
const names = await $`cat data.json`
  .json<{ items: Item[] }>()
  .then(data => data.items.filter(item => item.active).map(item => item.name));
console.log(names);

const lines = await $`cat file.txt`.text()
  .then(text => text.split('\n').map(line => line.trim()).filter(Boolean));
console.log(lines);
```

### 데이터 처리 체인 {#data-processing-chains}

```typescript
import { $ } from '@xec-sh/core';

type RecordData = { name: string; active: boolean };
const records = await $`generate-csv`.pipe($`csvtojson`).json<RecordData[]>();
const names = records.filter(record => record.active).map(record => record.name.trim());
await $.writeFile('output.json', JSON.stringify(names, null, 2));
```

## 조합 패턴 {#composition-patterns}

### 빌더 패턴 {#builder-pattern}

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd('/app').env({ NODE_ENV: 'production' }).timeout('2m');
await build`pnpm build`;
```

### 파이프라인 빌더 {#pipeline-builder}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(commands: ProcessPromise[]) {
  const [first, ...rest] = commands;
  if (!first) throw new Error('A pipeline needs an input command');
  return rest.reduce((pipeline, command) => pipeline.pipe(command), first);
}

await runPipeline([$`cat data.txt`, $`sort`, $`uniq`]);
```

## 비동기 체인 작업 {#async-chain-operations}

### Promise 체인 {#promise-chains}

```typescript
import { $ } from '@xec-sh/core';

await $`git log -5 --oneline`
  .then(result => $.writeFile('recent-commits.txt', result.stdout))
  .finally(() => console.log('History export finished'));
```

### 순차 실행 {#sequential-execution}

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const commands = ['pnpm install --frozen-lockfile', 'pnpm build', 'pnpm test'];
const results: ExecutionResult[] = [];
for (const command of commands) results.push(await $.exec(command));
console.log(results.map(result => result.exitCode));
```

## 고급 체이닝 {#advanced-chaining}

### 미들웨어 패턴 {#middleware-pattern}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configure(engine: CallableExecutionEngine) {
  return engine.timeout('10s').env({ LOG_LEVEL: 'debug' });
}
await configure($)`node --version`;
```

### 데코레이터 패턴 {#decorator-pattern}

`ProcessPromise`에는 `.on()`이 없으며, 명령어에는 인스턴스별 이벤트 훅이 존재하지 않습니다. 대신 `ProcessPromise` 자체가 아니라 thunk를 감싸서 실행하는 동작 자체를 데코레이트하세요:

```typescript
// Decorate commands with additional behavior
async function withLogging<T>(run: () => Promise<T>): Promise<T> {
  console.log('Starting...');
  const result = await run();
  console.log('Complete');
  return result;
}

function withTiming<T>(run: () => Promise<T>): () => Promise<T> {
  return async () => {
    const start = Date.now();
    try {
      return await run();
    } finally {
      console.log(`Took ${Date.now() - start}ms`);
    }
  };
}

// Apply decorators
const decorated = withTiming(() => withLogging(() => $`long-operation`));
await decorated();
```

## 모범 사례 {#best-practices}

### 권장 사항 ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';

let command = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.CI) command = command.timeout('2m');
await command;
```

### 피해야 할 사항 ❌ {#donts-}

조건부로 설정을 적용할 때는 반환된 각 체인 값을 유지하세요. 최종 명령어나 출력 메서드를 `await`하고, 효과를 안전하게 반복할 수 있는 작업에만 재시도를 설정하세요.

## 구현 세부 사항 {#implementation-details}

체이닝은 다음 파일에 구현되어 있습니다:
- `packages/core/src/core/process-context.ts` - `ProcessPromise` 생성 및 체이닝 가능한 메서드
- `packages/core/src/core/execution-engine.ts` - 엔진 수준 체이닝 메서드(`.with()`, `.retry()`, `.env()`, ...)
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()`

## 참고 자료 {#see-also}

- [실행 API](/ko/docs/core/execution-engine/api/execution-api)
- [조합](/ko/docs/core/execution-engine/api/composition)
- [스트리밍](/ko/docs/core/execution-engine/features/streaming)
- [오류 처리](/ko/docs/core/execution-engine/features/error-handling)
