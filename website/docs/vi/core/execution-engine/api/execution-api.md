---
title: "API Thực thi"
description: "Giao diện cốt lõi để thực thi lệnh trên mọi môi trường"
slug: "/vi/docs/core/execution-engine/api/execution-api"
locale: "vi"
canonicalId: "core/execution-engine/api/execution-api"
canonicalSha256: "b173ab6b3b32d512"
---

# API Thực thi {#execution-api}

API thực thi cốt lõi cung cấp giao diện nền tảng để chạy lệnh trên mọi môi trường với cú pháp nhất quán và mạnh mẽ.

## Tổng quan {#overview}

API Thực thi (`packages/core/src/core/execution-engine.ts`) cung cấp:

- **Cú pháp template literal** giúp thực thi lệnh tự nhiên
- **Xâu chuỗi phương thức (method chaining)** cho các thao tác có thể kết hợp
- **Chuyển đổi môi trường** giữa các adapter
- **Hợp nhất cấu hình** với các giá trị mặc định
- **Phát sự kiện** để giám sát quá trình chạy
- **Xử lý kết quả** với tính an toàn kiểu dữ liệu

## API cốt lõi {#core-api}

### Thực thi bằng template literal {#template-literal-execution}

```typescript
import { $ } from '@xec-sh/core';

// Basic execution
const listing = await $`ls -la`.text();
console.log(listing);

// With variables
const file = 'document.txt';
await $`cat ${file}`;

// Multi-line commands
await $`
  cd /app
  npm install
  npm run build
`;
```

### Lớp ExecutionEngine {#executionengine-class}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Create custom instance
const engine = new ExecutionEngine({
  shell: '/bin/zsh',
  cwd: '/home/user',
  env: {
    NODE_ENV: 'production'
  }
});

// A raw ExecutionEngine instance isn't callable as a template tag itself —
// only $ and the contexts it returns (from .local(), .ssh(), ...) are.
// Use .run() directly:
await engine.run`command`;
```

`shell` tại đây quyết định đồng thời hai việc: shell nào sẽ chạy lệnh, và các giá trị nội suy sẽ được escape theo cú pháp của dialect nào. Khi chỉ định `cmd.exe` từ Linux hoặc `bash` từ Windows, cơ chế escape sẽ khớp với shell trực tiếp phân tích lệnh đó — hai yếu tố này không bao giờ được phép sai lệch nhau.

:::caution Thay đổi từ phiên bản 0.11.0
Trước đây, `shell` truyền vào hàm khởi tạo không cấu hình gì cả: chỉ `$.defaults({ shell })` và `.shell(...)` trên từng lệnh mới có hiệu lực. Nếu bạn từng thiết lập nó lúc khởi tạo và phải xử lý vòng ở nơi khác, hãy gỡ bỏ phần xử lý vòng đó.
:::

### Chọn adapter {#adapter-selection}

```typescript
// Local execution (default)
await $`local-command`;
await $.local()`explicit-local`;

// SSH execution
await $.ssh({ host: 'server', username: 'user' })`remote-command`;

// Docker execution
await $.docker({ container: 'app' })`container-command`;

// Kubernetes execution
await $.k8s({ pod: 'worker', namespace: 'default' })`pod-command`;
```

## Xây dựng lệnh {#command-building}

### Nội suy chuỗi {#string-interpolation}

```typescript
// Safe interpolation
const userInput = "'; rm -rf /";
await $`echo ${userInput}`;  // Automatically escaped

// Array expansion
const files = ['file1.txt', 'file2.txt', 'file3.txt'];
await $`cat ${files}`;  // Expands to: cat file1.txt file2.txt file3.txt
```

Không có cơ chế tự động chuyển đối tượng thành cờ (flags) — việc nội suy một đối tượng sẽ chuyển nó thành chuỗi JSON, điều mà bạn hầu như không mong muốn. Hãy tự xây dựng danh sách cờ:

```typescript
const options = { verbose: true, recursive: true };
const flags = [
  options.verbose && '--verbose',
  options.recursive && '--recursive',
].filter(Boolean);
await $`rsync ${flags} source/ dest/`;
```

### Tùy chọn lệnh {#command-options}

Không có một phương thức `.options()` duy nhất — mỗi tùy chọn là một phương thức có thể xâu chuỗi riêng trên `ProcessPromise`, hoặc đối với các tùy chọn không có phương thức riêng (như `maxBuffer`), là một trường truyền vào `.with()` trên engine trước khi template tag chạy:

```typescript
// Chainable per-command options
const result = await $`command`
  .timeout(5000)
  .shell('/bin/bash')
  .env({ CUSTOM_VAR: 'value' });

