---
title: "Execution Engine API"
description: "核心执行引擎 API 参考"
slug: "/zh/docs/api/execution-engine"
locale: "zh"
canonicalId: "api/execution-engine"
canonicalSha256: "582ba6f24a78bca2"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/core/process-context.ts
  - packages/core/src/adapters/base-adapter.ts
---

# Execution Engine API {#execution-engine-api}

## 实现参考 {#implementation-reference}

**源文件：**
- `packages/core/src/core/execution-engine.ts` - 主引擎实现
- `packages/core/src/core/process-context.ts` - ProcessPromise 构建与状态
- `packages/core/src/adapters/base-adapter.ts` - 基础适配器接口（内部使用 — 未导出）

## 类：ExecutionEngine {#class-executionengine}

执行引擎通过本地、SSH、Docker 和 Kubernetes 适配器运行命令。`$` 是一个可调用引擎。`new ExecutionEngine(config)` 提供 `.run` 作为模板标签，并提供 `.execute()` 用于执行命令对象。`createCallableEngine()` 将同一个实例暴露为可调用标签。

### 构造函数 {#constructor}

```typescript
import { createCallableEngine, ExecutionEngine, type ExecutionEngineConfig } from '@xec-sh/core';

const config = {
  defaultCwd: process.cwd(),
  defaultTimeout: '30s',
  defaultEnv: { NODE_ENV: 'development' },
  captureCallSite: true,
  maxBuffer: 4 * 1024 * 1024,
} satisfies ExecutionEngineConfig;

const engine = createCallableEngine(new ExecutionEngine(config));
try {
  console.log(await engine`node --version`.text());
} finally {
  await engine.dispose();
}
```

第二个构造函数参数允许派生引擎复用现有的适配器映射（及其活动连接池），而不是创建新的适配器——这正是 `.with()`、`.cd()`、`.env()` 等方法能够保持低开销并在链式调用中保持 SSH 连接存活的原因。

### 配置更新 {#configuration-updates}

构造函数与 `engine.config.set()` 接受相同的别名：`env` / `defaultEnv`、`cwd` / `defaultCwd`、`shell` / `defaultShell` 和 `timeout` / `defaultTimeout`。时长会被规范化为毫秒。当同时提供两种拼写时，`default*` 值优先；环境变量映射会合并，且重复键以 `defaultEnv` 为准。

