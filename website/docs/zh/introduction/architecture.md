---
title: "架构"
description: "Xec 的技术架构与设计"
slug: "/zh/docs/introduction/architecture"
locale: "zh"
canonicalId: "introduction/architecture"
canonicalSha256: "e4c6bee7c15e42bc"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/adapters/base-adapter.ts
  - apps/xec/src/main.ts
---

# 架构 {#architecture}

## 系统概览 {#system-overview}

Xec 为同一套执行模型提供了三个入口点：用于直接操作的 CLI、用于编程控制的 TypeScript 脚本和库调用，以及用于可重复工作流的项目任务。Core 负责命令执行；Ops 负责操作编排。CLI 在不创建独立执行引擎的前提下，增加了参数解析、配置加载与交互能力。

本文档描述的是仓库架构。已安装版本仅暴露其已发布的 API；文档的变更并不意味着未发布的源码改动已经可用。[何时使用 Xec](./when-to-use.md) 阐述了各入口点之间的选择与职责边界。

## Monorepo 结构 {#monorepo-structure}

仓库工作流由已发布的 Xec 命令管理；工作区构建依赖图与缓存由 Turborepo 管理：

:::filetree{title="xec/"}
- `apps/`
  - `xec/` — CLI 应用 (@xec-sh/cli) — 轻量封装层
- `packages/`
  - `core/` — Shell 执行引擎 (@xec-sh/core)
  - `ssh/` — SSH 协议、信任验证与连接所有权 (@xec-sh/ssh)
  - `ops/` — DevOps 运维操作库 (@xec-sh/ops)
  - `kit/` — TUI/CLI 交互组件 (@xec-sh/kit)
  - `loader/` — 脚本加载与模块解析 (@xec-sh/loader)
  - `testing/` — 共享测试工具集 (@xec-sh/testing)
- `.xec/`
  - `commands/` — 原生项目命令及其参数 Schema
  - `lib/` — 共享仓库命令实现
  - `config.yaml` — 项目工作流配置
- `website/` — Lumen + Prism 文档站点
- `turbo.json` — 工作区任务图与缓存配置
:::
### 包依赖关系 {#package-dependencies}

箭头从每个包指向其在运行时导入的包。图中未展示 `@xec-sh/testing`——它不依赖其他 Xec 包，并由 Vitest 测试套件通过其声明的运行器对等依赖（peer dependency）使用。

```mermaid
flowchart TD
    CLI["@xec-sh/cli"] --> OPS["@xec-sh/ops"]
    CLI --> CORE["@xec-sh/core"]
    CLI --> KIT["@xec-sh/kit"]
    CLI --> LOADER["@xec-sh/loader"]
    CORE --> SSH["@xec-sh/ssh"]
    OPS --> CORE
    OPS --> KIT
    OPS --> LOADER
    LOADER --> KIT
```

## 核心组件 {#core-components}

### 1. 执行引擎 {#1-execution-engine}

执行引擎（`packages/core/src/core/execution-engine.ts`）是核心组件，负责：

- 解析命令模板
- 选择合适的适配器
- 管理执行生命周期
- 处理流式输出与缓冲
- 提供错误处理

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  const result = await engine.execute({ command: 'printf ready' });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

### 2. 适配器系统 {#2-adapter-system}

适配器（`packages/core/src/adapters/`）提供针对不同环境的具体实现：

#### 基础适配器接口 {#base-adapter-interface}

```typescript
import type { LocalAdapter } from '@xec-sh/core';

// Inspect the real adapter contract rather than copying a second interface.
type ExecuteCommand = Parameters<LocalAdapter['execute']>[0];
type ExecuteResult = Awaited<ReturnType<LocalAdapter['execute']>>;
```

#### 适配器实现 {#adapter-implementations}

- **LocalAdapter**：本地原生进程执行
- **SSHAdapter**：通过 SSH 进行远程执行
- **DockerAdapter**：通过 Docker API 在容器内执行
- **KubernetesAdapter**：通过 kubectl 在 Pod 内执行

### 3. 命令构建器 {#3-command-builder}

引擎解析带标签的模板字符串，对其中的插值进行转义，并将生成的 `Command` 传递给所选适配器。字符串 Shell 语法保持显式可控；插值数据不会被当作 Shell 程序执行：

```typescript
import { $ } from '@xec-sh/core';

const filename = 'report with spaces.txt';
await $`printf '%s\n' ${filename}`;
```

