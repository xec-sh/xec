---
title: "성능 최적화"
description: "캐싱, 리소스 사용량 및 실행 성능 최적화 방법"
slug: "/ko/docs/core/execution-engine/performance/optimization"
locale: "ko"
canonicalId: "core/execution-engine/performance/optimization"
canonicalSha256: "54ce636373ddb949"
---

# 성능 최적화 {#performance-optimization}

캐싱, 효율적인 리소스 사용 및 전략적인 명령 실행 패턴을 통해 Xec 실행 성능을 최적화합니다.

## 개요 {#overview}

튜닝을 시작하기 전에 먼저 명령 실행 시간과 리소스 사용량을 측정하세요. Xec은 지연 실행(lazy execution), 제한된 병렬 배치, 대상 연결 풀링, 명령별 결과 캐싱 및 작업 수준 의존성 스케줄링을 제공합니다. 이러한 메커니즘을 활용하여 워크플로를 간결하고 관찰 가능하게 유지하세요.

## 명령 캐싱 {#command-caching}

### 결과 캐싱 {#result-caching}

엔진 수준이나 `$` 수준의 캐시 메서드는 없습니다. 캐싱은 명령 단위로 적용되며, `ProcessPromise`를 await하기 전에 체이닝하여 사용합니다:

```typescript
import { $ } from '@xec-sh/core';

// First call executes and caches; the default TTL is 60000ms
await $`git rev-parse HEAD`.cache({ ttl: 60000 });

// A second call with the same command, cwd, env and target returns the
// cached result instead of running again
await $`git rev-parse HEAD`.cache({ ttl: 60000 });

// Cache with an explicit key, so unrelated commands can share an entry
await $`cat package.json | jq .version`.cache({
  key: 'app-version',
  ttl: 300000,  // 5 minutes
});
```

캐시 키는 일반적으로 명령 텍스트, cwd, env 및 대상(호스트, 컨테이너, 파드 등)을 포함하므로 서로 다른 두 호스트가 캐시된 결과를 공유하지 않습니다. `key` 옵션을 지정하면 기본 키를 완전히 덮어씁니다. `invalidateOn: string[]`는 실행에 성공했을 때 제거할 다른 캐시 키와 일치하는 glob 스타일 패턴을 지정합니다.

### 조건부 캐싱 {#conditional-caching}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let query: ProcessPromise = $`git show HEAD:package.json`;
if (process.env.CACHE_IMMUTABLE_INPUTS === '1') {
  const revision = (await $`git rev-parse HEAD`.text()).trim();
  query = $`git show ${`${revision}:package.json`}`.cache({ ttl: 60_000 });
}
console.log(await query.json());
```

## 리소스 풀링 {#resource-pooling}

### 프로세스 풀링 {#process-pooling}

`parallel`을 사용하여 독립적인 프로세스 수를 제한하세요. 셸 프로세스에는 상태와 명령 완료 경계가 있으므로 각 명령의 생명 주기를 명시적으로 유지해야 합니다.

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
if (results.failed.length) throw new AggregateError(results.failed, 'Tool checks failed');
```

### 연결 풀링 {#connection-pooling}

SSH 연결은 자동으로 풀링되므로 별도의 풀 객체를 생성하거나 비울 필요가 없습니다. 동일한 대상으로 `$.ssh(...)`를 반복 호출하면 자동으로 재사용되며, 풀 크기와 유휴 시간 초과는 어댑터 전체 설정으로 관리됩니다. 전체 구성 형식은 [연결 재사용](/ko/docs/core/execution-engine/performance/connection-reuse)을 참조하세요:

```typescript
const server1 = $.ssh({ host: 'server1', username: 'deploy' });
const server2 = $.ssh({ host: 'server2', username: 'deploy' });

await server1`command`;
await server2`command`;
```

## 배치 작업 {#batch-operations}

### 명령 배칭 {#command-batching}

```typescript
import { $ } from '@xec-sh/core';

const script = 'set -eu\npnpm install --frozen-lockfile\npnpm build\npnpm test\n';
const remote = $.ssh({ host: 'build.example.com', username: 'build' }).cd('/srv/project');
await remote.with({ stdin: script })`sh -s`;
```

### 파일 작업 배칭 {#file-operation-batching}

```typescript
// Batch file operations
async function batchFileOps(operations: Array<{
  action: 'copy' | 'move' | 'delete';
  source: string;
  dest?: string;
}>) {
  const script = operations.map(op => {
    switch (op.action) {
      case 'copy': return `cp ${op.source} ${op.dest}`;
      case 'move': return `mv ${op.source} ${op.dest}`;
      case 'delete': return `rm ${op.source}`;
    }
  }).join('\n');

  const proc = $`bash`;
  proc.stdin.write(script);
  proc.stdin.end();
  return await proc;
}

// Batch remote operations
const remote = $.ssh('server');
await remote`
  cp file1.txt backup/
  mv file2.txt archive/
  rm temp.txt
  chmod 755 script.sh
`;  // Single SSH session
```

## 지연 평가 {#lazy-evaluation}

### 지연 실행 {#deferred-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const checks = [$`node --version`, $`git --version`];
// Constructing a command leaves it pending until it is awaited or started.
const outcomes = await parallel(checks, { maxConcurrent: 2 });
console.log(outcomes.duration);
```

### 조건부 평가 {#conditional-evaluation}

```typescript
import { $ } from '@xec-sh/core';

