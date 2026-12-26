---
sidebar_label: "概述"
title: "通用执行引擎"
description: "Xec 通用命令执行引擎的架构与原理"
slug: "/zh/docs/core/execution-engine/overview"
locale: "zh"
canonicalId: "core/execution-engine/overview"
canonicalSha256: "838ffb2270b8891d"
---

# 通用执行引擎 {#universal-execution-engine}

执行引擎（`ExecutionEngine`）是 Xec 系统的核心，提供跨多种环境的统一命令执行能力。它为操作本地进程、SSH 连接、Docker 容器以及 Kubernetes Pod 提供了一套通用 API。

## 核心概念 {#core-concepts}

### 通用执行 {#universal-execution}

引擎抽象了特定于环境的细节，使同一套代码能够在不同的目标系统上运行：

```typescript
import { $ } from '@xec-sh/core';

// Local execution
await $`ls -la`;

// SSH execution — string shorthand or options object
const remote = $.ssh('user@server.com');           // [user@]host[:port]
// const remote = $.ssh({ host: 'server.com', username: 'user' });
await remote`ls -la`;

// Docker execution
const container = $.docker({ container: 'my-app' });
await container`ls -la`;

// Kubernetes execution — string shorthand or options object
const pod = $.k8s('my-pod');                       // [namespace/]pod[:container]
// const pod = $.k8s({ pod: 'my-pod', namespace: 'default' });
await pod`ls -la`;

// The pod object API: $.k8s().pod(name) returns a K8sPod whose
// commands run via .exec (the pod object itself is not callable)
await $.k8s().pod('my-pod').exec`ls -la`;
```

### 引擎架构 {#engine-architecture}

引擎会解析模板字面量，构建并转义命令，然后将其路由到目标环境对应的适配器：

```mermaid
flowchart TD
    Engine["ExecutionEngine<br/>template literal API · escaping ·<br/>configuration · events"]

    subgraph Adapters["Adapters"]
        Local["Local"]
        SSH["SSH"]
        Docker["Docker"]
        K8s["Kubernetes"]
    end

    Engine --> Local
    Engine --> SSH
    Engine --> Docker
    Engine --> K8s
```

## 命令生命周期 {#command-lifecycle}

### 1. 命令构建 {#1-command-building}

通过带自动转义的模板字面量构建命令：

```typescript
const file = "file with spaces.txt";
const dangerous = "'; rm -rf /";

// Safe escaping — each value becomes one POSIX-quoted argument
await $`cat ${file}`;        // cat 'file with spaces.txt'
await $`echo ${dangerous}`;  // echo ''\''; rm -rf /'
```

### 2. 上下文配置 {#2-context-configuration}

为命令注入执行上下文：

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  defaultTimeout: 30_000,
  defaultCwd: '/app',
  defaultEnv: { NODE_ENV: 'production' },
}));
await run`pnpm build`.cwd('/projects/app').env({ DEBUG: 'true' }).timeout(60_000);
```

### 3. 适配器选择 {#3-adapter-selection}

引擎会自动选择合适的适配器：

```typescript
// Explicit selection via method
const ssh = $.ssh({ host: 'server', username: 'deploy' });

// Automatic selection via options — adapterOptions.type must match adapter
await $.execute({
  command: 'ls',
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' }
});
```

### 4. 执行与结果处理 {#4-execution-and-result-processing}

```typescript
const result = await $`ls -la`;

// Result contains:
result.stdout;      // Standard output
result.stderr;      // Error output
result.exitCode;    // Exit code
result.ok;          // true when exitCode === 0
result.duration;    // Execution time (ms)
result.startedAt;   // Start time
result.finishedAt;  // Finish time
```

## ProcessPromise API {#processpromise-api}

`ProcessPromise` 是一个扩展的 Promise，附带了用于控制执行的额外方法：

### 流管理 {#stream-management}

```typescript
// Output redirection
await $`ls -la`
  .stdout(process.stdout)
  .stderr(process.stderr);

// Interactive mode
await $`npm init`.interactive();

// Quiet mode (no output)
await $`npm install`.quiet();
```

### 错误处理 {#error-handling}

```typescript
// Don't throw on error
const result = await $`may-fail`.nothrow();
if (result.exitCode !== 0) {
  console.log('Command failed:', result.stderr);
}

// Retry on failure (engine-level: $.retry() returns a derived engine)
await $.retry({
  maxRetries: 3,
  initialDelay: 1000
})`flaky-command`;
```

### 执行控制 {#execution-control}

```typescript
// Timeout
await $`long-running`.timeout(5000);

// Cancellation via AbortSignal
const controller = new AbortController();
const promise = $`sleep 100`.signal(controller.signal);
setTimeout(() => controller.abort(), 1000);

