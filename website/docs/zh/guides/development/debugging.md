---
sidebar_position: 4
title: "调试技巧"
description: "Xec 脚本与自动化的高级调试技巧"
slug: "/zh/docs/guides/development/debugging"
locale: "zh"
canonicalId: "guides/development/debugging"
canonicalSha256: "91942e624e2ebc0c"
---

# 调试技巧 {#debugging-techniques}

## 问题背景 {#problem}

在多个环境（本地、SSH、Docker、Kubernetes）中调试分布式脚本极具挑战性。传统调试器在远程执行场景下并不好用，而要定位问题根源，就需要清晰掌握命令执行、环境状态以及错误传播过程。

## 前置条件 {#prerequisites}

- 已安装带有开发依赖的 Xec CLI
- Node.js 调试工具（`node --inspect`）
- 理解 Xec 的执行模型
- 用于调试的 Chrome DevTools 或 VS Code

## 解决方案 {#solution}

### 步骤 1：启用调试模式 {#step-1-enable-debug-mode}

为您正在排查的脚本开启 CLI 的详细诊断输出。

```bash
xec --verbose run scripts/check.ts
```

如需在脚本内部输出命令级信息，请设置 `$.verbose = true`。若要调试运行 Xec 的 Node 进程，请对已安装的 CLI 入口使用 Node 的 inspector。

```bash
node --inspect-brk=127.0.0.1:9229 "$(command -v xec)" run scripts/check.ts
```

将调试器附加到环回地址（loopback）上的 inspector 端点，并在脚本中设置断点。访问远程 inspector 时请使用 SSH 隧道。

### 步骤 2：命令级调试 {#step-2-command-level-debugging}

通过详细输出调试单条命令：

```javascript
#!/usr/bin/env xec

import { $, quoteForShell, dialectFor } from '@xec-sh/core';

// Enable verbose mode for specific commands
$.verbose = true;

// The result already carries the command, timing and output — no separate
// trace call needed
const result = await $`ls -la`;
console.log('Command:', result.command);
console.log('Exit code:', result.exitCode);
console.log('Duration:', result.duration, 'ms');
console.log('Output:', result.stdout);

// stdout and stderr interleaved in the order they actually arrived
console.log('Interleaved:', result.stdall);

// The exact bytes written, for output that isn't text
const raw = result.buffer();

// Debug command construction
const cmd = 'git';
const args = ['status', '--short'];
const dialect = dialectFor(true);
console.log('Executing:', [cmd, ...args].map(part => quoteForShell(part, dialect)).join(' '));
await $.exec(cmd, { args, shell: false });

// Build a command pipeline
const pipeline = $`cat file.txt`
  .pipe('grep pattern')
  .pipe('wc -l');

const lineCount = await pipeline.text();
console.log('Line count:', lineCount);
```

### 步骤 3：远程调试 {#step-3-remote-debugging}

调试运行在远程目标上的脚本：

```javascript
#!/usr/bin/env xec

import { $ } from '@xec-sh/core';

// Debug SSH execution
$.verbose = true; // echo each command as it runs, on this host or any other

const ssh = $.ssh({
  host: 'server.example.com',
  username: 'deploy'
});

// Add debugging commands
await ssh`echo "Current directory: $(pwd)"`;
await ssh`node --version`;
await ssh`echo "User: $(whoami)"`;

// Debug with breakpoints
debugger;  // Breakpoint for Node inspector
const result = await ssh`./deploy.sh`;

// Preserve the original error and report its standard message.
try {
  await ssh`./might-fail.sh`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  throw error;
}

// Debug Docker execution
const docker = $.docker({
  container: 'myapp'
});

// Inspect container state
await docker`ps aux`;
await docker`df -h`;
await docker`cat /proc/meminfo`;
```

### 步骤 4：交互式调试 {#step-4-interactive-debugging}

对于已将 `tsx` 安装为开发依赖的项目，VS Code 可以直接启动导入了公共 Xec 包的独立脚本。如果脚本还需要注入 CLI 全局变量，请改用上述 CLI inspector 命令。

```json
// .vscode/launch.json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "node",
      "request": "launch",
      "name": "Debug Xec Script",
      "program": "${workspaceFolder}/.xec/scripts/debug-me.js",
      "runtimeExecutable": "node",
      "runtimeArgs": ["--import", "tsx"],
      "console": "integratedTerminal",
      "skipFiles": ["<node_internals>/**"]
    }
  ]
}
```

使用断点调试脚本：

