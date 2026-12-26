---
title: "GitHub Actions 連携"
description: "GitHub ランナー上でロックされた Xec プロジェクトをブートストラップし、ローカルと同じ検証タスクを呼び出す。"
slug: "/ja/docs/recipes/integration/github-actions"
locale: "ja"
canonicalId: "recipes/integration/github-actions"
canonicalSha256: "e07200996bef6dec"
source_files:
  - .github/actions/setup-pnpm/action.yml
  - .github/actions/setup-pnpm/setup.mjs
  - .github/workflows/test.yml
  - .xec/commands/verify.ts
  - apps/xec/src/commands/run.ts
---

# GitHub Actions 連携 {#github-actions-integration}

## 課題 {#problem}

ワークフロー側で 2 つ目のチェック一覧を管理していると、開発者のローカルコマンドに追加されたテストが CI から抜け落ちてしまうことがあります。ジョブには単一のプロジェクトエントリポイントを与え、ランナーのセットアップのみを GitHub Actions 側に保持します。

## 解決策 {#solution}

チェックにはコミット済みの `.xec/config.yaml` を使用し、`@xec-sh/cli` へのロックされた開発依存関係を使用します。これにより、プルリクエストは読み取り専用のリポジトリ権限かつ公開用の認証情報なしで、同じコードを実行できます。

## クイック例 {#quick-example}

まずは [`ci` タスク](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) から始めます。チェックアウトと固定インストール（frozen installation）の後、1 つのステップで呼び出します。

```yaml
- name: Verify the checkout
  run: pnpm exec xec run ci
```

`ci` はプロジェクトのタスク名です。型付きの検証コマンドを持つリポジトリでは、代わりにその宣言されたインターフェースを使用してください。たとえば、Xec リポジトリ自体では自動化チェックに `pnpm exec xec verify --ci` を使用しています。

## 完全な GitHub Actions レシピ {#complete-github-actions-recipes}

### Xec アクションのセットアップ {#xec-action-setup}

