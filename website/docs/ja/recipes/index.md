---
title: "Xec レシピクックブック"
description: "一般的な Xec ユースケース向けの実践的なレシピと実例集"
slug: "/ja/docs/recipes"
locale: "ja"
canonicalId: "recipes/index"
canonicalSha256: "e3304012b7dd5207"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/pipeline/index.ts
---

# Xec レシピクックブック {#xec-recipes-cookbook}

Xec レシピクックブックへようこそ。Xec の汎用コマンド実行システムを用いた一般的な自動化タスク向けの、応用可能なレシピ集です。

## 📚 レシピカテゴリ {#-recipe-categories}

### 🚀 [デプロイメント](deployment/node-app-deploy.md) {#-deployment}
デプロイ戦略と明示的な受け入れチェック

- **[Node.js アプリケーションデプロイ](deployment/node-app-deploy.md)** - レビューされた切り替え手順で Node.js アプリケーションをデプロイ
- **[静的サイトデプロイ](deployment/static-site-deploy.md)** - CDN、S3、Nginx などへのデプロイ
- **[Docker コンテナデプロイ](deployment/docker-deploy.md)** - コンテナオーケストレーションと管理
- **[Kubernetes デプロイ](deployment/k8s-deploy.md)** - Helm を使用した Kubernetes クラスタへのデプロイ

### 🔧 [メンテナンス](maintenance/backup-restore.md) {#-maintenance}
システムメンテナンスと運用エクセレンス

- **[ログ集約](maintenance/log-aggregation.md)** - ソースの検査と一元配信の検証
- **[バックアップとリストア](maintenance/backup-restore.md)** - 包括的なバックアップ戦略
- **[ヘルスチェック](maintenance/health-checks.md)** - サービスの監視とアラート
- **[証明書更新](maintenance/certificate-renewal.md)** - SSL/TLS 証明書の管理

### 💻 [開発](development/database-setup.md) {#-development}
開発ワークフローと環境構築

- **[データベースセットアップ](development/database-setup.md)** - ローカルデータベースの設定
- **[API モッキング](development/api-mocking.md)** - 開発用モックサーバー
- **[テストデータ生成](development/test-data.md)** - 決定論的なテストフィクスチャの生成
- **[ホットリロードワークフロー](development/hot-reload.md)** - ホットリロードによるライブ開発

### 🔌 [インテグレーション](integration/github-actions.md) {#-integration}
サードパーティ製サービスおよびツールとの連携

- **[GitHub Actions](integration/github-actions.md)** - GitHub Actions による CI/CD
- **[GitLab CI](integration/gitlab-ci.md)** - GitLab CI/CD パイプライン
- **[Jenkins](integration/jenkins.md)** - Jenkins による自動化
- **[AWS サービス](integration/aws-integration.md)** - AWS サービス連携

## 🎯 このクックブックの使い方 {#-how-to-use-this-cookbook}

### レシピの構成 {#recipe-structure}

各レシピは一貫した構成に従っています。

1. **課題** - 解決しようとしている課題
2. **解決策** - Xec による解決方法
3. **クイック例** - 最小限の動作例
4. **完全なレシピ** - すべての詳細を含む完全な実装
5. **使用例** - 一般的な利用パターン
6. **ベストプラクティス** - 推奨されるアプローチ
7. **トラブルシューティング** - よくある問題と解決策
8. **関連トピック** - 関連レシピへのリンク

### コードの検証 {#code-verification}

JavaScript および TypeScript のコード例は、Xec の公開型に対してチェックされています。リモートサービス、データベース、またはクラウドプロバイダを使用するコマンドには、記載されたツール、認証情報、およびアプリケーション固有のスクリプトも必要です。型チェックだけでは本番デプロイやリストアの保証にはならないため、意図した環境で各レシピの受け入れチェックを実行してください。

### はじめに {#getting-started}

1. ユースケースに合う**レシピを選ぶ**
2. **設定をコピー**して `.xec/config.yaml` に貼り付ける
3. 特定のニーズに合わせて**スクリプトを調整する**
4. 使用例に示されているとおりに**コマンドを実行する**

## 🔍 適切なレシピを探す {#-finding-the-right-recipe}

### ユースケース別 {#by-use-case}

**アプリケーションのデプロイ:**
- Web アプリケーション → [Node.js デプロイ](deployment/node-app-deploy.md)
- 静的ウェブサイト → [静的サイトデプロイ](deployment/static-site-deploy.md)
- コンテナ化されたアプリ → [Docker デプロイ](deployment/docker-deploy.md)
- マイクロサービス → [Kubernetes デプロイ](deployment/k8s-deploy.md)

**インフラ管理:**
- ログ管理 → [ログ集約](maintenance/log-aggregation.md)
- データ保護 → [バックアップとリストア](maintenance/backup-restore.md)
- 監視 → [ヘルスチェック](maintenance/health-checks.md)
- SSL 証明書 → [証明書更新](maintenance/certificate-renewal.md)

**開発ワークフロー:**
- ローカル開発 → [ホットリロード](development/hot-reload.md)
- データベース設定 → [データベースセットアップ](development/database-setup.md)
- API 開発 → [API モッキング](development/api-mocking.md)
- テスト → [テストデータ生成](development/test-data.md)

