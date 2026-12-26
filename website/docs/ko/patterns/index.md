---
title: "일반적인 패턴 및 모범 사례"
description: "Xec 자동화를 위한 설계 패턴 및 모범 사례"
slug: "/ko/docs/patterns"
locale: "ko"
canonicalId: "patterns/index"
canonicalSha256: "137b490295cc5fa4"
---

# 일반적인 패턴 및 모범 사례 {#common-patterns--best-practices}

## 개요 {#overview}

이 섹션에서는 Xec로 견고한 자동화를 구축하기 위한 일반적인 패턴, 모범 사례 및 설계
접근 방식을 다룹니다.

## 패턴 카테고리 {#pattern-categories}

### 실행 패턴 {#execution-patterns}
- [오류 처리](../guides/advanced/error-handling.md) - 견고한 오류 관리
- [병렬 실행](../core/execution-engine/performance/parallel-execution.md) - 동시 명령어 실행
- [비동기 패턴](../scripting/patterns/async-patterns.md) - Async/await 활용

### 대상 패턴 {#target-patterns}
- [다중 대상 실행](../guides/infrastructure/multi-environment.md#running-one-step-against-many-targets) - 여러 호스트에서 한 단계 실행하기
- [대상 실패 처리](../guides/infrastructure/multi-environment.md#naming-which-target-failed) - 실패를 정확히 파악하고 롤아웃을 조기에 중단하기
- [다단계 파이프라인](../guides/infrastructure/multi-environment.md#stages-that-depend-on-each-other) - 서로 의존하는 단계 구성하기

### 데이터 패턴 {#data-patterns}
- [스트림 처리](../scripting/patterns/streaming.md) - 실시간 데이터 처리
- [파일 작업](../core/execution-engine/features/file-operations.md) - 크로스 환경 파일 관리
- [시크릿 관리](../commands/built-in/secrets.md) - 안전한 자격 증명 처리

### 워크플로 패턴 {#workflow-patterns}
- [명령어 체이닝](../scripting/patterns/chaining.md) - 메서드 체이닝 패턴
- [오류 처리](../scripting/patterns/error-handling.md) - Try/catch 패턴
- [태스크 자동화](../guides/automation/first-automation.md) - 자동화 워크플로 구축

### 통합 패턴 {#integration-patterns}
- [CI/CD 통합](../guides/automation/ci-cd-pipelines.md) - 파이프라인 자동화
- [데이터베이스 작업](../recipes/development/database-setup.md) - 데이터베이스 자동화
- [컨테이너 오케스트레이션](../guides/infrastructure/container-orchestration.md) - Docker/K8s 패턴
- [배포 자동화](../guides/automation/deployment.md) - 배포 패턴

## 빠른 예제 {#quick-examples}

### 오류 처리 패턴 {#error-handling-pattern}

```typescript
import { retry } from '@xec-sh/ops';

// Retry a read-only probe. A deployment retry needs its own idempotency contract.
async function probeWithRetry(host: string) {
  return retry(() => $.ssh({ host, username: 'deploy' })
    `curl --fail --silent http://localhost:3000/health`.timeout(5000), {
      maxAttempts: 3,
      initialDelay: 1000
    });
}
```

### 병렬 실행 패턴 {#parallel-execution-pattern}

```typescript
// Execute commands across multiple targets in parallel
async function healthCheckAll(targets: string[]) {
  const results = await Promise.allSettled(
    targets.map(async target => {
      const result = await $.ssh(target)`
        echo "=== System Health ===" &&
        uptime &&
        df -h / &&
        free -m &&
        systemctl status app
      `.nothrow();

      return {
        target,
        healthy: result.exitCode === 0,
        output: result.stdout,
        error: result.stderr
      };
    })
  );

  // Process results
  const summary = results.map((result, i) => {
    if (result.status === 'fulfilled') {
      return result.value;
    } else {
      return {
        target: targets[i],
        healthy: false,
        error: result.reason
      };
    }
  });

  return summary;
}
```

### 파이프라인 패턴 {#pipeline-pattern}

```typescript
// Build a data processing pipeline
async function processLogs(logFile: string) {
  const lines = await $`
    cat ${logFile} |
    grep ERROR |
    awk '{print $1, $2, $NF}' |
    sort |
    uniq -c |
    sort -rn |
    head -20
  `.lines();

  return lines.map(line => {
    const [count, date, time, error] = line.trim().split(/\s+/);
    return { count: parseInt(count), date, time, error };
  });
}
```

### 상태 관리 패턴 {#state-management-pattern}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('validate')
  .step('types', { run: 'npm run typecheck' })
  .step('tests', { run: 'npm test', dependsOn: ['types'] })
  .step('build', { run: 'npm run build', dependsOn: ['tests'] })
  .run();
console.log(result.steps.map(({ name, success, duration }) => ({ name, success, duration })));
if (!result.success) throw new Error('Validation failed');
// This result is an in-memory report, not durable deployment or rollback state.
```

### 스트림 처리 패턴 {#stream-processing-pattern}

```typescript
import { createInterface } from 'node:readline';
import { createReadStream } from 'node:fs';

async function inspectLogs(file: string) {
  const input = createReadStream(file, { encoding: 'utf8' });
  const lines = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      if (!line.trim()) continue;
      const entry: unknown = JSON.parse(line);
      if (typeof entry !== 'object' || entry === null || !('level' in entry)) {
        throw new Error('Invalid log entry');
      }
      if (entry.level === 'error') console.error(entry);
    }
  } finally {
    lines.close();
    input.destroy();
  }
}
```