// maxBuffer is set on the engine, not on the ProcessPromise
const result2 = await $.with({ maxBuffer: 10 * 1024 * 1024 })`command`;  // 10MB
```

## Cấu hình môi trường {#environment-configuration}

### Thư mục làm việc {#working-directory}

```typescript
// Change working directory
await $`pwd`.cwd('/tmp');  // Outputs: /tmp

// Chain with cd()
const project = $.cd('/project');
await project`npm install`;
await project`npm test`;

// Temporary directory change
import { within } from '@xec-sh/core';

await within('/tmp', async () => {
  await $`create-temp-files`;
});  // Returns to original directory
```

`within` là một hàm độc lập, không phải phương thức của engine — không có `$.within`. Nó cũng nhận một đối tượng cấu hình đầy đủ thay vì một chuỗi `cwd` trần (`within({ cwd: '/tmp', defaultEnv: {...} }, fn)`), và có phiên bản đồng bộ tương ứng là `withinSync` cho các callback không bất đồng bộ.

### Biến môi trường {#environment-variables}

```typescript
// Set environment variables
await $`node script.js`.env({
  NODE_ENV: 'production',
  API_KEY: 'secret'
});

// Merge with existing
const production = $.env({ NODE_ENV: 'production' });
await production`npm start`;
```

`.env()` chỉ hợp nhất vào môi trường kế thừa — nó nhận một đối số `Record<string, string>` duy nhất, không có đối số tùy chọn thứ hai và không có cách nào để thay thế hoàn toàn hay xóa sạch môi trường hiện có.

### Cấu hình shell {#shell-configuration}

```typescript
// Use specific shell
await $`echo $0`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`ls`.shell(false);
```

`.shell()` chỉ chấp nhận một chuỗi (đường dẫn hoặc tên shell) hoặc giá trị boolean — không có dạng đối tượng để truyền thêm cờ shell. Thay vào đó, hãy đặt chúng trực tiếp trong lệnh: `` await $`set -eo pipefail; complex-script` ``.

## Điều khiển tiến trình {#process-control}

### Tín hiệu và kết thúc tiến trình {#signals-and-termination}

```typescript
// Handle signals
const longRunning = $`sleep 100`;

// Send signal
setTimeout(() => longRunning.kill('SIGTERM'), 5000);

// Graceful shutdown
const server = $`node server.js`;
process.on('SIGINT', async () => {
  await server.kill('SIGTERM');
  await new Promise(resolve => setTimeout(resolve, 5000));
  await server.kill('SIGKILL');
});
```

### Abort Controller {#abort-controller}

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 10_000);
try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof Error && controller.signal.aborted) {
    console.log('Task cancelled');
  } else {
    throw error;
  }
} finally {
  clearTimeout(timer);
}
```

## Điều khiển đầu vào/đầu ra {#inputoutput-control}

### Đầu vào chuẩn {#standard-input}

`stdin` là một thuộc tính — một luồng có thể ghi (writable stream) trực tiếp — không phải một phương thức. Có hai cách để cấp dữ liệu đầu vào cho lệnh, tùy thuộc vào việc bạn đã có sẵn dữ liệu hay muốn truyền theo luồng (stream).

Truyền nó như một phần của cấu hình lệnh, trước khi template tag chạy, khi bạn đã có sẵn dữ liệu:

```typescript
// String input
await $.with({ stdin: 'Hello, World!' })`cat`;

// Buffer input
const data = Buffer.from([0x00, 0x01, 0x02]);
await $.with({ stdin: data })`process-binary`;

// Readable stream input
import { createReadStream } from 'fs';
await $.with({ stdin: createReadStream('input.txt') })`sort`;
```

Hoặc ghi trực tiếp vào `.stdin` — dữ liệu ghi sẽ được đệm và chuyển tiếp ngay khi lệnh bắt đầu chạy, nên không cần bước khởi động riêng biệt:

```typescript
const proc = $`cat`;
proc.stdin.write('Hello, ');
proc.stdin.write('World!');
proc.stdin.end();
await proc;

// Pipe from another command
await $`generate-data`.pipe($`process-data`);
```

### Đầu ra chuẩn {#standard-output}

