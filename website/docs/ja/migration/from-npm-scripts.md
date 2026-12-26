---
title: "npm スクリプトからの移行"
description: "コマンド順序、失敗ハンドリング、既存の呼び出し元を維持したまま npm チェックを Xec へ移行します。"
slug: "/ja/docs/migration/from-npm-scripts"
locale: "ja"
canonicalId: "migration/from-npm-scripts"
canonicalSha256: "47547b11547d092e"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
---

# npm スクリプトから Xec への移行 {#migrating-from-npm-scripts-to-xec}

## 概要 {#overview}

あるストアでは、チェックアウトをテストする前にカタログ価格をチェックします。不正な価格がある場合は実行を停止する必要があります。この判定を 1 つの Xec タスクに移行し、両方のビジネスルールを既存のテストに残したまま管理します。

## 移行する理由 {#why-migrate-to-xec}

### npm スクリプトのメンテナンスが難しくなる場面 {#limitations-of-npm-scripts}

`package.json` にこのスクリプトが含まれており、両方のファイルが存在するとします。

```json
{
  "scripts": {
    "check": "node --test test/catalog.test.mjs && node --test test/checkout.test.mjs"
  }
}
```

この連結は機能しますが、CI が異なるフラグでそれを繰り返したり、別の開発者が終了ステータスを隠してしまうクリーンアップコマンドを追加したりすると問題が発生します。

### Xec が提供するメリット {#xec-advantages}

タスクを使うことで、各ステップに名前、順序、および失敗ポリシーを持たせることができます。CI と開発者は同じプロジェクトルートからそのタスクを検査し、実行できます。

## 移行戦略の選択 {#migration-strategies}

### 既存の呼び出し元を維持する {#strategy-1-gradual-migration}

