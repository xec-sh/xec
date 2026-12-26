---
sidebar_position: 4
title: "디버깅 기법"
description: "Xec 스크립트와 자동화를 위한 고급 디버깅 기법"
slug: "/ko/docs/guides/development/debugging"
locale: "ko"
canonicalId: "guides/development/debugging"
canonicalSha256: "91942e624e2ebc0c"
---

# 디버깅 기법 {#debugging-techniques}

## 문제 {#problem}

여러 환경(로컬, SSH, Docker, Kubernetes)에 걸친 분산 스크립트를 디버깅하는 것은 까다롭습니다. 기존 디버거는 원격 실행에서 잘 동작하지 않으며, 무엇이 잘못되었는지 파악하려면 명령 실행, 환경 상태, 오류 전파에 대한 가시성이 필요합니다.

## 사전 요구 사항 {#prerequisites}

- 개발 의존성과 함께 설치된 Xec CLI
- Node.js 디버깅 도구(`node --inspect`)
- Xec 실행 모델에 대한 이해
- 디버깅을 위한 Chrome DevTools 또는 VS Code

## 해결 방법 {#solution}

### 1단계: 디버그 모드 활성화 {#step-1-enable-debug-mode}

조사 중인 스크립트에 대해 CLI의 상세 진단 출력(verbose diagnostics)을 활성화하세요.

```bash
xec --verbose run scripts/check.ts
```

스크립트 내부에서 명령 수준의 출력을 확인하려면 `$.verbose = true`를 설정하세요. Xec를 실행 중인 Node 프로세스를 디버깅하려면 설치된 CLI 진입점에 Node의 인스펙터를 사용하세요.

```bash
node --inspect-brk=127.0.0.1:9229 "$(command -v xec)" run scripts/check.ts
```

루프백 인스펙터 엔드포인트에 디버거를 연결하고 스크립트에 중단점(breakpoint)을 설정하세요. 원격 인스펙터에 접속할 때는 SSH 터널을 사용하세요.

### 2단계: 명령 수준 디버깅 {#step-2-command-level-debugging}

상세 출력을 통해 개별 명령을 디버깅합니다.

```javascript
#!/usr/bin/env xec

import { $, quoteForShell, dialectFor } from '@xec-sh/core';

// Enable verbose mode for specific commands
$.verbose = true;

// The result already carries the command, timing and output — no separate
// trace call needed
const result = await $`ls -la`;
console.log('Command:', result.command);
console.log('Exit code:', result.exitCode);
console.log('Duration:', result.duration, 'ms');
console.log('Output:', result.stdout);

// stdout and stderr interleaved in the order they actually arrived
console.log('Interleaved:', result.stdall);

// The exact bytes written, for output that isn't text
const raw = result.buffer();

// Debug command construction
const cmd = 'git';
const args = ['status', '--short'];
const dialect = dialectFor(true);
console.log('Executing:', [cmd, ...args].map(part => quoteForShell(part, dialect)).join(' '));
await $.exec(cmd, { args, shell: false });

// Build a command pipeline
const pipeline = $`cat file.txt`
  .pipe('grep pattern')
  .pipe('wc -l');

const lineCount = await pipeline.text();
console.log('Line count:', lineCount);
```

### 3단계: 원격 디버깅 {#step-3-remote-debugging}

원격 대상에서 실행되는 스크립트를 디버깅합니다.

```javascript
#!/usr/bin/env xec

import { $ } from '@xec-sh/core';

// Debug SSH execution
$.verbose = true; // echo each command as it runs, on this host or any other

const ssh = $.ssh({
  host: 'server.example.com',
  username: 'deploy'
});

// Add debugging commands
await ssh`echo "Current directory: $(pwd)"`;
await ssh`node --version`;
await ssh`echo "User: $(whoami)"`;

// Debug with breakpoints
debugger;  // Breakpoint for Node inspector
const result = await ssh`./deploy.sh`;

// Preserve the original error and report its standard message.
try {
  await ssh`./might-fail.sh`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  throw error;
}

// Debug Docker execution
const docker = $.docker({
  container: 'myapp'
});

// Inspect container state
await docker`ps aux`;
await docker`df -h`;
await docker`cat /proc/meminfo`;
```

### 4단계: 대화형 디버깅 {#step-4-interactive-debugging}

`tsx`가 개발 의존성으로 설치된 프로젝트에서는 VS Code가 공개 Xec 패키지를 가져오는 독립 실행형 스크립트를 실행할 수 있습니다. 주입된 CLI 전역 변수도 필요한 스크립트에는 위의 CLI 인스펙터 명령을 사용하세요.

```json
// .vscode/launch.json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "node",
      "request": "launch",
      "name": "Debug Xec Script",
      "program": "${workspaceFolder}/.xec/scripts/debug-me.js",
      "runtimeExecutable": "node",
      "runtimeArgs": ["--import", "tsx"],
      "console": "integratedTerminal",
      "skipFiles": ["<node_internals>/**"]
    }
  ]
}
```

중단점을 사용하여 스크립트를 디버깅합니다.

