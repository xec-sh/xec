---
title: "Jenkins 集成方案"
description: "在声明式和脚本式 Jenkins 流水线中使用相同的 Xec 验证任务。"
slug: "/zh/docs/recipes/integration/jenkins"
locale: "zh"
canonicalId: "recipes/integration/jenkins"
canonicalSha256: "eea4b669745d8c40"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Jenkins 集成方案 {#jenkins-integration-recipe}

## 实现参考 {#implementation-reference}

`apps/xec/src/commands/run.ts` 实现了脚本入口点；`packages/ops/src/pipeline/index.ts` 提供了共享步骤与结果处理。

## 概述 {#overview}

Jenkins 负责选择代理节点、凭据和作业边界。使用[共享 CI 任务](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)，让开发者和 Jenkins 共用同一份检查清单。可从下方的两种流水线风格中任选其一。

## 声明式流水线 {#declarative-pipeline}

### 基础 Jenkins 流水线 {#basic-jenkins-pipeline}

准备一个标记为 `node24`、安装有 Node 24 及所需工具的代理节点。以下示例使用 npm。请将[项目仓库配置](../../introduction/installation.md#project-installation)、固定版本的 `@xec-sh/cli` 依赖以及 npm 锁文件提交到仓库。

```groovy
pipeline {
  agent { label 'node24' }
  options {
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
  }
  stages {
    stage('Install') { steps { sh 'npm ci' } }
    stage('Verify') { steps { sh 'npx --no-install xec run ci' } }
  }
}
```

此示例使用的是 Unix 代理步骤。在 Windows 代理上请使用 Jenkins 的 `bat` 或 `powershell` 步骤。请参阅 [Jenkins 流水线语法](https://www.jenkins.io/doc/book/pipeline/syntax/)了解已安装的指令和插件。

## 结合 Docker 的高级流水线 {#advanced-pipeline-with-docker}

### 多阶段 Docker 流水线 {#multi-stage-docker-pipeline}

当应用实际需要构建或部署镜像时，请使用经过审核且具备 Docker 能力的代理节点。将镜像摘要和制品验收保留在应用的 Xec 部署脚本中。在容器内运行 Xec 并不会自动授予对宿主机 Docker 守护进程的安全访问权限。

## 脚本式流水线 {#scripted-pipeline}

### 动态流水线生成 {#dynamic-pipeline-generation}

```groovy
node('node24') {
  checkout scm
  stage('Install') { sh 'npm ci' }
  stage('Verify') { sh 'npx --no-install xec run ci' }
}
```

将动态选择的阶段严格限制在经过审核的项目数据范围内。不要根据 Pull Request 的文本拼接 Shell 源码。

## Jenkins 共享库 {#jenkins-shared-library}

### Xec 流水线库 {#xec-pipeline-library}

将代理选择和凭据绑定保留在共享库中。在检出的项目目录内调用 `npx --no-install xec run ci`。这样一来，修改检查项只需在项目仓库中完成一次评审即可。

## Blue Ocean 流水线 {#blue-ocean-pipeline}

### 可视化流水线配置 {#visual-pipeline-configuration}

以有意义的边界命名 Jenkins 阶段，例如安装、验证和激活。Xec 的结构化流水线事件描述的是阶段内部的步骤。视图工具改变的是展示方式，而不是执行契约。

## Jenkins 配置即代码 {#jenkins-configuration-as-code}

### 结合 Xec 作业的 JCasC {#jcasc-with-xec-jobs}

通过已安装的 Jenkins Configuration as Code 和作业插件管理代理标签、凭据与作业配置。Xec 不提供单独的 JCasC 模式。请针对该控制器上安装的精确插件版本验证配置。

## 凭据管理 {#credentials-management}

### 使用 Jenkins 凭据 {#using-jenkins-credentials}

在单独的受保护作业中，仅在运行经批准的[项目命令](../../commands/custom/creating-commands.md)时绑定凭据。此示例假设项目已定义一个用于验证经审核预发布版本的 `activate` 命令。切勿在不受信任的代码检出上运行此作业。

```groovy
node('node24') {
  checkout scm
  sh 'npm ci'
  withCredentials([string(credentialsId: 'staging-deploy-token', variable: 'DEPLOY_TOKEN')]) {
    sh 'npx --no-install xec activate'
  }
}
```

该命令会读取 `process.env.DEPLOY_TOKEN`，且必须避免将其输出到日志中。部署权限仍归属于所配置的云平台或提供程序。

## 性能监控 {#performance-monitoring}

### 流水线指标采集 {#pipeline-metrics-collection}

记录验证阶段的耗时与退出状态。当作业已经使用 [Ops 流水线](../../ops/pipeline.md)时，其运行结果还会包含 `duration`、`status` 和按步骤拆分的明细。请从原始调用中采集这些数据。即使指标上传成功，也必须保留原来的失败结果。

## 搭配 Xec 的 Jenkins 代理 {#jenkins-agents-with-xec}

### Docker 代理配置 {#docker-agent-configuration}

基于经过审核的 Node 24 基础镜像构建代理镜像，并在 Jenkins 中固定其摘要。在作业中使用锁文件安装项目依赖。不要将 SSH、镜像仓库或云平台凭据打入镜像中。

### Kubernetes 代理 {#kubernetes-agent}

Jenkins Kubernetes 插件负责管理代理 Pod。其服务账号必须与作业所需的权限相匹配，资源限制也应符合所声明的并发度。Kubernetes 代理本身并不会自动成为部署目标。

## 面向 Jenkins 的 Xec 配置 {#xec-configuration-for-jenkins}

在修改代理配置之前，先在相同的 Node 版本下从仓库根目录复现该作业。

```bash
npm ci
npx --no-install xec inspect tasks
npx --no-install xec run ci
```

如果找不到 `ci`，请检查任务声明和当前工作目录。

## 性能特征 {#performance-characteristics}

### 流水线性能 {#pipeline-performance}

分别测量依赖安装、编译、测试和传输的耗时。复用经过验证的制品和包下载缓存，但不要缓存凭据或可变的安装状态。

### 优化建议 {#optimization-tips}

在代理容量范围内并行运行相互独立的验证作业。对同一安装目录的修改操作请串行执行。不要在同一台机器上同时开启 Jenkins 矩阵和无界内部工作池。

## 故障排查 {#troubleshooting}

### 常见问题 {#common-issues}

检查代理的 Node 版本、锁文件安装状态、项目根目录以及提供程序的凭据作用域。如果作业被中断，请等待由其持有的清理流程完成，并在重新启动部署前检查目标的已记录状态。

## 相关方案 {#related-recipes}

- [GitHub Actions](github-actions.md)
- [GitLab CI](gitlab-ci.md)
- [Docker 部署](../deployment/docker-deploy.md)

## 另请参阅 {#see-also}

- [Pipeline API](../../ops/pipeline.md)
- [CLI Run 命令](../../commands/built-in/run.md)
