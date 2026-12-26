---
sidebar_position: 2
title: "CI/CD パイプラインの構築"
description: "1 つの Xec タスクをローカルと CI で実行し、失敗パスをテストして、承認済みアーティファクトをデプロイへ渡します。"
slug: "/ja/docs/guides/automation/ci-cd-pipelines"
locale: "ja"
canonicalId: "guides/automation/ci-cd-pipelines"
canonicalSha256: "1805ec7df5212c34"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - .xec/commands/verify.ts
  - .xec/tests/first-automation.test.js
---

# CI/CD パイプラインの構築 {#building-cicd-pipelines}

コントリビューターと CI ランナーに同じコマンド `pnpm exec xec run ci` を提供しましょう。まずは順序付きのタスクから始め、型付きインターフェース、依存関係グラフ、または機械可読なレポートが必要になったらプロジェクトコマンドを追加します。

## CI/CD に Xec を使う理由 {#why-xec-for-cicd}

レビュアーは、同じコミットとロックファイルから失敗したジョブを再現できる必要があります。リポジトリがチェック内容を定義し、CI プロバイダーがランナー、イベント、権限、およびアーティファクトストレージを提供します。Turbo などのパッケージビルドシステムは、引き続きワークスペースの順序制御やキャッシュを担当できます。

## 基本的なパイプライン構造 {#basic-pipeline-structure}

### シンプルなビルドパイプライン {#simple-build-pipeline}

