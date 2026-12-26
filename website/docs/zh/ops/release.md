---
title: "经过验证的包发布"
description: "声明一次发布策略。准备密封归档、确认仓库字节并基于同一 Git 标签协调 GitHub 发布。"
slug: "/zh/docs/ops/release"
locale: "zh"
canonicalId: "ops/release"
canonicalSha256: "4a767c56b197e928"
---

# 经过验证的包发布 {#verified-package-releases}

一个工作区对应一条发布命令。其输入包括目标版本、干净的提交以及发布策略。一次完整的发布包含两个独立核验的输出：已发布的包清单（package inventory），以及同一 Git 标签对应的公开 GitHub Release。仅推送一个标签本身并不能证明这两者都已完成。

对于新项目，请先[注册工作区命令](#use-the-library-in-another-workspace)。在仓库根目录、紧邻项目锁文件的位置运行该命令。

## 发布 Xec {#release-xec}

在工作区根目录使用固定版本的已发布驱动（driver）。CLI 会自动发现 `.xec/commands/release.ts`。请将包依赖图保留在 pnpm 中，并将构建保留在项目现有的任务中。环境中必须可用 Git、npm、pnpm、tar 以及已认证的 GitHub CLI。Xec 本身同时使用 Bun 和 Zig 0.15.2 进行构建。

### 发布到 Omnitron 仓库 {#private-registry}

项目在发布配方（recipe）中指定目标仓库。Omnitron 适配器使用公开读取接口，并通过本地发布器完成经批准的写入操作。该仓库允许在无需令牌的情况下公开读取全部三个项目作用域（scope）。消费者端配置请参阅[安装说明](../introduction/installation.md#project-installation)。

对于稳定的托管发布，请在发布步骤传入 `--managed-registry`。本地控制器仅针对已获批准的上传发放短期凭据。请勿将发布器放入 CI、代码仓库或包构建流程中。

### 完成 GitHub 与包仓库发布 {#full-release}

选择一个尚未使用的版本号，并检查包清单与发布计划。以下命令假定项目使用 Omnitron 仓库。请将 `VERSION` 替换为不带前导 `v` 的精确版本号。

```sh
pnpm exec xec release --list-packages
pnpm exec xec release VERSION --prepare --dry-run
pnpm exec xec release VERSION --prepare --yes
pnpm exec xec release VERSION --push --dry-run
pnpm exec xec release VERSION --push --yes
```

准备阶段（preparation）会提交版本号和更新日志变更。它会以禁用安装脚本的模式安装冻结快照，运行指定构建，并在打标签之前检查所有归档文件。如果 pnpm store 中已包含全部依赖，可为准备阶段传入 `--offline`。推送前请审查生成的提交与摘要。推送操作会以原子方式同时发送分支和精确标签。随后请等待该提交上配置的推送工作流通过。

```sh
pnpm exec xec release VERSION --ship --managed-registry --dry-run
pnpm exec xec release VERSION --ship --managed-registry --yes
```

演练（dry run）仅报告本地证据，无法预测远程权限、CI 状态或包仓库的实时状态。实际交付（shipping）阶段会单独检查这些条件、上传缺失的包、校验归档文件并在 GitHub 上协调创建发布。最终回执会记录两个来源、版本号、提交、包数量和 URL。

对于 Xec，最新的稳定 GitHub Release 还会触发一次单独的 Pages 部署。请检查 `main` 分支上 **Deploy Website** 运行中的 **verify** 作业，以确认站点已上线。如需重试或更新文档，请遵循[网站部署指南](https://github.com/xec-sh/xec/blob/main/website/README.md#deploy)。

## 更新日志与发布说明 {#changelog-and-release-notes}

请将变更提交到每个适用 `CHANGELOG.md` 中第一个 `## Unreleased` 标题下方。当版本号更新时，准备阶段会将这些条目移动到一个带日期的版本段落中。请在版本提交中检查结果。

GitHub 发布说明根据 Git 历史记录和包清单生成。若未指定基线，说明将涵盖所有已提交历史。如需仅包含相对上次发布的增量变更，请在交付或恢复时传入 `--notes-from` 及上一个已发布版本的完整提交 ID。重试时请保持相同的基线。如果现有 GitHub Release 的正文内容不一致，操作将会中止。

## 已发布的驱动与产物复用 {#published-driver}

请将发布驱动与正在构建的包分开固定版本。在验证完成之前，请保留 `.release-artifacts/VERSION/COMMIT` 及其日志（journal）。恢复流程会直接消费原始归档文件。如果项目需要在多次验收尝试之间复用代价高昂的构建产物，可以使用底层 `prepareReleaseArtifacts` 的 `retainProducer` 选项。该选项要求提供所有外部输入的摘要，并在仅含源码的快照中提供独立的验收函数。

## 故障与恢复 {#failure-and-recovery}

| 证据状态 | 处理措施 |
| --- | --- |
| 准备阶段在密封前失败 | 修复原因，检查版本提交并重新执行准备阶段。 |
| 已推送的候选版本未能通过必需的 CI | 修复原因。源码修改后需使用新版本号，并保持旧标签不可变。 |
| 上传或 GitHub 响应丢失 | 重复执行完全相同的交付命令，或将 `--ship` 替换为 `--resume`。保持原有的仓库标志和说明范围不变。 |
| 包仓库中所有包均已存在，但缺少 GitHub Release | 配合原始密封批次使用 `--github-only --yes`。必须先逐一验证仓库中的每个产物，然后才能写入 GitHub。 |

仅当所有上传均已确认成功时，才可使用 `--github-only`。该操作会在协调 GitHub 之前核验精确标签和包仓库中的所有字节。它会跳过推送工作流检查，并且绝不会请求包仓库发布器。即使是 Omnitron 仓库，此时也不要传入 `--managed-registry`。

如需进行历史恢复，请使用 `--workspace` 指向包含原始发布证据的干净且已打标签的检出目录，并运行已安装的驱动。

```sh
pnpm exec xec release VERSION --github-only --workspace ../original --dry-run
pnpm exec xec release VERSION --github-only --workspace ../original --yes
```

在确认执行前，即使预览成功，也仍需依赖密封归档、精确的远程标签以及包仓库回读校验。

### 上传仍在等待包仓库确认 {#an-upload-is-still-awaiting-the-registry}

请保留日志（journal）。将包仓库的完整性校验值与下载字节和密封归档进行比对。网络超时会留下未知结果（unknown result）。在尝试另一次写入之前必须先进行核对。绝不要用不同字节替换已存在的版本。

如果已提交的包在超时后仍显示缺失，`--resume` 可能会因 `Upload outcome unknown` 而停止。请等待包仓库暴露该归档后，重试完全相同的命令。仅凭“包暂未出现”不能授权另一次上传。只有明确的权限拒绝（`E401`、`ENEEDAUTH`、`E403` 或 `EOTP`）才允许发起新的上传尝试。如果日志中包含冲突结果，请保留日志和原始归档以便排查。切勿通过删除日志条目来强行重试。

### 当 GitHub 拒绝 SSH 密钥时恢复 {#resume-when-github-rejects-the-ssh-key}

请分别检查 `git ls-remote --tags origin` 和 `gh auth status`。Git 传输通道与 GitHub API 访问权限是相互独立的。恢复经批准的身份认证后，使用原始输入重复执行中断的阶段即可。

## 在其他工作区中使用该库 {#use-the-library-in-another-workspace}

假设某个 pnpm 工作区向 npm 发布 `@example/catalog`。如果根目录仅用于管理工作区，请将其标记为 `private`。为每个公开包设置版本号和 `build` 脚本。通过在 `.gitignore` 中添加 `node_modules/`、`.release-artifacts/`、`.xec/cache/` 和 `.xec/.tmp/`，避免将生成的证据提交到 Git。同时保留已验收的归档和日志以备重试。

[配置包读取源](../introduction/installation.md#project-installation)，并在工作区根目录固定驱动版本。

```sh
pnpm add --workspace-root --save-dev --save-exact @xec-sh/cli@0.13.10
```

将以下内容保存为 `.xec/commands/release.ts`。请一并替换作用域（scope）、必需包名和 GitHub 仓库。选择一个在向发布分支推送时触发的工作流；仅由标签或 Pull Request 触发的工作流无法满足该检查要求。

```ts
import { fileURLToPath } from 'node:url';
import { workspaceRelease } from '@xec-sh/cli/release';

export const command = workspaceRelease({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  scope: '@example',
  requiredPackages: ['@example/catalog'],
  repository: 'example/sample',
  requiredCI: { workflow: 'ci.yml', branch: 'main' },
});
```

默认构建会按依赖顺序运行各公开工作区的构建。仅当需要替换默认构建时才提供 `build`。如需在密封前检查实际打包出的文件，可使用[类型化归档校验器](../scripting/basics/typescript-setup.md#complete-typescript-example)作为 `verifyArtifact`。

即使 pnpm 从镜像源安装依赖，发布目标默认仍为 npm。对于经批准的 Omnitron 作用域，请将 `registry` 设置为 `https://registry.omnitron.dev/`，并遵循[托管发布](#full-release)步骤。托管发布需要稳定版本号，并在 CI 之外运行。

## 通过 Xec 运行配方 {#run-the-recipe-through-xec}

提交命令文件、清单、锁文件和忽略规则。在干净的工作区检出中运行以下本地检查。请将 `1.2.0` 替换为你拟定的版本号。

```sh
pnpm exec xec release --help
pnpm exec xec release --list-packages
pnpm exec xec release 1.2.0 --prepare --dry-run
```

检查包清单、仓库、包仓库目标和工作流。列表会显示所有公开工作区；计划阶段还会校验作用域和必需包。请分别确认每一步。对于示例中的 npm 目标，请在配置好 npm 发布器并认证 GitHub CLI 后使用以下命令。

```sh
pnpm exec xec release 1.2.0 --prepare --yes
pnpm exec xec release 1.2.0 --push --yes
# Wait for ci.yml to succeed on main at the exact pushed commit.
pnpm exec xec release 1.2.0 --ship --yes
```

## 选择公共 API {#public-release-api}

| 需求 | 公共 API |
| --- | --- |
| 注册带有原生帮助与选项的完整 pnpm 工作区发布流程 | 来自 `@xec-sh/cli/release` 的 `workspaceRelease` |
| 以编程方式检查本地 Git 与包证据 | 来自 `@xec-sh/ops/release` 的 `planRelease(root, version)`。检查其结果中的 `blockers`。 |
| 验收项目特定的归档文件 | 来自 `@xec-sh/ops/release` 的 `PrepareReleaseOptions['verifyArtifact']` |
| 在自有发布锁下集成现有的构建产物生成器 | 来自 `@xec-sh/ops/release` 的 `shipRelease` |

对于最后一种情况，请提供已验收的清单、精确提交、仓库、发布说明和 CI 策略。调用方的 `publish` 回调负责核对并补传缺失的包。独立的 `verifyRegistry` 回调必须检查整个批次，并在出现任何不匹配时抛出异常。只有在校验成功后，才会创建 GitHub Release。

### 检查单个归档或验收整个批次 {#accept-a-batch}

以下 API 自 Xec 0.13.10 起可用。使用前请一并升级固定的驱动和 Ops 库。

当校验针对单个包时，请使用 `verifyArtifact`。其接收的 `manifest` 和 `files` 来自检查打包入口点的同一次校验流程。例如，`files.has('binding.gyp')` 可以在不额外启动 tar 进程的情况下检测隐式原生安装输入。路径均相对于包根目录，且不包含目录项。独立的消费者可以通过调用 `inspectPackedPackage(root, file, pkg, run)` 获取相同的数据对。读取先前已密封的文件时，请使用 `verifyReleaseArtifact(artifact)` 校验预期的 SHA-512 摘要。

当集成检查需要同时使用同一次构建产生的多个包时，请使用 `verifyArtifacts({ workspace, artifacts, run, signal })`。它会在所有单个包的校验器成功后运行一次。你可以按包名从不可变列表中选取归档，通过 `run` 运行消费者验证，并在任何失败时抛出异常。Xec 会在保留归档前再次检查包清单以及每个归档的完整性。被取消或失败的检查会阻止密封归档。使用 `retainProducer` 时，请将验收逻辑放在其 `verify` 回调中——该回调会接收一个全新的源码快照，且不能与上述任一工作区校验器同时使用。

### 检查本地进度与 CI 证据 {#release-evidence}

`publicationProgress(prepared, registry)` 会读取某个发布目标的本地日志。它返回 `total`、`confirmed` 和 `unattempted` 计数，以及 `waiting` 和 `uncertain` 列表中的包名，还有每个 `rejected` 条目的包名与拒绝码。该函数不会发起上传或联系包仓库。如需进行独立的包仓库回读校验，请使用 `verifyPublishedRelease`。

当工作流在存在被跳过作业的情况下仍可视为成功时，请在 `requiredCI.jobs` 中提供精确的作业显示名称。Xec 会在最新一次推送中为每个名称检查一项成功结果，并在发布前核验工作流运行（run）与尝试次数（attempt）未发生变化。对于单独选定的工作流尝试，请在核验其源码后调用 `verifyReleaseJobs(root, { repository, id, attempt, jobs }, run)`。出现重复匹配、不完整的作业列表或包含超过 100 个作业的工作流时，该检查将会中止。

## 另请参阅 {#see-also}

- [Ops 模块](./index.md)
- [首个自动化任务](../guides/automation/first-automation.md)
