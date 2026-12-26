---
title: "配置文件结构"
description: "配置字段、来源优先级与已实现的运行时边界"
slug: "/zh/docs/configuration/config-file"
locale: "zh"
canonicalId: "configuration/config-file"
canonicalSha256: "609d5eb3fbf64b4f"
---

# 配置文件结构 {#configuration-file-structure}

项目配置文件用于描述可复用的值、执行目标与任务。格式版本为 `version: '1.0'`，与已安装的 Xec 包版本相互独立。`name` 和 `description` 为可选元数据。

## 文件位置 {#file-location}

从当前工作目录开始，查找逻辑会优先选择包含 `.xec/config.yaml` 或 `.xec/config.yml` 的最近祖先目录，其次是包含 `workspaces` 的最近 `package.json` 所在目录，再次是最近的 `.git` 根目录。如果均未找到，则回退到当前工作目录。

在选定的根目录中，`.xec/config.yaml` 和 `.xec/config.yml` 的优先级高于根目录下的 `xec.yaml` 和 `xec.yml`。如果当前工作目录不同于该根目录，则会先检查工作目录中的 `.xec` 候选文件，再检查根目录下的文件。最终只会使用最先找到的那个项目配置文件；这些候选文件不会全部合并。

```bash
pnpm exec xec config validate
pnpm exec xec config --config .xec/preview.yaml validate
```

对于支持 `--config` 选项的命令，显式传入 `--config` 会替代项目自动发现。而 `XEC_CONFIG` 则会在已发现的配置之上叠加一个更高优先级的文件。两者都不会移除全局、环境变量或 profile 配置层。

## 根结构 {#root-structure}

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example
targets:
  local:
    type: local
tasks:
  runtime:
    command: node --version
profiles:
  staging:
    vars:
      app:
        name: example-staging
```

### 文件格式 {#file-format}

请使用 UTF-8 编码的 YAML，并为必须保持为字符串的值加上引号。使用两个空格缩进可以使映射更易读。请避免重复的映射键：它们无法表示相互独立的配置层。

## 变量 {#variables-section}

变量是可复用的配置数据，支持字符串、数字、布尔值、数组和嵌套对象。

### 插值 {#variable-interpolation}

| 引用 | 含义 |
| --- | --- |
| `${vars.app.name}` 或 `${app.name}` | 配置变量 |
| `${env.HOME}` | 进程环境变量 |
| `${env.DEPLOY_ENV:staging}` | 带字面量回退值的环境变量 |
| `${params.message}` | 任务参数，在当次调用时解析 |
| `${secrets.api_key}` 或 `${secret:api_key}` | 来自所选密钥提供程序的值 |
| `${cmd:git rev-parse --short HEAD}` | 配置加载时执行的 Shell 命令的去首尾空白标准输出 |

回退分隔符是 `:`，而不是 Bash 的 `:-`。未解析的引用会直接失败，而不会静默替换为空值。请勿将配置变量命名为 `env`、`params`、`cmd` 或 `secret`，这些都是保留命名空间。

### 命令替换 {#command-substitution}

命令引用属于可执行配置。在加载之前，请先审阅确切的文件内容并通过[配置信任](../commands/built-in/config.md#configuration-trust)进行批准。命令执行失败会导致配置加载失败。通过 `ConfigurationManager` 保存配置时，会保留原始模板，而不会将解析后的密钥或标准输出写入磁盘。

当前源码将参数、环境变量覆盖、密钥以及命令的标准输出视为终端数据，不会将其作为新模板进行递归求值。这项安全修复比已发布的 0.12.0 版本更新。在升级之前，请勿将不可信的值传入插值后的 Shell 命令定义中。

## 目标 {#targets-section}

```yaml
targets:
  defaults:
    timeout: 30000
  local:
    type: local
  hosts:
    staging:
      host: staging.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
      hostKeyChecking: strict
  containers:
    worker:
      container: existing-worker
  pods:
    api:
      namespace: staging
      selector: app=api
```

这些只是声明；此示例不会创建主机、容器或 Pod。当另一个目标可能具有相同的短名称时，请使用限定引用，例如 `hosts.staging`。对于 SSH 配置，字段名是 `user`；而编程式的 Core API 使用 `username`。连接前请核验已验证的主机密钥。

请将执行截止时间放在 `targets.defaults.timeout` 或具体任务中。不存在根级的 `timeout` 或 `XEC_TIMEOUT` 执行设置。适配器特定的默认值属于 `targets.defaults.ssh`、`.docker` 或 `.kubernetes` 下；请参阅[目标参考](./targets/overview.md)了解它们支持的字段。

## 任务 {#tasks-section}

```yaml
tasks:
  runtime:
    command: node --version
  message:
    params:
      - name: text
        type: string
        default: Ready
    env:
      MESSAGE: ${params.text}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: message
        args:
          text: Checks completed
