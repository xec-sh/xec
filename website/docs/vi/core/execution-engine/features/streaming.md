---
title: "Truyền phát đầu ra (Streaming)"
description: "Truyền phát đầu ra của lệnh ngay khi dữ liệu được xuất ra"
slug: "/vi/docs/core/execution-engine/features/streaming"
locale: "vi"
canonicalId: "core/execution-engine/features/streaming"
canonicalSha256: "3c12b7b63fc80b2c"
---

# Truyền phát đầu ra (Streaming) {#streaming}

Execution engine của Xec truyền phát đầu ra của lệnh ngay khi dữ liệu xuất hiện thay vì đệm toàn bộ cho đến khi kết thúc, và có thể chuyển tiếp (pipe) đầu ra đó vào một lệnh khác, một hàm xử lý theo dòng hoặc một stream của Node.js.

## Tổng quan {#overview}

Hỗ trợ truyền phát (`packages/core/src/core/process-context.ts`,
`packages/core/src/core/pipe-implementation.ts`) cung cấp:

- **Lặp theo dòng theo thời gian thực** với `for await`
- **Thao tác pipe** vào một lệnh khác, một hàm xử lý dòng, một `Transform` hoặc một `Writable`
- **Đầu ra kết hợp** (`stdall`) giữ nguyên thứ tự xuất hiện của stdout và stderr
- **Truy cập tiến trình trực tiếp** (`.spawned`/`.child`) để xây dựng pipeline stream tùy chỉnh

## Truyền phát cơ bản {#basic-streaming}

### Lặp từng dòng {#line-by-line-iteration}

```typescript
import { $ } from '@xec-sh/core';

// Stream output in real time, as lines arrive — not buffered until the
// command finishes, which is what makes this useful for a follow like
// `tail -f`
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('LOG:', line);
}
```

Cách này chỉ lặp qua stdout.

### Callback theo dòng {#line-callbacks}

```typescript
import { $ } from '@xec-sh/core';

await $`long-running-process`.pipe((line: string) => {
  process.stdout.write(`[OUT] ${line}\n`);
});
```

`.stdout((line) => ...)` và `.stderr((line) => ...)` **không** hoạt động như vậy —
`.stdout()` và `.stderr()` nhận vào một stream đích, một chế độ stream hoặc một chunk callback. `.pipe(fn)` gom stdout thành từng dòng.

### Truyền phát ra tệp {#stream-to-file}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const output = createWriteStream('build.log', { flags: 'a' });
try {
  await $`pnpm build`.stdout(output).stderr(process.stderr);
} finally {
  output.end();
  await finished(output);
}
```

## Thao tác Pipe {#pipe-operations}

### Pipe giữa các lệnh {#command-piping}

```typescript
import { $ } from '@xec-sh/core';

const filtered = $`cat data.json`.pipe($`jq '.items[]'`);
const result = await filtered.pipe($`sort -n`);
console.log(result.stdout);
```

Đích của một pipeline có thể là một `ProcessPromise` lazy, chuỗi lệnh, đối tượng lệnh hoặc tagged template. Hãy cấu hình từng lệnh trước khi thực thi pipeline. Kết quả hoàn thành chứa đầu ra và metadata.

### Pipe xuyên môi trường {#cross-environment-piping}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'web-1.example.com', username: 'deploy' });
await $`printf %s ${'configuration'}`.pipe(remote`cat > /srv/app/config.txt`);
```

Target vẫn giữ nguyên adapter và các tùy chọn của nó. Hãy dùng transfer API cho các tệp lớn hoặc tệp nhị phân. Các pipeline lệnh có thể đệm đầu ra tùy theo cài đặt của adapter và pipeline.

## Transform Streams {#transform-streams}

### Biến đổi dữ liệu {#data-transformation}

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

// Wire the transform's own output first — .stdout() hands it the raw
// output, it does not also arrange where the transformed output goes
uppercase.pipe(process.stdout);
await $`echo "hello world"`.stdout(uppercase);  // Outputs: HELLO WORLD
```

`pipeUtils`, cũng được export từ `@xec-sh/core`, có sẵn một số transform dựng sẵn cho việc này: `pipeUtils.toUpperCase()`, `pipeUtils.grep(pattern)`,
`pipeUtils.replace(search, replacement)` và `pipeUtils.tee(...destinations)`
(ghi từng chunk vào mọi đích rồi chuyển tiếp nó đi).

```typescript
import { pipeUtils } from '@xec-sh/core';

const grep = pipeUtils.grep(/ERROR/);
grep.pipe(process.stdout);
await $`cat app.log`.stdout(grep);
```

### Xử lý theo dòng {#line-processing}

Đối với xử lý theo dòng, `.pipe(fn)` (như ví dụ trên) đơn giản hơn so với việc tự viết một `Transform` và đã được đệm theo dòng đúng cách — callback `transform()` của một `Transform` thuần nhận các chunk có kích thước bất kỳ, nên việc tách theo `\n` bên trong nó có thể làm một dòng bị cắt làm đôi qua hai lần gọi. `.pipe(fn)`
không gặp vấn đề đó:

```typescript
await $`tail -f app.log`.pipe((line: string) => {
  if (line.includes('ERROR')) {
    console.log(`[${new Date().toISOString()}] ${line}`);
  }
});
```

## Quản lý đa luồng {#multi-stream-management}

### Xử lý riêng từng luồng {#separate-stream-handling}

```typescript
// Handle stdout and stderr with separate callbacks
await $`npm test`
  .pipe((line: string) => console.log(`✓ ${line}`));
  // .pipe() only attaches to stdout — see stdall below for a
  // stderr-inclusive view