// Force termination
const proc = $`server`;
setTimeout(() => proc.kill(), 5000);
```

### 结果转换 {#result-transformation}

```typescript
// Get trimmed text
const text = await $`cat file.txt`.text();

// Parse JSON
const data = await $`cat config.json`.json();

// Array of lines
const lines = await $`ls`.lines();

// Buffer
const buffer = await $`cat binary.dat`.buffer();
```

## 管道 {#piping}

引擎支持类 Unix 管道：

```typescript
import { $ } from '@xec-sh/core';

await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`ls -la`.pipe((line: string) => {
  if (line.includes('.txt')) console.log(line);
});
```

## 并行执行 {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const commands = ['pnpm test:unit', 'pnpm test:integration', 'pnpm test:e2e'];
const outcomes = await $.batch(commands, {
  concurrency: 2,
  onProgress: (completed, total) => console.log(`${completed}/${total}`),
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test batch failed');
```

## 事件与监控 {#events-and-monitoring}

引擎提供了用于监控的事件系统：

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

$.on('command:start', ({ command, cwd }) => {
  console.log(`Starting: ${command} in ${cwd}`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed: ${command} (${exitCode}) in ${duration}ms`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

## 结果缓存 {#result-caching}

```typescript
// Cache command results
const data = await $`expensive-operation`.cache({
  ttl: 60000,  // 1 minute
  key: 'operation-result'
});

// Subsequent calls return cached result
const cached = await $`expensive-operation`.cache({
  key: 'operation-result'
});
```

## 上下文执行 {#contextual-execution}

```typescript
// Create context with settings
const context = $.with({
  cwd: '/app',
  env: { NODE_ENV: 'production' },
  timeout: 30000
});

// All commands in context inherit settings
await context`npm install`;
await context`npm build`;
await context`npm test`;

// Nested contexts — within() is a standalone import, not a $ method
import { within } from '@xec-sh/core';

await within(async () => {
  // $.defaults() inside a within() scope writes to the scope instead of
  // the process-wide engine, so this cwd change doesn't leak outside the
  // callback. $.cd('/project') would not do this — it returns a new
  // engine rather than mutating $, so a bare $.cd(...) statement with a
  // discarded return value has no effect.
  $.defaults({ cwd: '/project' });
  await $`npm install`;
  await $`npm test`;
});
```

## 命令模板 {#command-templates}

```typescript
// Create a template
const gitClone = $.template('git clone {{repo}} {{dir}}', {
  defaults: { dir: '.' },
  validate: (params) => {
    if (!params.repo?.startsWith('http')) {
      throw new Error('Invalid repo URL');
    }
  }
});

// Use the template
await gitClone.execute($, {
  repo: 'https://github.com/user/repo.git',
  dir: '/projects/repo'
});
```

## 工具与辅助函数 {#utilities-and-helpers}

### 临时文件 {#temporary-files}

`$.withTempDir` 会创建一个新的私有目录（在 POSIX 上权限模式为 `0700`），并在回调结束时（包括抛出异常时）将其清理。使用 `dir` 选项指定父目录，使用 `prefix` 指定目录名前缀。

```typescript
import { $ } from '@xec-sh/core';

await $.withTempFile(async path => {
  await $.writeFile(path, 'temporary data');
  console.log(await $`wc -c ${path}`.text());
});

const repository = 'https://github.com/xec-sh/xec.git';
await $.withTempDir(async directory => {
  await $`git clone --depth 1 ${repository} ${directory}`;
});
```

### 辅助函数 {#helper-functions}

从包中导出的独立辅助函数：

```typescript
import { echo, glob, sleep, parseDuration } from '@xec-sh/core';

const files = await glob('src/**/*.ts');
echo`Found ${files.length} TypeScript sources`;
await sleep('100ms');
console.log(parseDuration('30s'));
```

### 文件传输 {#file-transfer}

```typescript
// Between environments: ssh://user@host/path, docker://container:/path
await $.transfer.copy(
  '/local/file.txt',
  'ssh://deploy@server/app/file.txt'
);

// With progress
await $.transfer.sync('/source', 'docker://app:/dest', {
  onProgress: (progress) => {
    console.log(`${progress.transferredBytes}/${progress.totalBytes} bytes`);
  }
});
```

### 交互式提示 {#interactive-prompts}

交互式提示不属于 `@xec-sh/core`——它们位于独立的 TUI/CLI 组件包 `@xec-sh/kit` 中：

```typescript
import { text, confirm, select, password } from '@xec-sh/kit';

const name = await text({ message: 'Enter name:' });
const proceed = await confirm({ message: 'Continue?' });
const option = await select({
  message: 'Choose:',
  options: [{ value: 'dev' }, { value: 'staging' }, { value: 'prod' }],
});
const secret = await password({ message: 'Password:' });
```

## 错误处理 {#error-handling-1}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error({ exitCode: error.exitCode, stderr: error.stderr });
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.log('Configuration check failed', result.exitCode);
```

## 运行时支持 {#runtime-support}

`@xec-sh/core` 可在 Node.js 20+、Bun 和 Deno 上以相同的 API 运行。本地适配器使用各运行时共享的 `node:child_process` API，并采用同一套取消、流式传输和清理实现。导入该包时仅加载 Node 内置模块——SSH、Docker 和 Kubernetes 适配器会在首次使用时按需惰性加载。

```typescript
import { RuntimeDetector } from '@xec-sh/core';

RuntimeDetector.detect(); // 'node' | 'bun' | 'deno'
```

## 性能与优化 {#performance-and-optimizations}

### 连接池 {#connection-pooling}

SSH 及其他适配器会自动管理连接池：

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'server.example.com', username: 'deploy' });
for (const file of ['/srv/app/config.json', '/srv/app/package.json']) {
  await remote`test -r ${file}`;
}
```

### 惰性初始化 {#lazy-initialization}

适配器仅在首次使用时创建：

```typescript
// Docker adapter created only here
await $.docker({ container: 'app' })`ls`;
```

### 流式处理 {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

await $`generate-report`.stdout(process.stdout);
```

## 安全性 {#security}

### 自动转义 {#automatic-escaping}

所有模板字面量中的插值都会自动转义——每个插值都会变成严格意义上的单个 shell 参数：

```typescript
const userInput = "'; DROP TABLE users; --";
const sql = `SELECT * FROM data WHERE name = ${userInput}`; // plain JS string
await $`mysql -e ${sql}`;
// Safe: the whole -e argument is one escaped token
```

请勿在模板内部自行用引号包裹插值（例如 `` $`mysql -e "... ${userInput} ..."` ``）。Xec 是针对“无外围引号”的位置来转义每个值的；将已经转义的值拼接进你自己写的引号内部后，它所处的位置就不再是转义时针对的位置，且包含 `"` 的值可能会提前闭合你的引号并逃逸到 shell 中——请像上面示例那样，将整个参数作为一个完整的插值来构建。

### 敏感数据脱敏 {#sensitive-data-masking}

每个适配器都默认启用了脱敏功能：符合内置模式的密码、令牌和密钥会在事件和错误消息中被替换为 `[REDACTED]`。该功能按适配器进行配置：

每条内置规则都会声明脱敏后应保留的上下文结构，从而保留凭据周围的结构信息——例如 `PGPASSWORD=[REDACTED]` 和 `postgres://user:[REDACTED]@host/db`，而不是只留下一个孤立的 `[REDACTED]`，或像过去那样把 `:` 和 `@` 一起吞掉变成 `postgres://user[REDACTED]host`。用户在此处自定义传入的正则模式没有声明保留结构，因此保留哪些部分会从匹配结果中自动推断。

一个名称是否被视为密钥由其大小写决定。包含 `PASSWORD`、`TOKEN`、`KEY`、`SECRET`、`PWD` 或 `APIKEY` 的**全大写**标识符在任何位置都会被脱敏——例如 `PGPASSWORD`、`APIKEY`、`DB_PASSWORD`、`GOOGLE_API_KEY`——因为全大写标识符通常代表环境变量。而**小写**名称必须是复合词：`db_password` 和 `stripe_api_key` 会被脱敏，而 `monkey=banana` 和 `whiskey=irish` 不会，因为包含 "key" 的小写单词通常只是普通英语词汇。

大写规则的唯一代价是 `MONKEY=`，但几乎没人会写这样的变量名。无论哪一方判断失误，实际代价都很高：范围过宽会在每条打印正常输出的命令中误改内容，范围过窄则会漏掉最常见的密钥命名。

配置在每次使用时实时读取，因此通过 `updateConfig` 修改 `sensitiveDataMasking` 后，从下一条需要脱敏的字符串开始就会生效。

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine({
  adapters: {
    local: {
      sensitiveDataMasking: {
        enabled: true,
        patterns: [/password=\w+/gi],
        replacement: '[REDACTED]'
      }
    }
  }
});
```

#### 已知的敏感值 {#values-you-already-know}

正则模式是通过外观特征来识别凭据的。当对文本一无所知时，这是最好的猜测方式，但和所有猜测一样，它也会漏判：单独成行、旁边没有任何键名的密码，看起来就和普通输出毫无区别。

当你已经拿到了具体的值本身——无论是从密钥存储中读取、通过提示输入还是解密得到的——`registerSecret` 会将其记录下来，从那一刻起，进程中的每一个脱敏器都会按精确值对其进行脱敏：

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops/secrets/index';

const secrets = new SecretManager();
const password = await secrets.getRequired('pg');
if (!registerSecret(password)) throw new Error('Database credential cannot be safely redacted');
await $`psql -c '\dt'`.env({ PGPASSWORD: password });
```

该注册表在进程内全局有效且仅允许追加（append-only）。它保证该字符串不会出现在本进程发出的任何内容中——包括在完全不了解密钥存储的适配器深处抛出的异常消息——并且一旦注册便不可移除，因为停止脱敏的窗口期就是敏感信息泄露的窗口期。

长度少于四个字符的值会被拒绝，`registerSecret` 会返回 `false` 以便你感知到这一点：脱敏采用字面量替换，如果允许注册 `"ok"`，就会把每条流中所有的 `ok` 都改写掉。当未注册任何敏感值时，该检查的开销仅为一次属性读取。

## 与 async/await 集成 {#integration-with-asyncawait}

引擎与 async/await 以及 Promise API 完全兼容：

```typescript
// Promise chaining
$`npm test`
  .then(result => console.log('Tests passed'))
  .catch(error => console.error('Tests failed'));

// Promise.all
const [test, lint, build] = await Promise.all([
  $`npm test`,
  $`npm run lint`,
  $`npm run build`
]);

// Promise.race
const fastest = await Promise.race([
  $`fetch-from-cache`,
  $`fetch-from-api`
]);
```

## 可扩展性 {#extensibility}

### 注册适配器 {#registering-adapters}

`$.registerAdapter(name, adapter)` 确实存在，但目前在外部编写适配器本身并不可行：每个适配器都继承自抽象类 `BaseAdapter`，该类并未从 `@xec-sh/core` 导出，并且依赖多个仅限内部使用的类（`StreamHandler`、`ProgressReporter` 以及脱敏流过滤器）。目前没有受支持的方式在包外实现自定义适配器——`registerAdapter` 是为四个内置适配器自行注册而存在的，并非公开的扩展点。

### 事件监听器 {#event-listeners}

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => console.log({ command: event.command }));
$.on('command:complete', event => console.log({ duration: event.duration, exitCode: event.exitCode }));
await $`node --version`;
```

## 使用示例 {#usage-examples}

### CI/CD 流水线 {#cicd-pipeline}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function build(projectDirectory: string) {
  const run = createCallableEngine(new ExecutionEngine({ defaultCwd: projectDirectory }));
  try {
    await run`pnpm install --frozen-lockfile`;
    await run`pnpm build`;
    await run`pnpm test`;
  } finally {
    await run.dispose();
  }
}
```