`src/index.mjs` と `test/unit.test.mjs` を持つ Node プロジェクトを使用します。[カタログチェック](./first-automation.md) を終えたばかりであれば、その `check` タスクを残し、以下のユニットテストステップの代わりに `task: check` を使用できます。記載どおりの例を動かすには両方のファイルが必要です。[プロジェクトへのインストール](../../introduction/installation.md#project-installation) に従って公開版の CLI をピン留めし、ロックファイルをコミットしてください。次のタスクを `.xec/config.yaml` にマージします。

```yaml
version: '1.0'
tasks:
  ci:syntax:
    command: node --check src/index.mjs
  ci:unit:
    command: node --test test/unit.test.mjs
  ci:
    description: Check syntax before starting unit tests
    timeout: 2m
    steps:
      - name: Check source
        task: ci:syntax
      - name: Run unit tests
        task: ci:unit
```

リポジトリのルートから実行します。新しいチェックアウトでは、まずロックされた依存関係をインストールしてください。

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

プレビューでは、テストを実行せずに設定されたステップが表示されます。破棄可能なコピーで失敗ハンドリングを確認するには、`src/index.mjs` に構文エラーを入れてみてください。テストランナーが起動する前にコマンドが失敗する必要があります。エラーを修正して再実行してください。失敗したスイートだけを切り分けて実行するには、`pnpm exec xec run ci:unit` を使用します。

### ステージを持つパイプライン {#pipeline-with-stages}

ステップは順番に実行され、デフォルトでは未処理の失敗が発生すると停止します。実行可能ファイルに特定のデッドラインが必要な場合は、各子タスクにタイムアウトを設定してください。CI ジョブ全体に対しては別のバジェットを設定します。プロジェクトにすでにビルドコマンドがある場合は、チェックの後にタスク内で一度だけ呼び出してください。ビルドグラフを持つワークスペースでは、そのビルドツールに前提条件の解決を任せてください。

順序付きチェックや独立したグループには [マルチステップタスク](../../configuration/tasks/multi-step-tasks.md) を使用します。特定のステップ間の依存関係が必要な場合は、プロジェクトコマンド内で `@xec-sh/ops/pipeline` の `Pipeline` を使用してください。[テスト例](./testing.md#test-suite-manager) では、CI ランナーなしで依存関係の失敗をテストする方法を示しています。

## GitHub Actions との連携 {#github-actions-integration}

### Xec を活用した GitHub Action {#xec-powered-github-action}

[GitHub Actions レシピ](../../recipes/integration/github-actions.md#complete-cicd-workflow) では、ソースをチェックアウトし、ツールチェーンを準備し、凍結されたロックファイルからインストールして `ci` を実行します。スイートの変更はタスク側で行います。

### CI パイプラインスクリプト {#ci-pipeline-script}

オプション付きの例として、Xec リポジトリは `.xec/commands/verify.ts` に `verify` を登録しています。依存関係がインストールされた Xec のチェックアウトで、両方のプランを確認してください。

```bash
pnpm exec xec verify --dry-run
pnpm exec xec verify --ci --dry-run
```

ローカルプランはプロジェクトの型をチェックし、検証コマンドおよび入門例を実行します。CI プランはさらにパッケージビルドとリリースフィクスチャを追加します。`--dry-run` を外すと各プランを実行でき、どちらも失敗時に停止します。`pnpm exec xec verify --audit` は OSV に対する別のオンラインチェックです。制限されたジョブで使用する前に `--audit --dry-run` でプレビューしてください。これらのオプションはこのリポジトリのコマンド固有のものです。独自のコマンドは [`.xec/commands`](../../commands/custom/creating-commands.md) 配下に定義してください。

## マルチ環境デプロイ {#multi-environment-deployments}

### 段階的デプロイパイプライン {#progressive-deployment-pipeline}

1. 候補を一度だけビルドします。ソースコミット、ツールチェーン、およびアーティファクトダイジェストを記録します。
2. 実際のアーティファクトをテストします。その結果をダイジェストとともに保持します。
3. 対象ターゲットおよび前のリビジョンに対する承認を要求します。転送後、アクティベート前にダイジェストを検証します。
4. 残りのターゲットを許可する前に、最初のターゲットで提供中のリビジョンとヘルス状態を確認します。[失敗したカナリアをローカルでリハーサルする方法](./deployment.md#simple-file-based-deployment) を参照してください。

## Docker ベースの CI/CD {#docker-based-cicd}

### コンテナ内でのビルドとテスト {#building-and-testing-in-containers}

レビュー済みのビルドイメージと、ジョブごとに分離されたワークスペースを使用します。イメージ内で同じタスクを実行してください。ネイティブ依存関係は OS、アーキテクチャ、およびランタイムバージョンごとに分けて管理してください。最終イメージのスモークテストでは実際のエントリーポイントを起動し、ジョブがイメージダイジェストを記録する前に準備完了を検証する必要があります。

### Kubernetes デプロイパイプライン {#kubernetes-deployment-pipeline}

保護されたデプロイジョブには、承認されたイメージダイジェストと正確なクラスター、名前空間、およびワークロードを渡します。ロールアウトの実行はクラスターコントローラーに任せます。ジョブを成功とマークする前に、要求された generation とレディ状態のレプリカ数を確認してください。プルリクエストジョブにはデプロイ認証情報を含めないでください。

## 高度なパイプライン機能 {#advanced-pipeline-features}

### 条件付き実行 {#conditional-execution}

`Pipeline` では、`condition` が偽になると成功扱いのスキップ済みステップが生成され、後続のステップは引き続き実行できます。前提ステップが失敗した場合は通常、依存ステップが `success: false` でスキップされます。承認が必須である場合は、デプロイアクションの前に肯定的な証跡を要求してください。スキップされたチェックはそれを満たせません。

### マトリックステスト {#matrix-testing}

異なる Node バージョンやオペレーティングシステムをプロビジョニングするには、プロバイダーのマトリックスを使用します。1 つのランナーを共有できる入力の組み合わせには Pipeline の `matrix` を使用します。バリアントはステップグループ内で順次実行され、`concurrency` オプションで同時実行グループ数を制限できます。

### パイプライン監視 {#pipeline-monitoring}

`Pipeline.run` は `step-start`、`step-output`、および `step-complete` 用の `onEvent` オブザーバーを受け取ります。機密性の高い出力はログに出さないでください。オブザーバーが失敗すると実行が拒否される場合があります。返却された結果については、アーティファクトを受け入れる前に `success`、`status`、および個々のステップを確認してください。

## CI/CD プラットフォームとの連携 {#integration-with-cicd-platforms}

### GitLab CI 連携 {#gitlab-ci-integration}

ピン留めされた Node と pnpm が利用可能なジョブで、凍結インストールと `pnpm exec xec run ci` を 2 つのジョブコマンドとして使用します。一時的なレポートはジョブのアーティファクトディレクトリに保持し、保護された変数のスコープはデプロイのみに限定してください。

### Jenkins パイプライン {#jenkins-pipeline}

クリーンなエージェントワークスペースで同じコマンドを使用します。シェルステップが終了ステータスを伝播するようにしてください。ジョブが数値ステータスを取得する場合は、0 以外の値で明示的にステージを失敗させてください。レポートはジョブのファイナライズフェーズで収集します。

## ベストプラクティス {#best-practices}

### 1. Pipeline as Code {#1-pipeline-as-code}

タスク、プロジェクトコマンド、およびロックファイルを一緒にレビューします。失敗したジョブの出力に最短の再現コマンドを含めてください。

### 2. 環境設定 {#2-environment-configuration}

ランタイムバージョンとサービス要件を宣言します。並行実行向けに、別々のポート、一時ディレクトリ、データベース名を確保してください。

### 3. シークレット管理 {#3-secrets-management}

公開依存関係には匿名読み取りを使用します。パブリッシャーの認証情報は、保護されたアップロード操作にのみ提供してください。プルリクエストからのコードは信頼できないものとして扱ってください。

### 4. アーティファクト管理 {#4-artifact-management}

リトライをまたいで承認済みバイト列とその検証記録を保持します。パッケージのリリースには [Ops リリース API](../../ops/release.md) を使用し、同じバッチの準備、公開、照合を行ってください。キャッシュヒットだけでは受け入れの証明にはなりません。

## トラブルシューティング {#troubleshooting}

### よくある問題 {#common-issues}

| 症状 | 最初に確認すること |
| --- | --- |
| タスクが見つからない | チェックアウトのルートと `.xec/config.yaml` 内のタスク名を確認する。 |
| プレビューは通ったが実行に失敗した | 最初の実際のコマンド、インストール済みツール、およびテストフィクスチャを確認する。 |
| 必須チェックがスキップされた | 依存関係の結果、条件、およびキャンセル状態を確認する。 |
| アクティベーションがタイムアウトした | リトライを検討する前に、元の操作と提供中のリビジョンを読み取る。 |

## 次のステップ {#next-steps}

- [プロジェクトワークフローの設計](./workflow-design.md)
- [テスト自動化](./testing.md)
- [Pipeline API](../../ops/pipeline.md)

## まとめ {#summary}

同じリポジトリコマンドによって CI の失敗をローカルで再現できるべきです。デプロイはそのコマンドの検証済み出力を受け取り、各ターゲットに何が到達したかを記録します。