`config.set()` 在修改状态之前会验证整个更新、合并环境变量键，并保持调用方传入的对象不变。`config.get()` 返回纯配置数据的快照。后续命令会收到各自解析后的默认值，包括 `encoding`、`maxBuffer` 和非零退出策略。正在运行的命令保留其原始快照，而派生引擎在共享连接的同时保留各自独立的默认值。

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ timeout: '30s', env: { APP_ENV: 'development' } });
try {
  engine.config.set({ timeout: '10s', encoding: 'utf8', maxBuffer: 1024 * 1024 });
  const result = await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

适配器配置在构造引擎时即固定。`config.set({ adapters: ... })` 会在应用任何部分更新之前直接拒绝。如需更改连接池、集群标识或传输策略，请使用所需的适配器设置创建一个新引擎；`config.set()` 不会静默重新配置共享连接。单条命令的设置仍可通过 `.with()` 和 `execute()` 进行配置。

### 精确 API 载荷 {#exact-api-payloads}

捕获的输出默认会进行脱敏处理。对于结构化 API 数据，请使用每条命令的 `redactOutput: false` 快照。这会保留精确的 `stdout`、`stderr`、`stdall` 和解码后的 JSON。错误对象、诊断事件和进度消息仍保留凭据掩码。父引擎保留其现有的默认值。原生进程流和调用方提供的可写目标流携带其原始字节。

```typescript
import { $ } from '@xec-sh/core';

const response = await $.with({ redactOutput: false })`docker inspect my-app`;
const containers = response.json<unknown[]>();
console.log(containers.length);
```

脱敏是一种诊断转换，而不是模式验证器。例如，名为 `token` 的 JSON 字段可能是凭据，也可能是应用数据；Xec 无法推断其含义。在需要用于机器决策时使用精确载荷模式，在 API 边界验证解码后的值，并仅记录诊断所需的字段。不要打印完整且未脱敏的 Docker 检查结果：其中可能包含环境凭据。

### 方法 {#methods}

#### execute() {#execute}

直接运行完整指定的 `Command` 对象——这是最底层的入口点，其他所有执行方法最终都会调用它。

`execute(command: Command): Promise<ExecutionResult>`

**参数：**
- `command` - 一个 `Command` 对象（参见[类型](./types.md)）。至少需要包含 `command: string`。

**返回值：** `Promise<ExecutionResult>` — 一个普通的 Promise，而不是 `ProcessPromise`。这里没有 `.nothrow()`/`.pipe()`/`.timeout()` 链式调用；这些方法属于下面的标签模板和 `.exec()` 形式。

**示例：**
```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
const result = await engine.execute({ command: 'ls -la' });
console.log(result.stdout);
```

直接传入裸字符串而不是 `Command` 对象是行不通的——适配器会读取 `command.command`，对于字符串来说该属性为 `undefined`，从而导致调用失败。如果你已经有字符串形式的命令，请改用 `$.exec(command, options)`，它会返回一个完整的 `ProcessPromise`：

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec('ls -la').nothrow();
```

#### ssh() {#ssh}

指定 SSH 主机作为目标。返回的是 `SSHExecutionContext`，而不是普通的 `ExecutionEngine`——除了下面列出的完整引擎接口外，它还携带 SSH 专属成员（`.tunnel()`、`.reverseTunnel()`、`.uploadFile()`、`.downloadFile()`、`.uploadDirectory()`）。

`ssh(target: string | Omit<SSHAdapterOptions, 'type'>): SSHExecutionContext`

**参数：**
- `target` - `[user@]host[:port]` 简写形式，或一个选项对象（注意字段名是 `username`，而不是 `user`）

**返回值：** `SSHExecutionContext`

**示例：**
```typescript
import { $ as engine } from '@xec-sh/core';

const sshEngine = engine.ssh('deploy@server.example.com');
await sshEngine`uptime`;

// With detailed target
const sshEngine2 = engine.ssh({
  host: 'server.example.com',
  username: 'deploy',
  port: 2222,
  privateKey: '/path/to/key'
});
```

#### docker() {#docker}

指定 Docker 容器作为目标，或使用流式 API 构建容器。

`docker(container: string): ExecutionEngine;`

`docker(options: Omit<DockerAdapterOptions, 'type'>): ExecutionEngine;`

`docker(): DockerFluentAPI;`

**参数：**
- `container` - 容器名称或 ID，或选项对象。完全省略参数则进入流式 API（`.compose()`、`.network()`、`.volume()`、`.swarm()`、`.pull()`、`.ps()` 等）。

**返回值：** 指定容器时返回 `ExecutionEngine`；无参数调用时返回 `DockerFluentAPI`。

**示例：**
```typescript
import { $ as engine } from '@xec-sh/core';

const dockerEngine = engine.docker('my-app');
await dockerEngine`npm test`;

// With detailed target (field is `workdir`, not `workingDir`)
const dockerEngine2 = engine.docker({
  container: 'my-app',
  user: 'node',
  workdir: '/app'
});
```

#### k8s() {#k8s}

指定 Kubernetes Pod 作为目标，或使用 `.pod(name)` 构建目标。没有 `kubernetes()` 别名——`k8s()` 是唯一拼写。

`k8s(target?: string | Omit<KubernetesAdapterOptions, 'type'>): K8sExecutionContext`

**参数：**
- `target` - `[namespace/]pod[:container]` 简写形式、选项对象，或省略以便通过 `.pod(name)` 流式构建目标

**返回值：** `K8sExecutionContext`

**示例：**
```typescript
import { $ as engine } from '@xec-sh/core';

const k8sEngine = engine.k8s('app-pod');
await k8sEngine`ls /app`;

// With detailed target
const k8sEngine2 = engine.k8s({
  pod: 'app-pod',
  container: 'main',
  namespace: 'production',
  context: 'prod-cluster'
});

// Or reach a pod's extras (portForward, logs, copyTo/copyFrom) explicitly:
const pod = engine.k8s({ pod: 'app-pod', namespace: 'production', context: 'prod-cluster' }).pod('app-pod');
```

#### local() {#local}

创建本地执行上下文。

`local(): ExecutionEngine`

**返回值：** `ExecutionEngine` - 具有本地上下文的新引擎

**示例：**
```typescript
import { $ as engine } from '@xec-sh/core';

const localEngine = engine.local();
await localEngine`npm install`;
```

#### cd() {#cd}

派生一个具有新工作目录的引擎。相对于当前目录解析 `~` 和相对路径；不会修改原 `engine`。

`cd(path: string): ExecutionEngine`

**参数：**
- `path` - 目录路径，可以是绝对路径、相对路径或以 `~` 开头的路径

**返回值：** `ExecutionEngine` - 具有解析后工作目录的新引擎

**示例：**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine.cd('/project')`npm run build`;
```

#### env() {#env}

设置环境变量。

`env(variables: Record<string, string>): ExecutionEngine`

**参数：**
- `variables` - 环境变量对象

**返回值：** `ExecutionEngine` - 带有环境变量的引擎

**示例：**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .env({ NODE_ENV: 'production' })`npm start`;
```

#### timeout() {#timeout}

设置执行超时时间。

`timeout(duration: number | string): ExecutionEngine`

**参数：**
- `duration` - 毫秒数，或时长字符串，例如 `'30s'`、`'5m'`

**返回值：** `ExecutionEngine` - 带有超时设置的引擎

**示例：**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .timeout('60s')`long-running-task`;
```

#### parallel {#parallel}

以并发上限运行多个命令。这是一个**属性**，而不是可调用方法——调用 `engine.parallel(...)` 会抛出异常；请改用其上的方法。

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
type ParallelOptions = Parameters<typeof engine.parallel.settled>[1];
const options = { maxConcurrent: 2 } satisfies ParallelOptions;
const results = await engine.parallel.settled(['npm test', 'npm run lint'], options);
console.log(results.succeeded.length, results.failed.length);
```

| 方法 | 结果 |
| --- | --- |
| `all(commands, options?)` | 成功的结果；若有命令失败则拒绝 |
| `settled(commands, options?)` | 按 `succeeded` 和 `failed` 分组的结果 |
| `race(commands)` | 第一个完成（settled）的命令 |
| `map(items, fn, options?)` | 映射命令后的分组结果 |
| `filter(items, fn, options?)` | 其命令执行成功的条目 |
| `some(commands, options?)` | 是否至少有一个命令成功 |
| `every(commands, options?)` | 是否所有命令都成功 |

`ParallelOptions.maxConcurrent` 限制同时运行的命令数量（未设置表示不限制）。`ParallelResult` 按退出码将命令分入 `succeeded` 和 `failed`——使用 `.nothrow()` 且以非零状态码退出的命令会落入 `failed` 中并持有 `ExecutionResult`，而不会被抛出。

**示例：**
```typescript
import { $ as engine } from '@xec-sh/core';

const { succeeded, failed } = await engine.parallel.settled(
  ['npm test', 'npm run lint', 'npm run type-check'],
  { maxConcurrent: 2 }
);
```

对于针对默认 `$` 引擎运行批量命令的常见情况，独立导出的 `parallel()` 更简短：

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel(['npm test', 'npm run lint'], { maxConcurrent: 2 });
```

### 可执行文件查找 {#executable-lookup}

`await $.which(name)` 返回所选目标上第一个可执行文件的路径，当查找确认不存在时返回 `null`。`await $.isCommandAvailable(name)` 使用相同的检测方式并返回布尔值。两者都会传播取消、超时、身份验证失败和传输不可用错误；不可用的目标不能证明命令缺失。本地 Windows 使用 `where.exe`；POSIX 目标通过其 shell 确认 `which` 的结果。在这两种情况下，名称都作为字面量参数传递；失败的远程传输不会变成“可执行文件不存在”。

## ProcessPromise API {#processpromise-api}

由 `` $`cmd` `` 和 `.exec()` 返回的可链式调用、延迟执行的 Promise。在对其 `await`、迭代，或读取 `.start()`/`.spawned`/`.child`/`.pid` 之一之前，不会实际运行任何内容。

### 属性 {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
type ProcessHandle = Awaited<ProcessPromise['spawned']>;
```

`stdout`/`stderr` 在这里**不是**属性——它们是配置器方法（`.stdout(stream)`，见下文），用于设置输出去向。要读取正在运行命令的实时流，请使用 `.child.stdout` / `.child.stderr`，或先 await `.spawned`。

### 精确 API 载荷 {#exact-api-payloads-1}

在 await `ProcessPromise` 时适用相同的[单条命令载荷策略](#exact-api-payloads)。其解析后的结果持有捕获的字节；延迟 Promise 负责配置执行方式与流目标。

### 方法 {#methods-1}

#### pipe() {#pipe}

将命令的输出通过管道传递给另一个目标——另一条命令、流或函数。

`pipe(target: PipeTarget, ...args: unknown[]): ProcessPromise`

`PipeTarget` 接受模板字面量、命令字符串、`Command` 对象、另一个 `ProcessPromise`、`Transform` 或 `Writable` 流、逐行处理函数 `(line: string) => void`，或条件函数 `(result: ExecutionResult) => Command | string | null`。

**示例：**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

await $`cat file.txt`.pipe($`grep pattern`);
await $`cat file.txt`.pipe(fs.createWriteStream('out.txt'));
```

#### nothrow() {#nothrow}

在退出码非零时不抛出错误。

`nothrow(): ProcessPromise`

**示例：**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.log('File does not exist');
}
```

#### quiet() {#quiet}

静默输出。

`quiet(): ProcessPromise`

**示例：**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

#### timeout() {#timeout-1}

在指定时长后使命令失败。

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**示例：**
```typescript
import { $ } from '@xec-sh/core';

