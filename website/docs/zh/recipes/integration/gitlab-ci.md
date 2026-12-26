---
title: "GitLab CI 集成指南"
description: "复用锁定的 Xec 验证任务，并将生产环境访问权限隔离在独立的 GitLab 作业中。"
slug: "/zh/docs/recipes/integration/gitlab-ci"
locale: "zh"
canonicalId: "recipes/integration/gitlab-ci"
canonicalSha256: "d3f5575cf9148cfa"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# GitLab CI 集成指南 {#gitlab-ci-integration-recipe}

## 实现参考 {#implementation-reference}

[run 命令](../../commands/built-in/run.md)用于执行项目任务。如果需要在单次作业内为各操作声明显式依赖关系，请使用 [Pipeline API](../../ops/pipeline.md)。

## 概览 {#overview}

在 `.xec/config.yaml` 中声明[共享 ci 任务](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)。本示例使用 npm。请提交[项目仓库源设置](../../introduction/installation.md#project-installation)、包含精确 CLI 依赖版本的 `package.json` 以及 `package-lock.json`。GitLab 提供 runner、作业产物、受保护变量以及调度能力。

## 基础 GitLab CI 配置 {#basic-gitlab-ci-configuration}

### 使用 Xec 的简单流水线 {#simple-pipeline-with-xec}

```yaml
image: node:24-bookworm-slim
stages: [verify, deploy]
variables:
  npm_config_cache: $CI_PROJECT_DIR/.npm
default:
  before_script:
    - npm ci
  cache:
    key:
      files: [package-lock.json]
    paths: [.npm/]
verify:
  stage: verify
  script:
    - npx --no-install xec run ci
```

请固定所选 runner 镜像的摘要（digest），以确保不可变的 CI 输入。使用 [GitLab CI 配置工具](https://docs.gitlab.com/ci/yaml/)验证工作流变更。

## 高级流水线配置 {#advanced-pipeline-configuration}

### 多环境部署 {#multi-environment-deployment}

下方的示例假定存在一个名为 `activate` 的受保护项目命令。仅当产物生成方能够提供已批准的发布版本及其摘要时才注册该命令。上方的验证任务仅运行测试，不会创建发布版本。

```yaml
# Additional job in the pipeline above.
deploy-production:
  stage: deploy
  needs: [verify]
  environment: production
  resource_group: production
  rules:
    - if: '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH'
      when: manual
  script:
    - npx --no-install xec activate
  variables:
    RELEASE_COMMIT: $CI_COMMIT_SHA
    DEPLOY_TARGET: production
```

该命令必须在激活之前拒绝缺失发布凭据的情况，并校验产物完整性。启用该作业前，请先配置受保护凭据及目标部署环境。资源组（resource group）用于串行化该项目内的部署作业。

## GitLab Runner 配置 {#gitlab-runner-configuration}

### Docker 执行器设置 {#docker-executor-setup}

请选择一个包含作业所需工具且持续维护的 Node 24 runner 镜像。Node 镜像默认并不包含 Docker、kubectl、Helm 或云厂商 CLI。请通过经过审核的 runner 镜像来预置这些工具，而不是在每段脚本里动态安装可变版本的工具。

### Kubernetes 执行器 {#kubernetes-executor}

Runner 拥有自身的 Pod 身份与资源限制。仅向作业授予其部署所需的命名空间访问权限。切勿仅仅为了运行 Xec 而挂载不受限制的宿主机 Docker socket 或 cluster-admin 权限的 kubeconfig。

## 密钥管理 {#secret-management}

### 使用 GitLab CI 变量 {#using-gitlab-ci-variables}

```typescript
// Inside the project's activation command
const commit = process.env.RELEASE_COMMIT;
const target = process.env.DEPLOY_TARGET;
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('A full release commit is required');
if (target !== 'staging' && target !== 'production') throw new Error('Select a declared deployment target');
console.log(`Prepared inputs for ${target} at ${commit}`);
```

请按需为凭据使用受保护（protected）、掩码（masked）或文件（file）类型变量；切勿打印其值或转储整个进程环境变量。

### Vault 集成 {#vault-integration}

使用 runner 已配置的外部密钥集成来物化受限凭据。Xec 消费生成的文件或环境变量。令牌交换、受众（audience）和信任策略由该集成负责；脚本绝不能自行拼凑未认证的 Vault 读取路径。

## 监控与通知 {#monitoring-and-notifications}

### 流水线状态通知 {#pipeline-status-notifications}

优先使用平台自带的通知集成。若使用自定义 Webhook，必须检查响应状态，且避免将 URL 输出到日志中：

```typescript
const webhook = process.env.STATUS_WEBHOOK;
if (!webhook) throw new Error('STATUS_WEBHOOK is required');
const response = await fetch(webhook, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ project: process.env.CI_PROJECT_PATH, pipeline: process.env.CI_PIPELINE_ID, status: process.env.CI_JOB_STATUS }),
  signal: AbortSignal.timeout(5000)
});
if (!response.ok) throw new Error(`Notification failed (${response.status})`);
```

请在平台的收尾阶段运行通知逻辑；不要让通知发送成功覆盖掉原本的作业失败状态。

## 缓存策略 {#caching-strategies}

### 高效的缓存配置 {#efficient-caching-configuration}

如上所示，使用锁文件（lockfile）作为缓存键来缓存包管理器的下载目录。请将凭据和可变部署状态排除在缓存之外。恢复缓存不能替代基于锁文件的依赖安装或产物校验。

## 性能优化 {#performance-optimization}

### 并行作业执行 {#parallel-job-execution}

使用 GitLab 作业来划分独立的操作系统/运行时矩阵或测试分片，并在单个作业内部使用共享的 Xec `Pipeline` 编排步骤。避免同时放大这两个层级的并发度而超出 runner 的承载能力。

## GitLab 专属特性 {#gitlab-specific-features}

### 合并请求流水线 {#merge-request-pipelines}

在合并请求（Merge Request）上运行验证时不应暴露生产环境凭据。合并请求流水线不构成将其源码部署到受保护环境的授权。

### 动态子流水线 {#dynamic-child-pipelines}

仅基于经过审核的仓库数据生成子配置，并使用 GitLab 的解析器进行校验。在子作业中通过显式的脚本入口执行 Xec 任务；切勿将任意配置当作 JavaScript 来求值执行。

## 面向 GitLab 的 Xec 配置 {#xec-configuration-for-gitlab}

通过 `npm ci` 安装依赖后，在项目根目录预览同一任务。

```bash
npx --no-install xec run ci --dry-run
npx --no-install xec run ci
```

将检查清单保留在任务定义中。GitLab 作业只负责定义何时运行以及谁可以消费其结果。

## 性能特征 {#performance-characteristics}

### 流水线性能 {#pipeline-performance}

分别度量安装、构建、测试和交付阶段的耗时。验证通过后应直接复用已接受的产物，避免在发布阶段重复构建。

### 作业执行 {#job-execution}

基于实测工作量设置平台的作业超时时间和操作超时时间。在另一个作业复用同一套安装环境之前，取消操作必须等待所拥有进程的清理工作完成。

## 故障排查 {#troubleshooting}

### 常见问题 {#common-issues}

找不到 CLI 通常表示基于锁文件的安装不完整。目标解析失败表示缺少项目配置。云端授权失败则属于作业的凭据契约问题。请先定位具体失败的层级，而不要盲目重试整个部署流程。

## 相关指南 {#related-recipes}

- [GitHub Actions](github-actions.md)
- [Jenkins](jenkins.md)
- [Node.js 部署](../deployment/node-app-deploy.md)

## 另请参阅 {#see-also}

- [Pipeline API](../../ops/pipeline.md)
- [配置](../../configuration/overview.md)
