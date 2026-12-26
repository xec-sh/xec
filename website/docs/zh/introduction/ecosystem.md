---
sidebar_position: 5
sidebar_label: "生态体系"
title: "Xec 生态体系"
description: "Xec 生态体系概览——软件包、架构与集成"
slug: "/zh/docs/introduction/ecosystem"
locale: "zh"
canonicalId: "introduction/ecosystem"
canonicalSha256: "cea0581970973e74"
---

# Xec 生态体系 {#the-xec-ecosystem}

Xec 将命令执行、SSH 连接、运维操作、脚本加载、终端 UI 与测试基础设施拆分为权责明确的独立软件包。CLI 将这些能力组合起来服务于项目自动化。以下示例均基于 Xec 0.13.10；SSH 软件包首次发布于 0.13.0。

## 架构 {#architecture}

这些软件包构成了清晰的分层：最上层是基于运维库的轻量级 CLI，运维库又构建在执行引擎与其他基础软件包之上。箭头从每个软件包指向其所依赖的对象；`@xec-sh/testing` 独立存在——它仅被测试套件使用。

```mermaid
flowchart TD
    subgraph FOUNDATION["Foundation packages"]
        CORE["@xec-sh/core<br/>Shell execution engine"]
        LOADER["@xec-sh/loader<br/>Script loading, modules"]
        KIT["@xec-sh/kit<br/>TUI/CLI components"]
        TESTING["@xec-sh/testing<br/>Test utilities"]
    end
    CLI["@xec-sh/cli<br/>Thin CLI wrapper"] --> OPS["@xec-sh/ops<br/>DevOps operations library"]
    CORE --> SSH["@xec-sh/ssh<br/>Connections and channels"]
    OPS --> CORE
    OPS --> LOADER
    OPS --> KIT
    LOADER --> KIT
```

## 软件包 {#packages}

