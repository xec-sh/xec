---
title: "Node.js 应用部署"
description: "通过显式发布与验收契约部署 Node.js 服务"
slug: "/zh/docs/recipes/deployment/node-app-deploy"
locale: "zh"
canonicalId: "recipes/deployment/node-app-deploy"
canonicalSha256: "e0c36e193119b77b"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Node.js 应用部署 {#nodejs-application-deployment}

## 问题 {#problem}

源码更新、依赖安装、进程切换以及应用处于健康状态，分别属于不同的阶段状态。部署过程必须保留这种区分，并提供一条已知的恢复路径。

## 解决方案 {#solution}

使用共享的 `Deployer` 协调各个目标。应用自身负责其版本安装、进程管理器、数据库兼容性以及耐久的上一版本记录。Xec 负责协调钩子并报告每个目标的结果；它不会根据 `git pull` 或进程名称去猜测发布协议。

## 快速示例 {#quick-example}

目标环境中已经包含经过评审的 `deploy:release` 和 `verify:release` package 脚本。请传入不可变的版本标识符，而不是 `latest`。

```typescript
const version = args[0];
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`npm run deploy:release -- ${version}`;
await server`npm run verify:release -- ${version}`;
```

这两个 package 脚本必须实际执行该版本的安装/激活与验证。Xec 本身并不提供这些特定于应用的命令。

## 完整部署方案 {#complete-deployment-recipe}

### 配置 {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    staging:
      type: ssh
      host: staging.example.com
      user: deploy
      hostKeyChecking: strict
    production:
      type: ssh
      host: production.example.com
      user: deploy
      hostKeyChecking: strict
tasks:
  deploy:
    description: Deploy and verify a prepared release
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy.ts ${params.commit}
```

运行前请预先配置好预期的主机密钥（host key）和凭据。应用的部署入口必须对同一安装实例的并发冲突更新进行串行化控制。

### 部署脚本 {#deployment-script}

```typescript
// scripts/deploy.ts
import { ConfigurationManager, TargetResolver, createTargetEngine, Deployer } from '@xec-sh/ops';
const version = args[0] ?? process.env.RELEASE_COMMIT;
const environment = process.env.DEPLOY_TARGET ?? 'staging';
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const server = (await createTargetEngine(target)).cd('/srv/app');
const result = await Deployer.create({
  name: 'node-service',
  targets: [target.id],
  strategy: 'rolling',
  maxConcurrent: 1,
  abortOnFirstFailure: true,
  timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await server`npm run deploy:prepare -- ${ctx.version}`.signal(ctx.signal); },
    deploy: async ctx => { await server`npm run deploy:activate -- ${ctx.version}`.signal(ctx.signal); },
    verify: async ctx => (await server`npm run verify:release -- ${ctx.version}`.signal(ctx.signal).nothrow()).ok,
    rollback: async ctx => { await server`npm run deploy:restore-reviewed`.signal(ctx.signal); }
  }
}).deploy(version);
console.log(result);
if (!result.success) throw new Error('Deployment failed; inspect target and rollback results');
```

`deploy:prepare` 在不切换进程的情况下校验归档包、兼容性以及可用的恢复版本。`deploy:activate` 执行安装切换。`verify:release` 同时验证版本身份与业务行为。`deploy:restore-reviewed` 恢复到耐久记录的上一个已验收版本并执行验证；当在激活前准备阶段就失败时，它也必须能安全执行。请在目标项目中定义这些脚本。内存中的 `Deployer` 结果并不是耐久的发布账本。

### 部署前检查 {#pre-deployment-checks}

在首次产生状态变更之前，请核验目标身份、可用磁盘空间、精确的产物摘要、模式（schema）兼容性以及恢复产物。运行项目声明的检查：

```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`node --version`;
await server`npm run deploy:preflight`;
```

切勿在当前正在运行的活动目录中重新安装生产依赖作为前置探测。

### 部署后验证 {#post-deployment-validation}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const expected = args[0];
if (!expected) throw new Error('Pass the expected release identity');
await HealthChecker.create().http('https://staging.example.com/health', { status: 200, timeout: 3000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 1000 });
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')
  `npm run verify:release -- ${expected}`;
```

仅凭 HTTP 200 状态码无法区分提供流量的是新版本还是尚未退出的旧进程。

## 零停机部署 {#zero-downtime-deployment}

可用性取决于应用的就绪契约、冗余容量、连接排空（draining）以及兼容的状态迁移。滚动策略只能控制目标的更新顺序；它无法将单进程服务或不兼容的数据库迁移变成零停机更新。在做出零停机承诺之前，请先实测实际的切换和恢复过程。

## 基于 Docker 的部署 {#docker-based-deployment}

对于不可变镜像和显式 Compose 项目，请使用 [Docker 部署方案](docker-deploy.md)。避免在每台生产主机上现场构建，也不要把一个未知镜像重新打标为上一版本。

## 用法示例 {#usage-examples}

```bash
xec run scripts/deploy.ts 0123456789abcdef0123456789abcdef01234567
```

示例中的标识符必须替换为目标环境真实可用的已准备版本。

## 最佳实践 {#best-practices}

将准备、激活和验收三个阶段分离。保留上一版本产物与数据恢复策略。使用按安装实例粒度加锁的机制、有界操作以及显式的应用身份核验。在结果明确之前，不要重试部分完成的变更操作。

## 常见模式 {#common-patterns}

### 按环境配置 {#environment-specific-configuration}

解析显式声明的配置，而不要把环境名称直接当作主机名来解释：

```typescript
import { ConfigurationManager, TargetResolver, createTargetEngine } from '@xec-sh/ops';
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const engine = await createTargetEngine(target);
await engine`hostname`;
```

缺失生产环境目标时必须直接报错失败，绝不能静默退回到本机执行。

### 并行部署 {#parallel-deployment}

对于彼此独立的安装实例，可将 `Deployer` 配置为 `strategy: 'rolling'` 并设置经过评估的 `maxConcurrent` 上限。各钩子必须将 `ctx.target` 解析到对应安装实例的执行引擎。避免在已经受控的部署流程外层再套一层无界的 `Promise.all`。

### 带验证的顺序部署 {#sequential-deployment-with-validation}

使用 `maxConcurrent: 1` 和 `abortOnFirstFailure: true`。只有在前一个目标的钩子和验证全部完成后，才会开始下一个目标；失败的目标与被跳过的目标仍会清晰体现在最终结果中。

## 故障排查 {#troubleshooting}

### 部署失败 {#deployment-fails}

重试前请先检查返回结果及对应名称的目标状态：

```typescript
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')`npm run deploy:status`;
```

应用的 `deploy:status` 应能明确指出当前选定的版本以及任何未完成的切换状态。

### 回滚流程 {#rollback-procedure}

使用记录在案的恢复版本及其已验证产物，而不是凭猜测填写 Git 修订版本。回滚钩子拥有各自有界的恢复作用域，其失败也会被单独报告。回滚代码并不会撤销数据库变更；不兼容的数据迁移需要单独的恢复方案。

## 相关主题 {#related-topics}

- [Docker 部署](docker-deploy.md)
- [健康检查](../maintenance/health-checks.md)
- [备份与恢复](../maintenance/backup-restore.md)
- [部署 API](../../ops/deploy.md)
