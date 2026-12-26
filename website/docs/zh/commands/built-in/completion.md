---
title: "completion 命令"
description: "输出 Shell 自动补全脚本"
slug: "/zh/docs/commands/built-in/completion"
locale: "zh"
canonicalId: "commands/built-in/completion"
canonicalSha256: "3bd9c5f158d005d8"
---

# completion {#completion}

Tab 自动补全，包括只有你的项目才知道的名称。

## 语法 {#synopsis}

```bash
xec completion <bash|zsh|fish>
```

## 说明 {#description}

静态的子命令列表只是自动补全中容易实现且用处较小的那一半——区区十二个名称，任何人一周就能记住。运维人员真正记不住的，是 `xec on hosts.<tab>` 中的主机名：它保存在配置文件中，会随着编辑而变化，任何预先生成的脚本都不可能包含它。

因此，生成的脚本非常精简：每次按下 Tab 时，它都会向 `xec completion --complete` 请求候选项。这会带来每次补全启动一个进程的开销，也是所有现代 CLI 共同选择的权衡方案——在安装时写死的静态列表，只要你新增一台主机就会立刻过时。

## 安装 {#installation}

```bash
# bash
xec completion bash >> ~/.bashrc

# zsh — anywhere on $fpath
xec completion zsh > ~/.zfunc/_xec

# fish
xec completion fish > ~/.config/fish/completions/xec.fish
```

## 补全内容 {#what-it-completes}

| 在以下前缀之后 | 候选项 |
|---|---|
| `xec ` | 命令名称 |
| `xec on `, `in`, `copy`, `logs`, `watch`, `forward` | 已配置的目标以及 `local` |
| `xec run ` | 已配置的任务 |

```console
$ xec on <tab>
containers.api   hosts.db-master   hosts.web-1   local

$ xec run <tab>
deploy   migrate
```

在项目目录之外，或者配置文件无法解析时，补全不会返回任何候选项，也不会报错：按下 Tab 却往命令行里打印一堆堆栈跟踪，远比什么都不显示更糟糕。

## 相关命令 {#related-commands}

- [config](config.md) - 补全所使用的目标与任务名称的来源
