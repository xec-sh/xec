---
title: "ProcessPromise API"
description: "用于命令执行的可链式调用 Promise 接口"
slug: "/zh/docs/api/process-promise"
locale: "zh"
canonicalId: "api/process-promise"
canonicalSha256: "01d047582c9d279c"
source_files:
  - packages/core/src/core/process-context.ts
  - packages/core/src/core/result.ts
  - packages/core/src/types/process.ts
---

# ProcessPromise API {#processpromise-api}

## 实现参考 {#implementation-reference}

**源文件：**
- `packages/core/src/core/process-context.ts` —— 构建并挂载每个 ProcessPromise 方法
- `packages/core/src/core/result.ts` —— ProcessPromise 解析得到的 `ExecutionResult`
- `packages/core/src/types/process.ts` —— `ProcessPromise` 与 `ProcessHandle` 类型定义

## 类：ProcessPromise {#class-processpromise}

表示一条命令的可链式调用的惰性 Promise。在被 await、通过 `for await` 迭代，或读取 `.start()` / `.spawned` / `.child` / `.pid` 之前，命令不会真正执行。它实现了 `Promise<ExecutionResult>` 接口。可通过 `` $`cmd` `` 或 `$.exec()` 创建命令并 await 其结果。

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

const command: ProcessPromise = $`node --version`;
const result = await command;
console.log(result.text());
```

### 属性 {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
```

`stdout` 和 `stderr` **不是** `ProcessPromise` 上的流属性——这两个名称已用于下方的配置方法。如需在输出到达时实时读取，请使用 `.child.stdout` / `.child.stderr`（在 `.spawned` 解析后可用），或直接通过 `for await` 迭代该 Promise 本身。

## 链式调用方法 {#chaining-methods}

### pipe() {#pipe}

将命令的输出通过管道传递给其他目标。

`pipe(target: PipeTarget, ...values: unknown[]): ProcessPromise`

**参数：**
- `target` —— 命令字符串、另一个 `ProcessPromise`、`Command` 对象、`Transform`/`Writable` 流、行处理函数 `(line: string) => void`、条件函数 `(result: ExecutionResult) => Command | string | null`，或模板字面量（将 `.pipe` 本身作为标签函数调用）

**返回值：** 表示管道命令的新 `ProcessPromise`

**示例：**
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

插值会针对目标 shell 进行转义，与主标签完全一致：无论 `pattern` 包含什么内容，它都会作为单个参数传给 `grep`。如果希望传给 shell 一段由其自行解释的语法，请使用普通字符串。

:::caution 0.11.0 中的变更
在 0.11.0 之前，标签形式**不会**对其插值进行转义，而是直接拼接——因此包含 `;` 或 `|` 的值会被当作 shell 语法解析。如果您此前依赖该行为来构建管道，请改用字符串形式传入命令。
:::

### nothrow() {#nothrow}

禁止在退出码非零时抛出异常。

`nothrow(): ProcessPromise`

**返回值：** 出错时不会抛出异常的 ProcessPromise

**示例：**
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

禁止将 stdout/stderr 输出打印到终端（输出仍会被捕获到结果对象中）。

`quiet(): ProcessPromise`

**返回值：** 静默输出的 ProcessPromise

**示例：**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

没有 `.verbose()` 链式方法。等效方式是设置 `$.verbose = true` —— 它是顶层 `$` 上的 setter（会在每条命令运行前将其回显到 stderr，并对密钥进行脱敏处理）—— 或者在任意引擎实例上调用 `.config.set({ verbose: true })`。

### timeout() {#timeout}

在指定时长后使命令失败。

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**参数：**
- `duration` —— 毫秒数，或时长字符串，例如 `'30s'`、`'5m'`
- `timeoutSignal` —— 超时时发送的信号（默认：`'SIGTERM'`）

**返回值：** 带有超时设置的 ProcessPromise

超时会 reject 该命令。可通过 `ExecutionError.kind` 分支处理不同适配器下已分类的原因。Node 本地适配器会保留 `TimeoutError`。未能确认进程终止则对应其专属错误。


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

**示例：**
```typescript
import { $ } from '@xec-sh/core';

// Timeout after 5 seconds
await $`slow-command`.timeout('5s');

// Custom signal on timeout
await $`server`.timeout('10s', 'SIGKILL');
```

## 环境配置方法 {#environment-methods}

### cwd() {#cwd}

设置工作目录。

`cwd(path: string): ProcessPromise`

**参数：**
- `path` —— 工作目录路径

**返回值：** 带有工作目录配置的 ProcessPromise

**示例：**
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

设置环境变量。

`env(variables: Record<string, string>): ProcessPromise`

**参数：**
- `variables` —— 环境变量对象