[CLI をローカルにインストール](../introduction/installation.md#project-installation) し、ロックファイルをコミットします。成功する入力と失敗する入力の両方で古いコマンドと新しいコマンドを比較してください。その後、古い実装を [互換性エイリアス](#compatibility-bridge) に置き換えます。

### すべての呼び出し元を一度に変更する {#strategy-2-full-migration}

プロジェクトがすべての呼び出し元を管理している場合は、CI、開発者向け手順、およびエディタタスクをまとめて更新し、同じ変更で古いスクリプトを削除します。

## 一般的なパターンの移行 {#common-patterns-migration}

### 1つのコマンド {#1-simple-commands}

単一の実行可能ファイルはタスクの `command` フィールドに収まります。[初めての自動化](../guides/automation/first-automation.md) には、空のプロジェクトから実行できる完全なカタログテストが含まれています。

### 順番に実行するコマンド {#2-sequential-commands}

ストアの例では、両方のステップを `.xec/config.yaml` に保存します。デフォルトは順次実行であり、失敗すると残りの通常ステップが停止します。

```yaml
version: '1.0'
tasks:
  check:
    description: Check catalog and checkout
    steps:
      - name: Catalog prices
        command: node --test test/catalog.test.mjs
      - name: Checkout rules
        command: node --test test/checkout.test.mjs
```

ローカルにインストールされた CLI を使用します。ステップの順序をプレビューしてから、テストを実行してください。

```bash
npm exec -- xec run check --dry-run
npm exec -- xec run check
```

カタログ価格の 1 つを無効な値にしてみてください。チェックアウトが開始される前に 2 番目のコマンドが失敗する必要があります。価格を元に戻し、両方のテストが通ることを確認します。

### 独立したコマンド {#3-parallel-commands}

独立したステップでは、タスクに `parallel: true` と `maxConcurrent` を設定します。ストアのチェックはチェックアウトが有効な価格に依存しているため、順次実行のまま維持します。

### 環境変数 {#4-environment-variables}

共通の設定はタスクの `env` に移します。単一のコマンドには `env: { NODE_ENV: test }` のようにステップの `env` を使用します。シークレットはランナー経由で供給してください。

### ライフサイクルフック {#5-prepost-hooks}

呼び出し元を切り替える前に、`precheck` や `postcheck` がないか確認してください。Xec を直接呼び出すと npm のライフサイクルフックはスキップされます。必要なセットアップは前のステップへ移し、失敗後も必ず実行する必要があるクリーンアップには `alwaysRun: true` を使用します。その際、クリーンアップは不完全なセットアップにも対応できるようにする必要があります。

### クロスプラットフォームコマンド {#6-cross-platform-commands}

サポートされている各ランナーで同じ実行可能ファイルと引数を使用します。`cp` や `export` などのシェル固有コマンドは別途確認してください。

## 複雑なワークフロー {#complex-workflows}

### ビルドとデプロイ {#build-and-deploy-pipeline}

複数のチェックが 1 つのビルドに依存する場合は [パイプライン](../ops/pipeline.md) を使用します。デプロイ前に生成されたアーティファクトを検証してください。パッケージの場合は、[リリースワークフロー](../ops/release.md) に従って、検証に合格した正確なアーカイブの公開を再開してください。

## モノレポでの運用 {#working-with-monorepos}

ワークスペースのルートからタスクを実行します。どのパッケージを先にビルドすべきかをすでに Turbo が決定している場合は、そのグラフを一度呼び出します。依存関係の順序は `turbo.json` 側で維持してください。

## 移行チェックリスト {#migration-checklist}

### 1. ベースラインの記録 {#phase-1-setup}

作業ディレクトリ、ツール、入力、出力、および終了コードを記録します。

### 2. 1つのコマンドを確認する {#phase-2-migrate-simple-scripts}

既知の失敗と成功を元の npm スクリプトと比較します。

### 3. 実行順序を確認する {#phase-3-migrate-complex-workflows}

早い段階のステップを失敗させ、依存する作業が停止してクリーンアップが実行されることを確認します。

### 4. 各環境を確認する {#phase-4-migrate-environment-specific-scripts}

クリーンなチェックアウトから `npm ci` と CI と同じ Node バージョンを使用してテストします。

### 5. 呼び出し元を切り替える {#phase-5-complete-migration}

残っている `npm run check` の呼び出しを検索します。エイリアスは、それを必要とする呼び出し元が残っている間だけ保持してください。

## 互換性ブリッジ {#compatibility-bridge}

他のプロジェクトが `npm run check` を呼び出している場合は、フックを移行した後に元のスクリプトをこのエイリアスに置き換えてください。

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

テストコマンドは Xec 側に保ってください。Xec タスクの内部で `npm run check` を呼び出すと再帰してしまいます。

## 次のステップ {#advanced-features-after-migration}

### 複数のターゲット {#1-multi-target-deployment}

名前付きの [ターゲット](../configuration/overview.md) を定義します。コマンドを別のホストへ移す前に、入力ファイルがどこに配置されているかを確認してください。

### 条件付き実行 {#2-conditional-execution}

オプションの作業にはステップの `when` を使用します。必須チェックは無条件のままにしてください。

### 対話的プロンプト {#3-interactive-prompts}

ローカルでの選択を収集するには [Kit](../kit/index.md) を使用します。プロンプトに誰も応答できない CI では、明示的な入力を受け取るようにしてください。

### 進捗追跡 {#4-progress-tracking}

各ステップには観測可能な結果に基づいた名前を付けます。失敗したチェックを見ただけで、オペレーターが直接どのテストを実行すべきか分かるようにしておくべきです。

## トラブルシューティング {#common-gotchas}

### パス {#1-path-differences}

ファイルが見つからない場合は、元のパッケージディレクトリと Xec を呼び出したディレクトリを比較してください。

### シェル {#2-shell-differences}

クォーティングによって引数が変化する場合は、[シェルを介さない直接引数 API](../core/execution-engine/template-literals.md#direct-arguments-without-a-shell) を使用してください。

### 環境 {#3-environment-variables}

コマンドが `npm_package_*` や `npm_lifecycle_event` に依存している場合は、必要な値を明示的に指定してください。内容をログに出力せずに変数名を確認してください。

## ヘルプの取得 {#getting-help}

検出状況の確認には `npm exec -- xec inspect tasks` を、オプションの確認には [run リファレンス](../commands/built-in/run.md) を使用してください。

## まとめ {#summary}

入力、結果、および失敗後にスキップされるステップについてローカル実行と CI 実行が一致し、両方が同じタスクを使用するようになった時点で移行は完了です。
