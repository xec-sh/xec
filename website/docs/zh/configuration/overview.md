---
title: "配置概览"
description: "确定哪些内容属于配置、脚本和原生项目命令"
slug: "/zh/docs/configuration/overview"
locale: "zh"
canonicalId: "configuration/overview"
canonicalSha256: "2e91938c2dfdb1e8"
---

# 配置概览 {#configuration-overview}

使用 `.xec/config.yaml` 来命名执行目标、编排可复用的任务以及选择特定环境的值。将带分支判断的应用逻辑保留在 TypeScript 脚本中。当某个操作需要经过校验的选项、自动生成的帮助信息以及清晰的操作员接口时，请为其创建独立的原生项目命令。

配置用于描述要执行的命令。它不会持续协调基础设施、自动推导回滚流程，也不会证明远程部署已经完成。部署工作流必须自行定义这些操作并验证其结果。由 Omnitron 托管的应用生命周期归 Omnitron 所有。

## 从一个可运行的任务开始 {#quick-start-example}

在已[固定版本安装 CLI](../introduction/installation.md) 的项目中创建 `.xec/config.yaml`：

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example

tasks:
  runtime:
    description: Inspect the local Node runtime
    command: node --version
  hello:
    params:
      - name: message
        type: string
        default: Hello from Xec
    env:
      MESSAGE: ${params.message}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: hello
```

```bash
pnpm exec xec config validate
pnpm exec xec run check
pnpm exec xec run hello --message 'A message with spaces'
```

前两个任务是相互独立的操作。`check` 按顺序编排它们；除非任务显式声明了其他策略，否则任意一步失败都会中止整个序列。其中的消息属于进程数据，而不是 shell 程序文本片段。

## 为每类关注点选择归属 {#key-concepts}

| 关注点 | 配置或 API |
| --- | --- |
| 命令在何处执行 | `targets` 与任务的 `target` |
| 重复命令或有序步骤 | `tasks` |
| 任务间共享的值 | `vars` |
| 命名环境覆盖 | `profiles` |
| 凭据 | 已实现的密钥提供方与密钥引用 |
| 已有 CLI 命令的默认值 | `commands.<canonical-name>` |
| 分支逻辑、类型化数据、自定义恢复 | `.xec/scripts/*.ts` 与 Core/Ops API |
| 项目专属的操作员接口 | `.xec/commands/*.ts` 或 `.js` |

脚本在本地运行；其中的 `$` 调用会选择本地或远程执行引擎。加载一个脚本并不等价于将其完整的 JavaScript 运行时上传到目标端。Xec 可以调用 Turbo 来利用现有的包依赖图和构建缓存；YAML 任务不会取代 Turbo 的包依赖图。

## 配置层级 {#configuration-hierarchy}

配置管理器按优先级从低到高合并以下来源：

1. 共享内置基线配置。
2. 全局 `~/.xec/config.yaml` 或 `$XEC_HOME_DIR/config.yaml`。
3. 自动发现的项目配置文件，或由受支持的 `--config` 选项显式指定的文件。
4. 由 `XEC_CONFIG` 指定的额外配置文件。
5. 基于路径的 `XEC_*` 环境变量覆盖。
6. 选中的配置档（profile），包括其继承的值。

对象会递归合并，而数组则会直接替换。任务参数仅针对单次调用提供，并拥有独立的 `${params.name}` 命名空间，它们不属于第七层配置。

环境变量覆盖中的每一个下划线都会分隔一个路径段：`XEC_VARS_APP_NAME=service` 设置的是 `vars.app.name`，而不是 `vars.app_name`。来自该来源的值均为字符串。配置档的优先级高于环境变量层，因此它可以再次覆盖该值。

## 组织项目结构 {#file-structure}

:::filetree{title="项目自动化"}
- `.xec/`
  - `config.yaml` — 目标、任务和可复用值
  - `profiles/`
    - `staging.yaml` — 可选的独立配置档
  - `scripts/`
    - `check.ts` — 类型化编排脚本
  - `commands/`
    - `deploy.ts` — 原生命令注册与实现
- `package.json` — 固定版本的 Xec 依赖与常用任务别名
- `pnpm-lock.yaml` — 精确的依赖解析锁定
:::

请将配置文件和锁文件提交到版本控制中。凭据应保存在密钥提供方或进程环境变量中，切勿写在示例、任务参数或源码控制中。

## 执行前进行校验 {#configuration-validation}

```bash
pnpm exec xec config validate
pnpm exec xec config tasks validate
pnpm exec xec inspect tasks
```

校验可以检测配置与任务定义中的错误，但不会连接到每一个声明的主机、验证远程权限或执行每一个脚本。通过模式检查仅是准备阶段的证据，不能作为部署凭证。

`${cmd:...}` 会在加载配置期间执行代码，因此要求对所审查的文件完全信任。当某项观测操作可能较慢、可能失败或会产生副作用时，请优先使用字面量配置并配合显式任务。

:::note 版本范围
本指南针对 Xec 0.13.0 编写。命令默认值使用已注册的 CLI 模式，`doctor` 会校验建议的变更，脚手架则会生成受支持的任务与配置档。关于加载器留存的局限性以及显式严格检查方法，请参阅[配置校验](./advanced/validation.md)。
:::

## 另请参阅 {#see-also}

- [配置文件参考](./config-file.md)
- [目标](./targets/overview.md)
- [任务](./tasks/simple-tasks.md)
- [配置档](./profiles/overview.md)
- [原生项目命令](../commands/custom/creating-commands.md)
