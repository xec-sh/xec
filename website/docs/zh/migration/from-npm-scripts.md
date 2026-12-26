---
title: "从 npm 脚本迁移"
description: "将 npm 检查迁移到 Xec，同时保留命令顺序、失败行为与现有调用方。"
slug: "/zh/docs/migration/from-npm-scripts"
locale: "zh"
canonicalId: "migration/from-npm-scripts"
canonicalSha256: "47547b11547d092e"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
---

# 从 npm 脚本迁移到 Xec {#migrating-from-npm-scripts-to-xec}

## 概述 {#overview}

商店在测试结账流程之前需要先检查商品目录价格。价格异常必须立即中止运行。将这一决策迁入单个 Xec 任务中，同时在现有测试中保留这两条业务规则。

## 为什么要迁移？ {#why-migrate-to-xec}

### npm 脚本何时变得难以维护 {#limitations-of-npm-scripts}

假设 `package.json` 中包含以下脚本，且两个文件均已存在。

```json
{
  "scripts": {
    "check": "node --test test/catalog.test.mjs && node --test test/checkout.test.mjs"
  }
}
```

这条链条可以工作。但当 CI 使用不同的标志重复调用它，或另一位开发者添加了会掩盖退出状态的清理命令时，问题就会随之而来。

### Xec 带来的优势 {#xec-advantages}

任务为每个步骤赋予了名称、执行顺序和失败策略。CI 和开发者都可以从同一项目根目录检查并运行该任务。

## 选择迁移策略 {#migration-strategies}

### 保留现有调用方 {#strategy-1-gradual-migration}

[在本地安装 CLI](../introduction/installation.md#project-installation) 并提交锁文件。在通过与失败两种输入上分别对比新旧命令的表现。随后，将旧实现替换为[兼容别名](#compatibility-bridge)。

### 一次性切换所有调用方 {#strategy-2-full-migration}

如果项目掌控所有调用方，则可以同步更新 CI、开发者文档以及编辑器任务，并在同一次变更中移除旧脚本。

## 迁移常见模式 {#common-patterns-migration}

### 单条命令 {#1-simple-commands}

单个可执行文件可以直接填入任务的 `command` 字段。[你的第一个自动化](../guides/automation/first-automation.md)包含一个可以从空项目开始运行的完整目录测试示例。

### 按顺序执行的命令 {#2-sequential-commands}

对于商店场景，将两个步骤保存到 `.xec/config.yaml`。默认行为是按顺序执行，并在发生失败时停止剩余的常规步骤。

```yaml
version: '1.0'
tasks:
  check:
    description: Check catalog and checkout
    steps:
      - name: Catalog prices
        command: node --test test/catalog.test.mjs
      - name: Checkout rules
        command: node --test test/checkout.test.mjs
```

使用本地安装的 CLI。先预览步骤顺序，然后运行测试。

```bash
npm exec -- xec run check --dry-run
npm exec -- xec run check
```

将一条目录价格修改为无效值。第二个命令必须在结账测试开始之前失败。恢复价格后，确认两项测试均通过。

### 独立命令 {#3-parallel-commands}

对于互不依赖的步骤，可在任务上设置 `parallel: true` 和 `maxConcurrent`。商店的检查必须保持顺序执行，因为结账依赖有效的价格数据。

### 环境变量 {#4-environment-variables}

将共享设置移入任务级的 `env`。对单个命令使用步骤级的 `env`，例如 `env: { NODE_ENV: test }`。密钥请通过运行器提供。

### 生命周期钩子 {#5-prepost-hooks}

在切换调用方之前，先检查是否存在 `precheck` 和 `postcheck`。直接调用 Xec 会跳过 npm 的生命周期钩子。将必要的准备步骤移入前置步骤。对于失败后也必须运行的清理步骤，请使用 `alwaysRun: true`，并确保其能够容忍未完成的前置准备。

### 跨平台命令 {#6-cross-platform-commands}

在每个受支持的运行器上使用相同的可执行文件和参数。对于诸如 `cp` 或 `export` 等特定于 shell 的命令，请单独检查。

## 复杂工作流 {#complex-workflows}

### 构建与部署 {#build-and-deploy-pipeline}

当多项检查都依赖同一次构建时，请使用[流水线](../ops/pipeline.md)。在部署前先校验生成的产物。对于软件包发布，请遵循[发布工作流](../ops/release.md)，对通过验证的同一批归档文件执行恢复发布。

## 在 Monorepo 中使用 {#working-with-monorepos}

从工作区根目录运行任务。如果 Turbo 已经确定了哪些包必须先构建，只需调用一次其依赖图即可。构建依赖顺序继续保留在 `turbo.json` 中。

## 迁移检查清单 {#migration-checklist}

### 1. 记录基线 {#phase-1-setup}

记录工作目录、工具、输入、输出以及退出码。

### 2. 验证单条命令 {#phase-2-migrate-simple-scripts}

对比原 npm 脚本在已知失败和已知成功场景下的行为。

### 3. 验证执行顺序 {#phase-3-migrate-complex-workflows}

让前置步骤失败，验证依赖其结果的后续工作是否停止，且清理步骤是否执行。

### 4. 验证各运行环境 {#phase-4-migrate-environment-specific-scripts}

在干净的检出环境中通过 `npm ci` 和与 CI 相同的 Node 版本进行测试。

### 5. 切换调用方 {#phase-5-complete-migration}

搜索其余对 `npm run check` 的调用。仅在仍有调用方需要时才保留别名。

## 兼容桥接 {#compatibility-bridge}

如果还有其他项目调用 `npm run check`，请在迁移所有钩子后将原脚本替换为以下别名。

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

将实际的测试命令保留在 Xec 中。如果在 Xec 任务内部再次调用 `npm run check`，将会导致递归调用。

## 下一步阅读 {#advanced-features-after-migration}

### 多目标执行 {#1-multi-target-deployment}

定义具名[目标](../configuration/overview.md)。在将命令迁移到另一台主机之前，确认输入文件实际位于何处。

### 条件执行 {#2-conditional-execution}

对可选工作使用步骤的 `when` 条件。必需的检查应保持无条件执行。

### 交互式提示 {#3-interactive-prompts}

使用 [Kit](../kit/index.md) 在本地收集选择。在无人能够响应提示的 CI 环境中，应接收显式输入。

### 进度追踪 {#4-progress-tracking}

以可观测的结果来命名每个步骤。检查失败时，名称应当能直接告诉操作人员需要单独运行哪一项测试。

## 故障排查 {#common-gotchas}

### 路径问题 {#1-path-differences}

如果找不到文件，请对比原包的所在目录与你调用 Xec 时的当前目录。

### Shell 差异 {#2-shell-differences}

如果引号转义改变了参数，请使用[无 Shell 直接传参 API](../core/execution-engine/template-literals.md#direct-arguments-without-a-shell)。

### 环境变量 {#3-environment-variables}

如果某个命令依赖 `npm_package_*` 或 `npm_lifecycle_event`，请显式传入所需的值。检查变量名即可，不要将敏感内容输出到日志。

## 获取帮助 {#getting-help}

使用 `npm exec -- xec inspect tasks` 检查任务发现结果，并查阅 [run 参考](../commands/built-in/run.md)了解可用选项。

## 小结 {#summary}

当本地运行与 CI 运行在输入、结果以及失败后跳过的步骤上完全一致时，迁移即告完成。双方运行的是同一个任务。
