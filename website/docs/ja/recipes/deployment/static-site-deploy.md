---
title: "静的サイトのデプロイ"
description: "準備済みの静的サイトを公開し、実際の配信オリジンを検証する"
slug: "/ja/docs/recipes/deployment/static-site-deploy"
locale: "ja"
canonicalId: "recipes/deployment/static-site-deploy"
canonicalSha256: "cec61910572a5768"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# 静的サイトのデプロイ {#static-site-deployment}

## 課題 {#problem}

前回のリリースを失うことなく、またアップロードの成功を新しいコンテンツの配信開始と混同することなく、既知の静的成果物を公開します。

## 解決策 {#solution}

一度ビルドして出力とリリース ID を保持し、その後ホスティングプロバイダーのデプロイパスを使用します。Xec はそのパスをオーケストレーションし、結果を検証します。キャッシュの無効化とオリジンの切り替えは別個の操作です。

## クイック例 {#quick-example}

ここでは、準備済みのビルドを不変の S3 プレフィックスへステージングします。現在のサイトを削除したりオリジンを変更したりすることは意図的に行いません：

```typescript
const bucket = process.env.SITE_BUCKET;
const commit = args[0];
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select SITE_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass the prepared source commit');
await $`npm run verify:site-artifact -- ${commit}`;
const destination = `s3://${bucket}/releases/${commit}/`;
await $`aws s3 cp dist/ ${destination} --recursive`;
console.log(`Staged ${destination}; origin activation and acceptance are still required`);
```

`verify:site-artifact` は、`dist/` がそのコミットに属していることを確認するプロジェクト側のチェックです。AWS の認証情報はスクリプトの外部で設定してください。

## 完全なデプロイレシピ {#complete-deployment-recipes}

### 設定 {#configuration}

```yaml
version: '1.0'
tasks:
  site:build:
    command: npm run build
  site:stage:
    params:
      - name: commit
        required: true
    command: xec run scripts/stage-site.ts ${params.commit}
  site:deploy:
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy-site.ts ${params.commit}
```

リトライ時に誤って別の成果物を再ビルドしてしまわないよう、ビルドとアップロードは分離しておきます。

### マルチプラットフォーム対応デプロイスクリプト {#multi-platform-deployment-script}

独自の汎用オリジン切り替え実装を発明するのではなく、レビュー済みのプロバイダーエントリポイントを 1 つ使用してください。以下のプロジェクトスクリプトは、指定されたホストのデプロイおよびリカバリ契約を実装したものです：

```typescript
// scripts/deploy-site.ts
import { Deployer } from '@xec-sh/ops';
const provider = process.env.SITE_PROVIDER;
const commit = args[0];
if (provider !== 's3' && provider !== 'nginx') throw new Error('Select s3 or nginx');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass a full commit');
const result = await Deployer.create({
  name: 'static-site', targets: [provider], strategy: 'all-at-once', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run site:prepare -- ${ctx.target} ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run site:activate -- ${ctx.target} ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run site:verify -- ${ctx.target} ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run site:restore-reviewed -- ${ctx.target}`; }
  }
}).deploy(commit);
console.log(result);
if (!result.success) throw new Error('Site activation or acceptance failed');
```

S3 の場合、プロジェクトはバケットプレフィックスと CDN オリジンを制御します。Nginx の場合、不変ディレクトリと配信セレクターを制御します。`site:verify` は公開オリジンを取得し、期待されるリリースマーカーを比較する必要があります。コードのロールバックでは外部データはロールバックされないため、以前のセレクターと成果物は保持してください。

### 最適化を伴う CDN デプロイ {#cdn-deployment-with-optimization}

オリジンが正常に切り替わった後、選択したキャッシュポリシーで必要なパスのみを無効化し、その無効化の完了を待ちます：

```typescript
const distribution = process.env.CLOUDFRONT_DISTRIBUTION;
if (!distribution) throw new Error('CLOUDFRONT_DISTRIBUTION is required');
const id = (await $`aws cloudfront create-invalidation --distribution-id ${distribution} --paths ${'/*'} --query Invalidation.Id --output text`.text()).trim();
if (!id || id === 'None') throw new Error('CloudFront did not return an invalidation ID');
await $`aws cloudfront wait invalidation-completed --distribution-id ${distribution} --id ${id}`.timeout(660_000);
```

[AWS invalidation waiter](https://docs.aws.amazon.com/cli/latest/reference/cloudfront/wait/invalidation-completed.html) が確認するのは無効化の完了であり、アプリケーションの正当性ではありません。その後、公開されているリリースを取得して検証してください。

## SSL 証明書の管理 {#ssl-certificate-management}

ホスティングプロバイダーの証明書ライフサイクルを使用するか、明示的に管理されているホストに対しては [証明書更新レシピ](../maintenance/certificate-renewal.md) を使用してください。証明書の検証を暗黙的に無効化したり、別サイトのリスナーを置き換えたりする Nginx 設定を生成しないでください。

## パフォーマンス最適化 {#performance-optimization}

圧縮、コンテンツハッシュ、およびソースマップはサイトのバンドラーに任せてください。不変アセットはレビュー済みのキャッシュポリシーでアップロードし、HTML やリリースメタデータは再検証可能な状態に保ちます。ビルドツールが参照もあわせて更新する場合を除き、参照の生成後にファイル名を変更したり gzip 圧縮したりしないでください。

## 使用例 {#usage-examples}

```bash
xec run scripts/stage-site.ts 0123456789abcdef0123456789abcdef01234567
SITE_PROVIDER=s3 xec run scripts/deploy-site.ts 0123456789abcdef0123456789abcdef01234567
```

実際に準備済みのコミットを使用し、有効化の前に指定されたプロバイダーフックを実装してください。

## ベストプラクティス {#best-practices}

相対アセットパス、リダイレクト、フラグメントアンカー、および本番用ベース URL を確認してください。以前に受け入れられた成果物は保持します。キャッシュヘッダーを含め、実際の公開オリジン経由で HTML と代表的なアセットの両方を検証してください。

## トラブルシューティング {#troubleshooting}

### キャッシュの問題 {#cache-issues}

```typescript
const origin = process.env.SITE_URL;
if (!origin || new URL(origin).protocol !== 'https:') throw new Error('Select an HTTPS SITE_URL');
const response = await fetch(origin, { signal: AbortSignal.timeout(5000) });
console.log({ status: response.status, cacheControl: response.headers.get('cache-control'), age: response.headers.get('age') });
if (!response.ok) throw new Error('Published site is not reachable');
```

再度キャッシュを無効化する前に、オリジン選択を調査してください。

### CORS エラー {#cors-errors}

アプリケーションが必要とするオリジン、メソッド、およびヘッダーのみを設定してください。CORS はブラウザーのポリシーであり、プライベートバケットへのアクセスを認証したり、ファイル認可チェックを代替したりするものではありません。

## 関連トピック {#related-topics}

- [Docker デプロイ](docker-deploy.md)
- [GitHub Actions](../integration/github-actions.md)
- [証明書の更新](../maintenance/certificate-renewal.md)