**返回值：** 带有环境变量配置的 ProcessPromise

**示例：**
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

设置执行使用的 shell。

`shell(shell: string | boolean): ProcessPromise`

**参数：**
- `shell` —— shell 路径，或 `false` 表示不使用 shell 直接执行

**返回值：** 带有 shell 配置的 ProcessPromise

**示例：**
```typescript
import { $ } from '@xec-sh/core';

// Use specific shell
await $`echo $SHELL`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`node script.js`.shell(false);
```

## 输入/输出方法 {#inputoutput-methods}

### stdin {#stdin}

它不是一个方法，而是一个立即可用的可写流属性。写入操作会先被缓冲，待进程实际生成（spawn）后再转发过去，因此无需事先调用 `.start()`。

`readonly stdin: NodeJS.WritableStream`

**示例：**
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

如果希望改为一次性提前提供完整输入，可通过 `.exec()` / `execute()` 将其作为 `Command` 的一部分传入，或如上所示写入后结束流；不存在接收值作为参数的 `.stdin(input)` 链式方法。

### kill() {#kill}

终止进程——以及由它派生的所有子进程。对于本地、Docker 和 Kubernetes 目标，这会向整个进程树发送信号，而不仅仅是直接子进程，因此 `sh -c 'node server.js'` 不会留下孤立的 `server` 进程。

`kill(signal?: NodeJS.Signals): void`

**参数：**
- `signal` —— 要发送的信号（默认：`'SIGTERM'`）

**示例：**
```typescript
import { $ } from '@xec-sh/core';

const proc = $`node -e 'setInterval(() => {}, 1000)'`.nothrow().start();
await proc.spawned;
proc.kill('SIGTERM');
const result = await proc;
console.log(result.signal, result.exitCode);
```

### start() / spawned / child / pid {#start--spawned--child--pid}

命令是惰性执行的——在 Promise 被 await、迭代或访问以下任意成员之前，不会启动执行。

`start(): ProcessPromise`

`readonly spawned: Promise<ProcessHandle>`

`readonly child?: ProcessHandle`

`readonly pid?: number`

`start()` 会启动执行而不等待结果。`.spawned` 会在命令真正开始运行时解析（生成进程是异步的——例如 SSH “进程” 需要先建立连接）。`.child` 和 `.pid` 属于同步读取属性，会隐式调用 `.start()` —— 因此访问其中任何一个都会产生启动执行的副作用。

`ProcessHandle`（即 `.child` 的类型以及 `.spawned` 解析后的值）在各环境中保持一致：

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessHandle = Awaited<ProcessPromise['spawned']>;

function reportHandle(handle: ProcessHandle) {
  console.log(handle.pid);
  handle.stdout?.on('data', chunk => console.log(chunk.toString()));
}
```

**示例：**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
handle.stdout?.on('data', chunk => console.log(chunk.toString()));
```

## 输出方法 {#output-methods}

### lines() {#lines}

在命令完成后以行数组形式获取输出。这是一个普通的 Promise，而非异步可迭代对象——不能直接对其返回值使用 `for await`。

`lines(): Promise<string[]>`

**示例：**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

每行以 `\n` 或 `\r\n` 结尾，且行尾符绝不会包含在返回的行内容中：在 Windows 上运行的命令，或从任何位置调用的 Windows 工具，都会返回与 POSIX 等效的数组。单独的 `\r` 会被保留——这是进度条用来回到行首的字符，而不是换行符。

