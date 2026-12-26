---
sidebar_label: "로컬 어댑터"
title: "LocalAdapter"
description: "child_process를 통한 로컬 시스템에서의 명령 실행"
slug: "/ko/docs/core/execution-engine/adapters/local-adapter"
locale: "ko"
canonicalId: "core/execution-engine/adapters/local-adapter"
canonicalSha256: "500839bc9c6f2698"
---

# LocalAdapter - 로컬 실행 {#localadapter---local-execution}

LocalAdapter는 Node.js `child_process` API를 통해 로컬 시스템에서 명령을 실행합니다. 가장 기본적이면서도 성능이 가장 뛰어난 어댑터입니다.

## 핵심 기능 {#core-features}

- ✅ spawn/spawnSync를 통한 직접 실행
- ✅ Bun 런타임 지원
- ✅ 동기 및 비동기 실행
- ✅ 스트림 출력 처리
- ✅ 전체 프로세스 제어
- ✅ 최소한의 오버헤드

## 사용법 {#usage}

### 기본 실행 {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// LocalAdapter is used by default
await $`ls -la`;

// Explicit specification
const local = $.local();
await local`pwd`;
```

### 설정 {#configuration}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,                // Unix user ID
      gid: 1000,                // Unix group ID
      killSignal: 'SIGTERM',    // Signal for termination
      defaultShell: '/bin/bash' // Default shell
    }
  }
});
```

## 실행 모드 {#execution-modes}

### 셸 모드 {#shell-mode}

```typescript
// Automatic shell (true)
await $`echo $HOME && ls *.txt`;

// Specific shell
await $`echo $0`.shell('/bin/zsh');

// Without shell (false) - safer
await $`ls`.shell(false);
```

### 동기 실행 {#synchronous-execution}

```typescript
import { LocalAdapter } from '@xec-sh/core';

const adapter = new LocalAdapter();
const result = adapter.executeSync({ command: 'node', args: ['--version'], shell: false });
console.log(result.stdout);
```

## 프로세스 관리 {#process-management}

### 시그널 및 종료 {#signals-and-termination}

```typescript
// Graceful shutdown with timeout
const server = $`node server.js`;

setTimeout(() => {
  server.kill('SIGTERM');  // Graceful termination
  
  setTimeout(() => {
    server.kill('SIGKILL'); // Force termination
  }, 5000);
}, 30000);

await server;
```

### AbortController {#abortcontroller}

```typescript
const controller = new AbortController();

const longTask = $`sleep 100`.signal(controller.signal);

// Cancel after 5 seconds
setTimeout(() => controller.abort(), 5000);

try {
  await longTask;
} catch (error) {
  console.log('Task aborted');
}
```

Node 기반 로컬 어댑터에서 취소는 명령의 수명 범위로 한정됩니다. 이미 중단된 시그널은 프로세스 생성을 막고, 완료·실패·타임아웃 시 abort 리스너가 제거됩니다. 명령이 확정(settle)된 후 컨트롤러를 재사용하거나 중단해도 이전 프로세스에는 시그널을 보내지 않습니다. 타임아웃이나 취소 시에는 여전히 설정된 로컬 종료 시그널을 사용합니다.

## 스트림 처리 {#stream-handling}

### Stdin {#stdin}

```typescript
import { $ } from '@xec-sh/core';
import { createReadStream } from 'node:fs';

await $.with({ stdin: 'Hello, World!' })`cat`;
await $.with({ stdin: Buffer.from('binary data') })`cat`;
const input = createReadStream('input.txt');
try {
  await $.with({ stdin: input })`sort`;
} finally {
  input.destroy();
}
```

### Stdout/Stderr {#stdoutstderr}

```typescript
// Redirect to file
import { createWriteStream } from 'fs';
const output = createWriteStream('output.txt');
await $`ls -la`.stdout(output);

// Inherit - output to console
await $`npm install`.stdout('inherit').stderr('inherit');

// Ignore - ignore output
await $`noisy-command`.stdout('ignore');

// Pipe - default, collects output
const result = await $`echo test`.stdout('pipe');
console.log(result.stdout); // 'test\n'
```

## 환경 및 컨텍스트 {#environment-and-context}

### 작업 디렉터리 {#working-directory}

```typescript
// Change directory
await $`pwd`.cwd('/tmp');  // Output: /tmp

// Chain with cd
const project = $.cd('/projects/my-app');
await project`npm install`;
await project`npm test`;
```

### 환경 변수 {#environment-variables}

```typescript
// Add variables
await $`node app.js`.env({
  NODE_ENV: 'production',
  PORT: '3000'
});

// Merge with existing
const withEnv = $.env({ API_KEY: 'secret' });
await withEnv`curl $API_URL`;

// Clear environment
await $`printenv`.env({});  // Empty environment
```

## 오류 처리 {#error-handling}

### 종료 코드 {#exit-codes}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error({ exitCode: error.exitCode, stderr: error.stderr });
}
const result = await $`exit 1`.nothrow();
console.log(result.ok);
```

### 타임아웃 {#timeouts}

```typescript
// Execution timeout
try {
  await $`sleep 100`.timeout(1000);  // 1 second
} catch (error) {
  console.log('Command timed out');
}

