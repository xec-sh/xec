---
title: "API ProcessPromise"
description: "Giao diện promise hỗ trợ nối chuỗi để thực thi lệnh"
slug: "/vi/docs/api/process-promise"
locale: "vi"
canonicalId: "api/process-promise"
canonicalSha256: "01d047582c9d279c"
source_files:
  - packages/core/src/core/process-context.ts
  - packages/core/src/core/result.ts
  - packages/core/src/types/process.ts
---

# API ProcessPromise {#processpromise-api}

## Tham chiếu triển khai {#implementation-reference}

**Tệp mã nguồn:**
- `packages/core/src/core/process-context.ts` - Khởi tạo và gắn toàn bộ các phương thức của ProcessPromise
- `packages/core/src/core/result.ts` - Đối tượng `ExecutionResult` mà ProcessPromise trả về khi hoàn tất
- `packages/core/src/types/process.ts` - Các kiểu `ProcessPromise` và `ProcessHandle`

## Lớp: ProcessPromise {#class-processpromise}

Một promise có thể nối chuỗi (chainable) và thực thi lười (lazy), đại diện cho một lệnh. Lệnh sẽ không chạy cho đến khi được `await`, lặp bằng `for await`, hoặc truy cập vào một trong các thuộc tính/phương thức `.start()` / `.spawned` / `.child` / `.pid`. Lớp này triển khai giao diện `Promise<ExecutionResult>`. Tạo lệnh bằng `` $`cmd` `` hoặc `$.exec()` rồi `await` để lấy kết quả.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

const command: ProcessPromise = $`node --version`;
const result = await command;
console.log(result.text());
```

### Thuộc tính {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
```

`stdout` và `stderr` **không** phải là các thuộc tính stream trên `ProcessPromise` — những tên đó được dùng cho các phương thức cấu hình bên dưới. Để đọc đầu ra ngay khi dữ liệu tới, hãy dùng `.child.stdout` / `.child.stderr` (có sẵn sau khi `.spawned` hoàn tất), hoặc lặp trực tiếp trên chính promise bằng `for await`.

## Phương thức nối chuỗi {#chaining-methods}

### pipe() {#pipe}

Chuyển hướng đầu ra (pipe) của lệnh sang một đích khác.

`pipe(target: PipeTarget, ...values: unknown[]): ProcessPromise`

**Tham số:**
- `target` - Một chuỗi lệnh, một `ProcessPromise` khác, một đối tượng `Command`, một `Transform`/`Writable` stream, một hàm xử lý từng dòng `(line: string) => void`, một hàm điều kiện `(result: ExecutionResult) => Command | string | null`, hoặc một template literal (gọi chính `.pipe` dưới dạng tag)

**Giá trị trả về:** `ProcessPromise` mới cho lệnh được pipe tới

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

// Simple pipe
await $`cat file.txt`.pipe('grep pattern');

// Multiple pipes
await $`printf 'b\na\nb\n'`
  .pipe('sort')
  .pipe('uniq');

// With template literals — .pipe itself is a tag
const pattern = 'error';
await $`journalctl -u app`.pipe`grep ${pattern}`;
```

Các giá trị nội suy được escape cho shell đích, giống hệt như trong tag chính: biến `pattern` ở trên được truyền tới `grep` như một đối số duy nhất bất kể nó chứa ký tự gì. Hãy dùng chuỗi thuần khi bạn muốn đưa cho shell cú pháp để shell tự thông dịch.

:::caution Thay đổi từ phiên bản 0.11.0
Trước phiên bản 0.11.0, dạng tagged template **không** escape các giá trị nội suy — nó nối chuỗi trực tiếp — nên một giá trị chứa `;` hoặc `|` được hiểu là cú pháp shell. Nếu bạn từng dựa vào hành vi đó để dựng pipeline, hãy truyền lệnh dưới dạng chuỗi thuần thay thế.
:::

### nothrow() {#nothrow}

Ngăn không ném ngoại lệ khi mã thoát khác 0.

`nothrow(): ProcessPromise`

**Giá trị trả về:** ProcessPromise không ném lỗi khi lệnh thất bại

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

// Check if file exists without throwing
const result = await $`test -f file.txt`.nothrow();
if (result.ok) {
  console.log('File exists');
} else {
  console.log('File does not exist');
}
```

