---
title: "整合"
description: "CI/CD、雲端供應商與第三方工具的整合指南"
slug: "/zh-tw/docs/integrations"
locale: "zh-tw"
canonicalId: "integrations/index"
canonicalSha256: "5cc807f5dfc4a5b2"
---

# 整合 {#integrations}

## 概觀 {#overview}

先從一個可在開發者本機執行的[驗證任務](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)開始。供應商會佈建 runner、簽出修訂版本並安裝鎖定版本的相依套件。在加入環境或交付憑證之前，先在該處執行同一個任務。

## CI/CD 平台 {#cicd-platforms}

### 可用整合 {#available-integrations}
- [GitHub Actions](../recipes/integration/github-actions.md) - 使用 Xec 的 GitHub Actions 工作流程
- [GitLab CI](../recipes/integration/gitlab-ci.md) - GitLab CI/CD 管線
- [Jenkins](../recipes/integration/jenkins.md) - Jenkins 管線整合
- [AWS 整合](../recipes/integration/aws-integration.md) - AWS 服務整合

如需一般 CI/CD 指引，請參閱：
- [CI/CD 管線指南](../guides/automation/ci-cd-pipelines.md) - 使用 Xec 建置 CI/CD 管線

## 容器與編排平台 {#container--orchestration-platforms}

### Docker {#docker}
- [Docker 目標](../targets/docker/overview.md) - Docker 目標設定
- [Docker Compose](../targets/docker/compose-integration.md) - Docker Compose 整合
- [容器生命週期](../targets/docker/container-lifecycle.md) - 容器管理
- [Docker 網路](../targets/docker/networking.md) - 網路組態
- [Docker 磁碟區](../targets/docker/volume-management.md) - 磁碟區管理

### Kubernetes {#kubernetes}
- [Kubernetes 目標](../targets/kubernetes/overview.md) - K8s 目標組態
- [Pod 執行](../targets/kubernetes/pod-execution.md) - 在 Pod 中執行命令
- [連接埠轉發](../targets/kubernetes/port-forwarding.md) - 服務連接埠轉發
- [日誌串流](../targets/kubernetes/log-streaming.md) - 即時日誌
- [多容器 Pod](../targets/kubernetes/multi-container.md) - 複雜的 Pod 設定

## 開發工作流程 {#development-workflows}

### 部署範例 {#deployment-recipes}
- [Node.js 部署](../recipes/deployment/node-app-deploy.md) - Node.js 應用程式部署
- [靜態網站部署](../recipes/deployment/static-site-deploy.md) - 靜態網站部署
- [Docker 部署](../recipes/deployment/docker-deploy.md) - 容器部署
- [Kubernetes 部署](../recipes/deployment/k8s-deploy.md) - K8s 部署自動化

### 基礎架構管理 {#infrastructure-management}
- [伺服器管理](../guides/infrastructure/server-management.md) - 管理多台伺服器
- [容器編排](../guides/infrastructure/container-orchestration.md) - Docker/K8s 工作流程

## 快速整合範例 {#quick-integration-examples}

### GitHub Actions {#github-actions}

使用[完整工作流程](../recipes/integration/github-actions.md#complete-cicd-workflow)來設定 Node 與鎖定版本的 pnpm 二進位檔。在執行凍結安裝（frozen install）之後，由單一步驟執行檢查。

```yaml
- run: pnpm exec xec run ci
```

### Docker 整合 {#docker-integration}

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

### AWS 整合 {#aws-integration}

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

### GitLab CI 整合 {#gitlab-ci-integration}

[GitLab 範例](../recipes/integration/gitlab-ci.md)使用 npm。在驗證作業中執行 `npm ci`，接著執行 `npx --no-install xec run ci`。請將環境憑證保留在獨立的受保護作業中。

### Jenkins 管線 {#jenkins-pipeline}

兩種 [Jenkins 管線風格](../recipes/integration/jenkins.md)皆在簽出與安裝後執行相同的任務。請使用 agent 標籤選擇執行時期。在處理報告之前先擷取任務的結束狀態。

## 整合模式 {#integration-patterns}

### Webhook 處理常式 {#webhook-handlers}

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

### API 整合 {#api-integrations}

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

### 事件驅動自動化 {#event-driven-automation}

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

## 安全性考量 {#security-considerations}

### 密鑰管理 {#secret-management}

1. **切勿將密鑰提交**至版本控制系統
2. **使用環境變數**或密鑰管理服務
3. 定期**輪替憑證**
4. **限制密鑰範圍**至所需的最小權限
5. 透過日誌記錄**稽核密鑰存取**

如需安全的憑證處理方式，請參閱：
- [Secrets 命令](../commands/built-in/secrets.md) - 使用 Xec 管理密鑰

### 網路安全 {#network-security}

1. **使用 SSH 金鑰**取代密碼
2. 在可行處**實作 IP 白名單**
3. **使用 VPN 或堡壘主機**存取正式環境
4. 為所有操作**啟用稽核日誌**
5. 對所有通訊**使用 TLS/SSL**

## 效能最佳化 {#performance-optimization}

### 連線池 {#connection-pooling}

```typescript
// Engines derived from $ share its adapter pool. The CLI disposes it at exit.
const server = $.ssh({ host: 'prod.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
```

如需進一步了解連線池，請參閱：
- [連線池](../core/execution-engine/features/connection-pooling.md) - SSH 連線管理

### 快取策略 {#caching-strategies}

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

## 疑難排解 {#troubleshooting}

### 常見問題 {#common-issues}

1. **驗證失敗** - 檢查憑證與權限
2. **網路逾時** - 調整逾時值並檢查連線能力
3. **速率限制** - 實作退避（backoff）與重試邏輯
4. **API 變更** - 讓 SDK 與整合保持最新狀態
5. **資源限制** - 適時監控並擴展資源

### 除錯技巧 {#debug-techniques}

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

## 相關文件 {#related-documentation}

- [CI/CD 管線](../guides/automation/ci-cd-pipelines.md) - CI/CD 最佳實務
- [API 參考](../api/index.md) - 核心 API 文件
- [組態](../configuration/overview.md) - 組態指南
- [範例集](../recipes/index.md) - 整合範例
- [設計模式](../patterns/index.md) - 常見模式與最佳實務