await $`slow-command`.timeout('5s');
```

#### signal() {#signal}

附加一个 `AbortSignal`。中止会终止进程；awaited 调用会以 `CommandError`（信号退出）拒绝，而不是通用的 `AbortError`。

`signal(signal: AbortSignal): ProcessPromise`

**示例：**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

#### cwd() {#cwd}

为本次执行设置工作目录。

`cwd(path: string): ProcessPromise`

**示例：**
```typescript
import { $ } from '@xec-sh/core';

await $`npm build`.cwd('/project');
```

#### env() {#env-1}

为本次执行设置环境变量。

`env(variables: Record<string, string>): ProcessPromise`

**示例：**
```typescript
import { $ } from '@xec-sh/core';

await $`npm start`.env({ PORT: '3000' });
```

#### start() {#start}

不等待结果直接开始执行。当你需要在命令结束前获取 `.child`/`.spawned`/`.pid` 时非常有用。

`start(): ProcessPromise`

**示例：**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
```

#### cache() {#cache}

缓存这条单独命令的结果。以命令 + cwd + env + 目标作为键，因此针对不同主机或容器的相同命令绝不会冲突。

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**示例：**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

#### kill() {#kill}

终止进程及其派生的所有进程（整个进程树，而不仅仅是直接子进程）。