```typescript
// Capture output
const result = await $`echo "test"`;
console.log(result.stdout);  // "test\n"

// Stream to file
import { createWriteStream } from 'fs';
const output = createWriteStream('output.txt');
await $`ls -la`.stdout(output);

// Inherit parent process streams — .interactive() sets stdout, stderr and
// stdin to 'inherit' together; stdin specifically isn't settable through
// .stdout()/.stderr()-style chaining since it's a property, not a method
await $`interactive-command`.interactive();

// The same as an engine: $.interactive() returns a configured engine, so a
// command that owns the terminal — npm login, vim, an ssh session — runs
// attached to it. Output goes to the user, not into result.stdout, and a
// human flow deserves no deadline:
await $.interactive()`npm login`.timeout(0);

// Ignore output
await $`noisy-command`
  .stdout('ignore')
  .stderr('ignore');
```

### Lỗi chuẩn {#standard-error}

```typescript
// Capture stderr
const result = await $`command 2>&1`;
console.log('Errors:', result.stderr);

// Redirect stderr to stdout
await $`command 2>&1`.stdout(process.stdout);
```

`.stdout()`/`.stderr()` nhận `'pipe' | 'ignore' | 'inherit'` hoặc một `Writable` — không nhận hàm callback theo từng dòng. Để xử lý riêng `stdout` và `stderr` ngay khi từng dòng xuất hiện, hãy đọc từ các luồng trực tiếp trên handle tiến trình đang chạy:

```typescript
const proc = $`test-command`;
const handle = await proc.spawned;
handle.stdout?.on('data', (chunk) => console.log('OUT:', chunk.toString()));
handle.stderr?.on('data', (chunk) => console.error('ERR:', chunk.toString()));
await proc;
```

Nếu chỉ cần `stdout`, lựa chọn đơn giản hơn là bộ lặp bất đồng bộ (async iterator):
`for await (const line of $\`test-command\`)` — nó truyền từng dòng ngay khi dữ liệu tới, dù chỉ bao phủ `stdout`.

## Xử lý kết quả {#result-handling}

### Đối tượng kết quả {#result-object}

```typescript
// Result structure
interface ExecutionResult {
  stdout: string;
  stderr: string;
  stdall: string;       // stdout and stderr merged in arrival order
  exitCode: number;
  signal?: string;
  ok: boolean;          // exitCode === 0 && !signal
  cause?: string;        // set when !ok: 'signal: SIGTERM' or 'exitCode: 1'
  command: string;
  duration: number;
  startedAt: Date;
  finishedAt: Date;
  adapter: string;
  host?: string;         // set for SSH
  container?: string;    // set for Docker/Kubernetes
  text(): string;
  json<T = any>(): T;
  lines(): string[];
  buffer(): Buffer;      // exact bytes, binary-safe
  toMetadata(): object;
  throwIfFailed(): void;
}

const result = await $`echo "test"`;
console.log({
  output: result.stdout,
  errors: result.stderr,
  success: result.ok,
  time: result.duration
});
```

Không có trường `killed` — một tiến trình bị kết thúc bằng tín hiệu có thể phân biệt qua `signal` và `ok` (`ok` luôn là `false` mỗi khi có tín hiệu kích hoạt, ngay cả khi `exitCode` có giá trị `0`).

### Xử lý lỗi {#error-handling}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error('Command failed:', error.exitCode);
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.error('Configuration file is unavailable');

const checked = await $`test -s config.json`.nothrow();
switch (checked.exitCode) {
  case 0: console.log('Configuration contains data'); break;
  case 1: console.log('Configuration is missing or empty'); break;
  default: throw new Error(`Unexpected check status ${checked.exitCode}`);
}
```

## Hệ thống sự kiện {#event-system}

### Sự kiện lệnh {#command-events}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

// Listen for execution events
$.on('command:start', ({ command, adapter }) => {
  console.log(`Starting: ${command} (${adapter})`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed in ${duration}ms with code ${exitCode}`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

Không có sự kiện `command:output`, và `command:start` không mang `id` — chỉ có `command`, `args`, `cwd`, `shell`, `envKeys` (chỉ chứa *tên* biến môi trường, không bao giờ chứa giá trị) cùng với `timestamp`/`adapter` mà mọi sự kiện đều mang theo.

### Sự kiện tùy chỉnh {#custom-events}

```typescript
import { EventEmitter } from 'node:events';
import { $ } from '@xec-sh/core';

const workflow = new EventEmitter<{ progress: [event: { phase: string }] }>();
const report = (event: { phase: string }) => console.log(event.phase);
workflow.on('progress', report);
try {
  workflow.emit('progress', { phase: 'build' });
  await $`pnpm build`;
  workflow.emit('progress', { phase: 'complete' });
} finally {
  workflow.off('progress', report);
}
```

## Phương thức tiện ích {#utility-methods}

### Xử lý văn bản {#text-processing}

