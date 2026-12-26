---
title: "Execution API"
description: "用于执行命令的核心接口"
slug: "/zh/docs/core/execution-engine/api/execution-api"
locale: "zh"
canonicalId: "core/execution-engine/api/execution-api"
canonicalSha256: "b173ab6b3b32d512"
---

# Execution API {#execution-api}

核心 Execution API 提供了基础接口，让你可以使用一致且强大的语法在各种环境中执行命令。

## 概述 {#overview}

Execution API（`packages/core/src/core/execution-engine.ts`）提供：

- **模板字面量语法**，实现自然的命令执行
- **方法链式调用**，支持可组合的操作
- **环境切换**，在不同适配器间无缝切换
- **配置合并**，支持与默认配置合并
- **事件发射**，用于运行状态监控
- **结果处理**，提供完整的类型安全

## 核心 API {#core-api}

### 模板字面量执行 {#template-literal-execution}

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

### ExecutionEngine 类 {#executionengine-class}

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

这里的 `shell` 同时决定了两件事：运行命令所用的 Shell，以及对插值进行转义时所遵循的语法方言。在 Linux 上指定 `cmd.exe`，或在 Windows 上指定 `bash`，都会采用与目标解析 Shell 相匹配的转义规则——两者绝不会产生不一致。

:::caution 0.11.0 中的变更
此前传入构造函数的 `shell` 不会产生任何配置效果：只有 `$.defaults({ shell })` 和单条命令的 `.shell(...)` 会生效。如果你曾在构造时传入 `shell` 并在别处做了绕行处理，请移除该临时方案。
:::

### 适配器选择 {#adapter-selection}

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

## 命令构建 {#command-building}

### 字符串插值 {#string-interpolation}

```typescript
// Safe interpolation
const userInput = "'; rm -rf /";
await $`echo ${userInput}`;  // Automatically escaped

// Array expansion
const files = ['file1.txt', 'file2.txt', 'file3.txt'];
await $`cat ${files}`;  // Expands to: cat file1.txt file2.txt file3.txt
```

系统不提供对象到命令行参数的自动转换——直接插值对象会将其序列化为 JSON，这通常并非你想要的结果。请自行构建参数列表：

```typescript
const options = { verbose: true, recursive: true };
const flags = [
  options.verbose && '--verbose',
  options.recursive && '--recursive',
].filter(Boolean);
await $`rsync ${flags} source/ dest/`;
```

### 命令选项 {#command-options}

系统没有统一的 `.options()` 调用——每个选项都是 `ProcessPromise` 上各自独立的可链式调用方法；对于未暴露为独立方法的选项（如 `maxBuffer`），可在执行模板标签前通过引擎上的 `.with()` 传入对应字段：

```typescript
// Chainable per-command options
const result = await $`command`
  .timeout(5000)
  .shell('/bin/bash')
  .env({ CUSTOM_VAR: 'value' });

// maxBuffer is set on the engine, not on the ProcessPromise
const result2 = await $.with({ maxBuffer: 10 * 1024 * 1024 })`command`;  // 10MB
```

## 环境配置 {#environment-configuration}

### 工作目录 {#working-directory}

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

`within` 是一个独立函数，而不是引擎方法——不存在 `$.within`。它还接受完整的配置对象而非单纯的 `cwd` 字符串（`within({ cwd: '/tmp', defaultEnv: {...} }, fn)`），并提供同步版本 `withinSync` 用于非异步回调。

### 环境变量 {#environment-variables}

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

`.env()` 只会将变量合并到继承的环境中——它只接受单个 `Record<string, string>` 参数，没有第二个选项参数，也无法完全替换或清空现有环境。

### Shell 配置 {#shell-configuration}

```typescript
// Use specific shell
await $`echo $0`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`ls`.shell(false);
```

`.shell()` 仅接受字符串（Shell 路径或名称）或布尔值——不提供用于传递额外 Shell 标志的对象形式。请直接将它们写在命令本身中：`` await $`set -eo pipefail; complex-script` ``。

## 进程控制 {#process-control}

### 信号与终止 {#signals-and-termination}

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

### AbortController 中止控制 {#abort-controller}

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

## 输入/输出控制 {#inputoutput-control}

### 标准输入 {#standard-input}

`stdin` 是一个属性——一个实时的可写流——而非方法。向命令提供输入有两种方式，取决于你是否已经准备好数据还是希望以流式方式写入。

当你已经准备好数据时，在模板标签运行前将其作为命令配置的一部分传入：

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

或者直接写入 `.stdin`——写入内容会被缓冲并在命令启动后立即转发，因此无需额外的启动步骤：

