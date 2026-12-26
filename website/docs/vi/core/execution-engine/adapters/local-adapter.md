---
sidebar_label: "Local Adapter"
title: "LocalAdapter"
description: "Thực thi lệnh trên hệ thống cục bộ thông qua child_process"
slug: "/vi/docs/core/execution-engine/adapters/local-adapter"
locale: "vi"
canonicalId: "core/execution-engine/adapters/local-adapter"
canonicalSha256: "500839bc9c6f2698"
---

# LocalAdapter - Thực thi cục bộ {#localadapter---local-execution}

LocalAdapter cung cấp khả năng thực thi lệnh trên hệ thống cục bộ thông qua API `child_process` của Node.js. Đây là adapter cơ bản và có hiệu năng cao nhất.

## Tính năng cốt lõi {#core-features}

- ✅ Thực thi trực tiếp qua `spawn`/`spawnSync`
- ✅ Hỗ trợ runtime Bun
- ✅ Thực thi đồng bộ và bất đồng bộ
- ✅ Xử lý đầu ra dạng stream
- ✅ Kiểm soát toàn diện tiến trình
- ✅ Chi phí phụ trợ tối thiểu

## Cách dùng {#usage}

### Thực thi cơ bản {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// LocalAdapter is used by default
await $`ls -la`;

// Explicit specification
const local = $.local();
await local`pwd`;
```

### Cấu hình {#configuration}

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

## Chế độ thực thi {#execution-modes}

### Chế độ Shell {#shell-mode}

```typescript
// Automatic shell (true)
await $`echo $HOME && ls *.txt`;

// Specific shell
await $`echo $0`.shell('/bin/zsh');

// Without shell (false) - safer
await $`ls`.shell(false);
```

### Thực thi đồng bộ {#synchronous-execution}

```typescript
import { LocalAdapter } from '@xec-sh/core';

const adapter = new LocalAdapter();
const result = adapter.executeSync({ command: 'node', args: ['--version'], shell: false });
console.log(result.stdout);
```

## Quản lý tiến trình {#process-management}

### Tín hiệu và kết thúc tiến trình {#signals-and-termination}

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

Trên local adapter dùng Node, cơ chế hủy gắn liền với vòng đời của lệnh. Một signal đã ở trạng thái hủy từ trước sẽ ngăn không cho tạo tiến trình; khi lệnh hoàn tất, thất bại hoặc quá hạn, listener lắng nghe sự kiện hủy sẽ được gỡ bỏ. Việc tái sử dụng hoặc gọi hủy controller sau khi lệnh đã kết thúc sẽ không gửi tín hiệu tới tiến trình trước đó. Cơ chế timeout hoặc hủy vẫn sử dụng tín hiệu kết thúc cục bộ đã cấu hình.

## Xử lý stream {#stream-handling}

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

## Môi trường và ngữ cảnh {#environment-and-context}

### Thư mục làm việc {#working-directory}

```typescript
// Change directory
await $`pwd`.cwd('/tmp');  // Output: /tmp

// Chain with cd
const project = $.cd('/projects/my-app');
await project`npm install`;
await project`npm test`;
```

### Biến môi trường {#environment-variables}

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

## Xử lý lỗi {#error-handling}

### Mã thoát {#exit-codes}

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

### Thời gian chờ {#timeouts}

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

## Chế độ tương tác {#interactive-mode}

```typescript
import { $ } from '@xec-sh/core';

await $`npm init`.interactive();
await $.with({ stdin: process.stdin })`cat`.stdout('inherit').stderr('inherit');
```

## Lựa chọn runtime {#runtime-selection}

Khởi chạy script bằng Node, Bun hoặc Deno. Local adapter sử dụng API `node:child_process` dùng chung của chúng, nên việc hủy bỏ, trả đầu ra và dọn dẹp đều tuân theo một bản triển khai thống nhất. Các tùy chọn `preferBun` và `forceImplementation` đã bị loại bỏ trong Xec 0.12; hãy xóa chúng khỏi cấu hình adapter.

## Hiệu năng {#performance}

### So sánh các chế độ {#mode-comparison}

| Chế độ | Tốc độ | Bảo mật | Mục đích sử dụng |
|------|-------|----------|-------|
| shell: false | Nhanh | Cao | Lệnh đơn giản |
| shell: true | Trung bình | Trung bình | Pipeline phức tạp |
| shell: '/bin/sh' | Nhanh | Trung bình | Tương thích POSIX |
| sync | Rất nhanh | Cao | Script, CLI |

### Tối ưu hóa {#optimizations}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c ${files}`;
```

## Lệnh đặc thù theo nền tảng {#platform-specific-commands}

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

## Gỡ lỗi {#debugging}

### Ghi log lệnh {#command-logging}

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

### Đầu ra chi tiết {#detailed-output}

```typescript
// Verbose mode
const verbose = $.with({
  stdout: 'inherit',
  stderr: 'inherit'
});

await verbose`npm install`;  // Real-time output
```

## Bảo mật {#security}

### Phòng chống chèn lệnh (Injection) {#injection-prevention}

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

### Giới hạn tài nguyên {#resource-limitation}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.with({ maxBuffer: 1024 * 1024 })`generate-report`.timeout('5s');
console.log(result.stdout);
```

## Ví dụ sử dụng {#usage-examples}

### Thao tác Git {#git-operations}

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

### Giám sát hệ thống {#system-monitoring}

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

### Pipeline build {#build-pipeline}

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

## Khắc phục sự cố {#troubleshooting}

### Vấn đề về PATH {#path-issues}

```typescript
// Explicit path specification
await $`/usr/local/bin/node script.js`;

// Or through env
await $`node script.js`.env({
  PATH: '/usr/local/bin:/usr/bin:/bin'
});
```

### Vấn đề về bảng mã (Encoding) {#encoding-issues}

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

### Tiến trình thây ma (Zombie) {#zombie-processes}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  await engine.run`long-running-task`;
} finally {
  await engine.dispose();
}
```

## Kết luận {#conclusion}

LocalAdapter là nền tảng cho việc thực thi lệnh nhanh và an toàn trên hệ thống cục bộ. Những ưu điểm của adapter này:

- **Hiệu năng**: chi phí phụ trợ tối thiểu
- **Linh hoạt**: kiểm soát toàn diện tiến trình
- **Bảo mật**: tự động escape tham số
- **Tương thích**: hoạt động ở mọi nơi có Node.js
- **Đơn giản**: API trực quan, dễ dùng