```

一个任务可使用单个命令、单个脚本或一个步骤列表。步骤可以运行命令、脚本或其他具名任务。不应从任意 YAML 键去推断未受支持的功能：配置任务执行器并未实现定时调度、任务缓存、事件钩子和自动回滚。当前源码会显式拒绝这些以往曾被接受的声明。

关于任务与步骤默认值、扇出、取消和失败策略的详细信息，请参阅[任务指南](./tasks/simple-tasks.md)。脚本可以通过 Ops 实现更丰富的编排工作流。恢复命令本身并不证明恢复已经成功；在报告成功之前，请验证后置条件。

## Profiles {#profiles-section}

```yaml
profiles:
  base:
    vars:
      environment: development
  staging:
    extends: base
    vars:
      environment: staging
    targets:
      local:
        type: local
        env:
          NODE_ENV: ${vars.environment}
```

Profile 用于覆盖 `vars` 和 `targets`。你可以通过 `XEC_PROFILE=staging`、程序库的 `profile` 选项，或通过 CLI 命令声明的 `--profile` 选项来选择某个 Profile。它并不是一个通用的根标志；`xec run` 使用的是 `XEC_PROFILE`。独立的 `.xec/profiles/staging.yaml` 文件直接包含 Profile 主体，不需要外层的 `profiles:` 包装键。被继承的 Profile 必须存在，并保持显式的继承关系。

## 命令默认选项 {#commands-section}

```yaml
commands:
  on:
    parallel: true
    maxConcurrent: 4
  logs:
    tail: 100
  docker:
    service:
      redis:
        port: '16379'
```

当前源码会针对解析 CLI 的同一棵 Commander 选项树来校验这些配置。请使用规范的命令名称（使用 `copy` 而非 `cp`）、驼峰命名的选项名称以及真实的嵌套子命令名称。配置的值会覆盖解析器默认值；而显式的 CLI 参数值（包括 `false`、`0` 和空字符串）优先级最高。未知的键会在所属操作启动前直接报错。

读取此配置节的命令包括 `on`、`in`、`copy`、`forward`、`watch`、`logs` 和 `docker`。诸如 `config`、`profile`、`dryRun` 和 `output` 等调用控制选项必须在命令行上指定。不存在 `commands.defaults` 通配配置。这些优先级和校验修复尚未包含在 npm 的 0.12.0 版本中；使用该版本时，请显式传递关键选项并验证实际生效的行为。

## 脚本 {#scripts-section}

现有架构中包含 `scripts.env`、`scripts.globals` 和 `scripts.sandbox`，但脚本加载器并未实现这些控制机制。`profile.env` 同样会输入到 `scripts.env` 中，因此也不是配置进程的可靠方式。请勿将它们中的任何一个用作安全边界。

请在脚本内部或任务/目标的 `env` 映射中显式设置进程环境变量，并显式导入模块。如需隔离，请使用实际的容器或其他执行边界，并验证其限制是否生效。

## 密钥 (Secrets) {#secrets-section}

```yaml
secrets:
  provider: env
```

已实现的提供程序包括 `local`、`env` 和 `git`。环境变量提供程序默认读取 `SECRET_*` 变量。本地提供程序用于存储加密密钥；请通过 [secrets 命令](../commands/built-in/secrets.md)配置其存储。诸如 `vault`、`aws-secrets`、`1password` 和 `dotenv` 等声明名称目前尚无实现，会被拒绝。

提供程序配置会在常规变量插值之前选定；请勿假设提供程序配置内部的 `${...}` 表达式已经被解析。请向提供程序传入其 API 所需的具体配置。

## 不支持的扩展 {#extensions-section}

已发布的 0.12.0 版本曾接受 `extensions` 数组，但并未从中加载任何内容。当前源码已移除该架构，并在初始化或命令替换之前拒绝该键。请将原生命令放在 `.xec/commands/` 中，在脚本中正常导入包，或直接声明任务。Xec 没有扩展清单或扩展安装生命周期。

## 配置优先级 {#configuration-precedence}

| 优先级（从低到高） | 来源 |
| --- | --- |
| 1 | 内置基准配置 |
| 2 | 全局配置 |
| 3 | 项目文件或显式 `--config` 文件 |
| 4 | 附加的 `XEC_CONFIG` 文件 |
| 5 | `XEC_*` 基于路径的覆盖项 |
| 6 | 当前激活的 Profile |

例如，`XEC_VARS_APP_NAME=web` 会在 `vars.app.name` 处写入字符串 `web`。所有下划线均用于分隔路径组件，因此该机制无法在键名中拼出字面下划线。任务参数是独立的调用数据。当前源码还会拒绝通过环境变量路径而非经过审阅的配置文件提供的可执行任务/Profile 定义。

## 校验 {#schema-validation}

```bash
pnpm exec xec config --output json validate
pnpm exec xec config doctor --dry-run
```

CLI 会检查配置文件及原生命令默认选项的架构，但它不能证明远程访问可用、脚本正确或部署健康。`doctor` 属于显式编辑操作：在应用前请先审阅其建议的更改。不存在从臆测旧版配置格式进行自动迁移的承诺。

## 另请参阅 {#see-also}

- [配置概览](./overview.md)
- [配置 CLI](../commands/built-in/config.md)
- [变量](./variables/overview.md)
- [任务](./tasks/simple-tasks.md)
- [目标](./targets/overview.md)
