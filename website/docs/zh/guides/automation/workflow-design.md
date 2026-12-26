---
title: "设计项目工作流"
description: "选择任务或命令，使用 Ops 检查生成的站点，并复用工作区构建图。"
slug: "/zh/docs/guides/automation/workflow-design"
locale: "zh"
canonicalId: "guides/automation/workflow-design"
canonicalSha256: "3848dddc093ddd44"
source_files:
  - packages/ops/src/site.ts
  - .xec/commands/docs.ts
  - .xec/tests/first-automation.test.js
---

# 设计项目工作流 {#design-a-project-workflow}

从开发者需要的结果出发。对于[目录检查](./first-automation.md)，一个测试和一个任务就足够了。当商店扩展为一个工作区时，保持 `xec run check` 作为入口点，并由工作区工具决定要测试哪些包。

## 选择入口点 {#choose-an-entry-point}

| 项目需要什么 | 应该放在哪里 |
| --- | --- |
| 带截止时间的命名命令 | [`.xec/config.yaml`](../../configuration/overview.md) 中的任务 |
| 现有应用或测试中的子进程 | [`@xec-sh/core`](../../core/execution-engine/overview.md) |
| 根据结果计算下一步操作的 TypeScript | 使用 [`xec run`](../../commands/built-in/run.md) 运行的脚本 |
| 项目特定的选项和帮助信息 | `.xec/commands/` 中的[自定义命令](../../commands/custom/creating-commands.md) |
| 具有显式依赖关系的多个操作 | [流水线](../../ops/pipeline.md)或[工作流](../../ops/workflow.md) |
| 终端输入与进度显示 | [`@xec-sh/kit`](../../kit/index.md) |
| 包发布与恢复 | [发布工作流](../../ops/release.md) |

为每项作业选择一个入口点。如果任务可以直接调用工具，那么额外写一个只负责转发参数的脚本只会增加另一个需要维护的地方。

## 为现有操作提供一个项目命令 {#give-an-existing-operation-a-project-command}

假设商店发布了一份产品指南。编辑人员预览本地构建，而 CI 检查不同的输出目录。项目提供其域名、必需文件和文档章节。共享的 [Ops 站点验证器](../../ops/index.md#modules)已经知道如何解析 HTML 并跟踪本地链接。

在配置好[项目 registry](../../introduction/installation.md#project-installation) 后，将 `@xec-sh/ops@0.13.10` 添加为精确版本的开发依赖。将 `@xec-sh/cli` 保持在同一版本。如果你对项目命令进行类型检查，请为类型导入声明 `commander`。将以下内容保存为 `.xec/commands/check-site.ts`。

```typescript
import type { Command } from 'commander';
import { verifyStaticSite } from '@xec-sh/ops/site';

export function command(program: Command) {
  program
    .command('check-site')
    .description('Verify links and sections in the published guide')
    .requiredOption('--output <directory>', 'Directory containing the generated HTML')
    .allowExcessArguments(false)
    .action(({ output }: { output: string }) => {
      const { routes, anchors, links } = verifyStaticSite({
        output,
        origin: 'https://shop.example',
        baseline: [{ route: '/', anchors: ['prices'] }],
        requiredFiles: ['/guide.css'],
      });
      console.log(JSON.stringify({ pages: routes.length, anchors, links }));
    });
}
```

为了进行小型演练，创建一个空的 `preview/guide.css`，并将以下内容保存为 `preview/index.html`。

```html
<!doctype html>
<link rel="stylesheet" href="/guide.css">
<h1 id="prices">Prices</h1>
<a href="#prices">Price guide</a>
```

```bash
pnpm exec xec check-site --help
pnpm exec xec check-site --output preview
```

预期输出为 `{"pages":1,"anchors":1,"links":2}`。仅将该链接更改为 `#missing`。命令必须失败并指出该引用。恢复该链接，然后将 `--output` 指向真实构建。基线会统计保留下来的章节。链接检查会覆盖每一个渲染的页面，包括新页面。不同源的绝对 URL 会被跳过。将源和必需路由保留在命令中，以便在 CI 中应用相同的策略。

注册命令时，除了声明其接口外不应产生任何副作用。在 action 内部读取输入并执行检查。这样在全新的检出目录中 `--help` 也能正常工作。如果某项作业需要多个固定检查，可以在构建步骤之后通过一个[任务](./ci-cd-pipelines.md#simple-build-pipeline)以 `command: xec check-site --output build` 来调用该命令。

## 分离执行位置与目标位置 {#separate-execution-from-destination}

CLI 在本地运行 TypeScript 脚本。目标决定 Xec 命令在哪里运行。读取本地文件时仍使用 CLI 宿主机的文件系统。

| 目标位置 | 运行前检查 |
| --- | --- |
| 本地 | 工作目录、权限和可用的可执行文件 |
| SSH | 主机身份、凭据以及远程输入文件的路径 |
| Docker | 守护进程访问权限、镜像内容以及挂载的文件 |
| Kubernetes | 上下文、命名空间、Pod、容器和权限 |

例如，在容器中运行的测试需要挂载或复制一份与本地检查相同的目录清单。在排查不同的测试结果之前，先比对输入版本。

## 让构建图待在它所属的位置 {#keep-the-build-graph-where-it-belongs}

假设商店已经在使用 Turbo。其 `turbo.json` 定义了 `build` 和 `test`，包括哪些测试需要已编译的依赖项。将 `.xec/config.yaml` 中的单项目任务替换为以下工作区任务。

```yaml
version: '1.0'
tasks:
  check:
    description: Build and test the workspace
    command: pnpm exec turbo run build test
```

先从锁文件安装依赖。然后开发者和 CI 运行 `pnpm exec xec run check`。Turbo 会调度各包的工作，并根据其声明的输入复用输出。让 `test` 等包级脚本专注于单个包本身。如果在某个包的测试中调用根级的 check，就会再次启动整个构建图。

## 矩阵与缓存各有职责 {#matrices-and-caches-have-different-jobs}

矩阵列出需要测试的组合。标记为 `node: 24` 的行需要一个实际提供 Node 24 的运行器或镜像。让 CI 选择每个运行时，并将 `node --version` 与结果一起记录下来。

构建缓存用于恢复构建产物。请将影响输出的输入包含在内，例如编译器版本。仅靠缓存的进程结果无法恢复缺失的 `dist/` 目录。

## 在部署前先设计好失败处理 {#design-failure-before-deployment}

1. 故意让一个测试失败，并验证部署根本不会启动。
2. 为并发工作设置上限。在清理共享目录之前，等待已启动的作业完成或停止。
3. 如果远程命令超时，请检查目标环境。该操作可能已在连接关闭后完成。
4. 在重试或回滚之前，将已部署的产物与经过审阅的修订版本进行核对。如果无法确定当前处于活动状态的是哪个版本，请停止并报告这一不确定结果。