```typescript
// Get output as text (trimmed)
const text = await $`echo "  text  "`.text();
console.log(text);  // "text" (no whitespace)

// Get output lines
const lines = await $`ls -1`.lines();
lines.forEach(line => console.log(`File: ${line}`));

// Get as JSON
const json = await $`echo '{"key": "value"}'`.json();
console.log(json.key);  // "value"
```

### Kiểm tra boolean {#boolean-checks}

Không có `.succeeds()`/`.fails()` — hãy dùng `.nothrow()` và kiểm tra `.ok`:

```typescript
// Check if command succeeds
if ((await $`test -f file.txt`.nothrow()).ok) {
  console.log('File exists');
}

// Check if command fails
if (!(await $`test -f missing.txt`.nothrow()).ok) {
  console.log('File does not exist');
}

// Silent check (no output)
const exists = (await $`which node`.quiet().nothrow()).ok;
```

## Tùy chọn hiệu năng {#performance-options}

### Quản lý thời gian chờ {#timeout-management}

```typescript
// Simple timeout
await $`slow-command`.timeout(5000);  // 5 seconds

// Duration strings work too
await $`slow-command`.timeout('5s');

// Timeout with custom signal
await $`server`.timeout(10000, 'SIGTERM');
```

`.timeout()` nhận một khoảng thời gian (số mili-giây hoặc chuỗi như `'30s'`) và một signal tùy chọn — không có dạng đối tượng. Các chuỗi thời lượng tương tự cũng hoạt động như một tùy chọn `timeout` thông thường ở bất cứ nơi nào chấp nhận cấu hình `Command`, không chỉ qua `.timeout()`: `` $.with({ timeout: '30s' })`server` ``.

### Giới hạn bộ đệm {#buffer-limits}

`maxBuffer` là một trường cấu hình `Command`, không phải phương thức của `ProcessPromise` — hãy thiết lập nó qua `.with()` trước khi template tag chạy. Vượt quá giới hạn này sẽ ném ra `MaxBufferExceededError` thay vì âm thầm cắt bớt đầu ra.

```typescript
// Set max buffer size
await $.with({ maxBuffer: 100 * 1024 * 1024 })`generate-output`;  // 100MB

// Streaming avoids buffering altogether
await $`infinite-output`.stdout(process.stdout);
```

### Thực thi song song {#parallel-execution}

```typescript
// Execute commands in parallel
const results = await Promise.all([
  $`command1`,
  $`command2`,
  $`command3`
]);

// With a concurrency limit — parallel() is exported by @xec-sh/core, no
// extra dependency needed
import { parallel } from '@xec-sh/core';

const commands = ['cmd1', 'cmd2', 'cmd3', 'cmd4'];
const { succeeded, failed } = await parallel(commands, { maxConcurrent: 2 });
```

## Thực hành tốt nhất {#best-practices}

### Nên làm ✅ {#dos-}

```typescript
// ✅ Use template literals for safety
const userInput = "dangerous';rm -rf /";
await $`echo ${userInput}`;  // Safe

// ✅ Handle errors appropriately
const result = await $`risky-command`.nothrow();
if (!result.ok) {
  // Handle failure
}

// ✅ Set timeouts for network operations
await $`curl https://api.example.com`.timeout(10000);

// ✅ Use events for monitoring
$.on('command:error', (e) => console.error(e));
```

### Không nên làm ❌ {#donts-}

Hãy nội suy giá trị thông qua template tag, giữ tham chiếu đến các promise lệnh cho đến khi hoàn tất và giới hạn đầu ra được đệm bằng `maxBuffer`. Đóng các tài nguyên trong khối `finally` và giữ nguyên `cause` khi báo cáo thao tác thất bại.

## Chi tiết triển khai {#implementation-details}

API Thực thi được triển khai trong:
- `packages/core/src/core/execution-engine.ts` - Engine chính, chọn adapter, các phương thức xâu chuỗi
- `packages/core/src/core/process-context.ts` - Khởi tạo `ProcessPromise` và các phương thức xâu chuỗi của nó
- `packages/core/src/core/result.ts` - `ExecutionResult`
- `packages/core/src/utils/shell-escape.ts` - Nội suy template literal và escape ký tự

## Xem thêm {#see-also}

- [Template Literals](/vi/docs/core/execution-engine/template-literals)
- [Xâu chuỗi (Chaining)](/vi/docs/core/execution-engine/api/chaining)
- [Kết hợp (Composition)](/vi/docs/core/execution-engine/api/composition)
- [Xử lý lỗi](/vi/docs/core/execution-engine/features/error-handling)
