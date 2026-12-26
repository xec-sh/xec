---
sidebar_position: 2
title: "构建 CI/CD 流水线"
description: "在本地和 CI 中运行同一个 Xec 任务，测试其失败路径，并将通过验证的产物传递给部署流程。"
slug: "/zh/docs/guides/automation/ci-cd-pipelines"
locale: "zh"
canonicalId: "guides/automation/ci-cd-pipelines"
canonicalSha256: "1805ec7df5212c34"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - .xec/commands/verify.ts
  - .xec/tests/first-automation.test.js
---

# 构建 CI/CD 流水线 {#building-cicd-pipelines}

让贡献者和 CI 运行器执行同一条命令：`pnpm exec xec run ci`。
先从有序任务开始。当你需要类型化接口、依赖图或机器可读报告时，再添加项目命令。

## 为什么使用 Xec 构建 CI/CD？ {#why-xec-for-cicd}

审阅者应当能够基于相同的提交和锁文件复现失败的作业。代码仓库定义需要检查的内容，而 CI 平台提供运行器、触发事件、权限和产物存储。诸如 Turbo 之类的包构建系统仍然可以继续负责工作区顺序编排与缓存。

## 基础流水线结构 {#basic-pipeline-structure}

### 简单构建流水线 {#simple-build-pipeline}

