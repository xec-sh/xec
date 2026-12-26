---
title: "サービスのヘルスモニタリング"
description: "複数環境にわたるサービスの健全性と可用性を監視する"
slug: "/ja/docs/recipes/maintenance/health-checks"
locale: "ja"
canonicalId: "recipes/maintenance/health-checks"
canonicalSha256: "65a70c786eca0905"
source_files:
  - packages/ops/src/health/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# サービスのヘルスモニタリング {#service-health-monitoring}

## 課題 {#problem}

複数の環境（ローカル、コンテナ、Kubernetes、リモートサーバー）にわたってサービスの健全性と可用性を監視するには、異なるツールやアプローチが必要になります。チームには、一貫したヘルスチェック、自動アラート、および履歴トラッキングが求められます。

## 解決策 {#solution}

Xec は、すべてのターゲットタイプに対して同じ API を使用してヘルスチェックを実行することで、ヘルスモニタリングへの統一されたアプローチを提供し、デプロイ環境に関係なく一貫した監視を可能にします。

## クイックサンプル {#quick-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .http('http://127.0.0.1:3000/health', { timeout: 2000, status: 200 })
  .tcp('127.0.0.1', 5432, { timeout: 1000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
```

## 完全なヘルスモニタリングシステム {#complete-health-monitoring-system}

### 1. マルチ環境ヘルスチェック {#1-multi-environment-health-checks}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create()
  .http('https://staging.example.com/health', { timeout: 5000 })
  .custom('production-service', async () => {
    const result = await $.ssh({ host: 'prod.example.com', username: 'observer' })
      `curl --fail --silent http://localhost:3000/health`.timeout(5000).nothrow();
    return result.ok;
  });
const report = await checker.run();
for (const check of report.checks) console.log(check.name, check.healthy, check.error ?? check.message);
if (!report.healthy) throw new Error('One or more services failed their declared check');
```

### 2. Docker コンテナのヘルスモニタリング {#2-docker-container-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create().custom('app-container', async () => {
  const result = await $`docker inspect --format=${'{{.State.Health.Status}}'} app-container`.timeout(5000).nothrow();
  return result.ok && result.stdout.trim() === 'healthy';
});
const report = await checker.run();
console.log(report);
// Running without a declared healthcheck is not evidence of application health.
if (!report.healthy) process.exitCode = 1;
```

### 3. Kubernetes Pod のヘルスモニタリング {#3-kubernetes-pod-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('kubectl --context staging --namespace myapp wait --for=condition=Ready pod --all --timeout=10s', { timeout: 15_000 })
  .http('https://staging.example.com/health', { timeout: 3000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
// Pod readiness and application health are separate observations.
```

### 4. 継続的なヘルスモニタリング {#4-continuous-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
import { getExecutionSignal } from '@xec-sh/core';
import { setTimeout as delay } from 'node:timers/promises';
const signal = getExecutionSignal();
const checker = HealthChecker.create().http('http://127.0.0.1:3000/health', { timeout: 2000 });
while (true) {
  signal?.throwIfAborted();
  const report = await checker.run({ signal });
  console.log(JSON.stringify(report));
  await delay(10_000, undefined, { signal });
}
// A supervisor owns this process; alert routing belongs to the monitoring system.
```

### 5. 構成ファイル {#5-configuration-file}

ターゲットに名前を付けるには通常の Xec 構成を使用し、実際のプローブは型付き `HealthChecker` スクリプトで定義します。暗黙的な別のヘルスチェック用 YAML ローダーは存在しません。

```yaml
version: '1.0'
targets:
  hosts:
    production:
      type: ssh
      host: prod.example.com
      user: observer
```

上記のカスタム SSH プローブではホストを明示的に指定しています。代わりに構成済みの名前を使用するには、[構成ガイド](../../configuration/overview.md) に示されているように、`ConfigurationManager` と `TargetResolver` を通じて解決してください。

### 6. Xec タスク構成 {#6-xec-task-configuration}

```yaml
version: '1.0'
tasks:
  health:check:
    description: Run the bounded health-check script once
    command: xec run scripts/health-check.ts
  health:monitor:
    description: Run the continuous monitor in the foreground
    command: xec run scripts/continuous-monitor.ts
```

対応するサンプルをこれらのパスに保存してください。継続タスクは外部スーパーバイザーで管理できます。`daemon: true` は Xec のタスクオプションではありません。

## ベストプラクティス {#best-practices}

### 1. ヘルスチェックの設計 {#1-health-check-design}
- **高速なチェック**: ヘルスチェックは 5 秒未満に保ちます
- **依存関係のチェック**: 重要な依存関係（DB、キャッシュなど）を検証します
- **グレースフルデグラデーション**: 致命的な障害と非致命的な障害を区別します
- **詳細なレスポンス**: バージョン、稼働時間、および依存関係のステータスを含めます

### 2. 監視戦略 {#2-monitoring-strategy}
- **マルチレベルチェック**: アプリケーション、システム、およびインフラストラクチャの健全性
- **適切な間隔**: 鮮度と負荷のバランスを取ります
- **履歴トラッキング**: トレンド分析のためにメトリクスを保存します
- **自動復旧**: 可能な場合は自己修復を実装します

### 3. アラート管理 {#3-alert-management}
- **スマートなアラート**: 適切なしきい値によりアラート疲れを回避します
- **エスカレーションパス**: 明確なエスカレーション手順を定義します
- **ランブック連携**: アラートを復旧ガイドにリンクします
- **相関分析**: 関連するアラートをグループ化して根本原因を特定します

## よくあるパターン {#common-patterns}

### ヘルスエンドポイントの実装 {#health-endpoint-implementation}
```typescript
// The application owns /health and its DB/cache checks. Xec consumes that contract.
import { HealthChecker } from '@xec-sh/ops';
await HealthChecker.create().http('http://127.0.0.1:3000/health', { status: 200, timeout: 2000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 500 });
```

### ロードバランサー連携 {#load-balancer-integration}
```bash
# HAProxy health check
backend web_servers
    option httpchk GET /health
    http-check expect status 200
    server web1 10.0.1.10:3000 check
    server web2 10.0.1.11:3000 check
```

## トラブルシューティング {#troubleshooting}

### よくある問題 {#common-issues}

1. **偽陽性**: ヘルスチェックは通るがサービスが劣化している
   - より包括的なチェックを追加します
   - プロセスの存在だけでなく、実際の機能を検証します

2. **フラッピングするサービス**: サービスが失敗と復旧を繰り返す
   - チェック間隔を長くします
   - 急激な状態変化を防ぐためにヒステリシスを追加します

3. **連鎖障害**: 1 つの障害が複数のアラートを引き起こす
   - 依存関係マッピングを実装します
   - サーキットブレーカーを使用します

## 関連トピック {#related-topics}

- [ログ集約](./log-aggregation.md) - 集中ロギング
- [バックアップとリストア](./backup-restore.md) - データ保護
- [証明書の更新](./certificate-renewal.md) - SSL 管理
- [GitHub Actions 連携](../integration/github-actions.md) - CI/CD ヘルスチェック