### quiet() {#quiet}

Ẩn đầu ra stdout/stderr ra terminal (đầu ra vẫn được ghi lại trên đối tượng kết quả).

`quiet(): ProcessPromise`

**Giá trị trả về:** ProcessPromise đã tắt xuất ra terminal

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

Không có phương thức nối chuỗi `.verbose()`. Cách tương đương là `$.verbose = true` — một setter trên `$` cấp cao nhất (in từng lệnh, đã che mật khẩu/bí mật, ra stderr trước khi chạy) — hoặc `.config.set({ verbose: true })` trên bất kỳ thực thể engine nào.

### timeout() {#timeout}

Làm lệnh thất bại sau một khoảng thời gian nhất định.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Tham số:**
- `duration` - Số mili-giây, hoặc chuỗi thời lượng như `'30s'`, `'5m'`
- `timeoutSignal` - Tín hiệu gửi khi hết thời gian chờ (mặc định: `'SIGTERM'`)

**Giá trị trả về:** ProcessPromise có giới hạn thời gian chờ

Quá thời gian chờ sẽ reject lệnh. Hãy rẽ nhánh theo `ExecutionError.kind` để xử lý nguyên nhân đã phân loại trên các adapter. Adapter cục bộ trên Node giữ nguyên `TimeoutError`. Trường hợp không thể xác nhận tiến trình đã kết thúc có lớp lỗi riêng.


```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`slow-command`.timeout('5s');
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out');
  }
}
```

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

// Timeout after 5 seconds
await $`slow-command`.timeout('5s');

// Custom signal on timeout
await $`server`.timeout('10s', 'SIGKILL');
```

## Phương thức môi trường {#environment-methods}

### cwd() {#cwd}

Thiết lập thư mục làm việc.

`cwd(path: string): ProcessPromise`

**Tham số:**
- `path` - Đường dẫn thư mục làm việc

**Giá trị trả về:** ProcessPromise đã thiết lập thư mục làm việc

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

// Run in specific directory
await $`npm run build`.cwd('/project');

// Chain with other methods
await $`git pull`
  .cwd('/repo')
  .quiet()
  .timeout('30s');
```

### env() {#env}

Thiết lập các biến môi trường.

`env(variables: Record<string, string>): ProcessPromise`

**Tham số:**
- `variables` - Đối tượng chứa các biến môi trường

**Giá trị trả về:** ProcessPromise đã thiết lập biến môi trường

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

// Set environment variables
await $`npm start`.env({
  NODE_ENV: 'production',
  PORT: '3000'
});

// Add a required value to the inherited process environment
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
await $`deploy`.env({ API_KEY: apiKey });
```

### shell() {#shell}

Thiết lập shell dùng để thực thi.

`shell(shell: string | boolean): ProcessPromise`

**Tham số:**
- `shell` - Đường dẫn shell, hoặc `false` để thực thi không qua shell

**Giá trị trả về:** ProcessPromise với cấu hình shell tương ứng

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

// Use specific shell
await $`echo $SHELL`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`node script.js`.shell(false);
```

## Phương thức nhập/xuất {#inputoutput-methods}

### stdin {#stdin}

Không phải là một phương thức — đây là thuộc tính writable stream, khả dụng ngay lập tức. Dữ liệu ghi vào sẽ được đệm lại và chuyển tiếp ngay khi tiến trình thực sự được spawn, nên bạn không cần gọi `.start()` trước.

`readonly stdin: NodeJS.WritableStream`

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// String input
const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
await p;

