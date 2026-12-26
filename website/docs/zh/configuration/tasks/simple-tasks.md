---
sidebar_label: "简单任务"
title: "命令与脚本任务"
description: "配置带有显式参数、目标及执行默认值的单个命令或脚本任务"
slug: "/zh/docs/configuration/tasks/simple-tasks"
locale: "zh"
canonicalId: "configuration/tasks/simple-tasks"
canonicalSha256: "158e017b0ada8b91"
---

# 简单任务 {#simple-tasks}

简单任务用于声明单个 Shell 命令或单个脚本文件。当现有工具已经具备所需行为时，请优先使用命令任务；当操作需要类型化数据、条件分支或显式恢复逻辑时，请使用脚本任务。

此处描述的安全性与继承修复已包含在 **Xec 0.13.0** 中。在已安装版本上使用参数或 dry-run 功能之前，请先阅读[已发布的 0.12.0 边界说明](./overview.md#version-boundary)。

## 命令任务 {#command-tasks}

```yaml
version: "1.0"
tasks:
  version: node --version
  types:
    description: Type-check the current project
    command: pnpm typecheck
```

```bash
pnpm exec xec run types
```

`command` 是受信任的 Shell 源码。管道和重定向等操作符属于该源码本身；而在加固后的执行器中，包含 `|`、`;` 或 `$()` 的参数不会获得相同的 Shell 权限。对于任意程序参数，脚本可以使用 Core 的 `shell: false` API。

## 任务属性 {#task-properties}

| 属性 | 契约说明 |
| --- | --- |
| `description` | 在任务检查时显示的帮助文本 |
| `command` 或 `script` | 二选一，只能指定一种可执行形式 |
| `target` | 一个已配置或可解析的目标引用 |
| `targets` | 仅限命令任务使用的多个互不相同的目标引用 |
| `maxConcurrent` | 限制命令扇出（fan-out）并发数的正整数；默认为 8 |
| `workdir` | 命令在其执行目标上的工作目录 |
| `env` | 显式转发给该目标的环境变量 |
| `timeout` | 每个命令的超时时间，可为毫秒数或 `ms`/`s`/`m`/`h` 字符串；设为 0 表示禁用截止时间 |
| `params` | 命名参数定义与校验规则 |
| `private` | 从常规列表中隐藏；不会限制执行 |

除非调用方、任务、目标或执行器默认值另有指定，否则兜底命令超时时间为 60 秒。任务定义中的无单位数字字符串表示毫秒；使用带明确单位的字符串更便于配置审查。

## 目标指定 {#target-specification}

```yaml
version: "1.0"
targets:
  hosts:
    staging:
      host: staging.example.net
      user: deploy
tasks:
  status:
    target: hosts.staging
    workdir: /srv/project
    timeout: 10s
    command: git status --short
```

目标引用仅选择命令运行的位置。它不会将本地代码检出到该机器上、安装依赖或授予访问权限。SSH 会遵循其声明的主机密钥和认证策略。

对于多台机器，`targets` 是一个显式引用列表，而不是通配符字符串：

```yaml
version: "1.0"
tasks:
  versions:
    targets: [hosts.staging, hosts.test]
    maxConcurrent: 2
    command: node --version
```

所引用的所有主机都必须存在于项目配置中。所有目标会在执行开始前完成解析。即使其中一个目标失败，已启动的操作仍会被等待完成；部分扇出失败将整体报告为失败。如需针对每个目标分别执行恢复逻辑，请拆分为独立的任务。

## 环境变量 {#environment-variables}

```yaml
version: "1.0"
tasks:
  check:
    command: node --version
    env:
      NODE_ENV: test
    workdir: .
    timeout: 30s
```

环境变量的优先级从低到高依次为：目标、任务、步骤，最后是显式调用方环境。本地 `process.env` 可用于 `${env.NAME}` 插值解析，但不会自动复制到 SSH 主机、容器或 Pod 中。请仅提供远程操作真正需要的值。凭据不应出现在命令行参数或示例中。

## 参数 {#parameters}

```yaml
version: "1.0"
tasks:
  report:
    params:
      - name: format
        type: enum
        values: [text, json]
        default: text
      - name: limit
        type: number
        min: 1
        max: 100
        default: 20
    command: node tools/report.js --format ${params.format} --limit ${params.limit}
```

`tools/report.js` 是项目自身的报告程序；Xec 并不自带该程序。

```bash
pnpm exec xec run report --format json --limit 10
pnpm exec xec run report -p format=json -p limit=10
```

参数校验支持 `string`、`number`、`boolean`、`array` 和 `enum` 类型，并支持字符串正则模式、数值上下界、数组元素/数量限制、必填参数及默认值。任务参数是命名的。带点号的 CLI 参数名会被视为字面键名，而不会自动构建嵌套对象；当程序需要结构化输入时，请传入 JSON 值。

## 脚本任务 {#script-tasks}

`script` 的值指向一个文件，不能包含内联 JavaScript 代码：

```yaml
version: "1.0"
tasks:
  report:
    description: Collect a project report
    script: .xec/scripts/report.ts
```

该文件会通过脚本加载器在本地 Xec 进程中运行。在任务脚本中，`$target` 提供所选目标及命令默认值，而普通 `$` 仍然是常规的 Core 执行引擎。JavaScript 文件系统调用和 HTTP 请求依然在本地运行。

`workdir`、`env` 和 `timeout` 用于配置通过 `$target` 执行的命令；它们不会修改整个进程的状态，也不会限制脚本自身的 CPU、定时器或网络调用。对于需要强制进程级截止时间的程序，请将其放在命令任务后面运行。

## 错误处理 {#error-handling}

非零的命令退出码会导致任务失败，并保留原始退出码。任务级的 `onError.command` 可以运行显式清理命令；`onError.emit` 会为 API 订阅者触发一个本地执行器事件，但它不是外部事件代理。在加固后的 `main` 中，`onSuccess` 下的相同字段会在成功完成后运行。

原始失败信息会保持可见。如果其错误处理程序也失败，两个原因都会被保留。配置错误不会触发错误处理程序。不要将通用的清理命令当作部分完成的部署已回滚的证明。

## 另请参阅 {#see-also}

- [任务契约与发布边界](./overview.md)
- [多步骤任务](./multi-step-tasks.md)
- [配置插值](../variables/overview.md)
- [Core 模板字面量](../../core/execution-engine/template-literals.md)