```

Để phản ứng khác nhau với stdout và stderr ngay khi chúng xuất hiện, hãy đọc trực tiếp từ handle của tiến trình đang chạy:

```typescript
const p = $`npm test`;
const handle = await p.spawned;
handle.stdout?.on('data', (chunk) => console.log(`✓ ${chunk}`));
handle.stderr?.on('data', (chunk) => console.error(`✗ ${chunk}`));
await p;
```

### Đầu ra kết hợp {#combined-output}

```typescript
// stdout and stderr merged in the order they actually arrived — the full
// picture of which step was running when something printed
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

## Truyền phát nhật ký (Log Streaming) {#log-streaming}

### Nhật ký thời gian thực {#real-time-logs}

```typescript
// Stream Docker logs (the docker CLI, piped through a line processor)
await $`docker logs -f --tail 100 --timestamps my-container`
  .pipe((line: string) => {
    const [timestamp, ...message] = line.split(' ');
    console.log({ timestamp, message: message.join(' ') });
  });

// Stream Kubernetes logs — K8sPod.follow, reached through .pod()
const stream = await $.k8s({ namespace: 'production' }).pod('my-pod').follow(line => {
  process.stdout.write(`[K8S] ${line}`);
}, { container: 'app' });
try { await stream.completion; } finally { await stream.stop(); }
```

### Tổng hợp nhật ký từ nhiều nguồn {#multi-source-log-aggregation}

```typescript
// Aggregate logs from multiple SSH hosts
async function aggregateLogs(sources: string[]) {
  await Promise.all(sources.map(source =>
    $.ssh(source)`tail -f /var/log/app.log`
      .pipe((line: string) => {
        console.log(`[${source}] ${line}`);
      })
  ));
}

await aggregateLogs(['server1', 'server2', 'server3']);
```

## Xây dựng pipeline tùy chỉnh {#building-a-custom-pipeline}

`.spawned` phân giải thành `ProcessHandle` trực tiếp khi lệnh đã bắt đầu chạy,
với các stream Node.js thực thụ là `stdout`/`stderr`/`stdin` — đây là cách truy cập
các API stream gốc của Node (`pause()`/`resume()`, `pipeline()`, `highWaterMark` tùy chỉnh, v.v.) cho những trường hợp mà `.pipe()`/`.stdout()` không hỗ trợ trực tiếp:

```typescript
import { pipeline } from 'stream/promises';
import { createWriteStream } from 'fs';

const p = $`gunzip -c archive.tar.gz`;
const handle = await p.spawned;

await pipeline(
  handle.stdout!,
  createWriteStream('archive.tar')
);

await p;
```

```typescript
// Pause and resume a live stream
const p = $`tail -f /var/log/syslog`;
const handle = await p.spawned;

setTimeout(() => { handle.stdout?.pause(); console.log('paused'); }, 5000);
setTimeout(() => { handle.stdout?.resume(); console.log('resumed'); }, 10000);
```

## Xử lý lỗi trong stream {#error-handling-in-streams}

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`journalctl --since '5 minutes ago'`.stdout(process.stdout);
} catch (error) {
  throw new Error('Journal stream failed', { cause: error });
}
```

## Thực hành tốt nhất {#best-practices}

### Nên làm ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const destination = createWriteStream('output.txt');
try {
  await $`generate-data`.stdout(destination);
} finally {
  destination.end();
  await finished(destination);
}
```

### Không nên làm ❌ {#donts-}

Hãy chọn đích trước khi await quá trình thực thi. Theo dõi trạng thái hoàn thành và lỗi từ phía đích, giải phóng các stream thuộc sở hữu trong `finally`, và giữ giới hạn đầu ra phù hợp với hành vi đệm của adapter. Một `ExecutionResult` trả về đại diện cho một lệnh đã hoàn thành.

## Chi tiết triển khai {#implementation-details}

Tính năng truyền phát được triển khai trong:
- `packages/core/src/core/process-context.ts` - lặp theo dòng (`for await`), `.spawned`/`.child`
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()` và `pipeUtils`
- `packages/core/src/types/process-handle.ts` - handle tiến trình trực tiếp đồng nhất

## Xem thêm {#see-also}

- [Execution API](/vi/docs/core/execution-engine/api/execution-api)
- [Thao tác Pipe](/vi/docs/core/execution-engine/api/chaining)
- [Thao tác với tệp](/vi/docs/core/execution-engine/features/file-operations)
- [Tối ưu hóa hiệu năng](/vi/docs/core/execution-engine/performance/optimization)
