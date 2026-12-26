---
sidebar_position: 1
sidebar_label: "概述"
title: "@xec-sh/ops — DevOps 运维操作库"
description: "将部署、流水线、工作流、健康检查和基础设施发现整合为可编程库"
slug: "/zh/docs/ops"
locale: "zh"
canonicalId: "ops/index"
canonicalSha256: "2e91a933f5aad7e8"
---

# @xec-sh/ops {#xec-shops}

您可以在 Node.js 程序中直接使用 Ops，也可以在 [Xec 项目命令](../guides/automation/workflow-design.md)中导入相同的函数。将项目输入留在调用方中，并在多个代码库之间共享实现逻辑。

## 安装 {#installation}

针对 pnpm 12 设置[项目仓库源](../introduction/installation.md#project-installation)。

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

## 模块 {#modules}

| 模块 | 用途 | 入口点 |
|--------|---------|-----------|
| [Deploy](./deploy) | 支持多种策略与回滚的部署 | `Deployer` |
| [Pipeline](./pipeline) | 支持矩阵构建的 CI/CD 流水线 | `Pipeline` |
| [Workflow](./workflow) | 基于 DAG 的任务编排 | `Workflow` |
| [Health](./health) | HTTP/TCP/命令健康检查 | `HealthChecker` |
| [Discovery](./discovery) | Docker/K8s/SSH 基础设施发现 | `Discovery` |
| [Release](./release) | 准备不可变软件包并协调发布 | `@xec-sh/ops/release` |
| [Site](../guides/automation/workflow-design.md) | 根据路由契约校验已构建站点 | `@xec-sh/ops/site` |
| [依赖审计](#design-principles) | 对照 OSV 检查每一份 pnpm lockfile 文档 | `@xec-sh/ops/audit` |
| [Retry](./retry) | 带退避策略的重试机制 | `RetryPolicy` |
| [Config](./config) | 配置管理 | `ConfigurationManager` |
| [Secrets](./secrets) | 加密密钥存储 | `SecretManager` |

## 快速示例 {#quick-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

// Read-only checks on the current machine; each step owns its executable.
const result = await Pipeline.create('toolchain')
  .step('node', { run: 'node --version' })
  .step('git', { run: 'git --version' })
  .run();

if (!result.success) throw new Error('Toolchain check failed');
console.log(result.summary);
```

对于远程操作，请显式绑定 SSH、Docker 或 Kubernetes 执行器。部署目标名称仅作为标签，并不会将本地执行器自动转换为远程连接。参见[部署目标绑定](./deploy.md)。

## 复用项目操作 {#design-principles}

对于固定序列，请使用[任务](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)。当多个仓库需要相同的验证逻辑时，请在项目命令中调用其公开 API。例如，以下在线检查会从工作目录读取已提交的 pnpm lockfile。

```typescript
import { readFile } from 'node:fs/promises';
import { auditPnpmLock } from '@xec-sh/ops/audit';

const lock = await readFile('pnpm-lock.yaml', 'utf8');
const count = await auditPnpmLock(lock);
console.log('Checked ' + count + ' locked package versions');
```

该审计会包含包管理器和各平台软件包，即便当前机器并未安装它们。它会将包名与版本号发送至 OSV，请确认您的私有包名称允许此操作。存在安全漏洞发现、响应不完整或网络错误都会导致操作 reject。在 Xec 仓库检出目录中，`pnpm exec xec verify --audit` 即运行此项检查。

[站点示例](../guides/automation/workflow-design.md)会离线检查生成的 HTML。对于 pnpm 工作区发布，请使用 `@xec-sh/cli/release` 中的 [`workspaceRelease`](./release.md#use-the-library-in-another-workspace) 声明一次工作流和归档策略，其内部同样基于 Ops 发布 API 实现。

## 共享本地构建缓存 {#shared-local-build-caches}

`withKernelFileLock` 使用同一个本地锁文件对进程进行串行化。它在 macOS 上支持 `lockf`，在 Linux 上支持 `flock`；其他平台会收到显式错误。

```typescript
import { mkdir } from 'node:fs/promises';
import { $ } from '@xec-sh/core';
import { withKernelFileLock } from '@xec-sh/ops/utils/file-lock';

await mkdir('.build-cache', { recursive: true, mode: 0o700 });
await withKernelFileLock('.build-cache/runtime.lock', async () => {
  await $`pnpm run build`;
}, 30);
```

父目录必须属于当前用户并具备私有权限。符号链接、硬链接锁文件以及对其他用户可写的文件均会被拒绝。获取锁的超时时间以秒为单位传入；传入 0 表示立即尝试一次。

打开的文件描述符会一直持有锁，直到回调 settle 为止。进程终止时内核会自动释放该锁。请在多次操作之间保留该锁文件，以确保每个参与者获取的是同一个 inode。回调的结果与异常都会透传给调用方。

## 脚本工具集 {#script-utilities}

Xec 脚本接收与 `@xec-sh/ops` 暴露的完全相同的工具函数。

```typescript
import { which, ps, parseArgs } from '@xec-sh/ops';

const executable = await which('node');
const processes = await ps();
const args = parseArgs(['--format=json', '--verbose', '--', '-literal']);
console.log({ executable, count: processes.length, args });
```

自 0.12.0 起，`which` 改为异步方法。它使用共享执行引擎，仅在确认目标不存在时返回 `null`；执行失败和传输失败会向上抛出。`ps` 同样会向调用方报告命令执行和解析失败。

`parseArgs` 会在 `_` 中保留位置参数、包含 `=` 的值、负数值以及 `--` 之后的参数。其字典对象没有对象原型（null prototype）。`_` 选项名保留给位置参数使用。如果需要已声明的选项 Schema 和短选项组合解析，请使用 Node 的 `util.parseArgs`。
