---
title: "Node.js アプリケーションのデプロイ"
description: "明示的なリリース契約と受け入れ契約を用いて Node.js サービスをデプロイする"
slug: "/ja/docs/recipes/deployment/node-app-deploy"
locale: "ja"
canonicalId: "recipes/deployment/node-app-deploy"
canonicalSha256: "e0c36e193119b77b"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Node.js アプリケーションのデプロイ {#nodejs-application-deployment}

## 課題 {#problem}

ソースの更新、依存関係のインストール、プロセスの切り替え、および正常稼働しているアプリケーションはそれぞれ異なる状態です。デプロイではこの区別を維持し、既知の復旧パスを提供する必要があります。

## 解決策 {#solution}

共有の `Deployer` を使用してターゲットを調整します。アプリケーション側がリリースインストール、プロセスマネージャー、データベース互換性、および永続的な前回リリースの記録を所有します。Xec はフックを調整して各ターゲットの結果を報告しますが、`git pull` やプロセス名からそのプロトコルを推測することはありません。

## クイック例 {#quick-example}

ターゲットにはすでにレビュー済みの `deploy:release` および `verify:release` パッケージスクリプトが含まれているものとします。`latest` ではなく不変のリリース識別子を渡してください。

```typescript
const version = args[0];
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`npm run deploy:release -- ${version}`;
await server`npm run verify:release -- ${version}`;
```

これら 2 つのパッケージスクリプトは、そのリリースを実際にインストール・有効化し、検証する処理を備えている必要があります。Xec 自体は、こうしたアプリケーション固有の名前のコマンドを提供しません。

## 完全なデプロイレシピ {#complete-deployment-recipe}

### 設定 {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    staging:
      type: ssh
      host: staging.example.com
      user: deploy
      hostKeyChecking: strict
    production:
      type: ssh
      host: production.example.com
      user: deploy
      hostKeyChecking: strict
tasks:
  deploy:
    description: Deploy and verify a prepared release
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy.ts ${params.commit}
```

実行前に想定されるホスト鍵と認証情報をプロビジョニングしてください。アプリケーションのデプロイエントリーポイントは、同じインストール先に対する競合する更新を直列化する必要があります。

### デプロイスクリプト {#deployment-script}

```typescript
// scripts/deploy.ts
import { ConfigurationManager, TargetResolver, createTargetEngine, Deployer } from '@xec-sh/ops';
const version = args[0] ?? process.env.RELEASE_COMMIT;
const environment = process.env.DEPLOY_TARGET ?? 'staging';
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const server = (await createTargetEngine(target)).cd('/srv/app');
const result = await Deployer.create({
  name: 'node-service',
  targets: [target.id],
  strategy: 'rolling',
  maxConcurrent: 1,
  abortOnFirstFailure: true,
  timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await server`npm run deploy:prepare -- ${ctx.version}`.signal(ctx.signal); },
    deploy: async ctx => { await server`npm run deploy:activate -- ${ctx.version}`.signal(ctx.signal); },
    verify: async ctx => (await server`npm run verify:release -- ${ctx.version}`.signal(ctx.signal).nothrow()).ok,
    rollback: async ctx => { await server`npm run deploy:restore-reviewed`.signal(ctx.signal); }
  }
}).deploy(version);
console.log(result);
if (!result.success) throw new Error('Deployment failed; inspect target and rollback results');
```

`deploy:prepare` はプロセスを切り替えずにアーカイブ、互換性、および利用可能な復旧用リリースを確認します。`deploy:activate` はインストール先を切り替えます。`verify:release` はアイデンティティと動作の両方を検査します。`deploy:restore-reviewed` は永続化された前回受け入れ済み状態を復元して検証します。また、有効化前の準備段階で失敗した場合でも安全に動作する必要があります。これらのスクリプトはターゲットプロジェクト内で定義してください。メモリ上の `Deployer` の結果は永続的なリリース台帳ではありません。

### デプロイ前チェック {#pre-deployment-checks}

最初の変更を加える前に、ターゲットのアイデンティティ、空きディスク容量、正確な成果物ダイジェスト、スキーマ互換性、および復旧用成果物を検証します。プロジェクトで宣言されたチェックを実行してください。

```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`node --version`;
await server`npm run deploy:preflight`;
```

事前確認のプローブとして、稼働中ディレクトリで本番依存関係を再インストールしないでください。

### デプロイ後検証 {#post-deployment-validation}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const expected = args[0];
if (!expected) throw new Error('Pass the expected release identity');
await HealthChecker.create().http('https://staging.example.com/health', { status: 200, timeout: 3000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 1000 });
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')
  `npm run verify:release -- ${expected}`;
```

