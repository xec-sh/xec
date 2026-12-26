---
title: "Docker コンテナのデプロイ"
description: "明示的なレディネス確認とリカバリを備えたイミュータブルなコンテナイメージのデプロイ"
slug: "/ja/docs/recipes/deployment/docker-deploy"
locale: "ja"
canonicalId: "recipes/deployment/docker-deploy"
canonicalSha256: "906d0396dcf29228"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Docker コンテナのデプロイ {#docker-container-deployment}

## 課題 {#problem}

永続データを保持し、復旧に使用可能なイメージを残したまま、特定のコンテナイメージを正確にデプロイしたい。

## 解決策 {#solution}

サービス定義は Docker Compose に任せ、コマンドの実行と受け入れ検証は Xec が担います。記録されたイメージダイジェスト、名前付き Compose プロジェクト、そして実際のアプリケーションヘルスチェックを使用してください。コンテナが起動していること自体は、自動的に健全（healthy）であることを意味しません。

## クイック例 {#quick-example}

```typescript
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('APP_IMAGE must be a pinned image digest');
const docker = $.env({ APP_IMAGE: image });
await docker`docker compose --project-name myapp -f compose.production.yaml pull`;
await docker`docker compose --project-name myapp -f compose.production.yaml up -d --wait --wait-timeout 120`;
await docker`npm run verify:container-release -- ${image}`;
```

このプロジェクトでは、稼働中のアプリケーションのアイデンティティと動作を検証する `verify:container-release` を提供します。[Compose の wait オプション](https://docs.docker.com/reference/cli/docker/compose/up/)は、サービスに宣言されたヘルスチェック契約を使用します。

## 完全な Docker デプロイレシピ {#complete-docker-deployment-recipes}

### 設定 {#configuration}

```yaml
# compose.production.yaml — the Node application exposes /health.
services:
  app:
    image: ${APP_IMAGE:?Set the accepted image digest}
    ports:
      - 127.0.0.1:3000:3000
    restart: unless-stopped
    healthcheck:
      test:
        - CMD
        - node
        - --input-type=module
        - -e
        - "const r = await fetch('http://127.0.0.1:3000/health', {signal: AbortSignal.timeout(2000)}); if (!r.ok) process.exitCode = 1"
      interval: 5s
      timeout: 3s
      retries: 12
```

レビュー済みのボリューム、リソース制限、およびアプリケーションシークレットをプロジェクトの定義に追加してください。再利用可能なサンプルの中にデータベースのパスワードや可変の `latest` イメージを入れないでください。

### マルチステージ Docker ビルドとデプロイ {#multi-stage-docker-build-and-deploy}

アプリケーションのマルチステージ Dockerfile で一度だけビルドし、そのアーティファクトを公開します。ソースコミットは特定用のタグとして使用し、デプロイ前にレジストリのダイジェストを解決して記録してください。

```typescript
const repository = process.env.IMAGE_REPOSITORY;
const commit = (await $`git rev-parse HEAD`.text()).trim();
if (!repository || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Repository and full commit are required');
const image = `${repository}:${commit}`;
await $`docker build --tag ${image} .`;
await $`docker push ${image}`;
console.log(`Published ${image}; resolve its registry digest for APP_IMAGE`);
```

依存関係のインストールとビルド入力の管理は Dockerfile とロックファイルが担います。Xec が別途アプリケーションのビルドプロセスを生成することはありません。

### ブルーグリーンデプロイ {#blue-green-deployment}

ブルーグリーンデプロイには、独立した 2 つのサービストロット、レビュー済みのトラフィック切り替え、およびドレイン処理が必要です。これらの定義はアプリケーション側のオーケストレーターに保持してください。次の Deployer フックは既存のスロットプロトコルを協調制御するためのものであり、Xec の戦略名だけでロードバランサーが作成されるわけではありません。

```typescript
import { Deployer } from '@xec-sh/ops';
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('Pin APP_IMAGE');
const result = await Deployer.create({
  name: 'container-slots', targets: ['myapp'], strategy: 'blue-green', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run slot:prepare -- ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run slot:activate -- ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run slot:verify -- ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run slot:restore-reviewed`; }
  }
}).deploy(image);
if (!result.success) throw new Error(JSON.stringify(result));
```

指定したパッケージスクリプトでは、永続的なスロットの識別、レディネス確認、ルーティング、ドレイン処理、およびリカバリを実装する必要があります。アプリケーションの受け入れ検証が成功するまで、前のスロットは保持してください。

### Docker レジストリ管理 {#docker-registry-management}

CI ランナーの認証情報メカニズムを使って認証し、ピン留めされたリポジトリ参照を使用してください。パスワードをエコー出力したり、シェルコマンドに埋め込んだりしないでください。イメージの破棄は独立した保持ポリシーとして扱い、デプロイの一部としてホスト上の全イメージを prune したり、前回承認済みのダイジェストを削除したりしないでください。

### コンテナのモニタリングとロギング {#container-monitoring-and-logging}

```typescript
await $`docker compose --project-name myapp -f compose.production.yaml ps`;
await $`docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app`;
```

明示的なレディネス確認には[ヘルスチェックのレシピ](../maintenance/health-checks.md)を、発生元の特定には[ロギングのレシピ](../maintenance/log-aggregation.md)を参照してください。

## 使用例 {#usage-examples}

```bash
APP_IMAGE=registry.example.com/myapp@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef01234567 xec run scripts/deploy-container.ts
```

クイック例をこのパスに保存し、サンプル用のダイジェストを承認済みのレジストリダイジェストに置き換えてください。

## ベストプラクティス {#best-practices}

イメージのアイデンティティ、Compose プロジェクト名、ボリュームの所有権を明示的に管理してください。アプリケーションを置き換える前にスキーマ互換性を確認し、前回のダイジェストを保持してください。`up` はコンテナを置き換える場合があるため、本質的に無停止（no-pause）の操作ではありません。

## トラブルシューティング {#troubleshooting}

### コンテナが起動しない {#container-wont-start}

```bash
docker compose --project-name myapp -f compose.production.yaml ps
docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app
```

再起動ポリシーを変更する前に、正確なイメージダイジェスト、コマンド、環境変数、および宣言されたヘルスチェックを確認してください。

### メモリ使用量が高い {#high-memory-usage}

ターゲットコンテナのメトリクスと設定された制限を確認してください。テストを通すために別プロジェクトのコンテナを終了させないでください。

### ネットワークの問題 {#network-issues}

宣言されたネットワーク、ループバックへの公開設定、およびターゲットのリッスン状態を確認してください。Docker ネットワークへの接続性と HTTP のヘルスレスポンスでは、確認している条件が異なります。

## 関連トピック {#related-topics}

- [Node.js のデプロイ](node-app-deploy.md)
- [Kubernetes のデプロイ](k8s-deploy.md)
- [バックアップとリストア](../maintenance/backup-restore.md)
