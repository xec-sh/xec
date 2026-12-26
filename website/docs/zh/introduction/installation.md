---
title: "安装"
description: "安装可复现的项目 CLI 或直接使用 Xec 库"
slug: "/zh/docs/introduction/installation"
locale: "zh"
canonicalId: "introduction/installation"
canonicalSha256: "841d9e09d36485e6"
---

# 安装 {#installation}

对于共享代码仓库，建议将 CLI 作为精确版本的开发依赖安装，并提交包管理器的锁文件（lockfile）。这样工程师、CI 和 Agent 都能使用相同的已发布版本。全局安装则适合临时性的终端操作。

## 系统要求 {#system-requirements}

- **CLI 需要 Node.js 22.18.0 或更高版本**。Core 和 SSH 需要 Node.js 20.19.0 或更高版本；其他库的最低版本要求见各自清单；导入库本身并不会降低对 CLI 的版本要求。
- 支持 Linux、macOS 和 Windows 目标平台。当前主单元测试工作流在 Linux 和 Windows 上运行；这并不意味着每次 CI 运行都会在所有操作系统上测试全部原生目标。
- 使用 npm 或 pnpm。参与源码贡献的检出目录请使用 `packageManager` 字段中指定的版本。
- SSH 需要可达的服务器、凭据以及主机密钥策略。`@xec-sh/ssh` 包无需系统 OpenSSH 客户端即可处理连接。
- Docker 操作需要可达的 Docker 守护进程和 Docker CLI。Kubernetes 操作需要 `kubectl`、上下文配置以及相应的集群权限。

CLI 会直接加载 TypeScript；运行它不需要全局安装 `tsx` 或 `ts-node`。执行并不等同于类型检查：请单独运行项目的 TypeScript 类型检查。

## 项目安装 {#project-installation}

从包含 `package.json` 的目录开始。对于新项目，可使用 `npm init -y` 创建它，然后根据你的包管理器选择对应的配置。

Omnitron 注册表提供 `@xec-sh/*`、`@kysera/*` 和 `@omnitron-dev/*`，并代理公共第三方依赖。无需账号或令牌即可读取包元数据并下载归档包。

如果你的项目同时使用私有包，请在更改默认注册表之前先将对应作用域分配给已授权的注册表。

对于 npm，请在项目的 `.npmrc` 中设置默认注册表和这三个作用域。

```ini
registry=https://registry.omnitron.dev/
@xec-sh:registry=https://registry.omnitron.dev/
@kysera:registry=https://registry.omnitron.dev/
@omnitron-dev:registry=https://registry.omnitron.dev/
```

对于 pnpm 12，请将以下配置合并到项目根目录的 `pnpm-workspace.yaml` 中。其中 `"@"` 条目用于为其他依赖项选择默认注册表。

```yaml
registries:
  https://registry.omnitron.dev/:
    scopes: ["@", "@omnitron-dev", "@xec-sh", "@kysera"]
```

请将不含令牌的项目配置连同清单和锁文件一起提交，并在 CI 中使用这些相同的文件。

以下示例将 CLI 固定为 Xec 0.13.10。请根据项目的依赖策略选择已发布的版本。使用 npm 在本地安装：

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
npx xec --help
```

或使用 pnpm 12：

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec --version
```

使用 `npm ci` 或 `pnpm install --frozen-lockfile` 即可复现完全一致的安装结果。

在定义好[目录检查](../guides/automation/first-automation.md)后，你可以保留现有的 `npm run check` 入口。在 package scripts 中，本地可执行文件已经自动位于 `PATH` 中。

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

请让该任务直接调用测试运行器。若在此任务内部调用 `npm run check`，会导致循环再次启动自身。如果所有调用方都已经使用 `xec run check`，则可以省略该别名。使用 `pnpm exec xec inspect tasks` 查看已配置的任务，使用 `pnpm exec xec --help` 查看内置命令和项目命令。

