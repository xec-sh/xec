---
title: "インテグレーション"
description: "CI/CD、クラウドプロバイダー、サードパーティツールとの統合ガイド"
slug: "/ja/docs/integrations"
locale: "ja"
canonicalId: "integrations/index"
canonicalSha256: "5cc807f5dfc4a5b2"
---

# インテグレーション {#integrations}

## 概要 {#overview}

まずは開発者マシンで実行できる 1 つの[検証タスク](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)から始めましょう。プロバイダーがランナーをプロビジョニングし、リビジョンをチェックアウトして、ロックされた依存関係をインストールします。環境やデプロイ用の認証情報を追加する前に、同じタスクをその環境で実行してください。

## CI/CD プラットフォーム {#cicd-platforms}

### 利用可能なインテグレーション {#available-integrations}
- [GitHub Actions](../recipes/integration/github-actions.md) - Xec を用いた GitHub Actions ワークフロー
- [GitLab CI](../recipes/integration/gitlab-ci.md) - GitLab CI/CD パイプライン
- [Jenkins](../recipes/integration/jenkins.md) - Jenkins パイプライン統合
- [AWS インテグレーション](../recipes/integration/aws-integration.md) - AWS サービス統合

一般的な CI/CD のガイダンスについては以下を参照してください。
- [CI/CD パイプラインガイド](../guides/automation/ci-cd-pipelines.md) - Xec による CI/CD パイプラインの構築

## コンテナおよびオーケストレーションプラットフォーム {#container--orchestration-platforms}

### Docker {#docker}
- [Docker ターゲット](../targets/docker/overview.md) - Docker ターゲットのセットアップ
- [Docker Compose](../targets/docker/compose-integration.md) - Docker Compose 統合
- [コンテナライフサイクル](../targets/docker/container-lifecycle.md) - コンテナ管理
- [Docker ネットワーキング](../targets/docker/networking.md) - ネットワーク設定
- [Docker ボリューム](../targets/docker/volume-management.md) - ボリューム管理

### Kubernetes {#kubernetes}
- [Kubernetes ターゲット](../targets/kubernetes/overview.md) - K8s ターゲットの設定
- [Pod 実行](../targets/kubernetes/pod-execution.md) - Pod 内での実行
- [ポートフォワーディング](../targets/kubernetes/port-forwarding.md) - サービスフォワーディング
- [ログストリーミング](../targets/kubernetes/log-streaming.md) - リアルタイムログ
- [マルチコンテナ Pod](../targets/kubernetes/multi-container.md) - 複雑な Pod 構成

## 開発ワークフロー {#development-workflows}

### デプロイレシピ {#deployment-recipes}
- [Node.js デプロイ](../recipes/deployment/node-app-deploy.md) - Node.js アプリケーションのデプロイ
- [静的サイトデプロイ](../recipes/deployment/static-site-deploy.md) - 静的ウェブサイトのデプロイ
- [Docker デプロイ](../recipes/deployment/docker-deploy.md) - コンテナのデプロイ
- [Kubernetes デプロイ](../recipes/deployment/k8s-deploy.md) - K8s デプロイの自動化

### インフラストラクチャ管理 {#infrastructure-management}
- [サーバー管理](../guides/infrastructure/server-management.md) - 複数サーバーの管理
- [コンテナオーケストレーション](../guides/infrastructure/container-orchestration.md) - Docker/K8s ワークフロー

## クイック統合例 {#quick-integration-examples}

### GitHub Actions {#github-actions}

Node と固定された pnpm バイナリをセットアップするには、[完全なワークフロー](../recipes/integration/github-actions.md#complete-cicd-workflow)を使用してください。frozen install の後、1 つのステップでチェックを実行します。

```yaml
- run: pnpm exec xec run ci
```

### Docker 統合 {#docker-integration}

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

### AWS 統合 {#aws-integration}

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

### Kubernetes デプロイ {#kubernetes-deployment}

```typescript
async function deployToK8s(context: string, namespace: string, deployment: string, image: string) {
  // Use the same explicit context and namespace for change and acceptance.
  const kubeArgs = ['--context', context, '--namespace', namespace];
  await $`kubectl ${kubeArgs} set image ${`deployment/${deployment}`} ${`app=${image}`}`;
  await $`kubectl ${kubeArgs} rollout status ${`deployment/${deployment}`} --timeout=10m`.timeout(610_000);
}
```

### GitLab CI 統合 {#gitlab-ci-integration}

[GitLab レシピ](../recipes/integration/gitlab-ci.md)では npm を使用します。検証ジョブ内で `npm ci` に続いて `npx --no-install xec run ci` を実行してください。環境認証情報は別の保護されたジョブに保持します。

### Jenkins パイプライン {#jenkins-pipeline}

どちらの [Jenkins パイプライン形式](../recipes/integration/jenkins.md)でも、チェックアウトとインストール後に同じタスクを実行します。ランタイムの選択には agent ラベルを使用してください。レポートを処理する前にタスクの終了ステータスを取得してください。

## 統合パターン {#integration-patterns}

### Webhook ハンドラー {#webhook-handlers}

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

### API 統合 {#api-integrations}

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

### イベント駆動の自動化 {#event-driven-automation}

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

## セキュリティに関する考慮事項 {#security-considerations}

### シークレット管理 {#secret-management}

1. **シークレットをバージョン管理にコミットしない**
2. **環境変数**またはシークレット管理サービスを使用する
3. **認証情報を定期的にローテーションする**
4. **シークレットのスコープ**を必要最小限の権限に制限する
5. **ログを通じてシークレットへのアクセスを監査する**

認証情報の安全な取り扱いについては以下を参照してください。
- [Secrets コマンド](../commands/built-in/secrets.md) - Xec でのシークレット管理

### ネットワークセキュリティ {#network-security}

1. **パスワードではなく SSH 鍵を使用する**
2. **可能な限り IP ホワイトリストを実装する**
3. **本番アクセスには VPN または踏み台ホストを使用する**
4. **すべての操作で監査ログを有効にする**
5. **すべての通信に TLS/SSL を使用する**

## パフォーマンス最適化 {#performance-optimization}

### コネクションプーリング {#connection-pooling}

```typescript
// Engines derived from $ share its adapter pool. The CLI disposes it at exit.
const server = $.ssh({ host: 'prod.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
```

コネクションプーリングの詳細については以下を参照してください。
- [コネクションプーリング](../core/execution-engine/features/connection-pooling.md) - SSH 接続管理

### キャッシュ戦略 {#caching-strategies}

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

## トラブルシューティング {#troubleshooting}

### よくある問題 {#common-issues}

1. **認証エラー** - 認証情報と権限を確認する
2. **ネットワークタイムアウト** - タイムアウト値を調整し、接続性を確認する
3. **レート制限** - バックオフおよびリトライロジックを実装する
4. **API の変更** - SDK とインテグレーションを最新に保つ
5. **リソース制限** - 適切に監視・スケーリングする

### デバッグ手法 {#debug-techniques}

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

## 関連ドキュメント {#related-documentation}

- [CI/CD パイプライン](../guides/automation/ci-cd-pipelines.md) - CI/CD のベストプラクティス
- [API リファレンス](../api/index.md) - コア API ドキュメント
- [設定](../configuration/overview.md) - 設定ガイド
- [レシピ](../recipes/index.md) - 統合例
- [パターン](../patterns/index.md) - 共通パターンとベストプラクティス