### 数据处理 {#data-processing}

```typescript
async function processLogs() {
  // Get logs from different sources
  const [app1, app2, db] = await $.parallel.all([
    $.docker({ container: 'app1' })`tail -n 1000 /logs/app.log`,
    $.docker({ container: 'app2' })`tail -n 1000 /logs/app.log`,
    $.ssh({ host: 'db-server', username: 'deploy' })`tail -n 1000 /var/log/mysql/error.log`
  ]);
  
  // Process and aggregate
  const errors = [app1.stdout, app2.stdout, db.stdout]
    .flatMap(output => output.split('\n'))
    .filter(line => line.includes('ERROR'));
  
  // Save results
  await $`echo ${errors.join('\n')} > errors-report.txt`;
}
```

### 系统监控 {#system-monitoring}

`$.parallel.map()` 会为每一项构建一条命令，并在并发上限内运行它们——它的回调函数必须返回 `string`、`Command` 或 `ProcessPromise`，而不能是任意计算值；该方法本身解析为 `ParallelResult`，而非回调函数返回值的数组。若要为每台服务器收集多个不同指标并将它们合并成每台服务器一个对象，其实是一个普通的并发映射问题：

```typescript
async function monitorSystem() {
  const servers = ['web1', 'web2', 'db1'];

  while (true) {
    const metrics = await Promise.all(
      servers.map(async (server) => {
        const ssh = $.ssh({ host: `${server}.local`, username: 'monitor' });

        const cpu = await ssh`top -bn1 | grep "Cpu(s)"`.text();
        const memory = await ssh`free -m | grep "Mem:"`.text();
        const disk = await ssh`df -h | grep "/dev/sda1"`.text();

        return { server, cpu, memory, disk };
      })
    );

    console.table(metrics);
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
}
```

## 总结 {#conclusion}

ExecutionEngine 为跨多种环境的命令执行提供了强大而灵活的 API。其主要优势包括：

- **通用性**：面向所有环境的单一 API
- **安全性**：自动转义与数据脱敏
- **高性能**：连接池与结果缓存
- **易用性**：直观的 API 与现代 JavaScript 支持
- **可扩展性**：适配器与事件系统

该引擎是构建复杂自动化系统、CI/CD 流水线和基础设施管理工具的基础。