`kill(signal?: NodeJS.Signals): void`

#### stdin {#stdin}

不是方法——而是一个可写流属性。写入内容会被缓冲并在进程启动后转发，因此无需先调用 `.start()`。

`readonly stdin: NodeJS.WritableStream`

**示例：**
```typescript
import { $ } from '@xec-sh/core';

const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
const result = await p;
```

#### lines() {#lines}

将输出作为字符串行数组获取。

`lines(): Promise<string[]>`

**示例：**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

#### json() {#json}

将去除首尾空白后的输出解析为 JSON。

`json<T = any>(): Promise<T>`

**示例：**
```typescript
import { $ } from '@xec-sh/core';

const data = await $`cat package.json`.json();
console.log(data.name, data.version);
```

#### text() {#text}

将去除首尾空白后的输出作为字符串获取。

`text(): Promise<string>`

**示例：**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
```

#### buffer() {#buffer}

将输出作为 `Buffer` 获取。以这种方式——直接在未 await 的 `ProcessPromise` 上——调用时，它会重新编码已解码的 `stdout` 字符串，因此对于二进制输出**并不**安全。要获取命令写入的精确字节，请改在 awaited 后的 `ExecutionResult` 上调用 `.buffer()`：

`buffer(): Promise<Buffer>`

**示例：**
```typescript
import { $ } from '@xec-sh/core';