```typescript
const proc = $`cat`;
proc.stdin.write('Hello, ');
proc.stdin.write('World!');
proc.stdin.end();
await proc;

// Pipe from another command
await $`generate-data`.pipe($`process-data`);
```

### 标准输出 {#standard-output}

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

### 标准错误 {#standard-error}

```typescript
// Capture stderr
const result = await $`command 2>&1`;
console.log('Errors:', result.stderr);

// Redirect stderr to stdout
await $`command 2>&1`.stdout(process.stdout);
```

`.stdout()`/`.stderr()` 接受 `'pipe' | 'ignore' | 'inherit'` 或一个 `Writable`——不接受按行触发的回调函数。要在 stdout 和 stderr 的数据行到达时分别处理，请直接从运行中的进程句柄读取实时流：

```typescript
const proc = $`test-command`;
const handle = await proc.spawned;
handle.stdout?.on('data', (chunk) => console.log('OUT:', chunk.toString()));
handle.stderr?.on('data', (chunk) => console.error('ERR:', chunk.toString()));
await proc;
```

如果只需要处理 stdout，更简单的选择是使用异步迭代器：`for await (const line of $\`test-command\`)`——它会在数据行到达时流式输出，但仅涵盖 stdout。

## 结果处理 {#result-handling}

### 结果对象 {#result-object}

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

结果对象中没有 `killed` 字段——因信号终止的进程可通过 `signal` 和 `ok` 来区分（只要触发了信号，`ok` 就始终为 `false`，即使 `exitCode` 碰巧为 `0`）。

### 错误处理 {#error-handling}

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

## 事件系统 {#event-system}

### 命令事件 {#command-events}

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

系统没有 `command:output` 事件，且 `command:start` 不包含 `id`——除每个事件都会携带的 `timestamp`/`adapter` 外，它仅包含 `command`、`args`、`cwd`、`shell` 和 `envKeys`（仅环境变量*名称*，绝不包含值）。

### 自定义事件 {#custom-events}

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

## 工具方法 {#utility-methods}

### 文本处理 {#text-processing}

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

### 布尔状态检查 {#boolean-checks}

系统没有 `.succeeds()`/`.fails()` 方法——请使用 `.nothrow()` 并检查 `.ok`：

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

## 性能选项 {#performance-options}

### 超时管理 {#timeout-management}

```typescript
// Simple timeout
await $`slow-command`.timeout(5000);  // 5 seconds

// Duration strings work too
await $`slow-command`.timeout('5s');

// Timeout with custom signal
await $`server`.timeout(10000, 'SIGTERM');
```

`.timeout()` 接受一个时长（毫秒数或类似 `'30s'` 的字符串）以及一个可选的信号参数——没有对象形式。只要是接受 `Command` 配置的地方，同样支持以纯 `timeout` 选项的形式传入这类时长字符串，而不仅限于 `.timeout()`：`` $.with({ timeout: '30s' })`server` ``。

### 缓冲区限制 {#buffer-limits}

`maxBuffer` 是 `Command` 的配置字段，而非 `ProcessPromise` 的方法——请在使用模板标签前通过 `.with()` 进行设置。超出限制时，系统会抛出 `MaxBufferExceededError`，而不是静默截断输出。

```typescript
// Set max buffer size
await $.with({ maxBuffer: 100 * 1024 * 1024 })`generate-output`;  // 100MB

// Streaming avoids buffering altogether
await $`infinite-output`.stdout(process.stdout);
```

### 并行执行 {#parallel-execution}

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

## 最佳实践 {#best-practices}

### 推荐做法 ✅ {#dos-}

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

### 避免做法 ❌ {#donts-}

请始终通过模板标签对值进行插值，保留命令 Promise 直至其执行完成，并使用 `maxBuffer` 限制缓冲输出大小。在 `finally` 中关闭资源，并在报告失败操作时保留原始 `cause`。

## 实现细节 {#implementation-details}

Execution API 的实现分布于以下文件：
- `packages/core/src/core/execution-engine.ts` - 主引擎、适配器选择、链式方法
- `packages/core/src/core/process-context.ts` - `ProcessPromise` 构建及其可链式调用的方法
- `packages/core/src/core/result.ts` - `ExecutionResult`
- `packages/core/src/utils/shell-escape.ts` - 模板字面量插值与转义

## 另请参阅 {#see-also}

- [模板字面量](/zh/docs/core/execution-engine/template-literals)
- [链式调用](/zh/docs/core/execution-engine/api/chaining)
- [命令组合](/zh/docs/core/execution-engine/api/composition)
- [错误处理](/zh/docs/core/execution-engine/features/error-handling)
