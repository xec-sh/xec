---
sidebar_position: 3
title: "部署自动化"
description: "在连接部署目标前，在本地演练 Xec 金丝雀发布、校验制品并测试回滚。"
slug: "/zh/docs/guides/automation/deployment"
locale: "zh"
canonicalId: "guides/automation/deployment"
canonicalSha256: "25c04a843814c157"
source_files:
  - packages/ops/src/deploy/index.ts
  - .xec/commands/verify.ts
---

# 部署自动化 {#deployment-automation}

从可复现的 [CI 检查](./ci-cd-pipelines.md)和不可变制品开始。使用项目命令来决定哪些目标可以变更、如何验证结果以及何时停止。在赋予命令访问共享环境的权限之前，先演练失败路径。

## 概述 {#overview}

`.xec/config.yaml` 中的任务可以直接调用现有的部署工具。当项目需要选项和按目标恢复机制时，请将实现放在 `.xec/commands/` 中，并使用 `@xec-sh/ops/deploy` 中的 [`Deployer`](../../ops/deploy.md)。在 CI 和终端中直接调用该命令。

`Deployer` 负责调度目标并运行你的钩子函数。目标只是传递给这些钩子的字符串。命名一台服务器并不会自动打开到它的连接。由钩子函数负责选择传输方式、检查目标身份并应用变更。

## 基本部署模式 {#basic-deployment-patterns}

### 简单的基于文件的部署 {#simple-file-based-deployment}

在本地构建生成非空的 `dist/index.html` 后尝试此示例。该示例需要项目中安装 `@xec-sh/cli`、`@xec-sh/ops` 和 `commander`。将其保存为 `.xec/commands/rehearse.ts`。两个目标都是新建临时目录中的文件。该命令永远不会修改你的构建产物或连接任何服务器。

```typescript
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Command } from 'commander';
import { Deployer } from '@xec-sh/ops/deploy';

const digest = (bytes: Uint8Array) =>
  createHash('sha256').update(bytes).digest('hex');

export function command(program: Command): void {
  program
    .command('rehearse')
    .description('Verify a static build in two temporary locations')
    .option('--fail-canary', 'Write an empty first copy to exercise recovery')
    .allowExcessArguments(false)
    .action(async (options: { failCanary?: boolean }) => {
      const bytes = await readFile('dist/index.html');
      if (!bytes.length) throw new Error('Empty build');
      const root = await mkdtemp(join(tmpdir(), 'xec-preview-'));
      try {
        const preview = Deployer.create({
          name: 'preview',
          targets: ['canary', 'second'],
          strategy: 'canary',
          maxConcurrent: 1,
          abortOnFirstFailure: true,
          timeout: 10_000,
          hooks: {
            deploy: async ({ target, signal }) => {
              const corrupt = target === 'canary' && options.failCanary;
              await writeFile(join(root, target), corrupt ? Buffer.alloc(0) : bytes,
                { flag: 'wx', signal });
            },
            verify: async ({ target, version, signal }) => {
              const copy = await readFile(join(root, target), { signal });
              return digest(copy) === version;
            },
            rollback: async ({ target }) => {
              await rm(join(root, target), { force: true });
            },
          },
        });
        const result = await preview.deploy(digest(bytes));
        console.log(JSON.stringify(result));
        if (!result.success) throw new Error('Preview failed');
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    });
}
```

从项目根目录依次运行以下用例。第二次调用会故意触发失败。

```bash
pnpm exec xec rehearse
pnpm exec xec rehearse --fail-canary
```

| 用例 | 第一个目标 | 第二个目标 | 进程结果 |
| --- | --- | --- | --- |
| 有效构建 | 摘要匹配 | 摘要匹配 | 成功退出 |
| 损坏的首个副本 | 校验失败，`rolledBack: true` | `skipped: true` | 以错误状态退出 |

回执会将跳过的目标计入 `summary.failed`。检查 `targets` 以区分校验失败的目标与从未被触及的目标。项目命令会将失败的结果转换为 CI 可识别的失败进程退出码。

### 基于 Git 的部署 {#git-based-deployment}

将源提交与构建摘要一并记录。在生产环境中，在执行任何写入前，先将字节与经批准的构建摘要进行比对。本地演练会自行计算摘要，因此只能检测出复制错误。对于包发布，请使用[发布 API](../../ops/release.md)。

## 零停机部署 {#zero-downtime-deployments}

在候选版本通过真实的就绪探针之前，保持当前版本可用。在切入流量之前，检查容量、数据库兼容性和连接排空情况。同时从目标外部测量错误率和延迟。

### 蓝绿部署 {#blue-green-deployment}

`blue-green` 和 `all-at-once` 会并发启动目标。应用仍然需要准备非活动环境、进行验证，并且仅在当前活动版本与预期一致时才切换路由。保留上一版本的路由及其资源，直到回滚窗口关闭。

### 滚动部署 {#rolling-deployment}