// With custom signal
await $`server`.timeout(5000, 'SIGINT');
```

## 대화형 모드 {#interactive-mode}

```typescript
import { $ } from '@xec-sh/core';

await $`npm init`.interactive();
await $.with({ stdin: process.stdin })`cat`.stdout('inherit').stderr('inherit');
```

## 런타임 선택 {#runtime-selection}

Node, Bun 또는 Deno로 스크립트를 시작하세요. 로컬 어댑터는 공통 `node:child_process` API를 사용하므로 취소, 출력 전달 및 정리가 하나의 구현을 따릅니다. `preferBun`과 `forceImplementation`은 Xec 0.12에서 제거되었으므로 어댑터 설정에서 삭제하세요.

## 성능 {#performance}

### 모드 비교 {#mode-comparison}

| 모드 | 속도 | 보안 | 용도 |
|------|-------|----------|-------|
| shell: false | 빠름 | 높음 | 단순한 명령 |
| shell: true | 보통 | 보통 | 복잡한 파이프라인 |
| shell: '/bin/sh' | 빠름 | 보통 | POSIX 호환성 |
| sync | 매우 빠름 | 높음 | 스크립트, CLI |

### 최적화 {#optimizations}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c ${files}`;
```

## 플랫폼별 명령 {#platform-specific-commands}

```typescript
import { platform } from 'os';

// Cross-platform commands
const isWindows = platform() === 'win32';
const listCmd = isWindows ? 'dir' : 'ls -la';
await $`${listCmd}`;

// Or through shell
if (isWindows) {
  await $`dir`.shell('cmd.exe');
} else {
  await $`ls -la`.shell('/bin/bash');
}
```

## 디버깅 {#debugging}

### 명령 로깅 {#command-logging}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

$.on('command:start', ({ command, cwd }) => {
  console.log(`[LOCAL] Executing: ${command} in ${cwd}`);
});

$.on('command:complete', ({ exitCode, duration }) => {
  console.log(`[LOCAL] Completed: exit=${exitCode}, time=${duration}ms`);
});
```

### 상세 출력 {#detailed-output}

```typescript
// Verbose mode
const verbose = $.with({
  stdout: 'inherit',
  stderr: 'inherit'
});

await verbose`npm install`;  // Real-time output
```

## 보안 {#security}

### 인젝션 방지 {#injection-prevention}

```typescript
// Dangerous - shell injection
const userInput = "'; rm -rf /";
await $.raw`echo ${userInput}`;  // DON'T DO THIS!

// Safe - automatic escaping
await $`echo ${userInput}`;  // Output: '; rm -rf /

// Even safer - without shell
await $.local().execute({
  command: 'echo',
  args: [userInput],
  shell: false
});
```

### 리소스 제한 {#resource-limitation}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.with({ maxBuffer: 1024 * 1024 })`generate-report`.timeout('5s');
console.log(result.stdout);
```

## 사용 예제 {#usage-examples}

### Git 작업 {#git-operations}

```typescript
async function gitStatus() {
  const status = await $`git status --porcelain`.text();
  if (status) {
    const files = status.split('\n').filter(Boolean);
    console.log(`Changed files: ${files.length}`);
    
    for (const file of files) {
      const [status, path] = file.split(/\s+/);
      console.log(`  ${status}: ${path}`);
    }
  }
}
```

### 시스템 모니터링 {#system-monitoring}

```typescript
async function systemInfo() {
  const [cpu, memory, disk] = await Promise.all([
    $`top -bn1 | head -5`.text(),
    $`free -h`.text(),
    $`df -h`.text()
  ]);
  
  return { cpu, memory, disk };
}
```

### 빌드 파이프라인 {#build-pipeline}

```typescript
async function build() {
  // Clean
  await $`rm -rf dist`;
  
  // Install dependencies
  await $`npm ci`.stdout('inherit');
  
  // Linting
  const lintResult = await $`npm run lint`.nothrow();
  if (lintResult.exitCode !== 0) {
    console.warn('Lint warnings:', lintResult.stderr);
  }
  
  // Build
  await $`npm run build`;
  
  // Tests
  await $`npm test`;
}
```

## 문제 해결 {#troubleshooting}

### PATH 문제 {#path-issues}

```typescript
// Explicit path specification
await $`/usr/local/bin/node script.js`;

// Or through env
await $`node script.js`.env({
  PATH: '/usr/local/bin:/usr/bin:/bin'
});
```

### 인코딩 문제 {#encoding-issues}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({ encoding: 'latin1' }));
try {
  const result = await run`cat file.txt`;
  console.log(result.stdout);
} finally {
  await run.dispose();
}
```

### 좀비 프로세스 {#zombie-processes}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  await engine.run`long-running-task`;
} finally {
  await engine.dispose();
}
```

## 결론 {#conclusion}

LocalAdapter는 로컬 시스템에서 빠르고 안전하게 명령을 실행하기 위한 기반입니다. 장점은 다음과 같습니다.

- **성능**: 최소한의 오버헤드
- **유연성**: 전체 프로세스 제어
- **보안**: 자동 이스케이프
- **호환성**: Node.js를 사용할 수 있는 모든 곳에서 동작
- **단순성**: 직관적인 API