HTTP 200 だけでは、新しいリリースと依然としてトラフィックを処理している古いプロセスを区別できません。

## ゼロダウンタイムデプロイ {#zero-downtime-deployment}

可用性はアプリケーションのレディネス契約、予備キャパシティ、コネクションドレイニング、および互換性のある状態遷移に依存します。ローリング戦略はターゲットの順序を制御するだけであり、単一プロセスや非互換なマイグレーションをゼロダウンタイム更新に変えることはできません。その保証を行う前に、実際の切り替えと復旧をテストしてください。

## Docker ベースのデプロイ {#docker-based-deployment}

不変イメージと明示的な Compose プロジェクトには [Docker デプロイレシピ](docker-deploy.md) を使用してください。各本番ホスト上でビルドしたり、不明なイメージを前回のリリースとして再タグ付けしたりすることは避けてください。

## 使用例 {#usage-examples}

```bash
xec run scripts/deploy.ts 0123456789abcdef0123456789abcdef01234567
```

例の識別子は、ターゲットで利用可能な実際の準備済みリリースに置き換えてください。

## ベストプラクティス {#best-practices}

準備、有効化、および受け入れを分離してください。以前の成果物とデータ復旧ポリシーを保持してください。インストール先ごとのロック、上限付き操作、および明示的なアプリケーションアイデンティティチェックを使用してください。部分的に完了した変更の結果が判明するまでリトライしないでください。

## よくあるパターン {#common-patterns}

### 環境固有の設定 {#environment-specific-configuration}

環境名をホスト名として解釈するのではなく、宣言された設定を解決してください。

```typescript
import { ConfigurationManager, TargetResolver, createTargetEngine } from '@xec-sh/ops';
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const engine = await createTargetEngine(target);
await engine`hostname`;
```

本番ターゲットが見つからない場合は失敗させ、ローカルマシンを暗黙的に選択することは決してありません。

### 並列デプロイ {#parallel-deployment}

独立したインストール先に対しては、`strategy: 'rolling'` とレビュー済みの `maxConcurrent` 上限を指定して `Deployer` を設定します。フックは `ctx.target` をそのインストール先のエンジンに解決する必要があります。すでに管理されているデプロイをさらに無制限の `Promise.all` で囲むのは避けてください。

### 検証付きの逐次デプロイ {#sequential-deployment-with-validation}

`maxConcurrent: 1` と `abortOnFirstFailure: true` を使用します。先行ターゲットのフックと検証が完了した後にのみ次のターゲットが開始されます。失敗したターゲットとスキップされたターゲットは結果内に明示的に残ります。

## トラブルシューティング {#troubleshooting}

### デプロイが失敗する場合 {#deployment-fails}

リトライする前に、結果と指定されたターゲットを調査してください。

```typescript
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')`npm run deploy:status`;
```

アプリケーションの `deploy:status` は、選択されたリリースおよび未完了の遷移を特定できる必要があります。

### ロールバック手順 {#rollback-procedure}

推測した Git リビジョンではなく、記録された復旧用リリースとその検証済み成果物を使用してください。ロールバックフックには独自の上限付き復旧スコープがあり、その失敗は別途報告されます。コードを復元してもデータベースの変更は元に戻らないため、非互換なデータマイグレーションには独自の復旧計画が必要です。

## 関連トピック {#related-topics}

- [Docker デプロイ](docker-deploy.md)
- [ヘルスチェック](../maintenance/health-checks.md)
- [バックアップとリストア](../maintenance/backup-restore.md)
- [デプロイ API](../../ops/deploy.md)
