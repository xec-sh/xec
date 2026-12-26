---
title: "集成指南"
description: "CI/CD、云服务商与第三方工具的集成指南"
slug: "/zh/docs/integrations"
locale: "zh"
canonicalId: "integrations/index"
canonicalSha256: "5cc807f5dfc4a5b2"
---

# 集成指南 {#integrations}

## 概述 {#overview}

先从一个可在开发者本机运行的[验证任务](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)开始。CI/CD 提供方会分配运行器（runner）、检出代码修订版本并安装锁定版本的依赖项。在添加部署环境或发布凭据之前，先在本地和流水线中运行相同的任务。

## CI/CD 平台 {#cicd-platforms}

### 可用集成 {#available-integrations}
- [GitHub Actions](../recipes/integration/github-actions.md) - 结合 Xec 的 GitHub Actions 工作流
- [GitLab CI](../recipes/integration/gitlab-ci.md) - GitLab CI/CD 流水线
- [Jenkins](../recipes/integration/jenkins.md) - Jenkins 流水线集成
- [AWS 集成](../recipes/integration/aws-integration.md) - AWS 服务集成

通用 CI/CD 指南请参阅：
- [CI/CD 流水线指南](../guides/automation/ci-cd-pipelines.md) - 使用 Xec 构建 CI/CD 流水线

## 容器与编排平台 {#container--orchestration-platforms}

### Docker {#docker}
- [Docker 目标](../targets/docker/overview.md) - Docker 目标配置
- [Docker Compose](../targets/docker/compose-integration.md) - Docker Compose 集成
- [容器生命周期](../targets/docker/container-lifecycle.md) - 容器管理
- [Docker 网络](../targets/docker/networking.md) - 网络配置
- [Docker 卷](../targets/docker/volume-management.md) - 卷管理

### Kubernetes {#kubernetes}
- [Kubernetes 目标](../targets/kubernetes/overview.md) - K8s 目标配置
- [Pod 执行](../targets/kubernetes/pod-execution.md) - 在 Pod 中执行命令
- [端口转发](../targets/kubernetes/port-forwarding.md) - 服务端口转发
- [日志流式传输](../targets/kubernetes/log-streaming.md) - 实时日志
- [多容器 Pod](../targets/kubernetes/multi-container.md) - 复杂 Pod 配置

## 开发工作流 {#development-workflows}

### 部署方案 {#deployment-recipes}
- [Node.js 部署](../recipes/deployment/node-app-deploy.md) - Node.js 应用部署
- [静态站点部署](../recipes/deployment/static-site-deploy.md) - 静态网站部署
- [Docker 部署](../recipes/deployment/docker-deploy.md) - 容器部署
- [Kubernetes 部署](../recipes/deployment/k8s-deploy.md) - K8s 部署自动化

### 基础设施管理 {#infrastructure-management}
- [服务器管理](../guides/infrastructure/server-management.md) - 管理多台服务器
- [容器编排](../guides/infrastructure/container-orchestration.md) - Docker/K8s 工作流

## 快速集成示例 {#quick-integration-examples}

### GitHub Actions {#github-actions}

使用[完整工作流](../recipes/integration/github-actions.md#complete-cicd-workflow)来配置 Node 和固定版本的 pnpm 二进制文件。在执行冻结安装（frozen install）之后，通过单个步骤运行全部检查。

```yaml
- run: pnpm exec xec run ci
```

### Docker 集成 {#docker-integration}

```typescript
import { $ } from '@xec-sh/core';

// The remote compose.yaml owns ports, volumes and service configuration.
async function deployDocker(tag: string) {
  if (!/^[a-zA-Z0-9_.-]+$/.test(tag)) throw new Error('Invalid image tag');
  const image = `registry.example.com/myapp:${tag}`;
  await $`docker build -t ${image} .`;
  await $`docker push ${image}`;
  const remote = $.ssh({ host: 'prod.example.com', username: 'deploy' })
    .cd('/srv/myapp').env({ APP_IMAGE: image });
  // compose.yaml reads APP_IMAGE. up replaces the container; restart would not.
  await remote`docker compose pull`;
  await remote`docker compose up -d --wait`;
}
```

### AWS 集成 {#aws-integration}

```typescript
async function deployToECS(cluster: string, service: string) {
  const registry = process.env.ECR_REGISTRY;
  if (!registry) throw new Error('ECR_REGISTRY is required');
  await $`aws ecr get-login-password --region us-east-1`
    .pipe($`docker login --username AWS --password-stdin ${registry}`);
  const image = `${registry}/${service}:latest`;
  await $`docker build -t ${image} .`;
  await $`docker push ${image}`;
  // The service task definition must reference this image tag.
  await $`aws ecs update-service --cluster ${cluster} --service ${service} --force-new-deployment`;
  await $`aws ecs wait services-stable --cluster ${cluster} --services ${service}`.timeout(600_000);
}
```

### Kubernetes 部署 {#kubernetes-deployment}

```typescript
async function deployToK8s(context: string, namespace: string, deployment: string, image: string) {
  // Use the same explicit context and namespace for change and acceptance.
  const kubeArgs = ['--context', context, '--namespace', namespace];
  await $`kubectl ${kubeArgs} set image ${`deployment/${deployment}`} ${`app=${image}`}`;
  await $`kubectl ${kubeArgs} rollout status ${`deployment/${deployment}`} --timeout=10m`.timeout(610_000);
}
```

### GitLab CI 集成 {#gitlab-ci-integration}

[GitLab 方案](../recipes/integration/gitlab-ci.md)使用 npm。在验证作业中先运行 `npm ci`，再运行 `npx --no-install xec run ci`。将环境凭据保留在单独的受保护作业中。

### Jenkins 流水线 {#jenkins-pipeline}

两种 [Jenkins 流水线风格](../recipes/integration/jenkins.md)都会在检出和安装依赖后运行同一任务。使用 agent 标签选择运行时环境，并在处理报告之前捕获任务的退出状态。

## 集成模式 {#integration-patterns}

### Webhook 处理程序 {#webhook-handlers}

```typescript
// Invoke only after the HTTP boundary authenticates the sender, verifies the
// signature on raw bytes and authorizes this repository. Do not expose this as
// an unauthenticated endpoint. The checkout is an isolated, unprivileged CI workspace.
async function validateVerifiedCommit(commit: string) {
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)) throw new Error('Expected a full Git object ID');
  const checkedOut = await $`git rev-parse HEAD`.text();
  if (checkedOut.trim() !== commit) throw new Error('Checkout does not match the verified event');
  await $`npm ci`;
  await $`npx --no-install xec run ci`;
}
```

### API 集成 {#api-integrations}

```typescript
async function createJiraIssue(title: string, description: string) {
  const { JIRA_URL, JIRA_USER, JIRA_TOKEN } = process.env;
  if (!JIRA_URL || !JIRA_USER || !JIRA_TOKEN) throw new Error('Jira credentials and URL are required');
  const response = await fetch(new URL('/rest/api/2/issue', JIRA_URL), {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: `Basic ${Buffer.from(`${JIRA_USER}:${JIRA_TOKEN}`).toString('base64')}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ fields: {
      project: { key: 'PROJ' }, summary: title, description, issuetype: { name: 'Task' }
    } })
  });
  if (!response.ok) throw new Error(`Jira returned HTTP ${response.status}`);
  return response.json();
}
```

### Slack 通知 {#slack-notifications}

```typescript
async function notifySlack(webhook: string, message: string) {
  const response = await fetch(webhook, {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: message })
  });
  if (!response.ok) throw new Error(`Notification failed with HTTP ${response.status}`);
}
```

### 事件驱动自动化 {#event-driven-automation}

```typescript
import { Pipeline } from '@xec-sh/ops';

