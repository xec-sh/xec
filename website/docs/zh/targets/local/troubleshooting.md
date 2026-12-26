---
sidebar_position: 3
title: "本地目标故障排查"
description: "本地命令执行的常见问题与解决方案"
slug: "/zh/docs/targets/local/troubleshooting"
locale: "zh"
canonicalId: "targets/local/troubleshooting"
canonicalSha256: "be030a803a13e634"
---

# 本地目标故障排查 {#local-target-troubleshooting}

## 命令未找到 {#command-not-found}

在默认的 shell 模式（`shell: true`）下，找不到命令并不会抛出 JavaScript 原生异常 —— shell 会启动执行、找不到该命令，然后以 127 退出：

```typescript
import { CommandError } from '@xec-sh/core';

try {
  await $`does-not-exist`;
} catch (error) {
  if (error instanceof CommandError) {
    error.exitCode; // 127
    error.stderr;   // "...: does-not-exist: command not found" (wording varies by shell)
    error.message;  // already includes "127 (command not found)"
  }
}
```

`CommandError` 会查找常见退出码并将其含义附加到错误消息中，因此对于高频退出码（127、126、137、139 等），你无需自行维护映射表；完整列表见[下文](#exit-codes)。

```typescript
const path = await $.which('command-name');       // null if not found
await $.env({ PATH: `/usr/local/bin:${process.env.PATH}` })`command-name`;
await $`/usr/local/bin/command-name`;              // full path
```

在 macOS 上，如果 `/opt/homebrew/bin` 目录尚未加入 `PATH`，Homebrew 安装的二进制文件也常会遇到同样的问题。刚下载的脚本可能还需要移除隔离（quarantine）属性后才能执行：`` await $`xattr -d com.apple.quarantine ./script.sh` ``。

## 权限被拒绝 {#permission-denied}

退出码 126 表示文件存在，但不具备可执行权限：

```typescript
await $`chmod +x ./script.sh`;
await $`./script.sh`;

// Or invoke the interpreter directly, which doesn't need +x
await $`bash script.sh`;
```

## 工作目录不存在 {#working-directory-does-not-exist}

```typescript
import { existsSync, mkdirSync } from 'node:fs';

if (!existsSync('/project')) mkdirSync('/project', { recursive: true });
await $.cd('/project')`npm install`;
```

如果 `cwd` 不存在，错误会在派生（spawn）进程时发生，而非在此之前 —— 该错误会表现为一次派生失败，而不是专门的“目录无效”错误。

## Shell 语法错误 {#shell-syntax-errors}

仅限 Bash 的语法（如 `[[ ]]`、数组）在 `/bin/sh` 下会失败。POSIX 安全的等价写法请参阅[可移植性](./shell-config.md#portability)。

## 环境变量 {#environment-variables}

命令始终会继承 `process.env`；`env` 会在其之上叠加额外的键值对 —— 无法以完全空白的环境启动命令。

```typescript
await $`echo $HOME`;                            // inherited
await $.env({ MY_VAR: 'value' })`echo $MY_VAR`;  // added
```

如果某个预期中的变量未被设置，请检查它是否在 shell 启动过程中被覆盖或清除 —— 参见[启动文件](./shell-config.md#startup-files)。

## 缓冲区与编码 {#buffer-and-encoding}

可以在进程级设置 `maxBuffer`，或针对需要不同上限的命令在派生引擎上单独设置：

```typescript
import { $, configure } from '@xec-sh/core';

configure({ maxBuffer: 100 * 1024 * 1024 });   // every command after this

const generous = $.with({ maxBuffer: 500 * 1024 * 1024 });
await generous`pg_dump mydb`;                   // only this one
```

`encoding` 依然属于引擎级配置：请通过 `configure()` 设置。

输出超过 `maxBuffer`（默认 10MB）会终止进程并拒绝 Promise，抛出 `MaxBufferExceededError`，其中包含截断前已收集到的输出：

```typescript
import { MaxBufferExceededError } from '@xec-sh/core';

try {
  await $`cat huge-file`;
} catch (error) {
  if (error instanceof MaxBufferExceededError) {
    error.limit;          // bytes
    error.partialStdout;  // output collected before the kill
  }
}
```

`result.stdout` 始终是解码后的文本，对于任意二进制字节会有损。如需获取二进制输出，请对已 await 的结果调用 `.buffer()` —— 它会返回实际写入的精确字节：

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

## 超时 {#timeouts}

命令默认在 30 秒后超时：

```typescript
await $`slow-command`.timeout(0);      // disable
await $`slow-command`.timeout('5m');   // duration string
await $`slow-command`.timeout(300000); // same, in milliseconds

import { TimeoutError } from '@xec-sh/core';

try {
  await $`potentially-slow-command`.timeout(5000);
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
}
```

超时会终止整个进程树（见下文），使用的是创建引擎时配置好的适配器 `killSignal`（默认为 `SIGTERM`），而不是 `.timeout(duration, signal)` 的第二个参数 —— 本地执行器不会读取该参数。

## 终止命令及其子进程 {#killing-a-command-and-its-children}

本地命令默认在独立的进程组中运行。无论是直接调用 `.kill()`，还是因超时或 `maxBuffer` 溢出触发，都会向整个进程组以及逃逸出该进程组的任何后代进程发送信号，从而防止 shell 包装进程（如 `sh -c 'node server.js'`）留下孤儿进程：

```typescript
const p = $`long-running-build`;
process.on('SIGINT', () => p.kill('SIGTERM'));
```

## 退出码 {#exit-codes}

`CommandError.exitCode` 是原始退出码；错误消息中已经附带了常见退出码的说明：

| 退出码 | 含义 |
|------|---------|
| 2 | shell 内置命令用法错误 |
| 126 | 找到文件但不可执行 |
| 127 | 命令未找到 |
| 130 | SIGINT (Ctrl-C) |
| 134 | SIGABRT |
| 137 | SIGKILL，通常是 OOM 终止 |
| 139 | 段错误（segmentation fault） |
| 141 | SIGPIPE，读取端提前关闭 |
| 143 | SIGTERM |

## 错误类型 {#error-types}

| 类名 | 抛出时机 |
|-------|-------------|
| `CommandError` | 非零退出码 —— 包含 `.exitCode`、`.signal`、`.stdout`、`.stderr`、`.command`、`.duration` |
| `TimeoutError` | `.timeout()` 超时触发 |
| `MaxBufferExceededError` | stdout/stderr 超过 `maxBuffer` 上限 |
| `AdapterError` | 根本无法派生进程（如无效的 `cwd`、无效的 shell 路径等） |

以上错误类型均继承自 `ExecutionError`，它带有一个稳定的 `.kind` 字段（例如 `'command-failed'`、`'timeout'`），便于在不依赖消息文本的情况下进行分支判断，同时还提供 `.recoverable` 标志。

```typescript
import { CommandError, TimeoutError } from '@xec-sh/core';

try {
  await $`deploy.sh`;
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
  else if (error instanceof CommandError) { /* ... */ }
  else throw error;
}
```

使用 `.nothrow()` 可以完全跳过异常抛出：

```typescript
const result = await $`deploy.sh`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## 调试命令 {#debugging-a-command}

在每条命令运行时将其回显打印出来：

```typescript
$.verbose = true; // writes "$ <command>" to stderr, credentials masked
```

`result.stdall` 会按实际到达的顺序合并 stdout 和 stderr —— 当你需要确认某一行日志具体是在哪个步骤输出的时，这非常有用，而分开的 `stdout`/`stderr` 字符串会丢失这种时序信息：

```typescript
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

监听命令生命周期事件，例如记录脚本执行的所有命令：

```typescript
$.on('command:start', ({ command, cwd }) => console.log('>', command, cwd));
$.on('command:complete', ({ command, exitCode, duration }) =>
  console.log('<', command, exitCode, `${duration}ms`));
$.on('command:error', ({ command, error }) => console.error('!', command, error));
```

失败命令的错误消息中已经指明了调用位置（例如 `at file.ts:42`），因此无需自己构建调用栈追踪。

如果你需要在命令运行过程中实时观察，而不是等待其结束后查看结果，请参阅[实时进程访问](./overview.md#live-process-access) —— `.spawned`、`.child` 和 `.pid` 无需等待命令完成即可提供真实的 stdout/stderr 流和进程 PID。

## 相关文档 {#related-documentation}

- [本地执行概览](./overview.md) - 本地执行基础知识
- [Shell 配置](./shell-config.md) - shell 设置与引号转义
- [错误处理](../../scripting/patterns/error-handling.md) - 错误处理模式
- [调试指南](../../guides/development/debugging.md) - 高级调试技巧
