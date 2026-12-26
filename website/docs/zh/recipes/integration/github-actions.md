---
title: "GitHub Actions 集成"
description: "在 GitHub 运行器上引导锁定的 Xec 项目并调用与本地相同的验证任务。"
slug: "/zh/docs/recipes/integration/github-actions"
locale: "zh"
canonicalId: "recipes/integration/github-actions"
canonicalSha256: "e07200996bef6dec"
source_files:
  - .github/actions/setup-pnpm/action.yml
  - .github/actions/setup-pnpm/setup.mjs
  - .github/workflows/test.yml
  - .xec/commands/verify.ts
  - apps/xec/src/commands/run.ts
---

# GitHub Actions 集成 {#github-actions-integration}

## 问题 {#problem}

如果工作流单独维护另一套检查清单，添加到开发者本地命令中的测试就可能在 CI 中遗漏。应当为作业提供单一的项目入口点，并将运行器配置保留在 GitHub Actions 中。

## 解决方案 {#solution}

使用已提交的 `.xec/config.yaml` 管理检查项，并对 `@xec-sh/cli` 使用锁定的开发依赖。这样一来，Pull Request 就能在只读仓库访问权限且无需发布凭据的情况下运行相同的代码。

## 快速示例 {#quick-example}

从 [`ci` 任务](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)开始。在检出代码并完成锁定安装后，在单一步骤中调用它。

```yaml
- name: Verify the checkout
  run: pnpm exec xec run ci
```

`ci` 是项目的任务名称。在具有强类型验证命令的仓库中，请改用其声明的接口。例如，Xec 仓库本身使用 `pnpm exec xec verify --ci` 执行自动化检查。

## 完整 GitHub Actions 方案 {#complete-github-actions-recipes}

### Xec Action 设置 {#xec-action-setup}

[setup-pnpm action](https://github.com/xec-sh/xec/tree/main/.github/actions/setup-pnpm) 在安装 Xec 之前使用 Node 内置模块运行。它会从检出的项目 `package.json` 中读取确切的 `packageManager` 版本，并要求 `pnpm-lock.yaml` 第一个文档中存在匹配的条目。Action 会根据运行器的平台和架构选择 `@pnpm/exe.*` 压缩包，从 `https://registry.omnitron.dev/` 匿名下载，在解压前校验 SHA-512，并检查可执行文件的版本。

请先运行 `actions/setup-node`。省略仓库源凭据，并在**下一个**步骤中运行锁定安装，以便其能看到新的 `PATH` 和隔离的 npm 配置。对于 Linux 上的原生依赖项，请在 `with` 下设置 `node-gyp: 'true'`，以使用随所选 Node 运行时附带的 shim 和头文件。其他平台会忽略此选项。

该示例使用的是来自经过审查的 Xec 提交的 action。你可以直接复用它，而无需向自己的仓库复制任何脚本。在 Xec 本身中，工作流使用 `./.github/actions/setup-pnpm` 来测试当前检出的修订版。启用工作流前，请先配置[源访问](../../introduction/installation.md#project-installation)并提交锁文件。

### 完整 CI/CD 工作流 {#complete-cicd-workflow}

将其保存为包含 `ci` 任务的项目的 `.github/workflows/ci.yml`。此作业负责验证。请将部署保留在受保护的作业中，并消费来自经过审查提交的已验收产物。

```yaml
name: Verify project
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    strategy:
      fail-fast: false
      matrix:
        node: ['22.23.4', '24.13.0']
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version: ${{ matrix.node }}
          package-manager-cache: false
      - uses: xec-sh/xec/.github/actions/setup-pnpm@e35983cf7c5ac9a5758e99f61207b5c2121bbdf6
      - name: Install dependencies
        run: pnpm install --frozen-lockfile
      - name: Verify the checkout
        run: pnpm exec xec run ci
```

该示例锁定了 action 的修订版本。随着项目受支持运行时的变化，请同步审查这些版本锁定与 Node 矩阵。

### 用于 CI/CD 的 Xec 脚本 {#xec-scripts-for-cicd}

当任务需要强类型选项或结构化输出时，请在 `.xec/commands/` 中注册命令。让命令自行负责参数校验、步骤顺序、超时截止时间和失败传播。在作业中使用之前，请先检查其生成的帮助信息。如果项目实现了相应选项，自动化命令还可以在不实际执行的情况下报告执行计划。

### 矩阵测试 {#matrix-testing}

每个矩阵作业都在各自的运行时上安装锁定的依赖图。设置 `fail-fast: false` 后，即使较旧 Node 版本的作业失败，较新 Node 版本的作业仍可继续完成。请在产物名称中包含运行时和平台信息。对于发布批次，应只保留一个指定生产者，以免不同运行发布相互竞争的字节产物。

### 可复用工作流 {#reusable-workflows}

当多个项目使用相同的契约时，可通过 `workflow_call` 共享运行器配置。保持执行的命令固定，仅传递受约束的输入（例如受支持的运行时版本）。避免接收任意 shell 文本或转发调用方的全部 secrets。

## 使用示例 {#usage-examples}

在已有锁定版 pnpm 的环境中，在相同 Node 版本的干净检出目录中复现失败的矩阵作业。

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

预览有助于检查执行顺序。只有最后一次调用才会实际运行检查。在此示例中，`pnpm exec xec run ci:unit` 用于隔离运行单元测试。

## 最佳实践 {#best-practices}

将特权发布与 Pull Request 隔离开来。如果发布需要 `main` 分支上的 `push` 成功，请在首次上传之前验证工作流、事件、分支、提交和结论。Ops 的[发布 API](../../ops/release.md) 为项目命令提供了共享的发布路径。PR 合并引用（merge ref）上的测试成功覆盖的是不同的源码标识。

## 故障排查 {#troubleshooting}

### 工作流调试 {#workflow-debugging}

| 现象 | 检查项 |
| --- | --- |
| 包管理器锁文件不匹配 | 确切的 `packageManager` 字段以及锁文件中的第一个 YAML 文档。 |
| 缺少 `pnpm` | 引导步骤、其退出状态，以及安装是否发生在后续步骤中。 |
| `Task 'ci' not found` | 检出目录、`.xec/config.yaml` 以及任务名称。 |
| 测试失败后作业仍报告成功 | 步骤错误处理、跳过条件以及命令是否正确传播了失败结果。 |

### 权限问题 {#permission-issues}

依赖安装期间出现读取失败时，需要检查源 URL、作用域配置以及请求的版本。公开的 Xec 包无需发布者令牌即可获取。若遇到产物或部署权限错误，请分别检查受影响的作业与受保护环境。

## 相关主题 {#related-topics}

- [CI/CD 流水线](../../guides/automation/ci-cd-pipelines.md)
- [项目命令](../../commands/custom/creating-commands.md)
- [部署自动化](../../guides/automation/deployment.md)
