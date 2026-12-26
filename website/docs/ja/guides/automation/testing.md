---
sidebar_position: 4
title: "テストの自動化"
description: "Xec タスクを通じて対象を絞ったテストを実行し、前提条件の失敗によって後続アクションがブロックされることを検証します。"
slug: "/ja/docs/guides/automation/testing"
locale: "ja"
canonicalId: "guides/automation/testing"
canonicalSha256: "99284f8027e99fdd"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - website/tests/cli-examples.test.js
---

# テストの自動化 {#test-automation}

有用なテストコマンドがあれば、ローカルで失敗を再現し、CI に停止すべきタイミングを伝えられます。自動化自体もテストしてください。特に、チェックが失敗したときには、それに依存するアクションが実行されないようにする必要があります。

## 概要 {#overview}

テストスイートに適した最小限のインターフェースを選択してください。

| 要件 | 担当 |
| --- | --- |
| アサーション、フィクスチャ、スナップショット、テストレポート | 既存のテストランナー |
| 名前付きコマンドや順序付きチェック | `.xec/config.yaml` のタスク |
| オプション、機械可読なプラン、または依存関係グラフ | Ops を使用する `.xec/commands/` 内のプロジェクトコマンド |
| ランタイムバージョン、サービスコンテナ、レポート保持 | CI プロバイダ |

## ユニットテストの自動化 {#unit-testing-automation}

### 基本的なテストランナー {#basic-test-runner}