### 4. 连接管理 {#4-connection-management}

#### 连接池 {#connection-pool}

```typescript
import { $ } from '@xec-sh/core';

const target = $.ssh('deploy@server.example.com');
try {
  await target`uptime`;
  await target`df -h`;
} finally {
  await $.dispose();
}
```

#### SSH 连接池 {#ssh-connection-pool}

在已发布的 0.13.0 架构中，该连接池由 @xec-sh/ssh 拥有并管理。Core 负责命令策略与结果映射，不再维护第二套连接注册表。参见[连接与故障处理](../ssh/connections.md)。

- 维护持久化的 SSH 连接
- 可配置的连接池大小与空闲超时
- 失效连接会被丢弃；结果不确定的远端操作不会被静默重放
- 连接健康检查

### 5. CLI 层 {#5-cli-layer}

CLI（`apps/xec/src/`）提供：

- 命令解析与路由
- 配置加载
- 脚本执行
- 任务管理
- 交互式功能

```bash
xec run scripts/inspect.ts
xec on deploy@server.example.com 'uptime'
xec in app 'node --version'
```

## 数据流 {#data-flow}

### 命令执行流程 {#command-execution-flow}

命令从 CLI 经由引擎传递至所选适配器，执行结果则沿相同路径返回：

```mermaid
sequenceDiagram
    participant User
    participant CLI
    participant Engine
    participant Adapter
    participant Target
    
    User->>CLI: xec command
    CLI->>Engine: execute(command)
    Engine->>Adapter: select & prepare
    Adapter->>Target: execute
    Target-->>Adapter: output/result
    Adapter-->>Engine: process result
    Engine-->>CLI: return result
    CLI-->>User: display output
```

### 配置加载 {#configuration-loading}

在执行开始前，系统会合并来自三个来源的配置：

```mermaid
flowchart LR
    A["CLI args"] --> D["Config resolver"]
    B["Config file"] --> D
    C["Env vars"] --> D
    D --> E["Merged config"]
    E --> F["Execution context"]
```

## 模板字面量处理 {#template-literal-processing}

### 解析阶段 {#parse-phase}

```typescript
import { $ } from '@xec-sh/core';

const value = 'one argument; not another command';
await $`printf '%s\n' ${value}`;
```

### 编译阶段 {#compilation-phase}

```typescript
import { ExecutionEngine, type Command } from '@xec-sh/core';

const command: Command = {
  command: process.execPath,
  args: ['-e', 'console.log("ready")'],
  shell: false,
};
const engine = new ExecutionEngine();
try { console.log((await engine.execute(command)).stdout); }
finally { await engine.dispose(); }
```

## 错误架构 {#error-architecture}

### 错误层级 {#error-hierarchy}

执行失败会使用 `packages/core/src/core/error.ts` 中导出的错误类。输入错误和应用错误也可能是普通的 JavaScript 错误。请使用真实的错误类以及稳定的 `code`/`kind` 字段：

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try { await $`exit 7`; }
catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode);
  else if (error instanceof ExecutionError) console.error(error.code, error.kind);
  else throw error;
}
```

### 错误流转 {#error-flow}

失败的执行会以匹配具体故障原因的子类形式向上抛出：

```mermaid
flowchart TD
    A["Command execution"] --> B{"Succeeded?"}
    B -->|"exit code 0"| C["ExecutionResult"]
    B -->|"non-zero exit"| D["CommandError"]
    B -->|"timeout"| E["TimeoutError"]
    B -->|"connection failure"| F["ConnectionError"]
```

## 性能优化 {#performance-optimizations}

### 1. 连接池复用 {#1-connection-pooling}

- **SSH**：跨命令复用 SSH 连接
- **Docker**：复用 Docker 客户端连接
- **Kubernetes**：为每次操作保留显式选定的上下文（context）和 kubeconfig

### 2. 延迟加载 {#2-lazy-loading}

```typescript
// A project can load a library only when the operation needs it.
const { Pipeline } = await import('@xec-sh/ops/pipeline');
const plan = Pipeline.create('inspect').step('version', { run: 'node --version' });
const result = await plan.run();
if (!result.success) throw new Error('Inspection failed');
```

### 3. 流式处理 {#3-stream-processing}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`printf 'one\ntwo\n'`) {
  console.log(line);
}
```

