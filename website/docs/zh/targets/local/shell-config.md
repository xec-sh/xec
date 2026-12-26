---
sidebar_position: 2
title: "Shell 配置"
description: "本地执行中的 Shell 选择、引用与跨平台命令转义"
slug: "/zh/docs/targets/local/shell-config"
locale: "zh"
canonicalId: "targets/local/shell-config"
canonicalSha256: "f9b2c8ac4aa1b460"
---

# Shell 配置 {#shell-configuration}

`shell` 选项用于控制命令是否通过 Shell 运行，以及使用哪一个 Shell。凡是插值到 `` $`...` `` 模板中的值，都会自动按照该 Shell 的规则进行引用转义。

## `shell` 选项 {#the-shell-option}

`shell` 的类型为 `boolean | string`：

- **`true`（默认）** —— 委托给 Node 内置的 Shell 处理逻辑：在 POSIX 上为 `/bin/sh -c "command"`，在 Windows 上为 `cmd.exe`。未设置 `shell` 时默认采用此行为。
- **字符串** —— 单个可执行文件的路径或裸名称，调用形式为 `<shell> -c "command"`。该值必须仅仅是可执行文件本身：`'/bin/bash -i'` 不是有效路径，尝试启动它会以 `ENOENT` 失败——没有额外的字段用于传递附加标志。
- **`false`** —— 不使用 Shell。`command` 作为 `argv[0]` 执行，并以 `args` 作为其参数；管道、重定向和 `$VAR` 展开均不可用。

```typescript
await $`ls -la`; // shell: true (default)

await $.shell('/bin/bash')`echo $BASH_VERSION`;
await $.shell('/bin/zsh')`echo $ZSH_VERSION`;

// Skip the shell. This needs args as a separate array, which the template
// literal form can't produce — it always collapses to one command string.
await $.exec('node', { args: ['--version'], shell: false });
```

`.shell(...)` 既可以在 `$` 上调用（会持久化保存在返回的新引擎实例上），也可以在单个待执行命令上调用——`` $`cmd`.shell('/bin/zsh') ``，在命令启动前生效。

字符串形式的 Shell 总是通过 `-c` 调用，这也是为什么对于接受该标志来执行命令字符串的 Shell（如 `bash`、`zsh`、`sh`、`dash` 和 `fish`）均可正常生效的原因。在 Windows 上，请保持 `cmd.exe` 作为默认值（`shell: true`）：显式指定 `shell: 'cmd.exe'` 仍然会使用 `-c` 调用，而 `cmd.exe` 并不识别 `-c`——它需要 `/c`，因此无法以字符串 Shell 的方式选择它。

## 配置目标的 Shell {#configuring-a-targets-shell}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash
```

不存在 `shellArgs` 字段——`shell` 就是全部配置，并且只接受一个可执行文件路径。

## 启动文件 {#startup-files}

字符串形式的 Shell 会通过 `-c` 以非交互模式运行，因此交互式或登录启动文件不会自动加载：

| Shell | 通过 `-c` 时会加载的文件 |
|-------|------------------|
| bash  | 如果设置了 `$BASH_ENV` 则加载该文件——不会加载 `.bashrc` 或 `.bash_profile` |
| zsh   | `$ZDOTDIR/.zshenv` —— 不会加载 `.zshrc` |
| sh    | 无 |

请显式加载你需要的环境配置：

```typescript
await $.shell('/bin/bash')`source ~/.bashrc && my-alias`;
```

## 引用与转义 {#quoting-and-escaping}

插值到 `` $`...` `` 模板中的值会按照即将运行它们的 Shell 规则进行引用。方言（`'posix'`、`'cmd'` 或 `'powershell'`）是根据当前设置的 `.shell(...)` 解析的，而不是根据宿主操作系统推断：

```typescript
const userInput = "'; rm -rf /";
await $`echo ${userInput}`; // one literal argument, not executed

await $.shell('pwsh')`echo ${userInput}`; // quoted for PowerShell, even on Linux
```

引用只能防止*值*注入，无法阻止*选项*注入——值 `-rf` 在任何方言中都是格式合法的参数。如果某个值可能受攻击者控制并被当作标志位解析，请在调用处显式使用 `--` 分隔符。

当你自己组装命令字符串（例如用于 `$.exec()`、生成的脚本或日志行），而不是通过自动转义模板传递时，可按如下方式对值进行引用：

```typescript
import { quoteForShell } from '@xec-sh/core';

const userInput = process.argv[2] ?? 'hello world';
const safe = quoteForShell(userInput, 'posix');
await $.exec('echo ' + safe);
```

## 可移植性 {#portability}

`sh` 仅适用于 POSIX——不支持数组、不支持 `[[ ]]`，也不支持花括号展开：

```typescript
// Fails under /bin/sh
await $.shell('/bin/sh')`[[ -f file ]] && echo exists`;

// Works under any POSIX shell
await $`[ -f file ] && echo exists`;
await $.shell('/bin/bash')`[[ -f file ]] && echo exists`;
```

这些特性在 Windows 上均不可用，Windows 的默认 Shell 是 `cmd.exe`——它没有 `[`。请参阅[Windows 与跨平台脚本](./cross-platform.md)，了解哪些内容可以跨操作系统通用，哪些不能。

## 相关文档 {#related-documentation}

- [本地目标概览](./overview.md) - 本地目标基础知识
- [Windows 与跨平台脚本](./cross-platform.md) - 在所有操作系统上行为一致的特性
- [故障排查](./troubleshooting.md) - 常见 Shell 问题
