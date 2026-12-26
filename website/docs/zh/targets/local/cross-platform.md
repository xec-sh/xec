---
title: "Windows 与跨平台脚本"
description: "哪些行为在所有操作系统上完全一致、哪些无法一致，以及如何编写能同时兼容两者的命令"
slug: "/zh/docs/targets/local/cross-platform"
locale: "zh"
canonicalId: "targets/local/cross-platform"
canonicalSha256: "114d706312e3c9ee"
---

# Windows 与跨平台脚本 {#windows-and-cross-platform-scripts}

Xec 可在 Linux、macOS 和 Windows 上运行，其单元测试套件也在 CI 的 Windows 环境中运行。本页旨在明确跨平台一致性的保证边界以及无法跨平台一致的部分。

简而言之：**Xec 统一了命令结果、参数转义与生命周期管理，而 shell 语法则遵循所选用的 shell。** 将命令视为“程序加参数”的脚本是可移植的；编写特定 shell 语法的脚本，其可移植性仅限于该语法本身所能覆盖的范围。

## 各平台完全一致的行为 {#what-is-identical-on-every-platform}

以下属于 Xec 自身的行为规范，在任何平台上都不会变化：

| | |
|---|---|
| **转义** | 无论包含什么内容，插值都会作为严格意义上的单个参数传递给命令——并按照将要解析它的 shell 语法进行引号转义。 |
| **路径** | `cd`、`cwd` 以及所有路径选项均通过 `path.resolve` 组合，因此在存在盘符的平台上会保留盘符。 |
| **`glob`** | 在所有平台上都返回以 `/` 分隔的路径，因此结果可以直接比对并回传给匹配模式。单个 `*` 绝不会跨目录匹配。 |
| **`lines()` 与按行迭代** | 每一行以 `\n` 或 `\r\n` 结尾；行尾终止符永远不会包含在行内容中。 |
| **超时与 `.kill()`** | 终止进程及其启动的所有子进程——在 POSIX 上终止进程组，在 Windows 上使用 `taskkill /t`。 |
| **流** | `stdout`、`stderr`、`buffer()` 与异步迭代传递完全一致的字节流。 |
| **退出码与 `ok`** | 被终止或执行失败的进程永远不会被报告为成功。 |

## 由平台决定的行为 {#what-the-platform-decides}

### Shell {#the-shell}

在默认的 `shell: true` 设置下，命令在 POSIX 上通过 `/bin/sh` 运行，在 Windows 上通过 `cmd.exe` 运行。参数转义也会随之适配：值会按照对应 shell 的方言进行转义，因此保护机制始终与解析器匹配。

指定不同的 shell 时，执行器与转义器都会随之切换：

```javascript
const pattern = 'error';
const file = 'app.log';

// bash on Windows (Git Bash, WSL), with POSIX quoting to match
await $.with({ shell: 'bash' })`grep ${pattern} ${file}`;
```

Xec 不会在 Windows 上主动搜寻 bash。如果根据机器上碰巧安装了什么来选择 shell，就会导致同一台机器在某人安装 Git 前后表现不同——因此默认值始终是平台自带的 shell，切换 shell 必须显式指定。

### Shell 如何处理你的命令 {#what-the-shell-does-with-your-command}

跨平台可移植性到此为止，再精密的转义也无法改变这一点：

```javascript
// cmd.exe prints the quotes; its echo does not strip them
await $`echo ${'hello world'}`;   // POSIX: hello world   cmd: "hello world"

// Variable references are spelled differently
await $`echo $HOME`;              // POSIX: expands        cmd: literal $HOME

// Separators, subshells, redirection to a file descriptor
await $`a && b`;                  // sh and cmd.exe support &&
await $`( a; b ) & c`;            // POSIX only

// And the tools themselves
await $`sleep 1`;                 // absent from Windows unless Git Bash is installed
await $`cat f | grep x | tr a-z A-Z`;
```

权限位（`chmod`）和 POSIX 信号也属于同一类情况。Windows 两者都不具备：`.kill('SIGKILL')` 会终止进程并报告一个普通的非零退出码，且不包含 `signal` 字段，因为此时并没有可供报告的信号。

## 编写同时兼容两者的命令 {#writing-commands-that-work-on-both}

### 将值作为参数传递，而非作为 shell 文本 {#pass-values-as-arguments-not-as-shell-text}

这就是全部技巧所在。程序及其参数是可移植的；shell 表达式则不是。

```javascript
const outputPath = 'report.txt';

// Portable — the value is an argument, escaped for whichever shell runs it
await $`node scripts/report.js ${outputPath}`;

// Not portable — `>` and `$HOME` are the shell's
await $`node scripts/report.js > $HOME/report.txt`;
```

### 使用运行时能力，而非 shell 内置命令 {#reach-for-the-runtime-instead-of-shell-built-ins}

任何你想用 `echo`、`cat`、`printf` 或 `test` 编写的操作，在运行时中都有在各处行为完全一致的等价实现，因为它执行的是同一个程序：

```javascript
// Instead of `echo "$SOME_VAR"`
const value = (await $`node -e ${'process.stdout.write(process.env.SOME_VAR ?? "")'}`).stdout;

// Instead of `test -d path && echo yes`
import { existsSync } from 'node:fs';
if (existsSync('reports')) { /* ... */ }
```

大多数情况下，答案干脆就是不要调用外部 shell：`node:fs`、`node:path` 以及[脚本全局变量](../../scripting/basics/execution-context.md)已经涵盖了这些命令原本的用途。

### 或者明确指定一个 shell 并贯彻到底 {#or-name-a-shell-and-mean-it}

当脚本确实需要 POSIX 语法时，只需明确声明一次：

```javascript
const sh = $.with({ shell: 'bash' });

await sh`for f in *.log; do gzip "$f"; done`;
```

在 Windows 上这需要环境中存在 bash（例如 Git for Windows 或 WSL），如果不存在则会清晰报错，这比静默产生不同行为要好得多。

## 远程目标不同于本地目标 {#remote-targets-are-not-local-ones}

SSH、Docker 或 Kubernetes 目标是在**远程**主机上运行命令，因此真正起作用的是远程端的 shell，而不是你本地的 shell。从 Windows 运行 Xec 连接 Linux 服务器时得到的是 POSIX 语义，因为通信的另一端就是 POSIX 环境。

## 另请参阅 {#see-also}

- [Shell 配置](./shell-config.md) — 选择与禁用 shell
- [模板字面量](../../core/execution-engine/template-literals.md) — 插值与转义的工作原理
- [可移植脚本](../../introduction/portable-scripts.md) — `$target` 与跨环境可移植性（而非跨操作系统）