if (process.env.RUN_TESTS === 'true') await $`pnpm test`;
await $`pnpm build`;
```

## 메모리 관리 {#memory-management}

### 대용량 데이터 스트리밍 {#streaming-large-data}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const output = createWriteStream('report.json');
try {
  await $`generate-report`.stdout(output);
} finally {
  output.end();
  await finished(output);
}
```

### 리소스 정리 {#resource-cleanup}

```typescript
import { $ } from '@xec-sh/core';

await $.withTempDir(async directory => {
  await $.writeFile(`${directory}/input.txt`, 'temporary input');
  await $`wc -c ${`${directory}/input.txt`}`;
});
```

## 프로파일링 및 모니터링 {#profiling-and-monitoring}

### 성능 프로파일링 {#performance-profiling}

```typescript
import { $ } from '@xec-sh/core';

const durations: number[] = [];
const record = ({ duration }: { duration: number }) => { durations.push(duration); };
$.on('command:complete', record);
try {
  await $`pnpm build`;
  console.log({ commands: durations.length, totalMs: durations.reduce((a, b) => a + b, 0) });
} finally {
  $.off('command:complete', record);
}
```

### 리소스 모니터링 {#resource-monitoring}

```typescript
import { $ } from '@xec-sh/core';

const start = process.cpuUsage();
let peakHeap = process.memoryUsage().heapUsed;
const timer = setInterval(() => {
  peakHeap = Math.max(peakHeap, process.memoryUsage().heapUsed);
}, 100);
try {
  await $`pnpm build`;
} finally {
  clearInterval(timer);
  console.log({ peakHeap, parentCpu: process.cpuUsage(start) });
}
```

## 최적화 전략 {#optimization-strategies}

### 병렬 vs 순차 실행 {#parallel-vs-sequential}

```typescript
// Analyze dependencies for optimal execution
class DependencyOptimizer {
  private tasks = new Map<string, {
    command: any;
    dependencies: string[];
  }>();
  
  addTask(name: string, command: any, dependencies: string[] = []) {
    this.tasks.set(name, { command, dependencies });
  }
  
  async execute() {
    const completed = new Set<string>();
    const executing = new Map<string, Promise<any>>();
    
    const canExecute = (name: string) => {
      const task = this.tasks.get(name)!;
      return task.dependencies.every(dep => completed.has(dep));
    };
    
    while (completed.size < this.tasks.size) {
      // Find tasks that can execute
      const ready = Array.from(this.tasks.keys())
        .filter(name => !completed.has(name) && !executing.has(name) && canExecute(name));
      
      // Execute in parallel
      for (const name of ready) {
        const task = this.tasks.get(name)!;
        const promise = task.command.then((result: any) => {
          completed.add(name);
          executing.delete(name);
          return result;
        });
        executing.set(name, promise);
      }
      
      // Wait for at least one to complete
      if (executing.size > 0) {
        await Promise.race(executing.values());
      }
    }
  }
}

// Optimize execution order
const optimizer = new DependencyOptimizer();
optimizer.addTask('fetch', $`git fetch`);
optimizer.addTask('install', $`npm install`, ['fetch']);
optimizer.addTask('build', $`npm run build`, ['install']);
optimizer.addTask('test', $`npm test`, ['build']);
optimizer.addTask('lint', $`npm run lint`, ['install']);  // Can run parallel with build

await optimizer.execute();
```

## 모범 사례 {#best-practices}

### 권장 사항 ✅ {#dos-}

명령 이벤트를 통해 측정하고, `parallel`로 동시성을 제한하며, 대상 컨텍스트를 재사용하고, 대용량 출력은 직접 소유한 대상으로 스트리밍하세요. 선언된 모든 입력을 포함하는 Xec 작업 캐시 키를 사용하고, 결과 캐싱은 불변 쿼리(immutable query)에만 한정하여 적용하세요.

### 주의 사항 ❌ {#donts-}

```typescript
// ❌ Don't create unnecessary processes
for (let i = 0; i < 1000; i++) {
  await $`echo ${i}`;  // 1000 processes!
}

// ❌ Don't buffer large outputs
const huge = await $`cat 10gb-file.txt`;  // OOM risk

// ❌ Don't ignore connection limits
const connections = [];
for (let i = 0; i < 100; i++) {
  connections.push($.ssh('server'));  // Too many connections
}

// ❌ Don't skip cleanup
const temp = await $`mktemp`;
// Missing cleanup
```

## 구현 세부 정보 {#implementation-details}

`ProcessPromise.cache()`는 다음 위치에 구현되어 있습니다:
- `packages/core/src/utils/cache.ts` - 결과 캐시 및 키 생성
- `packages/core/src/core/process-context.ts` - `ProcessPromise`에 `.cache()`를 연결하는 위치

전용 리소스 풀링이나 프로파일링 모듈은 따로 존재하지 않습니다. 연결 풀링은 SSH 어댑터에 구현되어 있으며([연결 재사용](/ko/docs/core/execution-engine/performance/connection-reuse) 참조), 프로파일링은 위에서 설명한 것처럼 호스트 애플리케이션에서 처리합니다.

## 참고 항목 {#see-also}

- [연결 재사용](/ko/docs/core/execution-engine/performance/connection-reuse)
- [병렬 실행](/ko/docs/core/execution-engine/performance/parallel-execution)
- [연결 풀링](/ko/docs/core/execution-engine/features/connection-pooling)
- [스트리밍](/ko/docs/core/execution-engine/features/streaming)