// Stream input
const sorted = $`sort`;
fs.createReadStream('input.txt').pipe(sorted.stdin);
console.log((await sorted).stdout);
```

Thay vào đó, để cung cấp toàn bộ dữ liệu đầu vào ngay từ đầu, hãy truyền nó như một phần của `Command` qua `.exec()` / `execute()`, hoặc ghi rồi đóng stream như trên; không có phương thức nối chuỗi `.stdin(input)` nhận trực tiếp giá trị làm đối số.

### kill() {#kill}

Kết thúc tiến trình — cùng toàn bộ các tiến trình mà nó đã tạo ra. Với môi trường cục bộ, Docker và Kubernetes, phương thức này gửi tín hiệu tới cả cây tiến trình chứ không chỉ tiến trình con trực tiếp, nhờ vậy `sh -c 'node server.js'` không để lại `server` mồ côi.

`kill(signal?: NodeJS.Signals): void`

**Tham số:**
- `signal` - Tín hiệu cần gửi (mặc định: `'SIGTERM'`)

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

const proc = $`node -e 'setInterval(() => {}, 1000)'`.nothrow().start();
await proc.spawned;
proc.kill('SIGTERM');
const result = await proc;
console.log(result.signal, result.exitCode);
```

### start() / spawned / child / pid {#start--spawned--child--pid}

Các lệnh được thực thi lười — không có gì chạy cho đến khi promise được `await`, lặp qua, hoặc một trong các thành phần này được chạm tới.

`start(): ProcessPromise`

`readonly spawned: Promise<ProcessHandle>`

`readonly child?: ProcessHandle`

`readonly pid?: number`

`start()` bắt đầu thực thi mà không cần chờ kết quả. `.spawned` hoàn tất ngay khi lệnh thực sự bắt đầu chạy (việc spawn mang tính bất đồng bộ — một "tiến trình" SSH cần thiết lập kết nối trước). `.child` và `.pid` là các thao tác đọc đồng bộ nhưng ngầm gọi `.start()` — do đó việc truy cập một trong hai thuộc tính này sẽ kích hoạt quá trình thực thi như một tác dụng phụ.

`ProcessHandle` (kiểu của `.child` và giá trị mà `.spawned` trả về) đồng nhất trên mọi môi trường:

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessHandle = Awaited<ProcessPromise['spawned']>;

function reportHandle(handle: ProcessHandle) {
  console.log(handle.pid);
  handle.stdout?.on('data', chunk => console.log(chunk.toString()));
}
```

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
handle.stdout?.on('data', chunk => console.log(chunk.toString()));
```

## Phương thức đầu ra {#output-methods}

### lines() {#lines}

Lấy đầu ra dưới dạng mảng các dòng sau khi lệnh kết thúc. Đây là một promise thông thường, không phải async iterable — `for await` không hoạt động trực tiếp trên giá trị trả về của nó.

`lines(): Promise<string[]>`

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

Mỗi dòng kết thúc bằng `\n` hoặc `\r\n`, và ký tự kết thúc dòng không bao giờ nằm trong nội dung dòng: một lệnh chạy trên Windows, hoặc một công cụ Windows được gọi từ bất kỳ đâu, đều trả về cùng một mảng như bản tương đương trên POSIX. Một ký tự `\r` đơn lẻ được giữ nguyên — đó là thứ mà thanh tiến trình ghi ra để quay lại đầu dòng, không phải dấu ngắt dòng.

