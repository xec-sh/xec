---
sidebar_position: 1
title: "本地目标概述"
description: "本地命令执行与 shell 环境管理"
slug: "/zh/docs/targets/local/overview"
locale: "zh"
canonicalId: "targets/local/overview"
canonicalSha256: "5dce1d8c754fe0a2"
---

# 本地目标概述 {#local-target-overview}

本地目标通过 Node、Bun 和 Deno 都支持的 `node:child_process` API 直接在执行脚本的机器上运行命令。它是默认目标——无需任何配置即可使用。

```typescript
import { $ } from '@xec-sh/core';

const greeting = await $`echo "Hello, World!"`.text();
console.log(greeting); // "Hello, World!"
```

## 目标配置 {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash   # optional: path to a shell binary, or false to skip the shell
    env:
      NODE_ENV: development
    cwd: /project
```

所有字段都是可选的；`local` 还接受 `timeout`、`encoding`、`maxBuffer` 和 `throwOnNonZeroExit`。`shell` 接受布尔值或单个可执行文件的路径——它不能携带额外参数（参见 [Shell 配置](./shell-config.md)）。

## 执行模型 {#execution-model}

`LocalAdapter` 在 Node、Bun 和 Deno 上使用同一套进程实现。通过用对应运行时可执行文件启动脚本来选择运行时。Xec 0.12 移除了 `preferBun` 和 `forceImplementation`；单独的 Bun 路径未实现完整的取消与输出契约。

操作系统级选项在创建引擎时进行配置：

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,
      gid: 1000,
      killSignal: 'SIGTERM',
      forceKillAfterDelay: 1000,
    },
  },
});
```

`uid` 和 `gid` 适用于 Unix。取消、进程树终止、输出边界和完成判定在每个受支持的运行时上都使用相同的生命周期。已完成的本地取消会报告 `aborted: true`，与原生退出码或信号无关。

## 环境变量 {#environment-variables}

命令继承 `process.env`；通过 `env` 传入的任何内容都会按单个键叠加在顶部——无法在完全空环境中运行命令。

```typescript
await $`echo $HOME`; // current HOME

await $.env({ NODE_ENV: 'production' })`npm run build`; // persists on the returned engine

await $.with({ env: { DEBUG: 'app:*' } })`node app.js`; // this command only
```

## 工作目录 {#working-directory}

```typescript
$.pwd();                       // directory the engine currently uses
const proj = $.cd('/project'); // returns a new engine rooted there
await proj`npm install`;

await $`pwd`.cwd('/tmp'); // override for a single command -> /tmp

import { within } from '@xec-sh/core';
await within('/project', async () => {
  await $`npm install`;
  await $`npm test`;
}); // reverts afterward
```

## 读取输出 {#reading-output}

```typescript
const result = await $`ls -la`;
result.stdout;  // string
result.stderr;  // string
result.stdall;  // stdout and stderr merged in the order they arrived
result.exitCode;
result.ok;      // exitCode === 0 && no signal
```

便捷读取器，可直接在待处理命令上调用：

```typescript
await $`echo hi`.text();          // trimmed stdout
await $`echo '{"a":1}'`.json();
await $`printf 'a\nb\n'`.lines(); // ['a', 'b']
```

二进制输出需要调用已 await 结果上的 `.buffer()`，它会返回实际写入的精确字节，而不是重新编码的字符串：

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

在长时间运行的命令执行过程中逐行流式读取输出：

```typescript
for await (const line of $`tail -f app.log`) {
  console.log(line);
}
```

通过管道传输到另一条命令或流：

```typescript
await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`npm install`.pipe(process.stdout);

import { createWriteStream } from 'node:fs';
await $`echo content`.pipe(createWriteStream('output.txt'));
```

提供输入：

```typescript
await $.with({ stdin: 'hello\n' })`cat`;

import { createReadStream } from 'node:fs';
await $.with({ stdin: createReadStream('input.txt') })`wc -l`;
```

## 实时进程访问 {#live-process-access}

`` $`cmd` `` 是延迟执行的——在对其 await、启动，或读取下面的任意实时访问器之前，不会运行任何内容。

```typescript
const p = $`sleep 100`;
p.start(); // begins running, without awaiting

const handle = await p.spawned; // resolves once the process exists
p.pid;     // process id (starts the command if it hasn't already)
p.child;   // ProcessHandle: pid, stdin, stdout, stderr, kill()

p.stdin.write('input\n'); // writable immediately; buffered until the process exists
p.stdin.end();

p.kill('SIGTERM'); // signals the whole process tree, not just the direct child
await p.nothrow();
```

在 POSIX 上，命令默认在自己的进程组中运行（除非覆盖，否则 `detached: true`），而 `.kill()` 会向该进程组以及逃逸出该组的任何后代进程发送信号——像 `sh -c 'node server.js'` 这样的 shell 包装器无法使其启动的进程变成孤儿进程。

## 超时 {#timeouts}

```typescript
await $`npm install`.timeout(60000);
await $`npm install`.timeout('60s');
```

命令默认在 30 秒后超时。超时会以 `TimeoutError` 拒绝，并使用适配器的 `killSignal`（默认为 `SIGTERM`，如上所示在构造时设置）终止整个进程树。

## 错误 {#errors}

默认情况下，非零退出码会抛出 `CommandError`（包含 `exitCode`、`signal`、`stdout`、`stderr`、`command`、`duration`）。可使用 `.nothrow()` 按单条命令选择退出此行为：

```typescript
const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

有关退出码含义及常见失败原因，请参见[故障排除](./troubleshooting.md)。

## 相关文档 {#related-documentation}

- [Shell 配置](./shell-config.md) - shell 选择、转义引号、方言
- [本地故障排除](./troubleshooting.md) - 常见问题与解决方案
- [执行引擎](../../core/execution-engine/overview.md) - 核心执行架构
- [本地适配器 API](../../core/execution-engine/adapters/local-adapter.md) - API 参考
