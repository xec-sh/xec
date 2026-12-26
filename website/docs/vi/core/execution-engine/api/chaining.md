---
title: "Nối chuỗi"
description: "Nối chuỗi phương thức linh hoạt trên engine thực thi"
slug: "/vi/docs/core/execution-engine/api/chaining"
locale: "vi"
canonicalId: "core/execution-engine/api/chaining"
canonicalSha256: "93d82661ce44b847"
---

# Nối chuỗi {#chaining}

Nối chuỗi phương thức cho phép kết hợp các lệnh một cách mạch lạc và dễ đọc bằng cách liên kết nhiều thao tác lại với nhau trong một biểu thức duy nhất.

## Tổng quan {#overview}

Hỗ trợ nối chuỗi (`packages/core/src/core/process-context.ts`) cung cấp:

- **Giao diện lưu loát (Fluent interface)** giúp mã nguồn dễ đọc
- **Thao tác bất biến** ngăn ngừa các tác dụng phụ ngoài ý muốn
- **Nối chuỗi an toàn kiểu (type-safe)** với IntelliSense
- **Nối chuỗi có điều kiện** dựa trên các giá trị tại thời điểm chạy
- **Kết hợp pipeline** cho các luồng xử lý phức tạp
- **Lan truyền lỗi** xuyên suốt chuỗi lệnh

## Nối chuỗi cơ bản {#basic-chaining}

### Nối chuỗi phương thức {#method-chaining}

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

Không có `.retry()` trên `ProcessPromise` — retry cấu hình cho engine,
chứ không phải một lệnh đã được tạo sẵn, vì nó phải bọc lấy `execute()` để thử lại
toàn bộ quá trình chạy. Hãy áp dụng nó trước template tag: `` $.retry({ maxRetries: 3 })`command` ``.

### Nối chuỗi cấu hình {#configuration-chaining}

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

## Nối chuỗi pipe {#pipe-chaining}

### Pipe giữa các lệnh {#command-pipes}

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

### Pipe xuyên môi trường {#cross-environment-pipes}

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

## Nối chuỗi luồng {#stream-chaining}

### Chuỗi luồng đầu ra {#output-stream-chains}

`.stdout(stream)` nhận một `Writable` duy nhất — gọi phương thức này nhiều lần
không tạo thành một pipeline mà chỉ thay thế đích trước đó, và các
luồng trước sẽ không bao giờ nhận được dữ liệu gì. Để định tuyến đầu ra qua nhiều
bộ chuyển đổi, hãy tự pipe các luồng Node với nhau trước, sau đó truyền
đầu của chuỗi đó vào một lần gọi `.stdout()`:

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

### Xử lý cả hai luồng {#handling-both-streams}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`
  .stdout(chunk => { process.stdout.write(chunk); })
  .stderr(chunk => { process.stderr.write(chunk); });
```

Các callback này nhận từng đoạn dữ liệu (chunk). Hãy sử dụng `.pipe((line: string) => ...)` cho từng dòng stdout hoặc dùng handle của tiến trình khi cần một consumer luồng Node.

## Nối chuỗi có điều kiện {#conditional-chaining}

### Điều kiện tại thời điểm chạy {#runtime-conditions}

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

### Nối chuỗi động {#dynamic-chaining}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let command: ProcessPromise = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.USE_CACHE === '1') command = command.env({ USE_CACHE: '1' });
if (process.env.VERBOSE === '1') command = command.env({ VERBOSE: '1' });
await command.timeout(60_000);
```

## Xử lý lỗi trong chuỗi {#error-chain-handling}

### Chuỗi khôi phục lỗi {#error-recovery-chains}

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

### Mẫu Try-Chain {#try-chain-pattern}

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

## Chuỗi chuyển đổi {#transformation-chains}

### Chuyển đổi đầu ra {#output-transformations}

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

### Chuỗi xử lý dữ liệu {#data-processing-chains}

```typescript
import { $ } from '@xec-sh/core';

type RecordData = { name: string; active: boolean };
const records = await $`generate-csv`.pipe($`csvtojson`).json<RecordData[]>();
const names = records.filter(record => record.active).map(record => record.name.trim());
await $.writeFile('output.json', JSON.stringify(names, null, 2));
```

## Mẫu kết hợp {#composition-patterns}

### Mẫu Builder {#builder-pattern}

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd('/app').env({ NODE_ENV: 'production' }).timeout('2m');
await build`pnpm build`;
```

### Trình dựng pipeline {#pipeline-builder}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(commands: ProcessPromise[]) {
  const [first, ...rest] = commands;
  if (!first) throw new Error('A pipeline needs an input command');
  return rest.reduce((pipeline, command) => pipeline.pipe(command), first);
}

await runPipeline([$`cat data.txt`, $`sort`, $`uniq`]);
```

## Thao tác chuỗi bất đồng bộ {#async-chain-operations}

### Chuỗi Promise {#promise-chains}

```typescript
import { $ } from '@xec-sh/core';

await $`git log -5 --oneline`
  .then(result => $.writeFile('recent-commits.txt', result.stdout))
  .finally(() => console.log('History export finished'));
```

### Thực thi tuần tự {#sequential-execution}

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const commands = ['pnpm install --frozen-lockfile', 'pnpm build', 'pnpm test'];
const results: ExecutionResult[] = [];
for (const command of commands) results.push(await $.exec(command));
console.log(results.map(result => result.exitCode));
```

## Nối chuỗi nâng cao {#advanced-chaining}

### Mẫu Middleware {#middleware-pattern}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configure(engine: CallableExecutionEngine) {
  return engine.timeout('10s').env({ LOG_LEVEL: 'debug' });
}
await configure($)`node --version`;
```

### Mẫu Decorator {#decorator-pattern}

Không có `.on()` trên `ProcessPromise` — một lệnh không có các hook sự kiện
cho từng thực thể riêng lẻ. Thay vào đó, hãy trang trí (decorate) hành động chạy lệnh bằng cách bọc một thunk
thay vì bọc chính `ProcessPromise`:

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

## Thực hành tốt nhất {#best-practices}

### Nên làm ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';

let command = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.CI) command = command.timeout('2m');
await command;
```

### Không nên ❌ {#donts-}

Hãy giữ lại từng giá trị chuỗi được trả về khi áp dụng cấu hình có điều kiện. Chờ (await) lệnh cuối cùng hoặc phương thức đầu ra, và chỉ cấu hình thử lại cho các thao tác mà tác dụng của chúng có thể lặp lại một cách an toàn.

## Chi tiết triển khai {#implementation-details}

Tính năng nối chuỗi được triển khai tại:
- `packages/core/src/core/process-context.ts` - Khởi tạo `ProcessPromise` và các phương thức có thể nối chuỗi của nó
- `packages/core/src/core/execution-engine.ts` - Các phương thức nối chuỗi cấp engine (`.with()`, `.retry()`, `.env()`, ...)
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()`

## Xem thêm {#see-also}

- [API Thực thi](/vi/docs/core/execution-engine/api/execution-api)
- [Kết hợp lệnh](/vi/docs/core/execution-engine/api/composition)
- [Truyền luồng (Streaming)](/vi/docs/core/execution-engine/features/streaming)
- [Xử lý lỗi](/vi/docs/core/execution-engine/features/error-handling)