### 4. 并行执行 {#4-parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.exitCode));
```

## 安全架构 {#security-architecture}

### 1. 输入净化 {#1-input-sanitization}

```typescript
import { $ } from '@xec-sh/core';

const untrustedFilename = 'file; echo not-a-command';
await $`printf '%s\n' ${untrustedFilename}`;
// $.raw deliberately disables interpolation escaping. Use it only with trusted shell text.
```

### 2. 密钥管理 {#2-secret-management}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const apiToken = await secrets.get('API_TOKEN');
if (!apiToken) throw new Error('API_TOKEN is not configured');
// Pass it to the intended authenticated operation; do not print it.
```

### 3. 权限模型 {#3-permission-model}

Xec 以其本地进程及所配置的远端身份的权限运行，它并非操作系统级沙箱。请使用受限的服务身份和目标凭据，并仅启用应用所需的适配器与操作。命令转义与诊断日志脱敏不能替代权限控制。

## 扩展点 {#extension-points}

### 1. 自定义适配器 {#1-custom-adapters}

适配器实现需遵循内部的 `BaseAdapter` 契约以及引擎注册机制。这属于对 Core 的贡献，而非独立的公共插件 API。[适配器开发指南](../core/execution-engine/adapters/concept.md)详细说明了参数校验、流式传输、错误处理与资源释放。切勿将文档中的简化接口复制到独立的执行机制中。

### 2. 命令钩子 {#2-command-hooks}

请使用引擎声明的钩子和事件类型进行状态观测。将遥测数据与可执行输入保持隔离，并保留错误传播与取消语义。公共接口详见 [execution-engine 参考](../api/execution-engine.md)。

### 3. 插件系统 {#3-plugin-system}

CLI 从 `.xec/commands` 发现项目命令；库代码通过普通的模块导入与函数调用进行组合。不存在独立的公共 `Plugin.install(xec)` 契约。参见[创建命令](../commands/custom/creating-commands.md)。

## 测试架构 {#testing-architecture}

### 单元测试 {#unit-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains the command exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
});
```

### 集成测试 {#integration-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH output', () => {
  it('preserves output from the fixture', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    expect(await target`printf ready`.text()).toBe('ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### 测试工具 {#test-utilities}

`@xec-sh/testing` 提供具名 SSH/Docker 测试夹具、Kind 集群管理器、二进制文件发现及 Shell 名称校验。它要求使用声明的 Vitest 运行器；夹具跳过情况必须在测试结果中保持可见。

## 构建系统 {#build-system}

### Turborepo 流水线 {#turborepo-pipeline}

仓库使用锁定的已发布 Xec CLI 运行 `.xec/config.yaml` 中的项目任务。Xec 负责工作流与发布策略；Turbo 负责工作区依赖图、构建顺序与任务缓存。`pnpm build` 会调用 `xec run build`，继而执行 `turbo run build --filter=@xec-sh/cli`，选中 CLI 及其前置依赖的构建。`pnpm build:full` 则会构建所有工作区包。

包的构建依赖于其工作区依赖项的构建。类型检查会等待这些已构建的公共类型声明生成，然后复用 Turbo 的任务缓存。共享的 TypeScript 配置与编译器启动器属于显式的全局缓存输入：修改包的编译方式会使受影响的缓存结果失效。仓库命令在 `.xec/tsconfig.json` 中有独立的类型检查配置，并与包源码一同进行代码规范检查（lint）。

每个包的脚本都会从仓库根目录调用已发布的驱动脚本：例如 `pnpm --dir ../.. run package:build packages/core`。根脚本使用 Node 直接运行锁定的 Xec CLI，这同样适用于安装了全新依赖的隔离发布快照环境。通用的 Ops 流水线会校验编译器配置、将产物输出到 `dist` 同级的私有临时目录、按需使用 Bun 打包 Kit，并在替换 `dist` 前检查输出产物。它会保留 source-map 路径并从产物中排除编译器缓存文件。`xec package clean` 仅移除对应包生成的 `dist`。这两项操作都会获取与发布准备阶段相同的按包粒度的锁。

编译失败会保留原有的产物完好无损。安装阶段失败时，若文件系统确认恢复可行，则会还原原有产物；若恢复失败，则会保留新旧目录及所有权锁以供排查。这种双次重命名（two-rename）替换机制并非崩溃原子的文件系统事务：若在两次重命名之间发生进程意外终止，则需要针对这些确切路径执行状态对账。清理过程中的错误会保留原始故障，而不会将其掩盖。

Turbo 缓存命中代表可复用的任务结果，并不等同于发布准入验收。发布 API 会在发布前单独核验源码标识、归档字节以及消费者契约。原生集成测试依然需要各自真实的运行时和外部夹具，不能由先前缓存的单元测试结果替代。

### TypeScript 配置 {#typescript-configuration}

构建与类型检查均通过声明的 `@typescript/native` 别名使用 **TypeScript 7**。包脚本与共享编译器启动器会选用其 `tsc` 可执行文件。`typescript` 包则另外绑定到 TypeScript 6 JavaScript Compiler API，供需要检查源码 AST 的工具使用；它并不决定构建所用的编译器。

根目录的 `tsconfig.json` 提供严格类型检查与 NodeNext 模块语义。各包配置各自声明源码与输出边界。JavaScript 产物发射与类型声明生成属于包构建流程的一部分；`typecheck` 则使用 `--noEmit`。确切的安装版本均以冻结的 lockfile 为准。

更换编排器并不会加快编译器本身的速度。评估端到端构建耗时应在相同源码、编译器、硬件和缓存状态下进行，涵盖无变更构建和单包变更的场景。请保持依赖图与缓存的所有者职责清晰，不要在项目命令中再引入第二套构建调度器。

## 部署架构 {#deployment-architecture}

### 包发布 {#package-publishing}

仓库从 `@xec-sh/cli/release` 注册了 `workspaceRelease`。其策略明确定义了包作用域、GitHub 仓库、制品库地址，以及针对 Core、SSH 和 Linux 辅助工具的必要 CI 与归档检查项。

```mermaid
flowchart LR
    A["--prepare"] --> B["Checked archives, SHA-512 inventory and local tag"]
    B --> C["--push"]
    C --> D["main and tag on origin"]
    D --> E["Required push CI passes on that commit"]
    E --> F["--ship --managed-registry"]
    F --> G["Registry archives verified"]
    G --> H["GitHub release verified"]