// The trusted event handler selects this versioned pipeline.
const result = await Pipeline.create('delivery')
  .step('tests', { run: 'npm test' })
  .step('build', { run: 'npm run build', dependsOn: ['tests'] })
  .step('deploy', { run: 'npm run deploy', dependsOn: ['build'] })
  .run({}, { onEvent: event => { console.log(event.type); } });
if (!result.success) throw new Error('Delivery failed');
```

## 安全注意事项 {#security-considerations}

### 密钥管理 {#secret-management}

1. **切勿将密钥提交**到版本控制系统中
2. **使用环境变量**或专用密钥管理服务
3. **定期轮换凭据**
4. **限制密钥作用域**至所需的最小权限
5. 通过日志**审计密钥访问**

有关安全处理凭据的更多信息，请参阅：
- [Secrets 命令](../commands/built-in/secrets.md) - 使用 Xec 管理密钥

### 网络安全 {#network-security}

1. **使用 SSH 密钥**替代密码认证
2. 在可行的情况下**实施 IP 白名单**
3. 为生产环境访问**使用 VPN 或堡垒机（bastion host）**
4. 为所有操作**启用审计日志**
5. 所有通信均**使用 TLS/SSL**

## 性能优化 {#performance-optimization}

### 连接池 {#connection-pooling}

```typescript
// Engines derived from $ share its adapter pool. The CLI disposes it at exit.
const server = $.ssh({ host: 'prod.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
```

有关连接池的更多信息，请参阅：
- [连接池](../core/execution-engine/features/connection-pooling.md) - SSH 连接管理

### 缓存策略 {#caching-strategies}

```typescript
// Cache only observations whose staleness is acceptable; refresh before mutation.
const cache = new Map<string, { checkedAt: number; healthy: boolean }>();
async function getHealth(url: string) {
  const cached = cache.get(url);
  if (cached && Date.now() - cached.checkedAt < 5_000) return cached.healthy;
  const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
  const healthy = response.ok;
  cache.set(url, { checkedAt: Date.now(), healthy });
  return healthy;
}
```

## 故障排查 {#troubleshooting}

### 常见问题 {#common-issues}

1. **认证失败** - 检查凭据与权限配置
2. **网络超时** - 调整超时值并检查网络连通性
3. **速率限制** - 实现退避（backoff）与重试逻辑
4. **API 变更** - 保持 SDK 与集成组件处于最新状态
5. **资源限制** - 进行监控并按需扩容

### 调试技巧 {#debug-techniques}

```bash
# Enable debug output
xec --verbose run scripts/deploy.ts

# Test connectivity
xec on hosts.production echo test

# Verify credentials
xec inspect --validate

# Check API access
curl -H "Authorization: Bearer $TOKEN" https://api.example.com/status
```

## 相关文档 {#related-documentation}

- [CI/CD 流水线](../guides/automation/ci-cd-pipelines.md) - CI/CD 最佳实践
- [API 参考](../api/index.md) - 核心 API 文档
- [配置指南](../configuration/overview.md) - 配置说明
- [实战方案](../recipes/index.md) - 集成示例
- [常用模式](../patterns/index.md) - 常见模式与最佳实践
