---
sidebar_position: 3
title: "デプロイ自動化"
description: "デプロイターゲットを接続する前に、Xec のカナリアデプロイをローカルでリハーサルし、成果物を検証してロールバックをテストします。"
slug: "/ja/docs/guides/automation/deployment"
locale: "ja"
canonicalId: "guides/automation/deployment"
canonicalSha256: "25c04a843814c157"
source_files:
  - packages/ops/src/deploy/index.ts
  - .xec/commands/verify.ts
---

# デプロイ自動化 {#deployment-automation}

再現可能な [CI チェック](./ci-cd-pipelines.md) とイミュータブルな成果物から始めましょう。プロジェクトコマンドを使用して、どのターゲットを変更できるか、結果をどのように検証するか、いつ停止するかを決定します。コマンドに共有環境へのアクセス権を与える前に、失敗パスをリハーサルしてください。

## 概要 {#overview}

`.xec/config.yaml` 内のタスクは、既存のデプロイツールを直接呼び出すことができます。プロジェクトでオプションやターゲットごとのリカバリーが必要な場合は、実装を `.xec/commands/` に配置し、`@xec-sh/ops/deploy` の [`Deployer`](../../ops/deploy.md) を使用してください。このコマンドは CI およびターミナルから直接呼び出します。

`Deployer` はターゲットをスケジュールし、フックを実行します。ターゲットはこれらのフックに渡される文字列です。サーバー名を指定しても、それへの接続は開かれません。フックがトランスポートを選択し、ターゲットのアイデンティティを確認し、変更を適用します。

## 基本的なデプロイパターン {#basic-deployment-patterns}

### シンプルなファイルベースデプロイ {#simple-file-based-deployment}

ローカルビルドから生成された空でない `dist/index.html` を使って試してみてください。この例ではプロジェクトに `@xec-sh/cli`、`@xec-sh/ops`、および `commander` が必要です。これを `.xec/commands/rehearse.ts` として保存してください。両方のターゲットは新しい一時ディレクトリ内のファイルです。このコマンドはビルドを変更したり、サーバーに接続したりすることはありません。

```typescript
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Command } from 'commander';
import { Deployer } from '@xec-sh/ops/deploy';

const digest = (bytes: Uint8Array) =>
  createHash('sha256').update(bytes).digest('hex');

export function command(program: Command): void {
  program
    .command('rehearse')
    .description('Verify a static build in two temporary locations')
    .option('--fail-canary', 'Write an empty first copy to exercise recovery')
    .allowExcessArguments(false)
    .action(async (options: { failCanary?: boolean }) => {
      const bytes = await readFile('dist/index.html');
      if (!bytes.length) throw new Error('Empty build');
      const root = await mkdtemp(join(tmpdir(), 'xec-preview-'));
      try {
        const preview = Deployer.create({
          name: 'preview',
          targets: ['canary', 'second'],
          strategy: 'canary',
          maxConcurrent: 1,
          abortOnFirstFailure: true,
          timeout: 10_000,
          hooks: {
            deploy: async ({ target, signal }) => {
              const corrupt = target === 'canary' && options.failCanary;
              await writeFile(join(root, target), corrupt ? Buffer.alloc(0) : bytes,
                { flag: 'wx', signal });
            },
            verify: async ({ target, version, signal }) => {
              const copy = await readFile(join(root, target), { signal });
              return digest(copy) === version;
            },
            rollback: async ({ target }) => {
              await rm(join(root, target), { force: true });
            },
          },
        });
        const result = await preview.deploy(digest(bytes));
        console.log(JSON.stringify(result));
        if (!result.success) throw new Error('Preview failed');
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    });
}
```

プロジェクトルートから各ケースを実行します。2 回目の呼び出しは意図的に失敗します。

```bash
pnpm exec xec rehearse
pnpm exec xec rehearse --fail-canary
```

