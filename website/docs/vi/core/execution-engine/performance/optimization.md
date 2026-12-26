---
title: "Tối ưu hóa hiệu năng"
description: "Lưu cache, sử dụng tài nguyên và hiệu năng thực thi"
slug: "/vi/docs/core/execution-engine/performance/optimization"
locale: "vi"
canonicalId: "core/execution-engine/performance/optimization"
canonicalSha256: "54ce636373ddb949"
---

# Tối ưu hóa hiệu năng {#performance-optimization}

Tối ưu hóa hiệu năng thực thi của Xec thông qua lưu cache, sử dụng tài nguyên hiệu quả và các mẫu thực thi lệnh có tính toán.

## Tổng quan {#overview}

Hãy đo thời lượng chạy lệnh và mức sử dụng tài nguyên trước khi tinh chỉnh. Xec cung cấp thực thi lười (lazy execution), các lô song song có giới hạn, nhóm kết nối đích (target connection pooling), lưu cache kết quả theo từng lệnh và lập lịch phụ thuộc ở cấp tác vụ. Hãy dùng các cơ chế đó để giữ cho quy trình làm việc gọn nhẹ và dễ quan sát.

## Lưu cache lệnh {#command-caching}

### Lưu cache kết quả {#result-caching}

Không có phương thức cache ở cấp engine hay cấp `$`. Việc lưu cache áp dụng cho từng lệnh,
được nối chuỗi trên `ProcessPromise` trước khi `await` nó:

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

Khóa cache thông thường bao gồm nội dung lệnh, `cwd`, `env` và đích thực thi (host,
container, pod, v.v.) để hai máy chủ khác nhau không bao giờ dùng chung kết quả đã lưu cache;
`key` sẽ ghi đè hoàn toàn khóa mặc định đó. `invalidateOn: string[]` chỉ định các mẫu
kiểu glob khớp với các khóa cache khác để xóa chúng khi lần chạy hiện tại thành công.

### Lưu cache có điều kiện {#conditional-caching}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let query: ProcessPromise = $`git show HEAD:package.json`;
if (process.env.CACHE_IMMUTABLE_INPUTS === '1') {
  const revision = (await $`git rev-parse HEAD`.text()).trim();
  query = $`git show ${`${revision}:package.json`}`.cache({ ttl: 60_000 });
}
console.log(await query.json());
```

## Nhóm tài nguyên (Pooling) {#resource-pooling}

### Nhóm tiến trình {#process-pooling}

Giới hạn số lượng tiến trình độc lập bằng `parallel`. Một tiến trình shell có trạng thái và ranh giới kết thúc lệnh riêng, vì vậy hãy giữ vòng đời của từng lệnh thật tường minh.

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
if (results.failed.length) throw new AggregateError(results.failed, 'Tool checks failed');
```

### Nhóm kết nối {#connection-pooling}

Các kết nối SSH được đưa vào nhóm tự động — không có đối tượng pool nào cần
tạo hay xả (drain). Việc tái sử dụng diễn ra khi gọi `$.ssh(...)` lặp lại với cùng
một đích; kích thước pool và thời gian chờ nhàn rỗi là các thiết lập ở cấp bộ điều hợp (adapter). Xem
[Tái sử dụng kết nối](/vi/docs/core/execution-engine/performance/connection-reuse) để
biết đầy đủ cấu trúc cấu hình:

```typescript
const server1 = $.ssh({ host: 'server1', username: 'deploy' });
const server2 = $.ssh({ host: 'server2', username: 'deploy' });

await server1`command`;
await server2`command`;
```

## Thao tác theo lô (Batch) {#batch-operations}

### Gộp lệnh theo lô {#command-batching}

```typescript
import { $ } from '@xec-sh/core';

const script = 'set -eu\npnpm install --frozen-lockfile\npnpm build\npnpm test\n';
const remote = $.ssh({ host: 'build.example.com', username: 'build' }).cd('/srv/project');
await remote.with({ stdin: script })`sh -s`;
```

### Gộp thao tác tệp theo lô {#file-operation-batching}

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

## Đánh giá lười (Lazy Evaluation) {#lazy-evaluation}

### Thực thi trì hoãn {#deferred-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const checks = [$`node --version`, $`git --version`];
// Constructing a command leaves it pending until it is awaited or started.
const outcomes = await parallel(checks, { maxConcurrent: 2 });
console.log(outcomes.duration);
```

### Đánh giá có điều kiện {#conditional-evaluation}

```typescript
import { $ } from '@xec-sh/core';

if (process.env.RUN_TESTS === 'true') await $`pnpm test`;
await $`pnpm build`;
```

## Quản lý bộ nhớ {#memory-management}

### Truyền luồng dữ liệu lớn {#streaming-large-data}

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

### Dọn dẹp tài nguyên {#resource-cleanup}

```typescript
import { $ } from '@xec-sh/core';

await $.withTempDir(async directory => {
  await $.writeFile(`${directory}/input.txt`, 'temporary input');
  await $`wc -c ${`${directory}/input.txt`}`;
});
```

## Phân tích hiệu năng và giám sát {#profiling-and-monitoring}

### Phân tích hiệu năng (Profiling) {#performance-profiling}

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

### Giám sát tài nguyên {#resource-monitoring}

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

## Chiến lược tối ưu hóa {#optimization-strategies}

### Song song hay tuần tự {#parallel-vs-sequential}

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

## Thực hành tốt nhất {#best-practices}

### Nên làm ✅ {#dos-}

Đo lường thông qua các sự kiện của lệnh, giới hạn mức đồng thời bằng `parallel`, tái sử dụng ngữ cảnh đích và truyền luồng (stream) các đầu ra lớn tới nơi lưu trữ thuộc quyền quản lý của bạn. Sử dụng khóa cache cho tác vụ Xec bao gồm đầy đủ mọi đầu vào đã khai báo. Giới hạn phạm vi lưu cache kết quả cho các truy vấn bất biến.

### Không nên ❌ {#donts-}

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

## Chi tiết cài đặt {#implementation-details}

`ProcessPromise.cache()` được cài đặt trong:
- `packages/core/src/utils/cache.ts` - bộ nhớ cache kết quả và logic tạo khóa
- `packages/core/src/core/process-context.ts` - nơi nối `.cache()` vào `ProcessPromise`

Không có module riêng cho việc nhóm tài nguyên hoặc phân tích hiệu năng — cơ chế nhóm kết nối
nằm trong bộ điều hợp SSH (xem
[Tái sử dụng kết nối](/vi/docs/core/execution-engine/performance/connection-reuse)),
còn việc phân tích hiệu năng được giao cho ứng dụng chủ, như minh họa ở trên.

## Xem thêm {#see-also}

- [Tái sử dụng kết nối](/vi/docs/core/execution-engine/performance/connection-reuse)
- [Thực thi song song](/vi/docs/core/execution-engine/performance/parallel-execution)
- [Nhóm kết nối](/vi/docs/core/execution-engine/features/connection-pooling)
- [Truyền luồng (Streaming)](/vi/docs/core/execution-engine/features/streaming)
