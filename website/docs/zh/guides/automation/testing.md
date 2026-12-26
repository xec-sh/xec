---
sidebar_position: 4
title: "测试自动化"
description: "通过 Xec 任务运行聚焦测试，并验证失败的前置条件会阻断后续操作。"
slug: "/zh/docs/guides/automation/testing"
locale: "zh"
canonicalId: "guides/automation/testing"
canonicalSha256: "99284f8027e99fdd"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - website/tests/cli-examples.test.js
---

# 测试自动化 {#test-automation}

一个好用的测试命令既能让你在本地复现失败，也能告知 CI 何时停止。自动化本身也应当接受测试——特别是当某项检查失败时，必须阻止依赖它的后续操作运行。

## 概述 {#overview}

选择与测试套件相匹配的最小接口。

| 需求 | 归属方 |
| --- | --- |
| 断言、夹具（fixtures）、快照与测试报告 | 现有的测试运行器 |
| 命名命令或有序检查 | `.xec/config.yaml` 中的任务 |
| 选项、机器可读计划或依赖图 | `.xec/commands/` 中使用 Ops 的项目命令 |
| 运行时版本、服务容器与报告保留 | CI 提供方 |

## 单元测试自动化 {#unit-testing-automation}

### 基础测试运行器 {#basic-test-runner}