如需在输出到达时逐行处理而非等待命令结束，请直接迭代 `ProcessPromise` 本身——参见下方的[异步迭代](#async-iteration)。

### json() {#json}

将去除首尾空白后的输出解析为 JSON。

`json<T = any>(): Promise<T>`

**类型参数：**
- `T` —— 预期的 JSON 类型

**返回值：** 解析为已解析 JSON 对象的 Promise

**示例：**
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

以字符串形式获取去除首尾空白后的输出。

`text(): Promise<string>`

**返回值：** 解析为输出文本的 Promise

**示例：**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
console.log(content);
```

### buffer() {#buffer}

以 `Buffer` 形式获取输出。若按这种方式调用——即在 await 之前直接对 `ProcessPromise` 调用——它会重新编码已解码的 `stdout` 字符串，因此**不适合**处理二进制数据。

`buffer(): Promise<Buffer>`

**示例：**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

const lossy = await $`cat image.png`.buffer();          // corrupts binary output
const exact = (await $`cat image.png`).buffer();        // the awaited result's buffer() — binary-safe
fs.writeFileSync('copy.png', exact);
```

### cache() {#cache}

缓存这一条命令的结果。缓存键由命令 + 工作目录 + 环境变量 + 目标（主机/容器/Pod）共同决定，因此在不同机器上执行的相同命令绝不会发生冲突。

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**参数：**
- `options.key` —— 覆盖自动计算的缓存键
- `options.ttl` —— 存活时间（毫秒，默认：60000）
- `options.invalidateOn` —— 与其他缓存键匹配的 glob 风格模式，在命令成功运行时予以失效清除

**示例：**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

## 高级方法 {#advanced-methods}

### retry {#retry}

`ProcessPromise` 上没有 `.retry()` 方法。取而代之的是以下两种实际可用的方式，它们都接收相同的 `RetryOptions`：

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

独立导出的 `retry()` 会包装单次调用，并在其抛出 `CommandError` 时进行重试（若抛出非 `CommandError` 的异常，则视为代码缺陷并立即向上传播）。重试次数耗尽后会抛出 `RetryError`，其中包含每次尝试的结果：

```typescript
import { $ } from '@xec-sh/core';

import { retry } from '@xec-sh/core';

const result = await retry(() => $`flaky-command`, { maxRetries: 5, initialDelay: 1000 });
```

`$.retry(options)` 是一个**引擎**链式方法——它会返回一个新的引擎实例，将该重试策略应用于通过它运行的每条命令，而不是 `ProcessPromise` 的方法：

```typescript
import { $ } from '@xec-sh/core';

await $.retry({ maxRetries: 5 })`network-request`;
```

### signal() {#signal}

提供用于中止执行的 signal。

`signal(signal: AbortSignal): ProcessPromise`

**参数：**
- `signal` —— 用于取消操作的 AbortSignal

**示例：**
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

## 异步迭代 {#async-iteration}

`ProcessPromise` 本身就是异步可迭代对象，能够在输出行到达时立即流式产出，而无需等待命令结束——这正是它能够支持类似 `tail -f` 持续跟踪命令的原因：

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f log.txt`) {
  console.log('Log:', line);
}
```

`.stdout(customWritable)` 会将输出定向到该可写流。消费文本块时请使用回调函数，需要将进程连接到可写目标时请使用 `.pipe(writable)`。务必在启动命令之前设置好流行为。命令结果会反映该目标的捕获策略。

## 结果属性 {#result-properties}

### ExecutionResult {#executionresult}

await `ProcessPromise` 后解析得到的对象：

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const result: ExecutionResult = await $`node --version`;
console.log(result.text(), result.duration, result.startedAt, result.finishedAt);
const bytes: Buffer = result.buffer();
```

**示例：**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`echo hello`.nothrow();

console.log(result.stdout);    // "hello\n"
console.log(result.stderr);    // ""
console.log(result.exitCode);  // 0
console.log(result.ok);        // true
console.log(result.duration);  // e.g. 15
```

`ExecutionResult` 是公开的已完成输出契约。其 `.buffer()` 方法暴露原始捕获的字节，而 `.text()`、`.json()` 和 `.lines()` 则提供解码后的视图。

## 错误处理 {#error-handling}

### CommandError {#commanderror}

当命令以非零状态码退出时抛出（除非使用了 `nothrow()`）。不存在 `ProcessError` 类——真正的类名是 `CommandError`，它继承自基类 `ExecutionError`：

```typescript
import type { CommandError } from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
```

**示例：**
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

## 性能特性 {#performance-characteristics}

惰性构建允许在命令真正执行前对其进行链式配置。请结合您的工作负载所使用的适配器与捕获策略，实测吞吐量与内存占用。默认情况下，`Command` 级别未设置 `maxBuffer` 上限（即不截断）；若进行了配置，超出限制时会抛出 `MaxBufferExceededError`，而不会静默截断。

## 使用模式 {#usage-patterns}

### 顺序执行 {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

// Chain commands sequentially
await $`npm install`;
await $`npm test`;
await $`npm run build`;
```

### 并行执行 {#parallel-execution}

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

### 错误恢复 {#error-recovery}

```typescript
import { $ } from '@xec-sh/core';

// Try primary, fallback to secondary
const result = await $`primary-command`.nothrow();
if (!result.ok) {
  await $`fallback-command`;
}
```

### 流式处理 {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// Process a live stream of filenames as they're found
for await (const file of $`find . -name "*.log"`) {
  const { size } = await fs.promises.stat(file);
  console.log(`${file}: ${size} bytes`);
}
```

## 相关文档 {#related-documentation}

- [执行引擎](./execution-engine.md) —— 创建 ProcessPromise 的引擎
- [类型定义](./types.md) —— TypeScript 类型定义
- [错误处理](../guides/advanced/error-handling.md) —— 错误处理模式
- [流式处理](../scripting/patterns/streaming.md) —— 流式处理模式
