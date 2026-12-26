---
sidebar_position: 2
sidebar_label: "快速开始"
title: "快速开始"
description: "运行脚本、定义任务、检查配置以及选择目标"
slug: "/zh/docs/introduction/quick-start"
locale: "zh"
canonicalId: "introduction/quick-start"
canonicalSha256: "1afbd2f5f3c82993"
---

# 快速开始 {#quick-start}

请使用 Node.js 22.18.0 或更高版本。如果只需要运行单条现有命令，安装 Xec 后可直接前往[任务示例](#project-configuration)。下面的脚本展示了如何读取参数并处理命令的输出。

## 在项目中安装 {#installation}

为 npm 或 pnpm 12 设置[项目 registry](./installation.md#project-installation)。公开安装无需令牌。请在包含 `package.json` 的目录中运行 npm 命令。

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
```

请提交项目 registry 设置、清单文件和锁文件。下面的示例使用 `npx xec` 运行本地 CLI。使用 pnpm 时，请改用 `pnpm exec xec`。

## 运行脚本 {#execute-a-script}

创建 `inspect.ts`：

```typescript
/// <reference types="@xec-sh/cli/globals" />

const label = args[0] ?? 'local';
const version = await $`node --version`.text();
console.log({ label, version });
```

```bash
npx xec run inspect.ts workstation
```

Xec 会提供 `$`、`args` 及其他已文档化的脚本全局变量。类型引用帮助编辑器理解这些全局变量；它本身不会启动 Xec。如果你是在现有应用内运行代码，请从 `@xec-sh/core` 显式导入 `$`。

当工作流需要数据解析、类型化输入、分支控制或 `try`/`finally` 时，请使用 TypeScript。由 Xec 加载的文件会以 CLI 进程的权限运行；它并不处于沙盒中。

## 为重复工作命名 {#project-configuration}

创建 `.xec/config.yaml`：

```yaml
version: "1.0"
name: first-xec-project

tasks:
  check-node:
    description: Report the local Node.js version
    command: node --version

  greet:
    description: Greet a named operator
    params:
      - name: name
        type: string
        default: engineer
    env:
      GREETING: "Hello, ${params.name}"
    command: node -e "console.log(process.env.GREETING)"

  check:
    description: Run the project checks in order
    steps:
      - name: Node version
        task: check-node
      - name: Greeting
        task: greet
```

```bash
npx xec inspect tasks
npx xec inspect tasks check --explain
npx xec run check
npx xec run greet -p name=Ada
```

`check-node`、`greet` 和 `check` 属于当前项目。`xec run` 是运行它们的内置命令。问候语通过环境变量传递，而不是直接拼接进 shell 命令。Xec 0.13.10 还会通过 Core 的参数转义机制传递受支持的 YAML 命令替换。请确保编写的配置受信任：其中的字面量命令和脚本都是可执行代码。

## 选择目标 {#working-with-different-environments}

对于现有的 SSH 服务器，在同一配置中扩展以下内容：

```yaml
targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      hostKeyChecking: strict
```

在使用严格模式前，请通过你的 SSH 信任流程验证并记录服务器的主机密钥。然后运行：

```bash
npx xec inspect targets
npx xec on hosts.build "node --version"
```

对于现有的 Docker 容器或 Kubernetes Pod，对应的内置命令分别是：

```bash
npx xec in containers.app "node --version"
npx xec in pods.api "node --version"
```

最后这两条命令需要匹配的目标定义和正在运行的资源。Xec 不会仅仅因为命令行中出现了某个名称就创建应用或在目标中安装 Node。

## 显式处理结果 {#error-handling}

在 Xec 脚本中：

```typescript
/// <reference types="@xec-sh/cli/globals" />

const result = await $`node -e "process.exit(3)"`.nothrow();
if (!result.ok) {
  console.error(`The check exited with ${result.exitCode}`);
}
```

命令在非零退出时默认会拒绝（抛出错误）。`.nothrow()` 允许你检查已完成的命令结果；传输失败以及不确定的远程完成状态仍需要各自的处理逻辑。切勿仅仅因为调用方丢失了响应就重复执行会改变状态的命令。

## 扩展项目接口 {#creating-custom-commands}

当操作人员需要结构化选项、上下文帮助或确认提示时，请选择[动态命令](../commands/custom/creating-commands.md)。将实现保留在可复用的函数中，并在步骤需要显式依赖图时使用 [Ops 流水线](../ops/pipeline.md)。这两者都不需要额外的 shell 运行器。

`--dry-run` 针对所选命令生效。在 0.13.10 中，脚本和任务预览不会执行程序。需要执行可执行值的配置在预览期间会被拒绝。预览无法证明连通性、服务健康状况或最终结果；参见 [`run` 契约](../commands/built-in/run.md)。

## 另请参阅 {#see-also}

- [你的第一个自动化](../guides/automation/first-automation.md) 运行一个无人值守的目录测试。
- [设计项目工作流](../guides/automation/workflow-design.md) 添加一个带类型化选项的 Ops 检查。
- [核心概念](./core-concepts.md)：执行、目标与所有权。
- [配置](../configuration/overview.md)：文件、配置档和变量。
- [任务](../configuration/tasks/overview.md)：受支持的任务行为与限制。
- [`run` 参考](../commands/built-in/run.md)：参数与执行模式。
