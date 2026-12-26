---
sidebar_position: 3
sidebar_label: "设计理念"
title: "设计理念与原则"
description: "决定测试、任务与命令各自承担的职责，以及如何处理执行失败。"
slug: "/zh/docs/introduction/philosophy"
locale: "zh"
canonicalId: "introduction/philosophy"
canonicalSha256: "37defeb11d789f73"
---

# 设计理念与原则 {#philosophy--design-principles}

一家商店允许免费样品，但拒绝包含小数分（fractional cents）的价格。这条规则应该放在哪里？答案是放进商品目录测试中。再用 Xec 任务为该测试起一个稳定的名称。这样开发者和 CI 就能直接运行 `xec run check`，而无需重复实现该规则。

## 核心理念 {#core-philosophy}

### 一次编写，随处执行 {#write-once-execute-anywhere}

Xec 为本地、SSH、Docker 和 Kubernetes 命令提供了统一的执行 API。具体目标环境仍然决定哪些程序、文件和权限可用。为了复现相同结果，请将相同的输入和工具带到每个目标环境。

## 设计原则 {#design-principles}

### 1. 从简单开始 {#1-simplicity-without-sacrifice}

包含单条 `command` 的命名任务就足以运行一个测试。仅当下一步动作取决于执行结果时，再引入 TypeScript。

### 2. 将数据与命令分离 {#2-safety-by-default}

对文件名等值使用参数数组。在将文件传给程序之前，先校验调用方允许选择哪些文件。

### 3. 组合现有工具 {#3-composability}

让测试运行器报告断言结果，让构建工具管理包的构建顺序。Xec 负责协调跨越这些边界的操作。

### 4. 让运行可复现 {#4-predictable-behavior}

将任务定义、测试和 lockfile 一并提交。写明工作目录和所需的运行时环境。

### 5. 让下一步清晰明确 {#5-developer-ergonomics}

指明失败的规则名称和受影响的项目。“Invalid price for mug” 能让目录编辑人员一眼看出该去哪里排查。

### 6. 按需渐进增强 {#6-progressive-enhancement}

当商店新增第二个商品目录时，再为任务添加参数。当调用方需要专属的 CLI 标志和帮助信息时，再添加[自定义命令](../commands/custom/creating-commands.md)。

### 7. 在关键失败时立即停止 {#7-fail-fast-fail-clearly}

商品目录检查失败必须阻止发布。可选的报表任务则可以采用不同的策略。让这一选择在调用处清晰可见。

### 8. 清理所拥有的资源 {#8-resource-management}

在获取资源时即注册清理逻辑。在命令执行落定后关闭由自己创建的引擎；共享引擎则留给其所有者负责关闭。

### 9. 复用公共接口 {#9-extensibility}

使用 [Kit](../kit/index.md) 构建终端选择器，使用 [Ops](../ops/pipeline.md) 编排存在依赖的步骤。将特定于项目的决策保留在项目内部。

### 10. 先度量再增加并发 {#10-performance-consciousness}

先测量各项检查的耗时。仅当各项检查拥有充足内存且输出路径互不冲突时，才将彼此独立的检查并行运行。

## Xec 的实践方式 {#the-xec-way}

### 选择合适的主体执行程序 {#think-in-commands-not-apis}

[第一个自动化任务](../guides/automation/first-automation.md) 使用的是任务定义。当现有的 Node 应用需要运行同一个测试时，它可以顺带直接调用 Core。下面这个独立示例在已安装 `@xec-sh/core` 的项目根目录中运行。

```typescript
import { $ } from '@xec-sh/core';

try {
  const result = await $.execute({
    command: process.execPath,
    args: ['--test', 'test/catalog.test.mjs'],
    shell: false,
  });
  process.stdout.write(result.stdout);
} finally {
  await $.dispose();
}
```

### 每次只组合一个操作 {#compose-dont-complicate}

该示例使用了当前的 Node 可执行文件和同一份测试文件。业务规则只保留唯一一份实现。

### 熟悉默认行为 {#trust-the-defaults}

默认情况下，非零退出码会 reject 命令。当调用方必须依赖执行成功才能继续时，让该 rejection 向上传播即可。

### 显式处理预期内的退出 {#handle-errors-explicitly}

如果某个工具明确将非零状态码作为预期返回值，请使用 `.nothrow()` 并检查结果对象，同时将其他异常单独处理。参见[错误处理](../core/execution-engine/features/error-handling.md)。

### 检查类型与实际行为 {#leverage-type-safety}

TypeScript 可以校验传给 Core 的选项类型。通过针对已知失败场景运行命令，来测试您围绕它构建的处理策略。

## 常见误区 {#anti-patterns-to-avoid}

### 让两个工具做同一件事 {#dont-fight-the-abstraction}

如果 CI 重复编写了任务里的命令，本地修改就可能让 CI 脱节。应让 CI 直接调用该任务。

### 吞掉失败信息 {#dont-ignore-errors}

一个仅记录日志便返回的 catch 块，可能会让发布流程在检查失败后继续往下走。在补充上下文信息时，务必保留原始失败。

### 过早开始清理 {#dont-assume-synchronous-behavior}

被 reject 的 Promise 背后可能仍有其他工作正在运行。务必等待所有写入操作都落定后再删除其工作区。

### 盲目信任任意输入 {#dont-bypass-security-features}

即使不经过 shell，程序也可能会把以 `-` 开头的文件名当作命令行选项来解析。请对输入进行校验，并在可执行文件支持时使用选项结束标记（`--`）。

## 总结 {#conclusion}

从[可运行的检查任务](../guides/automation/first-automation.md)开始。参考[工作流设计指南](../guides/automation/workflow-design.md)，决定何时引入新目标、构建图或部署步骤。