[setup-pnpm アクション](https://github.com/xec-sh/xec/tree/main/.github/actions/setup-pnpm) は Xec がインストールされる前に Node 組み込み機能で実行されます。チェックアウトされたプロジェクトの `package.json` から正確な `packageManager` バージョンを読み取り、`pnpm-lock.yaml` の最初のドキュメントに一致するエントリがあることを要求します。ランナーのプラットフォームとアーキテクチャによって `@pnpm/exe.*` アーカイブが選択されます。このアクションは `https://registry.omnitron.dev/` から匿名でダウンロードし、展開前に SHA-512 を検証して実行ファイルのバージョンを確認します。

最初に `actions/setup-node` を実行してください。新しい `PATH` と分離された npm 設定を参照できるよう、レジストリ認証情報は省略し、固定インストールは**次の**ステップで実行します。Linux でネイティブ依存関係を使用する場合は、`with` の配下に `node-gyp: 'true'` を設定して、選択された Node ランタイムに同梱されているシムとヘッダーを使用してください。他のプラットフォームではこのオプションは無視されます。

この例では、レビュー済みの Xec コミットのアクションを使用しています。リポジトリにスクリプトをコピーすることなく再利用できます。Xec 自体のワークフローでは、チェックアウトされたリビジョンをテストするために `./.github/actions/setup-pnpm` を使用しています。ワークフローを有効化する前に、[レジストリアクセス](../../introduction/installation.md#project-installation) を設定してロックファイルをコミットしてください。

### 完全な CI/CD ワークフロー {#complete-cicd-workflow}

`ci` タスクを含むプロジェクト内に `.github/workflows/ci.yml` として保存します。このジョブは検証を担当します。デプロイは、レビュー済みコミットから受け入れられた成果物を消費する保護されたジョブに分離してください。

```yaml
name: Verify project
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    strategy:
      fail-fast: false
      matrix:
        node: ['22.23.4', '24.13.0']
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version: ${{ matrix.node }}
          package-manager-cache: false
      - uses: xec-sh/xec/.github/actions/setup-pnpm@e35983cf7c5ac9a5758e99f61207b5c2121bbdf6
      - name: Install dependencies
        run: pnpm install --frozen-lockfile
      - name: Verify the checkout
        run: pnpm exec xec run ci
```

この例ではアクションのリビジョンを固定しています。プロジェクトのサポート対象ランタイムの変更にあわせて、これらの固定リビジョンと Node マトリックスを見直してください。

### CI/CD 向け Xec スクリプト {#xec-scripts-for-cicd}

タスクに型付きオプションや構造化出力が必要な場合は、`.xec/commands/` にコマンドを登録してください。引数の検証、ステップ順序、期限、および失敗の伝播はコマンド側に委ねます。ジョブで使用する前に、生成されたヘルプを確認してください。プロジェクトがそのオプションを実装している場合、自動化コマンドは実行せずに計画を報告できます。

### マトリックステスト {#matrix-testing}

各マトリックスジョブは、それぞれのランタイム上にロックされた依存グラフをインストールします。`fail-fast: false` を設定すると、古い Node で失敗しても新しい Node のジョブは最後まで実行されます。成果物名にはランタイムとプラットフォームを含めてください。別々の実行が競合するバイト列を公開してしまわないよう、リリースバッチの生成元は 1 つに指定してください。

### 再利用可能なワークフロー {#reusable-workflows}

複数のプロジェクトで同じ契約を使用する場合は、`workflow_call` を通じてランナーのセットアップを共有してください。コマンドは固定したままにし、サポート対象のランタイムバージョンのような制約付き入力のみを渡します。任意のシェルテキストを受け入れたり、呼び出し元からすべてのシークレットを転送したりすることは避けてください。

## 使用例 {#usage-examples}

固定バージョンの pnpm がすでに利用可能な状態で、同じ Node バージョン上のクリーンなチェックアウトから失敗したマトリックスジョブを再現します。

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

プレビューは実行順序を確認するのに役立ちます。実際のチェックを実行するのは最後の呼び出しのみです。この例では、`pnpm exec xec run ci:unit` でテストを分離して実行できます。

## ベストプラクティス {#best-practices}

特権を伴う公開処理はプルリクエストから分離してください。公開処理に `main` での `push` 成功が必要な場合は、最初のアップロード前にワークフロー、イベント、ブランチ、コミット、および完了ステータス（conclusion）を検証してください。Ops の [リリース API](../../ops/release.md) は、プロジェクトコマンド向けの共有公開パスを提供します。PR のマージ ref 上でのテスト成功は、異なるソース ID を対象としたものです。

## トラブルシューティング {#troubleshooting}

### ワークフローのデバッグ {#workflow-debugging}

| 症状 | 確認箇所 |
| --- | --- |
| パッケージマネージャーのロック不一致 | 正確な `packageManager` とロックファイルの最初の YAML ドキュメント。 |
| `pnpm` が見つからない | ブートストラップステップ、その終了ステータス、およびインストールが後続のステップで開始されているか。 |
| `Task 'ci' not found` | チェックアウトディレクトリ、`.xec/config.yaml`、およびタスク名。 |
| テスト失敗後もジョブが成功と報告される | ステップのエラーハンドリング、スキップ条件、およびコマンドが失敗結果を伝播しているか。 |

### 権限の問題 {#permission-issues}

依存関係のインストール中に読み取りエラーが発生した場合は、レジストリの URL、スコープ設定、および要求されたバージョンを確認する必要があります。公開されている Xec パッケージはパブリッシャートークンなしで利用できます。成果物またはデプロイの権限エラーについては、影響を受けたジョブと保護された環境を個別に確認してください。

## 関連トピック {#related-topics}

- [CI/CD パイプライン](../../guides/automation/ci-cd-pipelines.md)
- [プロジェクトコマンド](../../commands/custom/creating-commands.md)
- [デプロイの自動化](../../guides/automation/deployment.md)