```javascript
#!/usr/bin/env xec
// .xec/scripts/debug-me.js

import { $ } from '@xec-sh/core';

/** @param {string} env */
async function deployStep(env) {
  debugger;  // VS Code will break here
  
  const config = await loadConfig(env);
  console.log('Configuration loaded for', env);
  
  debugger;  // Another breakpoint
  
  await $`npm run build`;
  await $`npm test`;
  
  return config;
}

/** @param {string} env */
async function loadConfig(env) {
  // Set conditional breakpoints
  if (env === 'production') {
    debugger;
  }
  
  return JSON.parse(
    await $.readFile(`.xec/config.${env}.json`)
  );
}

// Main execution
const env = process.argv[2] || 'development';
await deployStep(env);
```

### 5단계: 로깅 및 추적 {#step-5-logging-and-tracing}

엔진의 구조화된 이벤트를 구독하세요. 이렇게 하면 호출 가능하고 체이닝 가능한 API가 그대로 유지되며 기존의 진단 정보 마스킹(redaction) 기능도 사용됩니다.

```typescript
import { $, dispose } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(JSON.stringify({ type: 'start', command: event.command, adapter: event.adapter }));
});
$.on('command:complete', event => {
  console.log(JSON.stringify({ type: 'complete', exitCode: event.exitCode, duration: event.duration }));
});
$.on('command:error', event => {
  console.error(JSON.stringify({ type: 'error', error: event.error, duration: event.duration }));
});

try {
  await $`node --version`;
} finally {
  await dispose();
}
```

### 6단계: 오류 분석 {#step-6-error-analysis}

분류된 오류와 간결한 작업 컨텍스트를 보존하세요. 최상위 호출자는 이 레코드를 기존 로거로 전달하고 종료 상태를 설정할 수 있습니다.

```typescript
import { $, CommandError, ExecutionError, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(JSON.stringify({
    operation: 'build',
    target: 'local',
    kind: error instanceof ExecutionError ? error.kind : 'application-error',
    exitCode: error instanceof CommandError ? error.exitCode : undefined,
    message: error instanceof Error ? error.message : String(error),
  }));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

## 모범 사례 {#best-practices}

1. **구조화된 로깅 사용**
   - 기계 파싱을 위한 JSON 형식
   - 일관된 로그 수준
   - 컨텍스트 정보 포함

2. **점진적 디버깅**
   - 상세 출력으로 시작
   - 특정 대상을 겨냥한 디버깅 추가
   - 대화형 디버거는 마지막 수단으로 사용

3. **디버그 정보 보존**
   - 명령 출력 저장
   - 환경 상태 캡처
   - 타이밍 정보 기록

4. **디버그 스크립트 테스트**
   - 디버그 전용 테스트 케이스 마련
   - 오류 처리 검증
   - 로그 출력 형식 확인

5. **디버그 플래그 문서화**
   - 모든 디버그 옵션 나열
   - 예제 제공
   - 출력 형식 설명

## 흔한 함정 {#common-pitfalls}

1. **프로덕션에서의 디버깅**
   - ❌ 디버그 모드를 활성화한 채로 두기
   - ✅ 환경별 디버그 설정 사용

2. **로그의 민감 데이터 노출**
   - ❌ 비밀번호나 토큰을 로그에 기록
   - ✅ 민감한 정보 마스킹(sanitize) 처리

3. **성능 저하**
   - ❌ 반복문 내부의 과도한 로깅
   - ✅ 조건부 로깅 사용

4. **디버그 출력 유실**
   - ❌ stderr를 캡처하지 않음
   - ✅ 모든 스트림을 적절히 리디렉션

## 문제 해결 {#troubleshooting}

### 문제: 디버거가 연결되지 않음 {#issue-debugger-not-attaching}
```bash
# Check if port is available
lsof -i :9229

# Use different port
node --inspect=127.0.0.1:9230 "$(command -v xec)" run script.js

# For remote debugging
ssh -L 9229:localhost:9229 user@server
```

### 문제: 스택 트레이스가 누락됨 {#issue-missing-stack-traces}
```javascript
// Enable long stack traces
Error.stackTraceLimit = Infinity;

// Or use
process.env.NODE_OPTIONS = '--stack-trace-limit=1000';
```

### 문제: 비동기 오류가 잡히지 않음 {#issue-async-errors-not-caught}
스크립트의 진입점을 `await`하여 실패가 하나의 최종 핸들러에 도달하도록 하세요.

```typescript
import { $, dispose } from '@xec-sh/core';

async function check(): Promise<void> {
  await $`npm test`;
}
try {
  await check();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### 문제: 명령이 멈추거나 폭주함 {#issue-hung-or-runaway-commands}

명령에 제한 시간을 설정하고 분류된 실패 원인을 검사하세요. 0이 아닌 종료와 타임아웃은 서로 다른 결과입니다.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('2m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind, error.message);
  throw error;
}
```

### 문제: 원격 디버그 연결 실패 {#issue-remote-debug-connection-failed}
```yaml
# Configure SSH for debugging
Host debug-server
  HostName server.example.com
  User deploy
  LocalForward 9229 localhost:9229
  ServerAliveInterval 60
```

## 관련 가이드 {#related-guides}

- [개발 환경](./dev-environments.md) - 개발 환경 설정
- [오류 처리](../advanced/error-handling.md) - 견고한 오류 처리
- [테스트](../automation/testing.md) - Xec 스크립트 테스트
