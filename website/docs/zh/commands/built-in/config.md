---
title: "config"
description: "查看与编辑项目配置、目标、变量和任务"
slug: "/zh/docs/commands/built-in/config"
locale: "zh"
canonicalId: "commands/built-in/config"
canonicalSha256: "213c8db2cf57f69c"
---

# config {#config}

`xec config` 通过命令执行时使用的同一套加载器、Schema 和目标定义来编辑项目配置。修改会保留项目文件中的注释以及无关设置。

```bash
xec config [command]
xec conf [command]
xec cfg [command]
```

## 读取配置 {#read-configuration}

```bash
xec config list
xec config list --path targets
xec config list --output json
xec config get targets.hosts.staging.host
xec config view --defaults
```

`list` 读取已解析的配置。`--path` 用于选择嵌套的子树。`list` 同样支持 `--json`。`get` 使用点号表示法选择单个值。`view --defaults` 会在人类可读视图中区分继承的默认值。

## 编辑值 {#edit-values}

```bash
xec config set name example
xec config set vars.REGION eu-west-1
xec config set targets.hosts.staging.port 2222 --json
xec config set vars.FEATURES '["search","reports"]' --json
xec config unset vars.OLD_REGION
```

除非通过 `--json` 解析 JSON 值，否则值均保持为字符串。`set` 和 `unset` 支持 `--dry-run`，用于在保留原文件不变的情况下显示拟议更改。编辑操作会修改项目文档，并保留原有来源中的继承配置。

```bash
xec config set vars.REGION eu-central-1 --dry-run
xec config --dry-run unset vars.OLD_REGION
```

## 交互式编辑 {#interactive-editing}

在终端中运行 `xec config` 可浏览目标、变量、任务、默认值以及自定义设置。交互式编辑器使用 Kit 提示组件。取消操作会在提交更改前终止当前编辑。

交互式命令要求同时具备终端输入与输出。CI、重定向输入、`--quiet` 以及机器输出模式对于支持这些操作的功能需要显式传入参数。

## 目标 {#targets}

```bash
xec config targets list
xec config targets add
xec config targets edit hosts.staging
xec config targets delete hosts.staging
xec config targets delete hosts.staging --force
```

`add` 会提示输入 SSH 主机、Docker 容器或 Kubernetes Pod 及其连接设置。`edit` 打开指定的定义。限定标识符（例如 `hosts.staging` 或 `containers.worker`）可精确选择对应条目；当裸名称能唯一标识一个定义时也同样支持。

`delete` 会请求确认。`--force` 用于自动化场景下显式确认删除指定定义。`add`、`edit` 和 `delete` 均支持 `--dry-run`。

## 变量 {#variables}

```bash
xec config vars list
xec config vars set REGION eu-west-1
xec config vars set EMPTY ''
xec config vars set REGION
xec config vars delete REGION --force
xec config vars import .env.local
xec config vars export .env.export
```

向 `vars set` 提供值会直接写入该值，包括空字符串；省略值则会打开提示框输入。变量名使用大写字母、数字和下划线，且以字母或下划线开头。

`import` 从指定的 `.env` 文件读取赋值。`export` 将当前变量写入指定文件。存储的 `$secret:` 引用会以注释形式输出，引导读者使用 `xec secrets get`。

`vars delete` 在终端中需要确认，除非提供了 `--force`。`set`、`delete` 和 `import` 均支持 `--dry-run`。

## 任务 {#tasks}

```bash
xec config tasks list
xec config tasks view build
xec config tasks create
xec config tasks validate
xec config tasks delete build --force
```

`view` 显示指定任务。`create` 打开交互式定义编辑器。`validate` 检查执行器支持的任务形式。`delete` 确认删除精确指定的任务，自动化场景可使用 `--force`。`create` 和 `delete` 支持 `--dry-run`。

## 默认值 {#defaults}

```bash
xec config defaults view
xec config defaults ssh
xec config defaults docker
xec config defaults k8s
xec config defaults commands
```

这四个编辑器会在完整提示流程成功后写入目标或命令默认值，且各自均支持 `--dry-run`。常规文件可以保持默认值隐式不写；如需无人值守地显式更改，请使用 `config set`。

当前源码从已注册的原生命令选项和子命令推导命令默认值编辑器，不再声明不存在的 `exec`、`sync` 或仅作别名的 `cp` Schema，并拒绝未知键和仅限单次调用的控制项。此更改比已发布的 0.12.0 版本更新。

## 验证与诊断 {#validation-and-doctor}

```bash
xec config validate
xec config doctor --dry-run
xec config doctor
xec config doctor --defaults
```

`validate` 会加载配置并报告 Schema、目标和任务定义问题。验证错误会产生非零退出状态。`validate --output json` 返回一个包含 `valid`、`errors` 和 `warnings` 的文档。`doctor --output json` 会在一个文档中同时包含其修改内容和验证结果。

`doctor` 会规范化配置版本并建议补充缺失的项目元数据。在当前源码中，它会在写入任何修复前验证完整的拟议候选配置；无效的原生命令选项同样会阻止写入。`--dry-run` 会验证并预览该候选配置而不保存。`--defaults` 会添加共享基线（`version: '1.0'` 与本地目标），而不是另起一份包含所有 CLI 或适配器默认值的清单。

这些验证与默认值修正比 npm 0.12.0 版本更新。在该版本上，请审阅拟议的编辑并在编辑后运行显式验证。元数据是可选的，而且 Kubernetes 目标在没有显式 Pod 名称时，完全可以通过标签来合法选择 Pod。

## 配置信任 {#configuration-trust}

包含命令替换的配置在加载期间可能会执行代码。授权批准与所审查的文件内容绑定。

```bash
xec config trust
xec config trust --list
xec config trust --revoke
```

`trust` 会查找最近的 `.xec/config.yaml` 或 `.xec/config.yml`，在不加载其命令的情况下请求批准。`--list` 显示现有的批准记录。`--revoke` 移除所选项目配置的批准记录。

## 相关指南 {#related-guides}

- [配置文件](../../configuration/config-file.md)
- [配置验证](../../configuration/advanced/validation.md)
- [Inspect](./inspect.md)
- [Secrets](./secrets.md)
