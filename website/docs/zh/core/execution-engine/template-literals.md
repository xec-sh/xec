---
sidebar_label: "模板字面量"
title: "模板字面量 API"
description: "将受信任的命令语法与参数数据分离，提供显式的 Shell 与 argv 契约"
slug: "/zh/docs/core/execution-engine/template-literals"
locale: "zh"
canonicalId: "core/execution-engine/template-literals"
canonicalSha256: "d6e0c2ac207d8c37"
---

# 模板字面量 API {#template-literals-api}

带标签的模板字面量将你编写的命令与运行时接收到的值分离开来。字面量部分是受信任的程序语法，而插值替换的值则是参数。当值来自用户输入、配置文件、文件、API 或其他命令时，请务必保持这一边界。

```typescript
import { $ } from '@xec-sh/core';

const file = 'README.md';
const result = await $`wc -c -- ${file}`;
console.log(result.stdout);
```

此示例使用 POSIX 工具。请选用执行目标上可用的工具；安全插值并不会让 Shell 语法或程序本身具备跨平台可移植性。

## 基本用法 {#basic-usage}

模板本身是一段 Shell 程序。其字面文本中的运算符（如 `|`、`&&` 和 `>`）会由所选的 Shell 解释执行，而插值内部包含的运算符则始终保持为普通数据。

```typescript
import { $ } from '@xec-sh/core';

const value = 'text; with $(shell syntax)';
const result = await $`printf '%s\n' ${value}`;
console.log(result.stdout);
```

当被调用的程序支持 `--` 分隔符时，请显式使用它。转义只能防止值变成 Shell 源码，却无法阻止程序将诸如 `--delete` 之类的参数当作命令行选项处理。

## 自动转义 {#automatic-escaping}

引用方式遵循目标 Shell 的规则：POSIX 单引号词、PowerShell 字面字符串或受支持的 `cmd.exe` 编码。Shell 是通过引擎或目标配置选定的，而不是根据参数自身来推断。

**发布版本边界：** 包围引号的处理以及下述的失败即拒绝（fail-closed）规则是 **Xec 0.13.0** 中的修复，并不在已发布的 0.12.0 中。在 0.12.0 上，请将标量插值放在字面引号之外；当需要精确的任意数据时，请使用显式的 `shell: false` 参数数组。

在 Xec 0.13.0 中，常规的 POSIX 和 PowerShell 带引号标量值也已受支持。请勿仅仅为了转义参数而手动添加引号；Xec 已经为你完成转义。

```typescript
import { $ } from '@xec-sh/core';

const name = 'Engineer';
await $`printf '%s\n' ${name}`;
```

当模板包含插值时，复杂的 Shell 展开、here-document、ANSI-C 引号字面量，以及紧跟在转义符之后或位于注释内部的插值都会被拒绝。带引号的数组同样会被拒绝，因为一个带引号的词无法表示多个参数。请单独拆分解析操作，或使用带显式参数数组的脚本；切勿对不可信输入使用 `.raw` 来绕过这种拒绝。

在 `cmd.exe` 中，百分号展开、延迟展开以及换行符无法在各种调用模式下通过脱字符（caret）引用可靠地中和。加固后的 `main` 分支会拒绝此类插值以及位于字面 cmd 引号内的插值。直接传入 argv 执行才是合适的路径。NUL 字节也会被拒绝，因为操作系统的参数字符串中不能包含 NUL 字节。

## 不经过 Shell 的直接参数传递 {#direct-arguments-without-a-shell}

当你已经拥有一个可执行文件和参数数组时，请使用公开的命令对象：

```typescript
import { $ } from '@xec-sh/core';

const values = ['a b', '%PATH%', '$(not executed)', 'line1\nline2'];
const result = await $.execute({
  command: process.execPath,
  args: ['-e', 'console.log(JSON.stringify(process.argv.slice(1)))', '--', ...values],
  shell: false,
});
console.log(result.stdout);
```

