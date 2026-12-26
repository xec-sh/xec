---
title: "Docker 容器部署"
description: "通过明确的就绪检查与恢复机制部署不可变容器镜像"
slug: "/zh/docs/recipes/deployment/docker-deploy"
locale: "zh"
canonicalId: "recipes/deployment/docker-deploy"
canonicalSha256: "906d0396dcf29228"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Docker 容器部署 {#docker-container-deployment}

## 问题 {#problem}

部署精确指定的容器镜像，同时保留持久化数据并维持可用的回滚恢复镜像。

## 解决方案 {#solution}

由 Docker Compose 负责服务声明，由 Xec 负责命令执行与验收。使用已记录的镜像摘要（digest）、具名 Compose 项目以及真实的应用健康检查。处于运行状态的容器并不等同于健康就绪。

## 快速示例 {#quick-example}

```typescript
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('APP_IMAGE must be a pinned image digest');
const docker = $.env({ APP_IMAGE: image });
await docker`docker compose --project-name myapp -f compose.production.yaml pull`;
await docker`docker compose --project-name myapp -f compose.production.yaml up -d --wait --wait-timeout 120`;
await docker`npm run verify:container-release -- ${image}`;
```

该项目提供了 `verify:container-release`，用于验证提供服务的应用身份与行为。[Compose 的 wait 选项](https://docs.docker.com/reference/cli/docker/compose/up/)会使用服务所声明的健康检查契约。

## 完整的 Docker 部署方案 {#complete-docker-deployment-recipes}

### 配置 {#configuration}

```yaml
# compose.production.yaml — the Node application exposes /health.
services:
  app:
    image: ${APP_IMAGE:?Set the accepted image digest}
    ports:
      - 127.0.0.1:3000:3000
    restart: unless-stopped
    healthcheck:
      test:
        - CMD
        - node
        - --input-type=module
        - -e
        - "const r = await fetch('http://127.0.0.1:3000/health', {signal: AbortSignal.timeout(2000)}); if (!r.ok) process.exitCode = 1"
      interval: 5s
      timeout: 3s
      retries: 12
```

将经过评审的卷、资源限制和应用密钥添加到项目声明中。切勿在可复用示例中放入数据库密码或可变的 `latest` 镜像标签。

### 多阶段 Docker 构建与部署 {#multi-stage-docker-build-and-deploy}

使用应用的多阶段 Dockerfile 构建一次，然后发布该构建产物。源码提交哈希可用作便于发现的标签；在部署前应解析并记录镜像仓库的摘要（digest）。

```typescript
const repository = process.env.IMAGE_REPOSITORY;
const commit = (await $`git rev-parse HEAD`.text()).trim();
if (!repository || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Repository and full commit are required');
const image = `${repository}:${commit}`;
await $`docker build --tag ${image} .`;
await $`docker push ${image}`;
console.log(`Published ${image}; resolve its registry digest for APP_IMAGE`);
```

依赖安装和构建输入由 Dockerfile 和 lockfile 负责管理。Xec 不会额外生成第二套应用构建流程。

### 蓝绿部署 {#blue-green-deployment}

蓝绿部署需要两个独立的服务槽位、经过验证的流量切换以及连接排空（draining）。请将这些定义保留在应用的编排器中。以下 Deployer 钩子用于协调已有的槽位协议；仅靠 Xec 的策略名称并不会自动创建一个负载均衡器。

```typescript
import { Deployer } from '@xec-sh/ops';
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('Pin APP_IMAGE');
const result = await Deployer.create({
  name: 'container-slots', targets: ['myapp'], strategy: 'blue-green', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run slot:prepare -- ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run slot:activate -- ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run slot:verify -- ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run slot:restore-reviewed`; }
  }
}).deploy(image);
if (!result.success) throw new Error(JSON.stringify(result));
```

所命名的 package 脚本必须实现持久化的槽位标识、就绪状态检查、流量路由、排空与恢复。在应用验收成功之前，请保留上一个槽位。

### Docker 镜像仓库管理 {#docker-registry-management}

使用 CI 运行器的凭据机制进行身份认证，然后使用固定版本的仓库引用。切勿回显密码或将其硬编码到 shell 命令中。镜像淘汰属于独立的保留策略；不要在部署过程中清理所有宿主机镜像或删除上一个已验收的摘要。

### 容器监控与日志 {#container-monitoring-and-logging}

```typescript
await $`docker compose --project-name myapp -f compose.production.yaml ps`;
await $`docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app`;
```

使用[健康检查方案](../maintenance/health-checks.md)实现显式就绪检查，使用[日志聚合方案](../maintenance/log-aggregation.md)实现来源归因。

## 使用示例 {#usage-examples}

```bash
APP_IMAGE=registry.example.com/myapp@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef01234567 xec run scripts/deploy-container.ts
```

将快速示例保存到该路径下，并将示例中的占位摘要替换为已验收的镜像仓库摘要。

## 最佳实践 {#best-practices}

保持镜像标识、Compose 项目名称和卷所有权明确清晰。在替换应用之前检查数据库 Schema 兼容性。保留上一个镜像摘要。`up` 可能会替换容器，它本质上并不是无停顿（no-pause）操作。

## 故障排查 {#troubleshooting}

### 容器无法启动 {#container-wont-start}

```bash
docker compose --project-name myapp -f compose.production.yaml ps
docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app
```

在修改重启策略之前，先检查精确的镜像摘要、启动命令、环境变量和已声明的健康检查。

### 内存占用过高 {#high-memory-usage}

检查目标容器的指标与配置的资源限制。切勿为了使测试通过而终止其他项目的容器。

### 网络问题 {#network-issues}

检查已声明的网络、回环端口发布以及目标监听进程。Docker 网络连通性与 HTTP 健康检查响应验证的是不同层面的条件。

## 相关主题 {#related-topics}

- [Node.js 部署](node-app-deploy.md)
- [Kubernetes 部署](k8s-deploy.md)
- [备份与恢复](../maintenance/backup-restore.md)