**CI/CD 自動化:**
- GitHub → [GitHub Actions](integration/github-actions.md)
- GitLab → [GitLab CI](integration/gitlab-ci.md)
- Jenkins → [Jenkins 連携](integration/jenkins.md)
- AWS → [AWS 連携](integration/aws-integration.md)

### テクノロジー別 {#by-technology}

**コンテナ技術:**
- Docker → [Docker デプロイ](deployment/docker-deploy.md)
- Kubernetes → [Kubernetes デプロイ](deployment/k8s-deploy.md)
- Docker Compose → Docker デプロイのレシピを参照

**クラウドプラットフォーム:**
- AWS → [AWS 連携](integration/aws-integration.md)、[静的サイトデプロイ](deployment/static-site-deploy.md)
- Google Cloud → Kubernetes および Docker のレシピを参照
- Azure → AWS パターンを応用可能

**データベース:**
- PostgreSQL → [バックアップとリストア](maintenance/backup-restore.md)
- MySQL → [データベースセットアップ](development/database-setup.md)
- MongoDB → [データベースセットアップ](development/database-setup.md)
- Redis → [データベースセットアップ](development/database-setup.md)

## 💡 共通パターン {#-common-patterns}

### 並列実行 {#parallel-execution}
```typescript
const hosts = ['web-1.example.com', 'web-2.example.com'];
const results = await $.parallel.map(hosts,
  host => $.ssh({ host, username: 'observer' })`hostname`,
  { maxConcurrency: 2 });
for (const result of results.results) {
  if (result instanceof Error) throw result;
  console.log(result.stdout.trim());
}
```

### エラーハンドリング {#error-handling}
```typescript
const result = await $`node --version`.nothrow();
if (!result.ok) throw new Error(`Runtime probe failed: ${result.cause}`);
console.log(result.stdout.trim());
```

### 進捗の追跡 {#progress-tracking}
```typescript
import { Pipeline } from '@xec-sh/ops';
const result = await Pipeline.create('validate')
  .step('runtime', { run: 'node --version' })
  .step('package-manager', { run: 'npm --version', dependsOn: ['runtime'] })
  .run({}, { onEvent: event => { console.log(event); } });
if (result.status !== 'success') throw new Error(`Validation ${result.status}`);
```

### 接続の再利用 {#connection-reuse}
```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'observer' });
await server`hostname`;
await server`uptime`;
```

## 📝 レシピへのコントリビュート {#-contributing-recipes}

コントリビューションを歓迎します。新しいレシピを追加するには：

1. **構成に従う** - 既存のレシピをテンプレートとして使用する
2. **コードをテストする** - すべての例が動作することを確認する
3. **詳しくドキュメント化する** - 必要な詳細をすべて含める
4. **実装を参照する** - 実際の Xec ソースファイルへリンクする
5. **PR を送信する** - ユースケースの説明を含める

## 🔗 クイックリンク {#-quick-links}

- [Xec Core ドキュメント](../core/execution-engine/overview.md)
- [コマンドリファレンス](../commands/overview.md)
- [設定ガイド](../configuration/overview.md)
- [コアコンセプト](../introduction/core-concepts.md)

## 📊 レシピの統計情報 {#-recipe-statistics}

クックブックでは、レシピをデプロイメント、メンテナンス、開発、インテグレーションに分類しています。各例は共通の Xec 実行・設定・ライフサイクル API を使用しており、アプリケーション固有のスキーマやサービスポリシーは明示的な入力のままとしています。

## 🚦 レシピの成熟度 {#-recipe-maturity}

実際のターゲットに応じた受け入れ基準を選択してください。プロセスの正常終了、健全なコンテナ、到達可能な HTTP エンドポイント、および検証済みアプリケーションデータはそれぞれ異なる保証です。自動化された本番変更を有効にする前に、選択したレシピを調整してテストしてください。また、変更対象のデータとサービスに適した復旧パスを必ず維持してください。

## 🎓 学習パス {#-learning-path}

### 初級 {#beginner}
1. ローカル開発向けに[ホットリロード](development/hot-reload.md)から始める
2. [静的サイトデプロイ](deployment/static-site-deploy.md)を学ぶ
3. [GitHub Actions](integration/github-actions.md) 連携を探る

### 中級 {#intermediate}
1. [Node.js デプロイ](deployment/node-app-deploy.md)を習得する
2. [ログ集約](maintenance/log-aggregation.md)を実装する
3. [バックアップとリストア](maintenance/backup-restore.md)を構築する

### 上級 {#advanced}
1. [Docker](deployment/docker-deploy.md) でデプロイする
2. [Kubernetes](deployment/k8s-deploy.md) でオーケストレーションする
3. 完全な CI/CD パイプラインを構築する

## 🆘 ヘルプの入手 {#-getting-help}

- **ドキュメント**: 各レシピの詳細なドキュメントを確認してください
- **サンプル**: 各レシピの完全な実装例を参照してください
- **トラブルシューティング**: 各レシピにトラブルシューティングのセクションがあります
- **サポート**: レシピ固有の問題については Issue を作成してください

---

*このクックブックは新しいレシピと改善によって継続的に更新されています。すべてのレシピは現在の Xec 実装に対してテストされており、ドキュメントの正確性に関する厳格な精度要件に従っています。*