这种方式无需经过 Shell 解析器即可保留参数边界。被调用的程序仍然会自行解释其选项和输入，因此需要单独校验这些语义。远程适配器可能需要为其传输层编码 argv，请查阅对应目标的契约，不要假设所有远程协议都原生支持 argv。

## 数据类型及其处理方式 {#data-types-and-their-handling}

| 值 | 表示形式 |
| --- | --- |
| 字符串 | 单个转义后的参数 |
| 数字或布尔值 | 其文本形式的值 |
| 数组 | 多个独立转义的参数；空数组不产生任何参数 |
| 普通对象 | 作为单个参数的 JSON 文本 |
| `null` 或 `undefined` | 一个空参数，保留其所在位置 |
| Promise/thenable | 在渲染前等待其完成 |
| 执行结果 | 其去除首尾空白后的文本输出 |

要使用函数的返回值，请先调用该函数；直接插值函数引用不会触发调用。避免将不可序列化的对象作为命令输入：循环引用对象可能会回退到其字符串表示形式，这并不是可靠的数据契约。

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c -- ${files}`;

const flags = process.env['VERBOSE'] === '1' ? ['--verbose'] : [];
await $`git status ${flags}`;
```

不要试图用 `undefined` 来省略某个标志位：它会生成一个空参数。请仅构建实际需要的参数数组。

## Promise 与异步值 {#promises-and-async-values}

返回的命令结果在下一个操作中依然作为数据使用：

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
await $`printf 'Revision: %s\n' ${revision}`;
```

命令启动前会先等待 Promise 值解析完成。创建输入 Promise 本身可能就已经启动了某些工作，因此模板的惰性执行并不意味着所有用于构建其输入的代码都是无副作用的预览。

## 原始模式——不进行转义 {#raw-mode---without-escaping}

`$.exec(command)` 接受一个受信任的完整命令字符串。`$.raw` 是一个带标签的模板，会按原样插入值。这两者都会有意赋予其输入作为 Shell 程序的执行权限。

```typescript
import { $ } from '@xec-sh/core';

// Static program source owned by this script.
const command = 'git status --short';
const result = await $.exec(command);
console.log(result.stdout);
```

请勿使用用户参数、API 响应、密钥或命令的标准输出来拼接这些字符串。本地配置文件也并不会仅仅因为存储在磁盘上就自动成为受信任来源。加固后的 `main` 分支中的 YAML 任务命令使用与 Core 相同的字面量/数据边界，不会将每个解析后的值都变成 `.raw` 源码。

## 使用环境变量 {#working-with-environment}

通过命令 API 显式传递环境变量：

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node --version`.env({ NODE_ENV: 'test' });
console.log(result.stdout);
```

请使用目标提供的环境变量或标准输入契约来传递凭据，并注册密钥以便进行诊断信息脱敏。转义不等于脱敏：即使 Shell 无法将参数作为代码执行，把密钥放在参数中仍然可能通过进程元数据将其暴露出去。

## 模板字面量中的错误处理 {#error-handling-in-template-literals}

默认情况下，命令失败会拒绝 Promise。`.nothrow()` 允许你检查已完成的命令结果；请检查 `ok` 或 `exitCode`。它不会将传输丢失或未确认的取消操作变成成功结果。

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) console.log('Working tree has changes');
else if (!result.ok) throw new Error(`git diff failed: ${result.exitCode}`);
```

请等待所有结果至关重要的命令完成。确认消息丢失并不能证明远程操作未执行任何动作，是否重复执行命令需要针对具体操作做出判断。

## 调试模板字面量 {#debugging-template-literals}

详细模式（verbose mode）和 `command:start` 事件用于描述实际执行过程，它们不是试运行（dry-run）API。`ProcessPromise.toString()` 也不会公开解析后的命令计划。为了实现可审阅的自动化，请将纯输入/计划校验与执行分离，并确保预览路径中不包含会产生副作用的提供程序。

## 另请参阅 {#see-also}

- [本地 Shell 配置](../../targets/local/shell-config.md)
- [可移植脚本](../../introduction/portable-scripts.md)
- [任务值与预览契约](../../configuration/tasks/overview.md)
- [执行错误](./features/error-handling.md)