Để xử lý từng dòng ngay khi dữ liệu tới thay vì đợi lệnh kết thúc, hãy lặp trực tiếp trên chính `ProcessPromise` — xem [Lặp bất đồng bộ](#async-iteration) bên dưới.

### json() {#json}

Phân tích đầu ra (đã cắt khoảng trắng đầu cuối) dưới dạng JSON.

`json<T = any>(): Promise<T>`

**Tham số kiểu:**
- `T` - Kiểu JSON kỳ vọng

**Giá trị trả về:** Promise trả về dữ liệu JSON đã phân tích

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

// Parse JSON output
const data = await $`cat package.json`.json();
console.log(data.name, data.version);

// With type
interface Config {
  host: string;
  port: number;
}
const config = await $`cat config.json`.json<Config>();
```

### text() {#text}

Lấy đầu ra dạng chuỗi đã được cắt khoảng trắng đầu cuối.

`text(): Promise<string>`

**Giá trị trả về:** Promise trả về văn bản đầu ra

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
console.log(content);
```

### buffer() {#buffer}

Lấy đầu ra dưới dạng `Buffer`. Khi gọi theo cách này — trực tiếp trên `ProcessPromise`, trước khi `await` — nó mã hóa lại chuỗi `stdout` đã được giải mã trước đó, vì vậy **không** an toàn cho dữ liệu nhị phân.

`buffer(): Promise<Buffer>`

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

const lossy = await $`cat image.png`.buffer();          // corrupts binary output
const exact = (await $`cat image.png`).buffer();        // the awaited result's buffer() — binary-safe
fs.writeFileSync('copy.png', exact);
```

### cache() {#cache}

Lưu vào bộ nhớ đệm kết quả của riêng lệnh này. Khóa đệm được tạo từ lệnh + thư mục làm việc + môi trường + đích thực thi (host/container/pod), nên các lệnh giống nhau chạy trên các máy khác nhau không bao giờ xung đột.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Tham số:**
- `options.key` - Ghi đè khóa cache được tính tự động
- `options.ttl` - Thời gian sống tính bằng mili-giây (mặc định: 60000)
- `options.invalidateOn` - Các mẫu dạng glob khớp với những khóa cache khác, sẽ bị xóa khỏi cache khi lệnh chạy thành công

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

## Phương thức nâng cao {#advanced-methods}

### retry {#retry}

Không có phương thức `.retry()` trên `ProcessPromise`. Thay vào đó, có hai lựa chọn thực tế cùng nhận một kiểu `RetryOptions`:

```typescript
import type { RetryOptions } from '@xec-sh/core';

const options = {
  maxRetries: 3,
  initialDelay: 100,
  maxDelay: 30_000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => result.exitCode === 75,
  onRetry: (attempt, result, nextDelay) => console.log(attempt, result.exitCode, nextDelay),
} satisfies RetryOptions;
```

Hàm `retry()` được export độc lập sẽ bao bọc một lần gọi đơn lẻ và thử lại khi hàm đó ném `CommandError` (lỗi không phải `CommandError` được xem là lỗi lập trình và lan truyền ngay lập tức). Khi hết số lần thử lại, hàm ném `RetryError`, mang theo kết quả của mọi lần thử:

```typescript
import { $ } from '@xec-sh/core';

import { retry } from '@xec-sh/core';

const result = await retry(() => $`flaky-command`, { maxRetries: 5, initialDelay: 1000 });
```

`$.retry(options)` là một phương thức nối chuỗi ở cấp **engine** — nó trả về một engine mới áp dụng cơ chế thử lại cho mọi lệnh chạy qua nó, chứ không phải phương thức của `ProcessPromise`:

```typescript
import { $ } from '@xec-sh/core';

await $.retry({ maxRetries: 5 })`network-request`;
```

### signal() {#signal}

Cung cấp một tín hiệu hủy (abort signal).

`signal(signal: AbortSignal): ProcessPromise`

**Tham số:**
- `signal` - `AbortSignal` dùng để hủy thực thi

**Ví dụ:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after timeout
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  // Aborting kills the process, so this is a CommandError carrying the
  // signal it died from — not a generic AbortError.
  if (error instanceof CommandError && error.signal) {
    console.log('Cancelled:', error.signal);
  }
}
```

## Lặp bất đồng bộ {#async-iteration}

Chính `ProcessPromise` là một async-iterable, phát từng dòng ngay khi dữ liệu tới thay vì chờ lệnh kết thúc — đây là cơ chế giúp nó hoạt động mượt mà với các lệnh dạng theo dõi liên tục (`follow`):

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f log.txt`) {
  console.log('Log:', line);
}
```

`.stdout(customWritable)` điều hướng đầu ra tới writable stream đó. Hãy dùng callback khi cần tiêu thụ từng đoạn văn bản, hoặc `.pipe(writable)` khi kết nối tiến trình tới một đích ghi dữ liệu. Thiết lập hành vi stream trước khi khởi chạy lệnh. Kết quả lệnh sẽ phản ánh chính sách thu thập đầu ra của đích đó.

## Thuộc tính kết quả {#result-properties}

### ExecutionResult {#executionresult}

Đối tượng mà một `ProcessPromise` khi được `await` trả về:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const result: ExecutionResult = await $`node --version`;
console.log(result.text(), result.duration, result.startedAt, result.finishedAt);
const bytes: Buffer = result.buffer();
```

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`echo hello`.nothrow();

console.log(result.stdout);    // "hello\n"
console.log(result.stderr);    // ""
console.log(result.exitCode);  // 0
console.log(result.ok);        // true
console.log(result.duration);  // e.g. 15
```

`ExecutionResult` là giao ước công khai cho đầu ra đã hoàn tất. Phương thức `.buffer()` của nó cung cấp các byte gốc đã ghi nhận, trong khi `.text()`, `.json()` và `.lines()` cung cấp các góc nhìn đã giải mã.

## Xử lý lỗi {#error-handling}

### CommandError {#commanderror}

Được ném ra khi lệnh thoát với mã khác 0 (trừ khi sử dụng `nothrow()`). Không có lớp `ProcessError` — tên thực tế là `CommandError`, và nó kế thừa từ lớp cơ sở `ExecutionError`:

```typescript
import type { CommandError } from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
```

**Ví dụ:**
```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Error output:', error.stderr);
    console.log('Duration:', error.duration, 'ms');
  }
}
```

## Đặc tính hiệu năng {#performance-characteristics}

Cơ chế khởi tạo lười cho phép cấu hình đầy đủ lệnh trước khi thực thi. Hãy đo lường thông lượng và mức dùng bộ nhớ với đúng các adapter và chính sách thu thập đầu ra của khối lượng công việc thực tế. Giới hạn `maxBuffer` mặc định không được đặt ở cấp `Command` (không cắt bớt đầu ra) trừ khi được cấu hình; khi có cấu hình, việc vượt quá giới hạn sẽ ném `MaxBufferExceededError` thay vì âm thầm cắt cụt dữ liệu.

## Các mẫu sử dụng {#usage-patterns}

### Thực thi tuần tự {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

// Chain commands sequentially
await $`npm install`;
await $`npm test`;
await $`npm run build`;
```

### Thực thi song song {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

// Install before starting independent checks
await $`npm install`.quiet();
const [build, lint, test] = await Promise.all([
  $`npm run build`.quiet(),
  $`npm run lint`.nothrow(),
  $`npm test`.timeout('60s')
]);
```

### Phục hồi sau lỗi {#error-recovery}

```typescript
import { $ } from '@xec-sh/core';

// Try primary, fallback to secondary
const result = await $`primary-command`.nothrow();
if (!result.ok) {
  await $`fallback-command`;
}
```

### Xử lý stream {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// Process a live stream of filenames as they're found
for await (const file of $`find . -name "*.log"`) {
  const { size } = await fs.promises.stat(file);
  console.log(`${file}: ${size} bytes`);
}
```

## Tài liệu liên quan {#related-documentation}

- [Execution Engine](./execution-engine.md) - Engine tạo ra ProcessPromise
- [Kiểu dữ liệu](./types.md) - Các định nghĩa kiểu TypeScript
- [Xử lý lỗi](../guides/advanced/error-handling.md) - Các mẫu xử lý lỗi
- [Xử lý stream](../scripting/patterns/streaming.md) - Các mẫu làm việc với stream