| ケース | 最初のターゲット | 2 番目のターゲット | プロセス |
| --- | --- | --- | --- |
| 有効なビルド | ダイジェスト一致 | ダイジェスト一致 | 正常終了 |
| 破損した最初のコピー | 検証失敗、`rolledBack: true` | `skipped: true` | エラー終了 |

レシートはスキップされたターゲットを `summary.failed` にカウントします。チェックに失敗したターゲットと一度も触れられていないターゲットを区別するには `targets` を確認してください。プロジェクトコマンドは、失敗した結果を CI 向けに失敗のプロセス終了コードに変換します。

### Git ベースデプロイ {#git-based-deployment}

ビルドダイジェストとともにソースコミットを記録してください。本番環境では、書き込みを行う前に承認されたビルドからのダイジェストとバイト列を比較してください。ローカルのリハーサルでは独自のダイジェストを計算するため、コピーエラーのみを検出できます。パッケージのリリースには [リリース API](../../ops/release.md) を使用してください。

## ゼロダウンタイムデプロイ {#zero-downtime-deployments}

候補が実際の準備状態プローブ（readiness probe）に合格するまで、現在のリリースを利用可能な状態に保ってください。トラフィックをルーティングする前に、キャパシティ、データベースの互換性、およびコネクションドレイニングを確認してください。ターゲットの外部からもエラーとレイテンシを計測してください。

### ブルーグリーンデプロイ {#blue-green-deployment}

`blue-green` と `all-at-once` はターゲットを同時に開始します。アプリケーション側では引き続き非アクティブ環境を準備・検証し、アクティブなリビジョンが期待通りのものである場合にのみルーターを切り替える必要があります。ロールバックウィンドウが閉じるまで、以前のルートとそのアセットを保持してください。

### ローリングデプロイ {#rolling-deployment}

1 つのレプリカのみを利用不可にできる場合は、`maxConcurrent: 1` および `abortOnFirstFailure: true` を指定して `rolling` を使用してください。上限を高くすると、別のターゲットが失敗した後でも、既に進行中の処理が完了まで続行されます。

## コンテナデプロイ {#container-deployments}

デプロイレコードにはイメージダイジェストを使用してください。サービス内のスケジューリングはプラットフォームに任せ、独立した環境の順序付けには Xec を使用してください。

### Docker デプロイ {#docker-deployment}

実行中コンテナのイメージ ID とヘルス状態を確認してください。状態を保持するコンテナを置き換える前に、永続マウントを検証してください。

### Docker Compose デプロイ {#docker-compose-deployment}

解決されたプロジェクトと影響を受けるサービスを確認してください。データベースのボリュームや共有ネットワークは、通常のアプリケーションロールバックの対象外にしてください。

### Kubernetes デプロイ {#kubernetes-deployment}

意図したワークロードジェネレーションが Ready になるのを待機してください。古いリビジョンの健全な Pod では、候補がリクエストを処理できることを証明できません。

## クラウドプラットフォームデプロイ {#cloud-platform-deployments}

デプロイ操作から返されたプロバイダーのリビジョン ID を検証処理に渡してください。レスポンスが失われた場合は、別の書き込みを試みる前にその操作の状態を照会してください。

### AWS ECS デプロイ {#aws-ecs-deployment}

候補のタスク定義を識別し、以前のデプロイとは別にその正常な稼働タスクを検証してください。

### Google Cloud Run デプロイ {#google-cloud-run-deployment}

変更を行う前に、候補のリビジョンを確認し、トラフィック配分を記録してください。新しいルートが失敗した場合は、記録しておいた配分を復元してください。

### Azure App Service デプロイ {#azure-app-service-deployment}

スワップの前にステージングスロットとそのスロット固有の設定を検証してください。スワップ後にパブリックエンドポイントをプローブし、どのビルドを提供しているか確認してください。

## デプロイ戦略 {#deployment-strategies}

### カナリアデプロイ {#canary-deployment}

