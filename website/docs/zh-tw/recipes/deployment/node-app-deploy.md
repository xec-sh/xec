---
title: "Node.js 應用程式部署"
description: "以明確的發佈與驗收契約部署 Node.js 服務"
slug: "/zh-tw/docs/recipes/deployment/node-app-deploy"
locale: "zh-tw"
canonicalId: "recipes/deployment/node-app-deploy"
canonicalSha256: "e0c36e193119b77b"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Node.js 應用程式部署 {#nodejs-application-deployment}

## 問題 {#problem}

原始碼更新、相依套件安裝、程序切換與應用程式處於健康狀態，分別屬於不同的狀態。部署必須保留這項區分，並提供已知的復原路徑。

## 解決方案 {#solution}

使用共用的 `Deployer` 來協調各個目標。應用程式本身擁有其發佈版本的安裝、程序管理員、資料庫相容性以及持久化的前一發佈版本紀錄。Xec 負責協調掛鉤並回報每個目標的結果；它不會從 `git pull` 或程序名稱去推斷這套協定。

## 快速範例 {#quick-example}

目標端已包含經過審核的 `deploy:release` 與 `verify:release` 套件腳本。請傳入不可變的發佈識別碼，而非 `latest`。

```typescript
const version = args[0];
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`npm run deploy:release -- ${version}`;
await server`npm run verify:release -- ${version}`;
```

這兩個套件腳本必須實際執行該發佈版本的安裝／啟用與驗證。Xec 不會提供具有這些應用程式專屬名稱的命令。

## 完整部署範例 {#complete-deployment-recipe}

### 組態 {#configuration}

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

執行前請先佈建預期的主機金鑰與憑證。應用程式的部署進入點必須將對同一安裝環境的衝突更新序列化。

### 部署腳本 {#deployment-script}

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

`deploy:prepare` 會檢查封存檔、相容性與可用的復原發佈版本，而不切換程序。`deploy:activate` 會切換安裝版本。`verify:release` 會同時檢查身分與行為。`deploy:restore-reviewed` 會還原先前已驗收的持久化狀態並加以驗證；即使準備階段在啟用前失敗，它也必須能安全執行。請在目標專案中定義這些腳本。記憶體內的 `Deployer` 結果並非持久化的發佈帳本（release ledger）。

### 部署前檢查 {#pre-deployment-checks}

在第一次異動之前，請先驗證目標身分、可用磁碟空間、確切的產物摘要（digest）、結構描述相容性以及復原產物。執行專案所宣告的檢查：

```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`node --version`;
await server`npm run deploy:preflight`;
```

請勿將在使用中目錄重新安裝正式環境相依套件當作前置檢查（preflight probe）。

### 部署後驗證 {#post-deployment-validation}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const expected = args[0];
if (!expected) throw new Error('Pass the expected release identity');
await HealthChecker.create().http('https://staging.example.com/health', { status: 200, timeout: 3000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 1000 });
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')
  `npm run verify:release -- ${expected}`;
```

單憑 HTTP 200 無法區分新發佈版本與仍在提供流量的舊程序。

## 零停機部署 {#zero-downtime-deployment}

可用性取決於應用程式的就緒契約、備援容量、連線排空（draining）與相容的狀態轉換。滾動式策略只會控制目標順序；它無法將單一程序或不相容的遷移變成零停機更新。在做出該保證之前，請先測試實際的轉換與復原流程。

## 基於 Docker 的部署 {#docker-based-deployment}

對於不可變映像檔與明確的 Compose 專案，請使用 [Docker 部署範例](docker-deploy.md)。避免在每台正式環境主機上建置，也不要將未知映像檔重新標記為先前發佈版本。

## 使用範例 {#usage-examples}

```bash
xec run scripts/deploy.ts 0123456789abcdef0123456789abcdef01234567
```

範例中的識別碼必須替換為目標端可用的真實、已準備好之發佈版本。

## 最佳實務 {#best-practices}

將準備、啟用與驗收分開。保留先前的產物與資料復原策略。使用每個安裝環境專屬的鎖定、有界的操作以及明確的應用程式身分檢查。在結果尚未明朗之前，切勿重試部分完成的異動。

## 常見模式 {#common-patterns}

### 環境專屬組態 {#environment-specific-configuration}

請解析宣告的組態，而非將環境名稱直接解讀為主機名稱：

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

缺少正式環境目標時會失敗；絕不會靜默改選本機機器。

### 平行部署 {#parallel-deployment}

針對彼此獨立的安裝環境，請為 `Deployer` 組態 `strategy: 'rolling'` 與經審核的 `maxConcurrent` 上限。掛鉤必須將 `ctx.target` 解析為該安裝環境的執行引擎。請避免在已受管理的部署外層再包一層無界的 `Promise.all`。

### 搭配驗證的循序部署 {#sequential-deployment-with-validation}

請使用 `maxConcurrent: 1` 與 `abortOnFirstFailure: true`。下一個目標只會在前一個目標的掛鉤與驗證皆完成後才開始；失敗的目標與被略過的目標仍會在結果中清楚呈現。

## 疑難排解 {#troubleshooting}

### 部署失敗 {#deployment-fails}

重試前請先檢視結果與具名目標：

```typescript
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')`npm run deploy:status`;
```

應用程式的 `deploy:status` 應能辨識所選的發佈版本以及任何未完成的轉換。

### 回滾程序 {#rollback-procedure}

請使用已記錄的復原發佈版本及其經驗證的產物，而非猜測的 Git 修訂版本。回滾掛鉤有其獨立的有界復原範圍，且其失敗會個別回報。還原程式碼並不會反轉資料庫變更；不相容的資料遷移需要獨立的復原計畫。

## 相關主題 {#related-topics}

- [Docker 部署](docker-deploy.md)
- [健康檢查](../maintenance/health-checks.md)
- [備份與還原](../maintenance/backup-restore.md)
- [部署 API](../../ops/deploy.md)