当最多只能有一个副本不可用时，使用 `rolling` 策略并设置 `maxConcurrent: 1` 和 `abortOnFirstFailure: true`。更高的并发上限会允许已在执行中的任务在另一个目标失败后继续完成。

## 容器部署 {#container-deployments}

在部署记录中使用镜像摘要。让平台负责单个服务内部的调度，使用 Xec 来编排彼此独立的环境顺序。

### Docker 部署 {#docker-deployment}

检查正在运行容器的镜像身份和健康状态。在替换任何持有状态的容器之前，验证持久化挂载卷。

### Docker Compose 部署 {#docker-compose-deployment}

审查解析后的项目和受影响的服务。将数据库卷和共享网络排除在常规应用回滚之外。

### Kubernetes 部署 {#kubernetes-deployment}

等待目标工作负载代次（generation）进入就绪状态。旧版本中处于健康状态的 Pod 并不能证明候选版本已经能够提供服务。

## 云平台部署 {#cloud-platform-deployments}

将部署操作返回的云平台版本 ID 传递给验证阶段。如果响应丢失，请在尝试另一次写入前先查询该操作的状态。

### AWS ECS 部署 {#aws-ecs-deployment}

识别候选任务定义，并将其健康提供服务的任务与上一轮部署分开进行验证。

### Google Cloud Run 部署 {#google-cloud-run-deployment}

检查候选修订版本，并在修改流量分配前记录原有分配比例。如果新路由失败，恢复已记录的流量分配。

### Azure App Service 部署 {#azure-app-service-deployment}

在交换槽位前，验证预发布槽位及其槽位专属配置。之后探测公共端点并确认其实际提供的构建版本。

## 部署策略 {#deployment-strategies}

### 金丝雀部署 {#canary-deployment}

`canary` 会单独运行 `targets` 的第一项。只有在其结果成功后，才会对其余目标启动滚动部署。请谨慎选择第一项。如果你需要按流量比例切换或设置观察窗口，请在路由和验证钩子中实现该策略。

### 功能开关部署 {#feature-flag-deployment}

分别追踪版本发布与功能开关状态。测试将开关恢复为上一值对于新代码已写入的数据是否安全。

## 回滚策略 {#rollback-strategies}

### 自动化回滚 {#automated-rollback}

如果某个目标的钩子失败，Xec 会以独立的恢复作用域依次调用其配置的 `rollback` 和 `onError`。`beforeDeploy` 失败后也可能会触发回滚，因此请先检查是否已经发生了变更。绝不要撤销其他操作员发起的后续部署。单个目标失败不会自动回滚其他目标上已经成功的操作。

`deployer.rollback()` 会通过同一个实例重新部署一个已知的良好版本，且需要配置 `rollback` 钩子。其版本历史保存在内存中。对于后续的 CI 任务，请将上一版本、目标身份和部署结果持久化到受访问控制的存储中。在启用自动回滚之前，请结合真实的数据兼容性检查演练恢复流程。

## 部署配置 {#deployment-configuration}

### 基于环境的配置 {#environment-based-config}

将经过审核的环境名称解析为允许的目标列表。将密钥保留在部署环境中。以毫秒为单位设置按目标的 `timeout`，并将钩子中的 `signal` 传递给支持取消的操作。

## 最佳实践 {#best-practices}

### 1. 部署前检查 {#1-pre-deployment-checks}

在第一次变更前，检查目标身份、制品摘要、当前版本、容量以及恢复路径。遇到未知目标时直接失败。

### 2. 部署通知 {#2-deployment-notifications}

使用记录的结果通知负责人。分别报告部署失败、回滚失败和通知失败。

### 3. 部署日志 {#3-deployment-logging}

保留版本、目标、耗时和结果。本地演练会打印完整的本地结果。对于生产环境，请在发布任何报告前对错误和凭据进行脱敏处理。

## 故障排查 {#troubleshooting}

### 常见问题 {#common-issues}

| 现象 | 检查项 |
| --- | --- |
| 每个目标都立即通过 | 未配置 `verify` 或 `healthCheck` 时，默认健康检查直接成功。 |
| 配置的探针从未运行 | 自定义 `verify` 会替换内置检查。请在该钩子中调用 `await ctx.healthCheck()` 以包含内置检查。 |
| 分布式发布部分失败 | 检查每个目标的状态，包括 `skipped`、`rollbackError` 和 `handlerError`。在重试前先核对实时状态。 |
| 超时的请求可能已经改变了目标 | 读取当前活动版本与操作状态。避免盲目重试。 |

## 下一步 {#next-steps}

请参阅[自定义命令](../../commands/custom/creating-commands.md)了解命令注册方式，以及[测试自动化](./testing.md)了解失败路径的测试方法。

## 总结 {#summary}

使用同一个命令来演练成功和失败两条路径。在进入生产环境之前，将临时文件操作替换为经过验证的部署机制，并证明失败的候选版本仍能保持一个可正常工作的版本在线。
