---
title: "Jenkins 統合レシピ"
description: "宣言的およびスクリプト形式の Jenkins パイプラインで同じ Xec 検証タスクを使用します。"
slug: "/ja/docs/recipes/integration/jenkins"
locale: "ja"
canonicalId: "recipes/integration/jenkins"
canonicalSha256: "eea4b669745d8c40"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Jenkins 統合レシピ {#jenkins-integration-recipe}

## 実装リファレンス {#implementation-reference}

`apps/xec/src/commands/run.ts` がスクリプトのエントリーポイントを実装しており、`packages/ops/src/pipeline/index.ts` が共通のステップと結果を提供します。

## 概要 {#overview}

Jenkins はエージェント、認証情報、およびジョブの境界を選択します。[共有 ci タスク](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) を使用して、開発者と Jenkins に単一のチェックリストを提供してください。以下のいずれかのパイプラインスタイルを選択してください。

## 宣言的パイプライン {#declarative-pipeline}

### 基本的な Jenkins パイプライン {#basic-jenkins-pipeline}

Node 24 と必要なツールを備えた `node24` ラベル付きのエージェントをプロビジョニングします。これらの例では npm を使用します。[プロジェクトレジストリ設定](../../introduction/installation.md#project-installation)、固定された `@xec-sh/cli` 依存関係、および npm ロックファイルをコミットしてください。

```groovy
pipeline {
  agent { label 'node24' }
  options {
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
  }
  stages {
    stage('Install') { steps { sh 'npm ci' } }
    stage('Verify') { steps { sh 'npx --no-install xec run ci' } }
  }
}
```

この例では Unix エージェントステップを使用しています。Windows エージェントでは Jenkins の `bat` または `powershell` ステップを使用してください。インストールされているディレクティブとプラグインについては、[Jenkins パイプライン構文](https://www.jenkins.io/doc/book/pipeline/syntax/) を参照してください。

## Docker を使用した高度なパイプライン {#advanced-pipeline-with-docker}

### マルチステージ Docker パイプライン {#multi-stage-docker-pipeline}

アプリケーションが実際にイメージをビルドまたはデプロイする場合は、レビュー済みの Docker 対応エージェントを使用してください。イメージダイジェストと成果物の受け入れ判定は、アプリケーションの Xec デプロイスクリプト内に保持してください。コンテナ内で Xec を実行しても、ホストの Docker デーモンへの安全なアクセスが自動的に付与されるわけではありません。

## スクリプト形式パイプライン {#scripted-pipeline}

### 動的パイプライン生成 {#dynamic-pipeline-generation}

```groovy
node('node24') {
  checkout scm
  stage('Install') { sh 'npm ci' }
  stage('Verify') { sh 'npx --no-install xec run ci' }
}
```

動的に選択されるステージは、レビュー済みのプロジェクトデータに限定してください。プルリクエストのテキストからシェルソースを構築しないでください。

## Jenkins 共有ライブラリ {#jenkins-shared-library}

### Xec パイプラインライブラリ {#xec-pipeline-library}

エージェントの選択と認証情報のバインドは共有ライブラリ内に保持してください。チェックアウトしたプロジェクトから `npx --no-install xec run ci` を呼び出します。これにより、チェック内容を変更する際もプロジェクトリポジトリでの 1 回のレビューで済みます。

## Blue Ocean パイプライン {#blue-ocean-pipeline}

### ビジュアルパイプライン設定 {#visual-pipeline-configuration}

Jenkins ステージには、インストール、検証、アクティベーションなどの意味のある境界に基づいた名前を付けてください。Xec の構造化されたパイプラインイベントは、ステージ内のステップを記述します。ビューアーが変更するのは表示形式であり、実行コントラクトではありません。

## Jenkins Configuration as Code {#jenkins-configuration-as-code}

### Xec ジョブを備えた JCasC {#jcasc-with-xec-jobs}

エージェントラベル、認証情報、およびジョブ設定は、インストールされている Jenkins Configuration as Code およびジョブプラグインを通じて管理してください。Xec は専用の JCasC スキーマを提供しません。そのコントローラー上の正確なプラグインバージョンに対して設定を検証してください。

## 認証情報管理 {#credentials-management}

### Jenkins 認証情報の使用 {#using-jenkins-credentials}

保護された別のジョブで、承認された [プロジェクトコマンド](../../commands/custom/creating-commands.md) を実行している間だけ認証情報をバインドしてください。この例では、レビュー済みのステージングリリースを検証するプロジェクト定義の `activate` コマンドを前提としています。信頼できないチェックアウトに対してこのジョブを実行しないでください。

```groovy
node('node24') {
  checkout scm
  sh 'npm ci'
  withCredentials([string(credentialsId: 'staging-deploy-token', variable: 'DEPLOY_TOKEN')]) {
    sh 'npx --no-install xec activate'
  }
}
```

コマンドは `process.env.DEPLOY_TOKEN` を読み取るため、ログに出力されないようにする必要があります。デプロイ権限は引き続き設定されたプロバイダーに帰属します。

## パフォーマンス監視 {#performance-monitoring}

### パイプラインメトリクス収集 {#pipeline-metrics-collection}

検証ステージの所要時間と終了ステータスを記録してください。ジョブで既に [Ops パイプライン](../../ops/pipeline.md) を使用している場合、その実行結果には `duration`、`status`、およびステップごとの内訳も含まれます。これらは元の呼び出しから収集してください。メトリクスのアップロードが成功した場合でも、失敗の結果はそのまま保持してください。

## Xec を使用する Jenkins エージェント {#jenkins-agents-with-xec}

### Docker エージェント設定 {#docker-agent-configuration}

レビュー済みの Node 24 ベースイメージからエージェントイメージをビルドし、Jenkins でそのダイジェストを固定してください。ジョブ内でロックファイルを使用してプロジェクトの依存関係をインストールしてください。SSH、レジストリ、およびクラウドの認証情報はイメージの外部に保持してください。

### Kubernetes エージェント {#kubernetes-agent}

Jenkins Kubernetes プラグインがエージェント Pod を所有します。そのサービスアカウントはジョブに必要なアクセス権と一致している必要があり、リソース制限は宣言された同時実行数を反映している必要があります。Kubernetes エージェントは自動的にデプロイターゲットになるわけではありません。

## Jenkins 用の Xec 設定 {#xec-configuration-for-jenkins}

エージェント設定を変更する前に、同じ Node バージョンでリポジトリルートからジョブを再現してください。

```bash
npm ci
npx --no-install xec inspect tasks
npx --no-install xec run ci
```

`ci` が見つからない場合は、タスク宣言と作業ディレクトリを確認してください。

## パフォーマンス特性 {#performance-characteristics}

### パイプラインパフォーマンス {#pipeline-performance}

パッケージのインストール、コンパイル、テスト、および転送を別々に計測してください。認証情報や可変のインストール状態をキャッシュすることなく、検証済みの成果物とパッケージダウンロードキャッシュを再利用してください。

### 最適化のヒント {#optimization-tips}

エージェントのキャパシティの範囲内で、独立した検証ジョブを並列化してください。単一インストールへの変更操作は直列化してください。同じマシン上で Jenkins マトリックスと無制限の内部ワーカープールの両方を実行しないでください。

## トラブルシューティング {#troubleshooting}

### よくある問題 {#common-issues}

エージェントの Node バージョン、ロックファイルによるインストール、プロジェクトルート、およびプロバイダー認証情報のスコープを確認してください。ジョブが中断された場合は、所有されているクリーンアップを待ち、デプロイを再開する前にターゲットの記録された状態を検査してください。

## 関連レシピ {#related-recipes}

- [GitHub Actions](github-actions.md)
- [GitLab CI](gitlab-ci.md)
- [Docker デプロイ](../deployment/docker-deploy.md)

## 関連項目 {#see-also}

- [Pipeline API](../../ops/pipeline.md)
- [CLI Run コマンド](../../commands/built-in/run.md)