在运行这些示例之前，请先为 [pnpm 12 配置项目仓库源](./installation.md#project-installation)。同一个 URL 同时提供 Xec 软件包及公共依赖。

### @xec-sh/core {#xec-shcore}
Shell 执行引擎。使用它在本地、通过 SSH、在 Docker 容器中或 Kubernetes Pod 上运行命令。

```bash
pnpm add --save-exact @xec-sh/core@0.13.10
```

```typescript
import { $, configure } from '@xec-sh/core';

// Local execution
const result = await $`echo "Hello, world!"`;

// SSH
const $ssh = $.ssh({ host: 'server.example.com', username: 'deploy' });
await $ssh`docker-compose up -d`;

// Docker
const $docker = $.docker({ container: 'my-app' });
await $docker`npm run build`;

// Kubernetes
const $k8s = $.k8s({ pod: 'api-server', namespace: 'production' });
await $k8s`cat /var/log/app.log`;

// Utilities
import { echo, sleep, glob, kill, parseDuration } from '@xec-sh/core';
await sleep('5s');
echo`Build complete!`;
const files = await glob('src/**/*.ts');
```

### @xec-sh/ssh {#xec-shssh}

```bash
pnpm add --save-exact @xec-sh/ssh@0.13.10
```

自研的 SSH 客户端：负责主机信任、密码学、连接租约、通道、SFTP 与端口转发。Core 将这些底层机制委托给它实现。终端和文件管理器等应用也可以脱离命令执行引擎而独立使用该软件包。关于 SSH API，请参阅 [SSH 库指南](../ssh/overview.md) 和 [与 ssh2 的对比](../ssh/comparison.md)。

### @xec-sh/linux-fs {#xec-shlinux-fs}

```bash
pnpm add --save-exact @xec-sh/linux-fs@0.13.10
```

这个可选软件包用于在 Linux x64 和 arm64 平台上发布已完成同步的常规文件。`renameNoReplace` 接收一个打开的目录句柄和该目录中的两个名称；若目标已存在，则返回 `EEXIST`。若目录同步失败，它会报告发布已经发生。调用方可以利用这一区分在中断后核对并协调状态记录。

`describeLinuxTree` 用于在交付前记录受信任的源目录树。`linuxTreeVerifierPath` 用于定位适用于 x64 或 arm64 的独立静态验证器。接收方管理员可以在运行安装器之前对完整的暂存 Linux 目录树进行校验，验证器会检查所有权、权限、文件内容及内部符号链接。请将验证器置于传输过程之外并单独对其认证。

### @xec-sh/ops {#xec-shops}
DevOps 运维操作库。可在任何项目中独立使用——无需依赖 CLI。

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

```typescript
import { Deployer, HealthChecker, Pipeline, Workflow, Discovery } from '@xec-sh/ops';

// Deploy with health checks
const deployer = Deployer.create({
  name: 'api',
  targets: ['web-1', 'web-2'],
  strategy: 'rolling',
  hooks: {
    deploy: async (ctx) => { await ctx.exec`docker pull myapp:${ctx.version}`; },
    verify: async (ctx) => ctx.healthCheck(),
  },
});
await deployer.deploy('v1.2.3');

// CI/CD Pipeline
const result = await Pipeline.create('ci')
  .step('test', { run: 'pnpm test', matrix: { node: ['22', '24'] } })
  .step('build', { run: 'pnpm build', dependsOn: ['test'] })
  .step('deploy', { run: 'pnpm deploy', dependsOn: ['build'], condition: ctx => ctx.branch === 'main' })
  .run({ branch: 'main' });

// Health checks
const report = await HealthChecker.create()
  .http('https://api.example.com/health')
  .tcp('db.example.com', 5432)
  .command('docker ps', { contains: 'my-service' })
  .run();

// Infrastructure discovery
const targets = await Discovery.create()
  .docker({ label: 'env=prod' })
  .kubernetes({ namespace: 'production' })
  .scan();

// Configuration management
import { ConfigurationManager } from '@xec-sh/ops';
const config = new ConfigurationManager({
  projectRoot: '/my/project',
  configDirName: '.myapp',       // Custom config dir
  envPrefix: 'MYAPP_',           // Custom env prefix
});
```

### @xec-sh/kit {#xec-shkit}
用于构建 CLI 界面的 TUI 组件——提示符、加载指示器、表格与颜色输出。

```bash
pnpm add --save-exact @xec-sh/kit@0.13.10
```

```typescript
import { text, select, confirm, spinner, prism, table, date } from '@xec-sh/kit';

const name = await text({ message: 'Project name?' });
const framework = await select({
  message: 'Framework?',
  options: [
    { value: 'next', label: 'Next.js' },
    { value: 'nuxt', label: 'Nuxt' },
  ],
});
const s = spinner();
s.start('Installing...');
// ...
s.stop('Done!');
```

### @xec-sh/loader {#xec-shloader}
脚本加载、模块解析、REPL 与 TypeScript 转译。

```bash
pnpm add --save-exact @xec-sh/loader@0.13.10
```

```typescript
import { ScriptExecutor, ModuleLoader, startREPL, FileWatcher, PluginManager } from '@xec-sh/loader';

// Execute TypeScript scripts
const executor = new ScriptExecutor();
await executor.executeScript('./deploy.ts');

// Watch mode
const watcher = new FileWatcher('./src', { extensions: ['.ts'] });
watcher.on('change', (event) => console.log(`Changed: ${event.relativePath}`));
watcher.start();

// Plugin system
const plugins = new PluginManager();
plugins.register({
  name: 'alias',
  resolveSpecifier: (spec) => spec.startsWith('@/') ? spec.replace('@/', './src/') : undefined,
});
```

### @xec-sh/testing {#xec-shtesting}
适用于 Docker/SSH/Kubernetes 测试环境的 Vitest 辅助工具。需要 Vitest 5.1 作为必需的对等依赖（peer dependency）；请在 `*.test.ts` 文件中使用 `pnpm exec vitest run` 运行以下内容。

```bash
pnpm add --save-exact -D @xec-sh/testing@0.13.10 vitest@^5.1.0
```

```typescript
import { it } from 'vitest';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH Tests', () => {
  it('should execute on remote', async () => {
    const config = getSSHConfig('ubuntu-apt');
    // ...
  });
});
```

### @xec-sh/cli {#xec-shcli}
`xec` 命令行工具——`@xec-sh/ops` 之上的轻量级封装。

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec run deploy.ts
pnpm exec xec on server-1 "docker-compose up -d"
pnpm exec xec in my-container "npm test"
```

## 软件包选型指南 {#when-to-use-which-package}

| 使用场景 | 软件包 |
|----------|---------|
| SSH 通道、文件传输与连接所有权管理 | `@xec-sh/ssh` |
| 在 TypeScript 中编写 Shell 脚本 | `@xec-sh/core` |
| DevOps 自动化操作库 | `@xec-sh/ops` |
| 构建 CLI 工具 | `@xec-sh/kit` |
| 脚本与模块加载 | `@xec-sh/loader` |
| 测试基础设施 | `@xec-sh/testing` |
| 开箱即用的 CLI | `@xec-sh/cli` |

## 核心设计原则 {#key-design-principles}

1. **库优先** — 所有功能均沉淀在库（`core`、`ops`）中，CLI 只是轻量级封装
2. **零厂商锁定** — 每个软件包均可独立使用
3. **类型安全** — 启用严格模式的完整 TypeScript 支持，公共 API 中不存在 `any`
4. **跨运行时** — 兼容 Node.js、Bun 与 Deno
5. **可组合** — 按需自由搭配使用各个软件包
6. **生产就绪** — 内置连接池、重试策略、健康检查与密钥管理