对于[使用锁定 pnpm 的 CI](../recipes/integration/github-actions.md#xec-action-setup)，还需在 `package.json` 中提交精确的 `packageManager` 字段，例如 `"pnpm@12.31.0"`。在 runner 上使用该提交前，请先检查 `pnpm-lock.yaml` 中对应的包管理器条目以及各平台归档校验和。

## 库安装 {#package-overview}

库同样使用与[项目注册表设置](#project-installation)相同的配置。请仅安装你的应用实际用到的包。

| 包名 | 职责 |
| --- | --- |
| `@xec-sh/core` | 本地、SSH、Docker 和 Kubernetes 命令执行 |
| `@xec-sh/ssh` | SSH 连接、通道、SFTP 与端口转发 |
| `@xec-sh/linux-fs` | 原子化非替换文件发布与 Linux 目录树校验 |
| `@xec-sh/ops` | 配置、任务、流水线、工作流与发布 |
| `@xec-sh/loader` | 脚本/模块加载与运行时工具 |
| `@xec-sh/kit` | 终端交互提示、进度展示与格式化 |
| `@xec-sh/testing` | 一次性测试夹具与 Vitest 集成 |
| `@xec-sh/cli` | `xec` 可执行文件与项目命令发现 |

```bash
npm install --save-exact @xec-sh/core@0.13.10
```

对于 ESM 项目（`package.json` 中包含 `"type": "module"`），请创建 `inspect.js`：

```javascript
import { $ } from '@xec-sh/core';

console.log(await $`node --version`.text());
```

```bash
node inspect.js
```

库不会自动注入 CLI 脚本全局变量，请在你的应用中显式导入所需的 API。测试辅助包需要兼容的 Vitest 版本；添加前请先查阅该包声明的 peer dependencies。

## 全局安装 {#global-installation-recommended}

全局 npm 安装会忽略项目的 `.npmrc`。请在本次安装命令中指定注册表，以免影响其他项目的默认设置。

```bash
npm install --global --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10
xec --version
```

全局安装的 CLI 可能与项目锁定的 CLI 版本不一致。在需要可复现性的项目内部，请使用 `npm exec -- xec` 或 `pnpm exec xec`。

## 平台行为 {#platform-specific-setup}

仅仅共享执行 API 并不意味着 Shell 语法天然可移植。例如，Windows 的 `cmd.exe` 支持 `&&`，但使用的是 `%NAME%` 而不是 POSIX 的 `$NAME` 变量展开。Windows 上也不会默认预装 POSIX 工具。请使用 Node.js API 进行可移植的文件操作，或在明确将某款 Shell 纳入环境契约时显式指定该 Shell。请参阅[可移植脚本](./portable-scripts.md)。

## 容器安装 {#docker-installation}

使用满足 CLI 要求的 Node 镜像。此示例假设项目锁文件已固定 `@xec-sh/cli`、存在 `inspect.ts` 文件，且项目的 `.npmrc` 仅包含上文所示的公共注册表设置。

```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY inspect.ts ./
CMD ["npm", "exec", "--", "xec", "run", "inspect.ts"]
```

请勿将用户配置文件和凭据放入构建上下文。如果某个独立的私有依赖需要凭据，请为安装步骤挂载专用的 BuildKit secret。

容器不会自动获得 Docker 守护进程或集群的访问权限。仅在工作流确实需要时才授予这些权限。

## 贡献者安装 {#development-installation}

Xec 源码仓库已包含其[注册表配置](https://github.com/xec-sh/xec/blob/main/README.md#private-packages)。无需凭据即可在本地安装并验证源码。发布软件包则需要具备[发布者角色](../ops/release.md#private-registry)。

```bash
git clone https://github.com/xec-sh/xec.git
cd xec
corepack enable
pnpm install --frozen-lockfile
pnpm exec xec verify
pnpm build
```

使用 Kit 需要安装 Bun。完整的工作区构建还需要 Zig 0.15.2 来构建 Linux 辅助程序。开发仓库会为自身的 `.xec` 项目命令固定一个已发布的 Xec 版本。构建候选包用于测试正在开发中的产品，而非使用已发布 CLI 管理仓库的前置条件。请遵循仓库当前的[贡献指南](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md)执行聚焦检查。

## 验证与故障排除 {#verifying-installation}

```bash
node --version
npx xec --version
npx xec run -e "console.log('Xec is ready')"
```

如果公共安装请求凭据或连接了其他注册表，请检查作用域覆盖配置、环境变量设置以及锁文件中的绝对归档 URL。已保存的用户会话也可能发送过期凭据，请尝试使用干净的用户配置文件。以下命令可在不安装任何内容的情况下列出可用版本：

```bash
npm view @xec-sh/cli versions --json --registry=https://registry.omnitron.dev/
```

如果 pnpm 因发布时间而阻止了某个新版本，请等待其满足项目的发布冷却期（release age）策略。请保持完整性校验处于启用状态。

如果启动失败，请检查 Node 版本、解析出的可执行文件路径，以及本地依赖是否从锁文件安装。缺失的项目模块应当直接安装到该项目中；清空所有缓存或添加全局转译器无法修复缺失的依赖声明。

如果全局安装需要管理员权限，请优先改为项目内安装，或使用将安装目录归属当前用户的 Node 版本管理器。

## 更新与卸载 {#updating-xec}

请有计划地进行更新，审查锁文件变更，并运行受影响的项目检查：

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npm install --save-exact @xec-sh/core@0.13.10
```

将 `0.13.10` 替换为你计划采用的版本，且仅更新项目实际使用的包。卸载请使用 `npm uninstall @xec-sh/cli` 或 `npm uninstall --global @xec-sh/cli`；除非你明确打算移除项目配置和运维数据，否则请保留它们。

## 另请参阅 {#see-also}

- [快速入门](./quick-start.md)：完整的首个工作流。
- [包生态](./ecosystem.md)：包边界与入口点。
- [配置故障排除](../configuration/advanced/troubleshooting.md)。