[CI 示例](./ci-cd-pipelines.md#simple-build-pipeline)定义了 `ci:unit` 以及包含它的 `ci` 任务。在已安装正式发布版 CLI 的项目中，先运行最小的失败测试套件，再执行完整路径。

```bash
pnpm exec xec run ci:unit
pnpm exec xec run ci
```

如果包中已经定义了自身的单元测试命令，请将该任务指向该命令，并将测试运行器配置和文件选择保持在同一处。

### 测试套件管理器 {#test-suite-manager}

对于依赖图，请测试失败时的可观测结果。在项目的开发依赖中包含 `@xec-sh/ops` 后，将以下内容保存为 `.xec/tests/gate.test.mjs`。它会启动一个以退出码 7 退出的真实 Node 进程，并检查受依赖的函数绝不会运行。

```javascript
import assert from 'node:assert/strict';
import test from 'node:test';
import { Pipeline } from '@xec-sh/ops/pipeline';

test('a failed check blocks acceptance', async () => {
  let accepted = false;
  const result = await Pipeline.create('candidate')
    .step('check', {
      run: { command: process.execPath, args: ['-e', 'process.exitCode = 7'], shell: false },
      timeout: 10_000,
    })
    .step('accept', {
      dependsOn: ['check'],
      run: async () => { accepted = true; },
    })
    .run();

  assert.equal(result.status, 'failed');
  assert.equal(result.steps.find(step => step.name === 'check')?.exitCode, 7);
  assert.equal(result.steps.find(step => step.name === 'accept')?.skipped, true);
  assert.equal(accepted, false);
});
```

将该任务添加到 `.xec/config.yaml` 中现有的 `tasks` 映射下。

```yaml
version: '1.0'
tasks:
  test:automation:
    command: node --test .xec/tests/gate.test.mjs
    timeout: 1m
```

```bash
pnpm exec xec run test:automation
```

当内部流水线按预期方式失败时，该测试通过。在临时副本中移除 `dependsOn`，确认测试能够检测到这一错误；在将 `- task: test:automation` 加入 `ci` 步骤之前，请先恢复它。对于生产环境检查，请将失败的流水线结果向上传播给调用方。[Pipeline API](../../ops/pipeline.md) 还记录了取消机制和观察者（observers）。

## 集成测试 {#integration-testing}

### API 测试 {#api-testing}

在唯一端口上启动一个一次性实例。带截止时间地等待预期的服务标识与就绪状态。发起公开请求，验证其响应，并通过第二次请求检查任何已持久化的副作用。端口能够接受连接仅能证明有进程在监听。

### 数据库测试 {#database-testing}

为每个工作进程分配其自有的数据库或 Schema。运行真实的数据库迁移，并通过应用使用的同一驱动执行事务。对于重试的写入操作，应断言最终的行数与数值。当任务承诺覆盖集成测试而数据库缺失时，将其记录为未满足的前置需求。

## 端到端测试 {#end-to-end-testing}

### 使用 Playwright 进行浏览器测试 {#browser-testing-with-playwright}

构建一次，检查生成的路由，并将同一份构建输出提供给浏览器。测试直接访问 URL、页面刷新、客户端导航以及键盘焦点。如果产品承诺支持服务端渲染内容，则还应包含水合（hydration）前的检查。

Xec 仓库的 `docs:build` 任务会运行 Lumen 与路由检查，随后其网站工作流会运行文档中的 CLI 示例和浏览器测试套件。浏览器任务会显式配置 Chromium。为失败用例保留追踪记录（trace），并在分享前移除凭据与个人数据。

### 移动端测试 {#mobile-testing}

在小视口下测试触摸输入与键盘导航，包括打开菜单、切换路由以及返回上一页。将物理设备的覆盖情况与浏览器模拟分开追踪。

## 性能测试 {#performance-testing}

### 负载测试 {#load-testing}

保持制品、机器、数据集和请求组合不变。先测量基线，预热服务，然后对候选版本运行相同的工作负载。将冷启动样本与预热样本分开，并将样本数量、错误率、吞吐量与延迟百分位数一并报告。

### 压力测试 {#stress-testing}

使用隔离环境，并在提高并发度前定义停止条件。检查流量恢复正常后服务的恢复情况。采集资源使用率与未完成请求数，避免因吞吐量下降而使延迟在表面上显得有所改善。

## 安全测试 {#security-testing}

### 漏洞扫描 {#vulnerability-scanning}

针对锁定的依赖图运行项目的依赖审计，并将审计报告与对应的 lockfile 摘要绑定。将不可用的安全公告数据标记为未完成的检查。针对拒绝访问的测试，除了检查响应外，还应验证受保护的记录保持未被修改。

## 测试数据管理 {#test-data-management}

### 测试数据生成器 {#test-data-generator}

将合成数据保留在运行器夹具中，并在每次失败时记录随机种子与工作进程标识符。如果测试需要推进时间，请注入时钟或使用运行器的时间控制功能；对于截止时间与取消测试，则保留真实时钟。

## 持续测试 {#continuous-testing}

### 监听模式测试 {#watch-mode-testing}

为测试运行器的监听（watch）命令暴露单独的本地任务。CI 需要的是带有截止时间的有限次调用。即使监听进程已打印出通过结果，在退出前它仍占有相关资源。

### 测试影响分析 {#test-impact-analysis}

使用工作区工具的依赖图来确定受影响的包，并将变更公共接口的依赖方也包含在内。lockfile、共享配置或自动化变更可能会影响多个包，因此在影响集合不确定时请运行更广泛的测试套件。

## 测试报告 {#test-reporting}

### 综合测试报告器 {#comprehensive-test-reporter}

保留测试运行器的报告以查看断言详情，并使用流水线结果说明实际运行了哪些阶段。

| 字段 | 含义解读 |
| --- | --- |
| `status` | 整体状态：`success`、`failed` 或 `cancelled`。 |
| `steps[].skipped` | 检查跳过条件或失败的前置步骤。被跳过的步骤不构成测试通过证据。 |
| `steps[].continued` | 允许某个失败的步骤继续执行。接受结果前请先复核该步骤。 |
| `steps[].outputTruncated` | 保留的输出为部分内容。请妥善保存完整的运行器报告。 |

## 最佳实践 {#best-practices}

### 1. 测试隔离 {#1-test-isolation}

按次创建资源，并在明确所有权后立即注册清理逻辑。在停止服务之前先关闭客户端，并将清理失败与原始测试失败一并呈现。

### 2. 不稳定测试管理 {#2-flaky-test-management}

保留首次失败的记录、随机种子以及精确输入。在截止时间内重试只读的就绪检查。对于响应丢失的写入操作，先协调原操作状态再发起新的请求。

### 3. 测试并行化 {#3-test-parallelization}

跨层级规划工作进程预算。两个 CI 作业各自运行三个测试套件、每个套件四个工作进程，就可能同时占用 24 个工作进程。在调度工作的位置设置上限，并测量数据库连接数、内存与磁盘争用情况。

## 故障排除 {#troubleshooting}

### 常见问题 {#common-issues}

| 症状 | 排查方法 |
| --- | --- |
| 失败后依赖操作仍然运行 | 检查其 `dependsOn` 名称以及是否存在 `continueOnError` 设置。 |
| 测试通过后任务挂起 | 检查是否处于监听模式、存在未关闭的套接字或清理钩子（teardown hooks）。 |
| 超时后的函数仍在运行 | 将 `ctx.signal` 传递给被 await 的操作并等待清理完成。函数步骤需要主动配合取消信号。 |
| 浏览器测试针对的是旧构建输出 | 检查提供服务的目录以及构建步骤产出的修订版本。 |

## 后续步骤 {#next-steps}

- [测试项目命令](../../commands/custom/command-testing.md)
- [GitHub Actions 集成](../../recipes/integration/github-actions.md)
- [演练部署失败](./deployment.md#simple-file-based-deployment)

## 总结 {#summary}

一份有价值的测试报告应当明确指出失败的断言、被跳过的工作以及仍需清理的资源。在信赖它来把关部署之前，请先演练这条报告路径。