const lossyBuffer = await $`cat image.png`.buffer();       // not binary-safe
const exactBuffer = (await $`cat image.png`).buffer();     // binary-safe
```

### 异步迭代 {#async-iteration}

迭代会在消费方处理某一行时施加背压。捕获的命令输出仍受 `maxBuffer` 限制。除非请求了 `.nothrow()`，否则在所有输出行都传递完毕后会报告正常的非零退出。中断循环会停止该命令并等待其完成；若未能确认清理完成，仍会拒绝 Promise 而不是报告成功停止。在确认进程退出和输出清理完成之后，本地取消会在结果和 `CommandError` 上记录为 `aborted: true`。这与 Windows 上的普通失败仍有区别，在 Windows 上停止进程树可能会产生退出码 1 而没有 POSIX 信号。原生退出码和信号保持不变；对于已中止的命令，`ok` 为 false，即使其关闭处理器以零状态码退出也是如此。

`ProcessPromise` 是可异步迭代的，它会在行到达时流式传输，而不是等待命令结束——非常适合用于 follow 风格的命令：

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Line:', line);
}
```

## 执行结果 {#execution-result}

awaited 后的 `ProcessPromise`（或 `execute()`）所解析返回的结果对象。

```typescript
import type { ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return {
    succeeded: result.ok,
    exitCode: result.exitCode,
    signal: result.signal,
    output: result.stdall,
    durationMs: result.duration,
    metadata: result.toMetadata(),
  };
}
```

## 错误处理 {#error-handling}

### ExecutionError 和 CommandError {#executionerror-and-commanderror}

`ExecutionError` 是执行与适配器错误的基类。它带有稳定的 `kind: FailureKind` 以及 `recoverable` getter，用于根据失败的*原因*（而不是消息文本）进行分支处理。

```typescript
import type { ExecutionError } from '@xec-sh/core';

type FailureDetails = Pick<ExecutionError, 'kind' | 'code' | 'details' | 'recoverable'>;
```

`CommandError` 是命令以非零状态码退出时实际抛出的错误——它继承自 `ExecutionError` 并添加了大多数调用方最常访问的字段：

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
    console.log('Stderr:', error.stderr);
  }
}
```

完整的 `FailureKind` 列表及其他错误类（`TimeoutError`、`MaxBufferExceededError`、`RetryError`、`AdapterError`、`ConnectionError`、`DockerError`、`KubernetesError`）请参见[类型](./types.md)。

## 高级特性 {#advanced-features}

### 连接池 {#connection-pooling}

SSH 连接按适配器进行池化并自动复用。如需调优连接池，请直接配置 SSH 适配器：

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300000,     // 5 minutes
        keepAlive: true,
        autoReconnect: true
      }
    }
  }
});

// Connections are reused automatically
for (let i = 0; i < 100; i++) {
  await engine.ssh('server')`echo test`;
}
```

### 流处理 {#stream-processing}

通过异步迭代器在输出到达时进行处理——而不是使用 `.lines()`，后者会等待命令完成后才返回数组：

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

如需对实时流进行更底层的访问，请在命令启动后使用 `.child`：

```typescript
import { $ } from '@xec-sh/core';

const p = $`tail -f /var/log/app.log`.start();
const handle = await p.spawned;
handle.stdout?.on('data', chunk => console.log('Log:', chunk.toString()));
```

### 中止信号 {#abort-signal}

取消长时间运行的操作。命令会因产生的信号而终止，因此拒绝的错误是 `CommandError`，而不是普通的 `AbortError`：

```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after 5 seconds
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

## 性能特征 {#performance-characteristics}

命令构建是延迟进行的。派生引擎共享适配器实例与 SSH 连接池。`maxBuffer` 限制捕获的输出，而 `parallel` 提供并发度上限。请使用你应用实际运行的已构建包、目标 shell 和传输方式来测量执行开销。连接延迟和子进程内存取决于该运行环境。

## 相关文档 {#related-documentation}

- [Process Promise](./process-promise.md) - 详细的 ProcessPromise API
- [类型](./types.md) - TypeScript 类型定义
- [配置](../configuration/overview.md) - 配置系统
- [命令](../commands/overview.md) - 命令参考
- [示例](../scripting/basics/command-execution.md) - 使用示例