```

重试会复用已封存的制品字节及原始发行说明区间。如果仅剩 GitHub 侧需要恢复，可使用 `--github-only`，它会在写入 GitHub Release 前核验完整的制品库清单。前置条件、认证方式与恢复流程详见[已验证的包发布](../ops/release.md)。

### 分发渠道 {#distribution-channels}

Omnitron 制品库提供包括 SSH 客户端在内的公共 npm 包分发。GitHub Releases 记录已验证的标签、发行说明与包清单。该工作区发布配方不发布独立二进制文件、Docker 镜像或 Homebrew Formulae。

## 文档架构 {#future-architecture}

### Lumen 与 Prism {#planned-enhancements}

文档网站基于 `website/package.json` 中锁定的已发布 Lumen 和 Prism 包构建。Lumen 负责 Markdown 编译、代码高亮、全站链接检查、搜索索引生成以及选择性 React 水合（selective hydration）。Prism 提供共享的主题、控件与无障碍交互原语。

Xec 负责执行站点构建并验证公共路由与锚点契约。首页示例来自同一份源清单，由服务端渲染、交互式标签页、复制操作及文档编译器检查共同使用。原生的 `xec docs check` 命令会针对已构建的工作区公共导出对示例进行编译检查，而不会执行这些示例或用 API 桩代码替代。浏览器测试负责验证生成的页面。[贡献指南](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md)说明了局部检查的范围以及已发布驱动与候选工作区声明之间的区别。

任务依赖、流水线与工作流编排属于既有的 [Ops](../ops/index.md) 能力；文档网站本身不实现独立的任务引擎。

## 架构职责 {#summary}

让每项保障都归属于对应的职责层。Core 保障执行身份、结果、流和生命周期语义；Ops 将这些能力组合为具备显式失败处理与恢复策略的操作；CLI 借助原生参数校验将这些操作暴露给用户和智能体。文档与测试必须走同一条公共路径；凡是报告为成功的结论，都必须对应实际观测到的结果，而非被跳过或未实现的操作。


## 另请参阅 {#related-documentation}

- [核心概念](./core-concepts.md)。
- [执行引擎](../core/execution-engine/overview.md)。
- [适配器开发](../core/execution-engine/adapters/concept.md)。
- [性能与优化](../core/execution-engine/performance/optimization.md)。