使用包含 `src/index.mjs` 和 `test/unit.test.mjs` 的 Node 项目。如果你刚完成[目录检查](./first-automation.md)，可以保留其中的 `check` 任务，并在下面的单元测试步骤中使用 `task: check` 替代。按此处示例运行时，这两个文件都是必需的。按照[项目安装](../../introduction/installation.md#project-installation)固定已发布的 CLI 版本并提交锁文件，然后将以下任务合并到 `.xec/config.yaml`。

```yaml
version: '1.0'
tasks:
  ci:syntax:
    command: node --check src/index.mjs
  ci:unit:
    command: node --test test/unit.test.mjs
  ci:
    description: Check syntax before starting unit tests
    timeout: 2m
    steps:
      - name: Check source
        task: ci:syntax
      - name: Run unit tests
        task: ci:unit
```

从仓库根目录运行。在全新检出的仓库中，请先安装锁定的依赖。

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

预览模式会描述已配置的步骤，而不会实际运行测试。要在一次性副本中检查失败处理，可以在 `src/index.mjs` 中故意引入语法错误。命令必须在测试运行器启动之前就失败。修复错误后重新运行。如需单独运行某个失败的测试套件，可使用 `pnpm exec xec run ci:unit`。

### 分阶段流水线 {#pipeline-with-stages}

默认情况下，步骤按顺序执行并在遇到未处理的失败时停止。如果某个子任务的可执行文件需要特定的时间限制，请为其设置超时。为整个 CI 作业设置单独的预算。如果你的项目已经具备构建命令，请在检查完成后在任务中调用一次。对于带有构建图的工作区，请由其构建工具解析前置依赖。

使用[多步骤任务](../../configuration/tasks/multi-step-tasks.md)来组织有序检查或彼此独立的分组。如果特定步骤之间存在依赖关系，请在项目命令中使用 `@xec-sh/ops/pipeline` 中的 `Pipeline`。可参考[测试示例](./testing.md#test-suite-manager)，了解如何在不依赖 CI 运行器的情况下测试依赖失败。

## GitHub Actions 集成 {#github-actions-integration}

### 由 Xec 驱动的 GitHub Action {#xec-powered-github-action}

[GitHub Actions 配方](../../recipes/integration/github-actions.md#complete-cicd-workflow)会检出源码、准备工具链、基于冻结的锁文件安装依赖并运行 `ci`。对测试套件的更改应放在任务定义中。

### CI 流水线脚本 {#ci-pipeline-script}

作为一个带选项的示例，Xec 仓库在 `.xec/commands/verify.ts` 中注册了 `verify`。在已安装依赖的 Xec 检出目录中，可以查看这两种执行计划。

```bash
pnpm exec xec verify --dry-run
pnpm exec xec verify --ci --dry-run
```

本地计划会检查项目类型，并运行验证命令和入门示例。CI 计划则在此基础上增加了包构建和发布测试夹具。移除 `--dry-run` 即可实际运行任一计划。两个命令在失败时都会停止。`pnpm exec xec verify --audit` 是针对 OSV 的独立在线检查。在受限作业中使用前，可先通过 `--audit --dry-run` 预览。这些选项属于本仓库自己的命令。你可以在 [`.xec/commands`](../../commands/custom/creating-commands.md) 下定义自己的命令。

## 多环境部署 {#multi-environment-deployments}

### 渐进式部署流水线 {#progressive-deployment-pipeline}

1. 仅构建一次候选版本。记录源码提交、工具链和产物摘要（digest）。
2. 对实际产物执行测试。将测试结果与其摘要关联保存。
3. 针对预期目标和上一修订版本要求审批。传输完成后、激活前再次校验摘要。
4. 在放行其余目标之前，先检查首个目标上正在提供服务的修订版本及健康状态。可在本地演练一次[失败的金丝雀发布](./deployment.md#simple-file-based-deployment)。

## 基于 Docker 的 CI/CD {#docker-based-cicd}

### 在容器中构建与测试 {#building-and-testing-in-containers}

使用经过审查的构建镜像以及每个作业相互隔离的工作区。在镜像内运行同一个任务。按操作系统、架构和运行时版本分别维护原生依赖。在作业记录镜像摘要之前，应对最终镜像执行冒烟测试，启动其真正的入口点并验证就绪状态。

### Kubernetes 部署流水线 {#kubernetes-deployment-pipeline}

向受保护的部署作业提供已接受的镜像摘要，以及确切的集群、命名空间和工作负载。由集群控制器执行滚动更新。在将作业标记为成功之前，观察请求的 generation 与 ready replicas。不要让拉取请求（pull-request）作业接触部署凭据。

## 高级流水线特性 {#advanced-pipeline-features}

### 条件执行 {#conditional-execution}

在 `Pipeline` 中，值为 false 的 `condition` 会产生一个成功但被跳过的步骤。下游步骤仍可继续执行。失败的前置步骤通常会使其依赖方以 `success: false` 被跳过。当某项审批为强制要求时，必须在执行部署动作前要求正向证据。被跳过的检查不能作为通过依据。

### 矩阵测试 {#matrix-testing}

使用 CI 平台提供的矩阵来准备不同的 Node 版本或操作系统。对于可以共享同一运行器的输入组合，可以使用 Pipeline 的 `matrix`。同一组步骤内的变体按顺序运行。`concurrency` 选项用于限制同时运行的组数。

### 流水线监控 {#pipeline-monitoring}

`Pipeline.run` 接收一个 `onEvent` 观察器，用于监听 `step-start`、`step-output` 和 `step-complete` 事件。不要将敏感输出写入日志。失败的观察器可能会导致整个运行被拒绝。在接收结果之前，请先检查返回的 `success`、`status` 以及各个步骤状态，再接受产物。

## 与 CI/CD 平台集成 {#integration-with-cicd-platforms}

### GitLab CI 集成 {#gitlab-ci-integration}

在已具备固定版本 Node 和 pnpm 的作业中，将冻结安装命令和 `pnpm exec xec run ci` 作为作业的两条命令。将临时报告保存在作业的产物目录中，并将受保护变量的作用域限制在部署阶段。

### Jenkins 流水线 {#jenkins-pipeline}

在干净的 agent 工作区中使用相同的命令。让 shell 步骤透传退出状态。如果作业捕获了数字状态码，请在出现非零值时显式使该阶段失败。在作业的收尾（finalization）阶段收集报告。

## 最佳实践 {#best-practices}

### 1. 流水线即代码 {#1-pipeline-as-code}

将任务、项目命令和锁文件放在一起审查。让最短的复现命令成为失败作业输出的一部分。

### 2. 环境配置 {#2-environment-configuration}

明确声明运行时版本和服务依赖。为并发运行预留各自独立的端口、临时目录和数据库名称。

### 3. 密钥管理 {#3-secrets-management}

公开依赖使用匿名读取。仅向受保护的上传操作提供发布者身份。将来自拉取请求的代码视为不可信。

### 4. 产物管理 {#4-artifact-management}

在重试过程中保留已接受的字节内容及其校验记录。对于包发布，请使用 [Ops 发布 API](../../ops/release.md) 对同一批次执行准备、发布与对账。仅靠缓存命中不能证明产物已通过验收。

## 故障排查 {#troubleshooting}

### 常见问题 {#common-issues}

| 现象 | 首要检查项 |
| --- | --- |
| 找不到任务 | 确认当前位于检出根目录，以及 `.xec/config.yaml` 中的任务名称。 |
| 预览通过但执行失败 | 检查第一条实际命令、已安装的工具以及测试夹具。 |
| 必需的检查被跳过 | 检查前置依赖的结果、条件表达式以及取消状态。 |
| 激活超时 | 在考虑重试前，先读取原操作记录和当前提供服务的修订版本。 |

## 下一步 {#next-steps}

- [设计项目工作流](./workflow-design.md)
- [测试自动化](./testing.md)
- [Pipeline API](../../ops/pipeline.md)

## 小结 {#summary}

应当在本地使用与仓库中完全相同的命令来复现 CI 失败。部署流程则接收该命令产出的已验证结果，并记录抵达每个目标的实际内容。