```javascript
#!/usr/bin/env xec
// .xec/scripts/debug-me.js

import { $ } from '@xec-sh/core';

/** @param {string} env */
async function deployStep(env) {
  debugger;  // VS Code will break here
  
  const config = await loadConfig(env);
  console.log('Configuration loaded for', env);
  
  debugger;  // Another breakpoint
  
  await $`npm run build`;
  await $`npm test`;
  
  return config;
}

/** @param {string} env */
async function loadConfig(env) {
  // Set conditional breakpoints
  if (env === 'production') {
    debugger;
  }
  
  return JSON.parse(
    await $.readFile(`.xec/config.${env}.json`)
  );
}

// Main execution
const env = process.argv[2] || 'development';
await deployStep(env);
```

### 步骤 5：日志记录与追踪 {#step-5-logging-and-tracing}

订阅引擎的结构化事件。这种方式能够保留可调用、可链式调用的 API，并复用现有的诊断脱敏机制。

```typescript
import { $, dispose } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(JSON.stringify({ type: 'start', command: event.command, adapter: event.adapter }));
});
$.on('command:complete', event => {
  console.log(JSON.stringify({ type: 'complete', exitCode: event.exitCode, duration: event.duration }));
});
$.on('command:error', event => {
  console.error(JSON.stringify({ type: 'error', error: event.error, duration: event.duration }));
});

try {
  await $`node --version`;
} finally {
  await dispose();
}
```

### 步骤 6：错误分析 {#step-6-error-analysis}

保留已分类的错误及精简的操作上下文。顶层调用方可以将该记录转发给其现有的日志记录器，并设置退出状态码。

```typescript
import { $, CommandError, ExecutionError, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(JSON.stringify({
    operation: 'build',
    target: 'local',
    kind: error instanceof ExecutionError ? error.kind : 'application-error',
    exitCode: error instanceof CommandError ? error.exitCode : undefined,
    message: error instanceof Error ? error.message : String(error),
  }));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

## 最佳实践 {#best-practices}

1. **使用结构化日志**
   - 采用 JSON 格式以便机器解析
   - 保持一致的日志级别
   - 包含上下文信息

2. **渐进式调试**
   - 先从详细输出开始
   - 再添加有针对性的调试代码
   - 最后才使用交互式调试器

3. **保留调试信息**
   - 保存命令输出
   - 捕获环境状态
   - 记录耗时信息

4. **测试调试脚本**
   - 编写专门针对调试路径的测试用例
   - 验证错误处理逻辑
   - 检查日志输出格式

5. **记录调试标志**
   - 列出所有调试选项
   - 提供使用示例
   - 说明输出格式

## 常见误区 {#common-pitfalls}

1. **在生产环境中开启调试**
   - ❌ 忘记关闭调试模式
   - ✅ 使用按环境区分的调试配置

2. **日志中包含敏感数据**
   - ❌ 直接记录密码或令牌
   - ✅ 对敏感信息进行脱敏处理

3. **性能影响**
   - ❌ 在循环中过度打印日志
   - ✅ 使用条件日志输出

4. **丢失调试输出**
   - ❌ 未捕获 stderr
   - ✅ 妥善重定向所有输出流

## 故障排查 {#troubleshooting}

### 问题：调试器无法附加 {#issue-debugger-not-attaching}
```bash
# Check if port is available
lsof -i :9229

# Use different port
node --inspect=127.0.0.1:9230 "$(command -v xec)" run script.js

# For remote debugging
ssh -L 9229:localhost:9229 user@server
```

### 问题：堆栈跟踪缺失 {#issue-missing-stack-traces}
```javascript
// Enable long stack traces
Error.stackTraceLimit = Infinity;

// Or use
process.env.NODE_OPTIONS = '--stack-trace-limit=1000';
```

### 问题：异步错误未被捕获 {#issue-async-errors-not-caught}
await 脚本的入口函数，确保其失败能够汇总到同一个最终处理程序中。

```typescript
import { $, dispose } from '@xec-sh/core';

async function check(): Promise<void> {
  await $`npm test`;
}
try {
  await check();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### 问题：命令挂起或失控 {#issue-hung-or-runaway-commands}

为命令设置截止时间，并检查已分类的失败原因。非零退出与超时是两种截然不同的结果。

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('2m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind, error.message);
  throw error;
}
```

### 问题：远程调试连接失败 {#issue-remote-debug-connection-failed}
```yaml
# Configure SSH for debugging
Host debug-server
  HostName server.example.com
  User deploy
  LocalForward 9229 localhost:9229
  ServerAliveInterval 60
```

## 相关指南 {#related-guides}

- [开发环境](./dev-environments.md) —— 搭建开发环境
- [错误处理](../advanced/error-handling.md) —— 健壮的错误处理
- [测试](../automation/testing.md) —— 测试 Xec 脚本
