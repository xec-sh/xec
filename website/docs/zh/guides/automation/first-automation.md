---
sidebar_position: 1
title: "你的第一个 Xec 自动化任务"
description: "将商品目录价格规则转化为供开发者和 CI 使用的单一可重复检查。"
slug: "/zh/docs/guides/automation/first-automation"
locale: "zh"
canonicalId: "guides/automation/first-automation"
canonicalSha256: "3113e423af4c163b"
source_files:
  - .xec/tests/first-automation.test.js
  - apps/xec/src/commands/run.ts
---

# 你的第一个 Xec 自动化任务 {#your-first-xec-automation}

某商店以美分为单位导入价格。如果出现 `12.50` 这样的值，则意味着 12.5 美分，因此团队希望在发布商品目录前拦截此类错误。为开发者和 CI 提供一个统一命令 `xec run check`，使其在遇到错误数据时失败。

## 前置条件 {#prerequisites}

请在一个包含 Node.js 22.18 或更高版本、pnpm 以及[本地安装 CLI](../../introduction/installation.md#project-installation) 的项目中开始。从包含 `package.json` 的目录运行示例。确认 `pnpm exec xec --version` 输出了您锁定的版本号。

创建两个目录：`test` 和 `.xec`。下面的三个文件即构成完整检查。Node 负责运行断言，而 Xec 为团队提供一个具名任务。无需启动任何构建进程或服务。

## 编写目录测试 {#your-first-script}

### 1. 创建一个小型目录 {#1-create-a-simple-script}

将此列表保存为 `catalog.json`。免费商品属于有效数据。

```json
[
  { "sku": "mug", "priceCents": 1250 },
  { "sku": "sample", "priceCents": 0 }
]
```

### 2. 让无效数据触发检查失败 {#2-add-error-handling}

创建 `test/catalog.test.mjs`。将定价规则写入测试中，以便准确说明是哪个商品未通过检查。

```javascript
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('catalog prices are whole, non-negative cents', async () => {
  const items = JSON.parse(await readFile('catalog.json', 'utf8'));
  assert.ok(Array.isArray(items) && items.length > 0, 'Empty catalog');
  for (const { sku, priceCents } of items) {
    assert.ok(Number.isSafeInteger(priceCents) && priceCents >= 0, `Invalid price for ${sku}`);
  }
});
```

### 3. 确定交互发生的位置 {#3-make-it-interactive}

同一个文件在终端和 CI 中应当以完全一致的方式通过或失败。保持测试本身无人值守。如果编辑人员需要交互式帮助来选择目录文件，请把该选择逻辑放在启动检查之前的独立 [Kit 提示](../../kit/index.md) 中。

## 使用配置文件 {#using-configuration-files}

### 创建 `.xec/config.yaml` {#create-xecconfigyaml}

为检查赋予名称和截止超时时间。Xec 会直接运行该测试。

```yaml
version: '1.0'
tasks:
  check:
    description: Validate catalog prices
    timeout: 30s
    command: node --test test/catalog.test.mjs
```

### 运行已配置的任务 {#use-configuration-in-scripts}

运行 `pnpm exec xec inspect tasks` 并查找 `check`。先预览任务，然后执行它。

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run check
```

第一条命令会显示执行计划。第二条命令运行测试，对于示例目录会正常成功退出。将马克杯（mug）的 `priceCents` 从 `1250` 改为 `12.50` 后再次运行第二条命令，预期会以非零状态码退出。运行 `node --test test/catalog.test.mjs` 可直接查看断言失败信息。将数值恢复为 `1250` 并重复运行检查。

## 多环境自动化 {#multi-environment-automation}

### 本地与远程执行 {#local-and-remote-execution}

在 CI 中，检出相同提交版本并运行 `pnpm install --frozen-lockfile`。在 [GitHub Actions 实战方案](../../recipes/integration/github-actions.md#complete-cicd-workflow) 的验证步骤中使用 `pnpm exec xec run check`。该方案为更大的测试套件使用了 `ci` 名称，请将其替换为本项目的任务名。

如果目录文件位于另一台主机上，请明确决定要验证哪一份副本。即使脚本同时也运行 [SSH 命令](../../targets/ssh/overview.md)，本地 `readFile` 读取的依然是本地副本。

### Docker 容器自动化 {#docker-container-automation}

在容器中进行测试时，请确保容器内同一工作目录布局下已提供 Node、测试文件以及目录文件，并在该环境中运行检查。仅传入容器名称并不会自动复制文件或安装工具。

## 并行执行 {#parallel-execution}

第二个独立的目录检查可以放在同一个测试套件中。请确保发布步骤位于所有必需检查成功之后。对于具备不同前置条件的独立命令，请使用[流水线](../../ops/pipeline.md)。

## 最佳实践 {#best-practices}

### 1. 保留原始失败 {#1-always-handle-errors}

未捕获的断言异常本身就会让测试运行器失败。仅在需要补充有用上下文时才捕获它，随后继续向上传播该错误。

### 2. 限制环境变量范围 {#2-use-environment-variables-safely}

该测试仅读取公开的固定测试数据，不需要任何仓库源或部署令牌。

### 3. 提供进度反馈 {#3-provide-progress-feedback}

以测试所强制执行的规则来命名每个测试。在失败信息中包含商品标识符，以便编辑人员精准修复对应条目。

### 4. 确保重跑安全 {#4-make-scripts-idempotent}

该检查不会修改输入文件。在将其加入 CI 前，请先针对同一文件连续运行两次验证其幂等性。

## 常见模式 {#common-patterns}

### 退出时清理 {#cleanup-on-exit}

如果后续测试创建了临时副本，请在创建副本后立即向测试运行器注册清理逻辑，并仅删除该测试自身拥有的副本。

### 条件执行 {#conditional-execution}

明确缺失目录文件是否应视作错误。在本例中它是必需文件，因此读取失败会立即中止检查。

### 使用变量模板化 {#template-with-variables}

在出现第二个目录之前请保持文件名固定。当您添加[任务参数](../../commands/built-in/run.md#task-parameters)时，请对照允许的集合校验所选的目录文件。

## 故障排查 {#troubleshooting}

### 未找到命令 {#command-not-found}

检查 `node --version` 和 `pnpm exec xec --version`。使用 `pnpm exec xec inspect tasks` 确认 Xec 已识别到 `check`。

### 权限被拒绝 {#permission-denied}

运行器需要对这两个文件拥有读取权限。在修改权限之前，请先检查文件归属和当前工作目录。

### 调试脚本 {#debugging-scripts}

直接从项目根目录运行 Node 测试。如果直接运行可以通过，请将任务预览内容与您刚才运行的命令进行对比。

## 总结 {#summary}

测试承载单一业务规则，任务为其提供稳定的名称和超时限制。CI 则针对其计划发布的同一代码修订版本运行完全相同的检查。

## 下一步 {#next-steps}

- [使用现有 Ops 检查添加强类型项目命令](./workflow-design.md)
- [按顺序运行多项检查](./ci-cd-pipelines.md#simple-build-pipeline)
- [迁移现有的 npm 脚本](../../migration/from-npm-scripts.md)
- [验证软件包发布](../../ops/release.md)