## 모범 사례 {#best-practices}

### 1. 오류 처리 {#1-error-handling}

예상된 실패는 처리하고 예상치 못한 실패는 보존하세요:

```typescript
// Ordinary execution throws on a nonzero exit; preserve that failure.
try {
  await $`npm run deploy`;
} catch (error) {
  console.error('Deployment failed:', error instanceof Error ? error.message : String(error));
  // Invoke recovery only when its application-specific preconditions are known.
  throw error;
}

// Use nothrow only when the exit code is an expected decision input.
const test = await $`npm test`.nothrow();
if (!test.ok) throw new Error(`Tests exited ${test.exitCode}`);
```

### 2. 리소스 관리 {#2-resource-management}

항상 리소스를 정리하세요:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Dispose an engine that this function owns, not a derivative of shared global $.
const engine = new ExecutionEngine();
try {
  await engine.execute({ command: 'node --version' });
} finally {
  await engine.dispose();
}
```

### 3. 타임아웃 설정 {#3-timeout-configuration}

적절한 타임아웃을 설정하세요:

```typescript
import { config } from '@xec-sh/ops';

await config.load();
const timeout = config.get<number>('vars.backupTimeoutMs') ?? 600_000;
if (!Number.isSafeInteger(timeout) || timeout < 1) throw new Error('Invalid backupTimeoutMs');
await $`npm run backup`.timeout(timeout);
```

### 4. 로깅 및 모니터링 {#4-logging-and-monitoring}

포괄적인 로깅을 추가하세요:

```typescript
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select an environment');
const startTime = Date.now();
try {
  await $`npm run ${`deploy:${environment}`}`;
  log.success(`Deployment completed in ${Date.now() - startTime} ms`);
} catch (error) {
  log.error(`Deployment failed after ${Date.now() - startTime} ms`);
  throw error;
}
```

### 5. 설정 관리 {#5-configuration-management}

설정을 외부화하세요:

```typescript
import { targets } from '@xec-sh/ops';

// Resolve the exact configured target. An absent target is an error.
await targets.exec('hosts.production', 'cd /srv/app && npm run deploy');
```

## 피해야 할 안티패턴 {#anti-patterns-to-avoid}

### 1. 종료 코드 무시 {#1-ignoring-exit-codes}

```typescript
// Ordinary execution already stops on failure.
await $`npm test`;
await $`npm run deploy`;

// If nothrow is necessary, test the returned result explicitly.
const result = await $`npm test`.nothrow();
if (!result.ok) throw new Error(`Tests failed: exit ${result.exitCode}`);
```

### 2. 장기 실행 작업에 타임아웃 미설정 {#2-no-timeout-on-long-operations}

```typescript
// ❌ Bad - No timeout
await $`long-running-task`;

// ✅ Good - Set timeout
await $`long-running-task`.timeout(300000);
```

### 3. 관심사 혼재 {#3-mixing-concerns}

```typescript
async function build() { await $`npm run build`; }
async function test() { await $`npm test`; }
async function deploy() { await $`npm run deploy`; }
await test();
await build();
await deploy();
```

## 성능 패턴 {#performance-patterns}

### 연결 재사용 {#connection-reuse}

```typescript
// Derive both commands from the same SSH engine; the root manages the pool.
const server = $.ssh({ host: 'server.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
// The Xec CLI owns final disposal of its global engine.
```

### 일괄 작업 {#batch-operations}

```typescript
async function inspectHosts(servers: string[]) {
  return $.parallel.map(servers,
    host => $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000),
    { maxConcurrency: 4 }
  );
}
```

## 보안 패턴 {#security-patterns}

### 시크릿 관리 {#secret-management}

```typescript
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
// An environment variable keeps the value out of command arguments.
await $`npm run deploy`.env({ API_KEY: apiKey });
```

### 입력 검증 {#input-validation}

```typescript
async function inspectHost(host: string) {
  if (!/^[a-zA-Z0-9.-]+$/.test(host)) throw new Error('Invalid hostname');
  // A fixed command is safer than accepting arbitrary shell text from a request.
  await $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000);
}
```

## 테스트 패턴 {#testing-patterns}

### 명령어 단위 테스트 {#unit-testing-commands}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';

it('preserves arguments containing shell metacharacters', async () => {
  const value = 'a b; literal';
  const result = await $`${process.execPath} -e ${'console.log(process.argv[1])'} ${value}`;
  expect(result.stdout.trim()).toBe(value);
});
```

### 통합 테스트 {#integration-testing}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';
import { isDockerAvailable } from '@xec-sh/testing';

// Requires Docker and the alpine:3.22 image; this test owns its disposable container.
it.skipIf(!isDockerAvailable())('executes inside the test image', async () => {
  const result = await $.docker({ image: 'alpine:3.22', autoRemove: true })`echo test`;
  expect(result.stdout.trim()).toBe('test');
});
```

## 관련 문서 {#related-documentation}

- [오류 처리](../guides/advanced/error-handling.md) - 상세한 오류 처리 패턴
- [병렬 실행](../core/execution-engine/performance/parallel-execution.md) - 동시 실행 전략
- [스트림 처리](../scripting/patterns/streaming.md) - 실시간 데이터 처리
- [API 레퍼런스](../api/index.md) - Core API 문서
- [예제](../recipes/index.md) - 실용적인 예제
