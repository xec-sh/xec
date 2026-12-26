---
title: "靜態網站部署"
description: "發布已準備好的靜態網站並驗證其實際提供服務的來源端"
slug: "/zh-tw/docs/recipes/deployment/static-site-deploy"
locale: "zh-tw"
canonicalId: "recipes/deployment/static-site-deploy"
canonicalSha256: "cec61910572a5768"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# 靜態網站部署 {#static-site-deployment}

## 問題 {#problem}

在不遺失先前發布版本、且不將上傳成功誤認為已開始提供新內容的前提下，發布一個已知的靜態成品（artifact）。

## 解決方案 {#solution}

僅建置一次，保留輸出結果與發布識別資訊，接著使用託管服務提供者的部署路徑。Xec 負責編排該路徑並檢查其結果。快取失效（cache invalidation）與來源端啟用（origin activation）屬於彼此獨立的操作。

## 快速範例 {#quick-example}

此範例會將已準備好的建置結果暫存至不可變的（immutable）S3 前綴。它刻意不會刪除目前網站或變更其來源端：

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

`verify:site-artifact` 是專案用來檢查 `dist/` 是否屬於該提交（commit）的驗證步驟。請在指令碼外部設定 AWS 憑證。

## 完整部署配方 {#complete-deployment-recipes}

### 組態 {#configuration}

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

將建置與上傳保持分離，這樣重試時才不會無意間重新建置出不同的成品。

### 多平台部署指令碼 {#multi-platform-deployment-script}

請使用單一經過審查的提供者進入點，而非自行發明一套通用的來源端切換實作。這些專案指令碼實作了指定主機的部署與復原合約：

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

對於 S3，專案負責控制儲存貯體前綴與 CDN 來源端；對於 Nginx，則控制不可變目錄與服務選取器（serving selector）。`site:verify` 必須擷取公開來源端並比對預期的發布標記（release marker）。請保留先前的選取器與成品；程式碼回滾並不會回滾外部資料。

### 搭配最佳化的 CDN 部署 {#cdn-deployment-with-optimization}

在來源端成功切換之後，僅針對所選快取策略需要的路徑進行失效處理，並等待該失效作業完成：

```typescript
const distribution = process.env.CLOUDFRONT_DISTRIBUTION;
if (!distribution) throw new Error('CLOUDFRONT_DISTRIBUTION is required');
const id = (await $`aws cloudfront create-invalidation --distribution-id ${distribution} --paths ${'/*'} --query Invalidation.Id --output text`.text()).trim();
if (!id || id === 'None') throw new Error('CloudFront did not return an invalidation ID');
await $`aws cloudfront wait invalidation-completed --distribution-id ${distribution} --id ${id}`.timeout(660_000);
```

[AWS invalidation waiter](https://docs.aws.amazon.com/cli/latest/reference/cloudfront/wait/invalidation-completed.html) 僅確認快取失效作業已完成，並不代表應用程式本身的正確性。請在之後擷取並驗證公開發布內容。

## SSL 憑證管理 {#ssl-certificate-management}

請使用託管服務提供者的憑證生命週期，或針對明確管理的主機採用[憑證續期配方](../maintenance/certificate-renewal.md)。切勿產生會暗中停用憑證驗證或覆蓋其他網站監聽器（listener）的 Nginx 組態。

## 效能最佳化 {#performance-optimization}

交由網站的打包工具（bundler）來負責壓縮、內容雜湊與 source map。依照經過審查的快取策略上傳不可變資源，並讓 HTML 與發布中繼資料保持可重新驗證（revalidatable）。除非建置工具也會同步更新參照，否則切勿在產生參照後重新命名或使用 gzip 壓縮檔案。

## 使用範例 {#usage-examples}

```bash
xec run scripts/stage-site.ts 0123456789abcdef0123456789abcdef01234567
SITE_PROVIDER=s3 xec run scripts/deploy-site.ts 0123456789abcdef0123456789abcdef01234567
```

請使用實際準備好的提交，並在啟用前實作指定的提供者勾點（hooks）。

## 最佳實踐 {#best-practices}

檢查相對資源路徑、重新導向、片段錨點（fragment anchors）以及正式環境的基底 URL。保留先前已驗收的成品。透過真實的公開來源端驗證 HTML 與具代表性的資源，包括其快取標頭（cache headers）。

## 疑難排解 {#troubleshooting}

### 快取問題 {#cache-issues}

```typescript
const origin = process.env.SITE_URL;
if (!origin || new URL(origin).protocol !== 'https:') throw new Error('Select an HTTPS SITE_URL');
const response = await fetch(origin, { signal: AbortSignal.timeout(5000) });
console.log({ status: response.status, cacheControl: response.headers.get('cache-control'), age: response.headers.get('age') });
if (!response.ok) throw new Error('Published site is not reachable');
```

在再次使快取失效之前，請先檢查來源端的選取設定。

### CORS 錯誤 {#cors-errors}

僅設定應用程式所需的來源（origins）、方法與標頭。CORS 是一項瀏覽器政策；它無法驗證對私有儲存貯體的存取權限，也不能取代檔案授權檢查。

## 相關主題 {#related-topics}

- [Docker 部署](docker-deploy.md)
- [GitHub Actions](../integration/github-actions.md)
- [憑證續期](../maintenance/certificate-renewal.md)