`canary` は `targets` の最初のエントリのみを実行します。成功した場合にのみ、残りのターゲットのローリングデプロイを開始します。最初のエントリは意図的に選択してください。トラフィックの割合や観察ウィンドウが必要な場合は、ルーティングおよび検証フックにそのポリシーを実装してください。

### フィーチャーフラグデプロイ {#feature-flag-deployment}

リリースとフラグの状態を別々に追跡してください。新しいコードによって既に書き込まれたデータに対して、以前のフラグ値へ戻すことが安全であることをテストしてください。

## ロールバック戦略 {#rollback-strategies}

### 自動ロールバック {#automated-rollback}

ターゲットのフックが失敗した場合、Xec は設定された `rollback` を呼び出し、続いて別のリカバリースコープで `onError` を呼び出します。`beforeDeploy` での失敗後にもロールバックが実行される可能性があるため、何かが変更されたかどうかを確認してください。別のオペレーターによる後のデプロイを元に戻してはなりません。失敗したターゲットがあっても、他のターゲットでの以前の成功が自動的に取り消されるわけではありません。

`deployer.rollback()` は同じインスタンスを通じて既知の正常バージョンを再デプロイするため、ロールバックフックを必要とします。そのバージョン履歴はメモリ内に保持されます。後続の CI ジョブ用には、以前のバージョン、ターゲット ID、およびデプロイ結果をアクセス制御されたストアに永続化してください。自動ロールバックを有効にする前に、実際のデータ互換性チェックを伴う復元演習を実施してください。

## デプロイ設定 {#deployment-configuration}

### 環境ベース設定 {#environment-based-config}

レビュー済みの環境名を許可されたターゲットリストに解決してください。シークレットはデプロイ環境内に保持してください。ターゲットごとの `timeout` をミリ秒単位で設定し、キャンセルをサポートする操作にはフックの `signal` を渡してください。

## ベストプラクティス {#best-practices}

### 1. デプロイ前チェック {#1-pre-deployment-checks}

最初の変更を行う前に、意図したアイデンティティ、成果物ダイジェスト、現在のリビジョン、キャパシティ、およびリカバリーパスを確認してください。未知のターゲットの場合は失敗させてください。

### 2. デプロイ通知 {#2-deployment-notifications}

記録された結果を使用してオーナーに通知してください。デプロイの失敗、ロールバックの失敗、および通知の失敗は別々に報告してください。

### 3. デプロイログ {#3-deployment-logging}

バージョン、ターゲット、所要時間、および結果を保持してください。リハーサルではローカルの結果全体が出力されます。本番環境では、レポートを公開する前にエラーや認証情報を秘匿化（redact）してください。

## トラブルシューティング {#troubleshooting}

### よくある問題 {#common-issues}

| 現象 | 確認点 |
| --- | --- |
| すべてのターゲットが即座にパスする | `verify` または `healthCheck` がない場合、デフォルトのヘルスチェックは成功します。 |
| 設定したプローブが実行されない | カスタム `verify` は組み込みチェックを置き換えます。それを含めるには、そのフック内で `await ctx.healthCheck()` を呼び出してください。 |
| 分散ロールアウトが部分的に失敗した | `skipped`、`rollbackError`、`handlerError` を含め、各ターゲットを検査してください。リトライする前にライブ状態を調整してください。 |
| タイムアウトしたリクエストがターゲットを変更した可能性がある | アクティブなリビジョンと操作ステータスを読み取ってください。盲目的なリトライは避けてください。 |

## 次のステップ {#next-steps}

コマンドの登録については [カスタムコマンド](../../commands/custom/creating-commands.md) を、失敗パスのテストについては [テスト自動化](./testing.md) を参照してください。

## まとめ {#summary}

同じコマンドを使用して成功と失敗の両方をリハーサルしてください。本番稼働の前には、一時ファイル操作を検証済みのデプロイメカニズムに置き換え、失敗した候補があっても動作するリリースが利用可能なままになることを証明してください。