[CI の例](./ci-cd-pipelines.md#simple-build-pipeline)では、`ci:unit` とそれを包含する `ci` タスクを定義しています。公開版の CLI がインストールされたプロジェクトでは、最初に最小の失敗スイートを実行し、次に完全なパスを実行して検証します。

```bash
pnpm exec xec run ci:unit
pnpm exec xec run ci
```

パッケージに独自のユニットテストコマンドがすでに定義されている場合は、タスクからそのコマンドを呼び出すようにします。テストランナーの設定とファイル選択は 1 か所にまとめてください。

### テストスイートマネージャ {#test-suite-manager}

依存関係グラフについては、失敗時の観測可能な結果をテストします。プロジェクトの devDependencies に `@xec-sh/ops` を含めた状態で、次のコードを `.xec/tests/gate.test.mjs` として保存します。これは終了コード 7 で終了する実際の Node プロセスを起動し、依存する関数が実行されないことを確認します。

```javascript
import assert from 'node:assert/strict';
import test from 'node:test';
import { Pipeline } from '@xec-sh/ops/pipeline';

test('a failed check blocks acceptance', async () => {
  let accepted = false;
  const result = await Pipeline.create('candidate')
    .step('check', {
      run: { command: process.execPath, args: ['-e', 'process.exitCode = 7'], shell: false },
      timeout: 10_000,
    })
    .step('accept', {
      dependsOn: ['check'],
      run: async () => { accepted = true; },
    })
    .run();

  assert.equal(result.status, 'failed');
  assert.equal(result.steps.find(step => step.name === 'check')?.exitCode, 7);
  assert.equal(result.steps.find(step => step.name === 'accept')?.skipped, true);
  assert.equal(accepted, false);
});
```

`.xec/config.yaml` 内の既存の `tasks` マッピングにタスクを追加します。

```yaml
version: '1.0'
tasks:
  test:automation:
    command: node --test .xec/tests/gate.test.mjs
    timeout: 1m
```

```bash
pnpm exec xec run test:automation
```

内側のパイプラインが期待どおりに失敗すると、テストは成功します。使い捨てのコピーで `dependsOn` を削除し、テストがその誤りを検出することを確認してください。その後元に戻してから、`ci` ステップに `- task: test:automation` を追加します。本番向けのチェックでは、失敗したパイプラインの結果を呼び出し元へ伝播させてください。[Pipeline API](../../ops/pipeline.md) ではキャンセルやオブザーバーについても解説しています。

## 統合テスト {#integration-testing}

### API テスト {#api-testing}

一意のポートで使い捨てのインスタンスを起動します。期限付きで、期待されるサービス ID とレディネス（準備完了状態）を待機します。公開リクエストを実行してレスポンスを検証し、2 回目のリクエストで永続化された効果を確認します。ポートが接続を受け付けたというだけでは、何かがリッスンしていることしか証明されません。

### データベーステスト {#database-testing}

各ワーカーにそれぞれが所有するデータベースまたはスキーマを割り当てます。実際のマイグレーションを実行し、アプリケーションが使用するものと同じドライバを通じてトランザクションを検証します。リトライされた書き込みについては、最終的な行数と値をアサートします。ジョブが統合カバレッジを保証する仕様である場合、データベースが欠落していれば未達要件として記録してください。

## エンドツーエンドテスト {#end-to-end-testing}

### Playwright を使用したブラウザテスト {#browser-testing-with-playwright}

一度ビルドして生成されたルートを確認し、その同じ出力をブラウザに配信します。直接 URL アクセス、リロード、クライアントナビゲーション、キーボードフォーカスをテストします。プロダクトがサーバーレンダリングされたコンテンツを保証する場合は、ハイドレーション前のチェックも含めます。

Xec リポジトリの `docs:build` タスクは Lumen とルートチェックを実行します。続いてウェブサイトワークフローが、ドキュメント化された CLI 例とブラウザスイートを実行します。ブラウザジョブは Chromium を明示的にプロビジョニングします。失敗時のトレースは保持し、共有する前に認証情報や個人データを削除してください。

### モバイルテスト {#mobile-testing}

タッチ入力とキーボードナビゲーションを使って小さなビューポートをテストします。メニューを開く操作、ルート変更、前のページへの戻る操作を含めます。実機でのカバレッジはブラウザエミュレーションとは別に追跡してください。

## パフォーマンステスト {#performance-testing}

### 負荷テスト {#load-testing}

アーティファクト、マシン、データセット、リクエストミックスを固定します。ベースラインを計測し、サービスをウォームアップしてから、候補に対して同じワークロードを実行します。コールドサンプルとウォームサンプルを分離し、サンプル数、エラー率、スループット、レイテンシパーセンタイルをまとめて報告してください。

### ストレステスト {#stress-testing}

隔離された環境を使用し、同時実行数を増やす前に停止条件を定義します。トラフィックが通常に戻ったときにサービスがどのように回復するかを確認してください。スループットの低下がレイテンシの改善に見えてしまわないよう、リソース使用量と未完了リクエストを記録します。

## セキュリティテスト {#security-testing}

### 脆弱性スキャン {#vulnerability-scanning}

ロックされた依存関係グラフに対してプロジェクトの依存関係監査を実行します。監査レポートはロックファイルのダイジェストに紐づけて管理し、アドバイザリデータが利用できない場合は不完全なチェックとして追跡します。アクセス拒否のテストでは、レスポンスを確認するだけでなく、保護されたレコードが変更されていないことも検証してください。

## テストデータ管理 {#test-data-management}

### テストデータジェネレータ {#test-data-generator}

合成データはランナーのフィクスチャに保持します。失敗時にはシード値とワーカー識別子を毎回記録してください。テストで時間を進める必要がある場合は、クロックを注入するかランナーの時間制御機能を使用します。タイムアウト期限やキャンセルのテストでは実際のクロックを使用してください。

## 継続的テスト {#continuous-testing}

### ウォッチモードのテスト {#watch-mode-testing}

テストランナーのウォッチコマンド用に、別のローカルタスクを公開します。CI には期限付きで終了する有限の呼び出しが必要です。成功結果を出力したウォッチプロセスであっても、終了するまではリソースを占有し続けます。

### テスト影響分析 {#test-impact-analysis}

影響を受けるパッケージの特定には、ワークスペースツールの依存関係グラフを使用します。変更された公開インターフェースの依存元も含めてください。ロックファイル、共有設定、または自動化の変更は複数のパッケージに影響する可能性があるため、影響範囲が不明確な場合はより広いスイートを実行します。

## テストレポート {#test-reporting}

### 包括的なテストレポーター {#comprehensive-test-reporter}

アサーションの詳細はテストランナーのレポートに保持し、どのステージが実行されたかの説明にはパイプラインの結果を使用します。

| フィールド | 解釈 |
| --- | --- |
| `status` | 全体の `success`、`failed`、または `cancelled`。 |
| `steps[].skipped` | 条件または失敗した前提条件を確認してください。スキップはテスト合格の根拠になりません。 |
| `steps[].continued` | 失敗したステップの続行が許可されました。結果を受け入れる前に確認してください。 |
| `steps[].outputTruncated` | 保持されている出力が部分的です。適切なランナーレポートを保存してください。 |

## ベストプラクティス {#best-practices}

### 1. テストの分離 {#1-test-isolation}

実行ごとにリソースを作成し、所有権が確定したらすぐにクリーンアップを登録します。サービスを停止する前にクライアントを閉じてください。クリーンアップの失敗は元のテストの失敗とあわせて表面化させます。

### 2. 不安定なテスト（Flaky Test）の管理 {#2-flaky-test-management}

最初の失敗、そのシード値、および正確な入力を保持します。読み取り専用のレディネスチェックは期限内でリトライします。レスポンスが失われた書き込みについては、別のリクエストを発行する前に元の操作を照合してください。

### 3. テストの並列化 {#3-test-parallelization}

レイヤー全体でワーカー数の予算を配分します。4 ワーカーで 3 つのスイートを実行する 2 つの CI ジョブでは、合計 24 ワーカーを使用することになります。処理がスケジュールされる箇所で上限を設定し、データベース接続数、メモリ、ディスク競合を計測してください。

## トラブルシューティング {#troubleshooting}

### よくある問題 {#common-issues}

| 症状 | 診断 |
| --- | --- |
| 失敗後に依存アクションが実行された | `dependsOn` の名前と `continueOnError` 設定を確認してください。 |
| テスト合格後にタスクがハングする | ウォッチモード、開いたままのソケット、ティアダウンフックを確認してください。 |
| タイムアウトした関数が動作し続ける | await される操作に `ctx.signal` を渡し、クリーンアップを待機してください。関数ステップには協調的な中断処理が必要です。 |
| ブラウザテストが古い出力に対して成功する | 配信ディレクトリとビルドステップのリビジョンを確認してください。 |

## 次のステップ {#next-steps}

- [プロジェクトコマンドをテストする](../../commands/custom/command-testing.md)
- [GitHub Actions 連携](../../recipes/integration/github-actions.md)
- [デプロイ失敗のリハーサルを行う](./deployment.md#simple-file-based-deployment)

## まとめ {#summary}

有用なテストレポートは、失敗したアサーション、スキップされた作業、そしてまだクリーンアップが必要なリソースを特定します。デプロイのゲートとして信頼する前に、そのレポート経路を実際に動かして検証してください。
