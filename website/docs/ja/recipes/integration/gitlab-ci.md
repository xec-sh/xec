---
title: "GitLab CI 連携レシピ"
description: "ロックされた Xec 検証タスクを再利用し、本番アクセスを別の GitLab ジョブに分離する"
slug: "/ja/docs/recipes/integration/gitlab-ci"
locale: "ja"
canonicalId: "recipes/integration/gitlab-ci"
canonicalSha256: "d3f5575cf9148cfa"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# GitLab CI 連携レシピ {#gitlab-ci-integration-recipe}

## 実装リファレンス {#implementation-reference}

[run コマンド](../../commands/built-in/run.md) がプロジェクトタスクを実行します。
ジョブ内の操作間に明示的な依存関係を持たせる場合は、[Pipeline API](../../ops/pipeline.md) を使用してください。

## 概要 {#overview}

`.xec/config.yaml` に [共有 CI タスク](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) を宣言します。この例では npm を使用します。[プロジェクトレジストリ設定](../../introduction/installation.md#project-installation)、厳密な CLI 依存関係を含む `package.json`、および `package-lock.json` をコミットしてください。GitLab はランナー、ジョブアーティファクト、保護変数（protected variables）、およびスケジューリングを提供します。

## 基本的な GitLab CI 設定 {#basic-gitlab-ci-configuration}

### Xec を用いたシンプルなパイプライン {#simple-pipeline-with-xec}

```yaml
image: node:24-bookworm-slim
stages: [verify, deploy]
variables:
  npm_config_cache: $CI_PROJECT_DIR/.npm
default:
  before_script:
    - npm ci
  cache:
    key:
      files: [package-lock.json]
    paths: [.npm/]
verify:
  stage: verify
  script:
    - npx --no-install xec run ci
```

不変な CI 入力とするために、選択したランナーイメージのダイジェストを固定してください。ワークフローの変更は [GitLab の CI 設定ツール](https://docs.gitlab.com/ci/yaml/) で検証してください。

## 高度なパイプライン設定 {#advanced-pipeline-configuration}

### マルチ環境デプロイ {#multi-environment-deployment}

以下の例は、`activate` という名前の保護されたプロジェクトコマンドが存在することを前提としています。
アーティファクトプロデューサーが承認済みリリースとそのダイジェストを提供できる場合にのみ登録してください。上記の検証タスクはテストを実行するだけで、リリースは作成しません。

```yaml
# Additional job in the pipeline above.
deploy-production:
  stage: deploy
  needs: [verify]
  environment: production
  resource_group: production
  rules:
    - if: '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH'
      when: manual
  script:
    - npx --no-install xec activate
  variables:
    RELEASE_COMMIT: $CI_COMMIT_SHA
    DEPLOY_TARGET: production
```

このコマンドは、リリース証跡が欠落している場合は拒否し、アクティベート前にアーティファクトを検証する必要があります。ジョブを有効にする前に、保護された認証情報とデプロイ環境を設定してください。`resource_group` により、このプロジェクト内のジョブが直列化されます。

## GitLab Runner の設定 {#gitlab-runner-configuration}

### Docker Executor のセットアップ {#docker-executor-setup}

ジョブに必要なツールを備えた、メンテナンスされている Node 24 ランナーイメージを選択してください。Node イメージには Docker、kubectl、Helm、またはクラウド CLI が自動的には含まれません。毎回のスクリプト内で可変なツールをインストールするのではなく、レビュー済みのランナーイメージを通じてこれらをプロビジョニングしてください。

### Kubernetes Executor {#kubernetes-executor}

ランナーは自身の Pod ID とリソース制限を所有します。ジョブにはデプロイに必要な名前空間へのアクセス権のみを付与してください。単に Xec を実行するためだけに、無制限のホスト Docker ソケットや cluster-admin の kubeconfig をマウントしないでください。

## シークレット管理 {#secret-management}

### GitLab CI 変数の使用 {#using-gitlab-ci-variables}

```typescript
// Inside the project's activation command
const commit = process.env.RELEASE_COMMIT;
const target = process.env.DEPLOY_TARGET;
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('A full release commit is required');
if (target !== 'staging' && target !== 'production') throw new Error('Select a declared deployment target');
console.log(`Prepared inputs for ${target} at ${commit}`);
```

認証情報には状況に応じて protected、masked、または file 変数を使用し、それらの値を出力したりプロセス環境をダンプしたりしないでください。

### Vault 連携 {#vault-integration}

ランナーに設定された外部シークレット連携を使用して、制限された認証情報を具現化（materialize）します。Xec は結果として得られるファイルまたは環境変数を消費します。トークン交換、オーディエンス、および信頼ポリシーはその連携機能側に属するものであり、スクリプトが未認証の Vault 読み取りパスを独自に設けてはなりません。

## 監視と通知 {#monitoring-and-notifications}

### パイプラインステータス通知 {#pipeline-status-notifications}

プロバイダーの通知連携機能の使用を推奨します。カスタム Webhook を使用する場合はレスポンスを確認し、URL がログに出力されないようにする必要があります:

```typescript
const webhook = process.env.STATUS_WEBHOOK;
if (!webhook) throw new Error('STATUS_WEBHOOK is required');
const response = await fetch(webhook, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ project: process.env.CI_PROJECT_PATH, pipeline: process.env.CI_PIPELINE_ID, status: process.env.CI_JOB_STATUS }),
  signal: AbortSignal.timeout(5000)
});
if (!response.ok) throw new Error(`Notification failed (${response.status})`);
```

これはプロバイダーの最終処理（finalization）フェーズで実行し、通知の成功によって元のジョブ失敗が上書きされないようにしてください。

## キャッシュ戦略 {#caching-strategies}

### 効率的なキャッシュ設定 {#efficient-caching-configuration}

上記のようにロックファイルのキーを使用してパッケージマネージャーのダウンロードをキャッシュします。認証情報や可変なデプロイ状態はキャッシュに含めないでください。復元されたキャッシュは、ロックファイルに基づくインストールやアーティファクト検証の代わりにはなりません。

## パフォーマンス最適化 {#performance-optimization}

### 並列ジョブ実行 {#parallel-job-execution}

独立した OS / ランタイムやテストシャードには GitLab ジョブを使用し、1 つのジョブ内のステップには共有の Xec `Pipeline` を使用してください。両方のレベルの並列性を掛け合わせてランナーのキャパシティを超えないように注意してください。

## GitLab 固有の機能 {#gitlab-specific-features}

### マージリクエストパイプライン {#merge-request-pipelines}

本番用の認証情報を公開することなく、マージリクエスト上で検証を実行します。マージリクエストパイプラインは、そのソースを保護環境にデプロイするための認可にはなりません。

### 動的チャイルドパイプライン {#dynamic-child-pipelines}

チャイルド設定はレビュー済みのリポジトリデータのみから生成し、GitLab のパーサーで検証してください。Xec タスクの実行はチャイルドジョブの明示的なスクリプトエントリーポイント内に留め、任意の設定を JavaScript として評価しないでください。

## GitLab 用の Xec 設定 {#xec-configuration-for-gitlab}

`npm ci` でインストールした後、プロジェクトルートから同じタスクをプレビューします。

```bash
npx --no-install xec run ci --dry-run
npx --no-install xec run ci
```

チェックの一覧はタスク内に保持してください。GitLab ジョブは、いつ実行するか、および誰がその結果を消費できるかを定義します。

## パフォーマンス特性 {#performance-characteristics}

### パイプラインのパフォーマンス {#pipeline-performance}

インストール、ビルド、テスト、およびデリバリーの所要時間を個別に計測してください。公開フェーズ中にビルドを繰り返すのではなく、検証後に受け入れられたアーティファクトを再利用してください。

### ジョブの実行 {#job-execution}

計測された作業量に基づいてプロバイダーのジョブデッドラインと操作タイムアウトを設定してください。別のジョブが同じインストール環境を再利用する前に、キャンセル処理は所有しているプロセスのクリーンアップ完了を待機する必要があります。

## トラブルシューティング {#troubleshooting}

### よくある問題 {#common-issues}

CLI が見つからない場合は、ロックファイルのインストールが不完全であることを示しています。ターゲット解決の失敗は、プロジェクト設定の欠落を示しています。クラウドの認可失敗は、ジョブの認証情報契約に起因します。デプロイ全体を再試行するのではなく、失敗したレイヤーを診断してください。

## 関連レシピ {#related-recipes}

- [GitHub Actions](github-actions.md)
- [Jenkins](jenkins.md)
- [Node.js デプロイ](../deployment/node-app-deploy.md)

## 関連項目 {#see-also}

- [Pipeline API](../../ops/pipeline.md)
- [設定](../../configuration/overview.md)
