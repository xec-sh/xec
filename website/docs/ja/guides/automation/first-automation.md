---
sidebar_position: 1
title: "初めての Xec 自動化"
description: "カタログ価格ルールを、開発者と CI 向けの再現可能な 1 つのチェックに変換します。"
slug: "/ja/docs/guides/automation/first-automation"
locale: "ja"
canonicalId: "guides/automation/first-automation"
canonicalSha256: "3113e423af4c163b"
source_files:
  - .xec/tests/first-automation.test.js
  - apps/xec/src/commands/run.ts
---

# 初めての Xec 自動化 {#your-first-xec-automation}

あるショップでは価格をセント単位でインポートしています。`12.50` という値は 12.5 セントを意味してしまうため、チームはカタログを公開する前にこれを検知したいと考えています。開発者と CI の両方に対して、不正なデータで失敗する 1 つのコマンド `xec run check` を提供しましょう。

## 前提条件 {#prerequisites}

Node.js 22.18 以降、pnpm、および [ローカルにインストールされた CLI](../../introduction/installation.md#project-installation) を備えたプロジェクトから始めます。`package.json` を含むディレクトリから例を実行してください。`pnpm exec xec --version` で固定したバージョンが出力されることを確認します。

`test` と `.xec` の 2 つのディレクトリを作成します。以下の 3 つのファイルでチェックは完結します。Node がアサーションを実行し、Xec がチームに 1 つの名前付きタスクを提供します。ビルドや起動すべきサービスはありません。

## カタログテストの作成 {#your-first-script}

### 1. 小さなカタログを作成する {#1-create-a-simple-script}

このリストを `catalog.json` として保存します。無料アイテムは有効です。

```json
[
  { "sku": "mug", "priceCents": 1250 },
  { "sku": "sample", "priceCents": 0 }
]
```

### 2. 無効なデータでチェックが失敗するようにする {#2-add-error-handling}

`test/catalog.test.mjs` を作成します。どの商品が失敗したかを正確に説明できるよう、価格ルールをテスト内に記述します。

```javascript
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('catalog prices are whole, non-negative cents', async () => {
  const items = JSON.parse(await readFile('catalog.json', 'utf8'));
  assert.ok(Array.isArray(items) && items.length > 0, 'Empty catalog');
  for (const { sku, priceCents } of items) {
    assert.ok(Number.isSafeInteger(priceCents) && priceCents >= 0, `Invalid price for ${sku}`);
  }
});
```

### 3. 対話処理をどこに置くか決める {#3-make-it-interactive}

同じファイルはターミナルでも CI でも同じように成功または失敗する必要があります。テストは無人で実行できるようにしてください。編集者がカタログの選択に支援を必要とする場合は、チェックを開始する前の独立した [Kit プロンプト](../../kit/index.md) にその選択処理を入れてください。

## 構成ファイルの使用 {#using-configuration-files}

### `.xec/config.yaml` を作成する {#create-xecconfigyaml}

チェックに名前とデッドラインを設定します。Xec はテストを直接実行します。

```yaml
version: '1.0'
tasks:
  check:
    description: Validate catalog prices
    timeout: 30s
    command: node --test test/catalog.test.mjs
```

### 構成されたタスクを実行する {#use-configuration-in-scripts}

`pnpm exec xec inspect tasks` を実行して `check` を確認します。タスクをプレビューしてから実行してください。

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run check
```

最初のコマンドは実行計画を表示します。2 番目のコマンドはテストを実行し、サンプルカタログに対して正常終了します。マグカップの `priceCents` を `1250` から `12.50` に変更し、2 番目のコマンドをもう一度実行してください。ゼロ以外の終了ステータスになるはずです。アサーションを直接確認するには `node --test test/catalog.test.mjs` を実行します。`1250` に戻して、もう一度チェックを繰り返します。

## マルチ環境の自動化 {#multi-environment-automation}

### ローカル実行とリモート実行 {#local-and-remote-execution}

CI では、同じリビジョンをチェックアウトして `pnpm install --frozen-lockfile` を実行します。[GitHub Actions レシピ](../../recipes/integration/github-actions.md#complete-cicd-workflow) の検証ステップで `pnpm exec xec run check` を使用してください。このレシピではより大きなスイートに対して `ci` を使用しているため、このプロジェクトのタスク名に置き換えてください。

カタログが別のホストにある場合は、どちらのコピーを検証するかを決定します。スクリプトが [SSH コマンド](../../targets/ssh/overview.md) を実行している場合でも、ローカルの `readFile` はローカルのコピーを読み取ります。

### Docker コンテナの自動化 {#docker-container-automation}

コンテナテストの場合は、同じ作業ディレクトリ構成で Node、テスト、およびカタログを用意し、その環境内でチェックを実行してください。コンテナ名を渡すだけではファイルのコピーやツールのインストールは行われません。

## 並列実行 {#parallel-execution}

2 つ目の独立したカタログチェックは同じテストスイート内に配置できます。必要なチェックがすべて成功した後にのみ公開を実行するようにしてください。前提条件が異なる個別のコマンドについては、[パイプライン](../../ops/pipeline.md) を使用してください。

## ベストプラクティス {#best-practices}

### 1. 失敗を保持する {#1-always-handle-errors}

キャッチされないアサーションはすでにランナーを失敗させます。有益なコンテキストを追加する場合にのみキャッチし、その後エラーを再送出してください。

### 2. 環境を制限する {#2-use-environment-variables-safely}

このテストは公開フィクスチャデータを読み取るだけです。レジストリやデプロイトークンは不要です。

### 3. 進捗フィードバックを提供する {#3-provide-progress-feedback}

各テストにはそれが強制するルールを表す名前を付けてください。失敗時には、編集者が正しい行を修正できるよう商品識別子を含めてください。

### 4. 再実行を安全にする {#4-make-scripts-idempotent}

このチェックは入力を変更しません。CI に追加する前に、同じファイルに対して 2 回実行して確認してください。

## よくあるパターン {#common-patterns}

### 終了時のクリーンアップ {#cleanup-on-exit}

後のテストで一時的なコピーを作成する場合は、そのコピーが存在するようになった直後にテストランナーへクリーンアップを登録してください。そのテストが所有するコピーのみを削除してください。

### 条件付き実行 {#conditional-execution}

カタログが見つからない場合をエラーとするかどうかを決定します。ここでは必須であるため、読み取りの失敗によってチェックが停止します。

### 変数を使用したテンプレート化 {#template-with-variables}

2 つ目のカタログが必要になるまではファイル名を固定にしておいてください。[タスクパラメーター](../../commands/built-in/run.md#task-parameters) を追加する際は、選択されたカタログを許可リストに対して検証してください。

## トラブルシューティング {#troubleshooting}

### コマンドが見つからない {#command-not-found}

`node --version` と `pnpm exec xec --version` を確認してください。`pnpm exec xec inspect tasks` を使用して、Xec が `check` を認識しているか確認してください。

### 権限拒否 {#permission-denied}

ランナーには両方のファイルに対する読み取りアクセス権が必要です。権限を変更する前に、ファイルの所有者と作業ディレクトリを確認してください。

### スクリプトのデバッグ {#debugging-scripts}

プロジェクトルートから Node テストを直接実行してください。そこで通過する場合は、タスクのプレビューと先ほど実行したコマンドを比較してください。

## まとめ {#summary}

テストは 1 つのビジネスルールを担当します。タスクはそのテストに安定した名前とデッドラインを与えます。CI は出荷を予定しているリビジョンに対して同じチェックを実行します。

## 次のステップ {#next-steps}

- [既存の Ops チェックを使用して型付きプロジェクトコマンドを追加する](./workflow-design.md)
- [複数のチェックを順番に実行する](./ci-cd-pipelines.md#simple-build-pipeline)
- [既存の npm スクリプトを移行する](../../migration/from-npm-scripts.md)
- [パッケージのリリースを検証する](../../ops/release.md)
