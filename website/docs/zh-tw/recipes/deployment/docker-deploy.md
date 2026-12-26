---
title: "Docker 容器部署"
description: "部署不可變容器映像檔並具備明確的就緒檢查與復原機制"
slug: "/zh-tw/docs/recipes/deployment/docker-deploy"
locale: "zh-tw"
canonicalId: "recipes/deployment/docker-deploy"
canonicalSha256: "906d0396dcf29228"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Docker 容器部署 {#docker-container-deployment}

## 問題 {#problem}

部署精確指定的容器映像檔，同時保留持久性資料並保留可用於復原的舊版映像檔。

## 解法 {#solution}

由 Docker Compose 負責服務宣告，並由 Xec 負責命令執行與驗收。請使用記錄下來的映像檔摘要（digest）、具名的 Compose 專案，以及真實的應用程式健康檢查。執行中的容器並不代表自動處於健康狀態。

## 快速範例 {#quick-example}

```typescript
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('APP_IMAGE must be a pinned image digest');
const docker = $.env({ APP_IMAGE: image });
await docker`docker compose --project-name myapp -f compose.production.yaml pull`;
await docker`docker compose --project-name myapp -f compose.production.yaml up -d --wait --wait-timeout 120`;
await docker`npm run verify:container-release -- ${image}`;
```

專案提供了 `verify:container-release`，用以檢查實際提供服務的應用程式身分與行為。[Compose 的 wait 選項](https://docs.docker.com/reference/cli/docker/compose/up/)則會採用服務宣告的健康檢查契約。

## 完整 Docker 部署方案 {#complete-docker-deployment-recipes}

### 組態 {#configuration}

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

請將經審查的磁碟區、資源限制與應用程式機密加入專案宣告中。切勿在可重複使用的範例中放入資料庫密碼或可變動的 `latest` 映像檔標籤。

### 多階段 Docker 建置與部署 {#multi-stage-docker-build-and-deploy}

使用應用程式的多階段 Dockerfile 進行一次建置，然後發佈該產物。來源 commit 會作為標籤以便於搜尋追蹤；在部署前請先解析並記錄登錄檔（registry）摘要。

```typescript
const repository = process.env.IMAGE_REPOSITORY;
const commit = (await $`git rev-parse HEAD`.text()).trim();
if (!repository || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Repository and full commit are required');
const image = `${repository}:${commit}`;
await $`docker build --tag ${image} .`;
await $`docker push ${image}`;
console.log(`Published ${image}; resolve its registry digest for APP_IMAGE`);
```

Dockerfile 與 lockfile 負責管理相依套件安裝與建置輸入。Xec 不會另外產生第二套應用程式建置流程。

### 藍綠部署 {#blue-green-deployment}

藍綠部署需要兩個獨立的服務槽位（slot）、經過審查的流量切換以及連線排空（draining）機制。請將這些定義保留在應用程式的編排器中。以下 Deployer hook 用於協調既有的槽位協定；單靠 Xec 的策略名稱並不會自動建立負載平衡器。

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

指定的套件指令碼必須實作持久性的槽位身分、就緒狀態、路由、排空與復原邏輯。在應用程式驗收成功之前，請務必保留先前的槽位。

### Docker Registry 管理 {#docker-registry-management}

請使用 CI runner 的憑證機制進行驗證，再使用釘選（pinned）的儲存庫參照。切勿印出密碼或將其內嵌於 shell 命令中。映像檔汰除屬於獨立的保留政策；切勿在部署過程中清理主機上所有映像檔或刪除前一個已驗收的摘要。

### 容器監控與日誌 {#container-monitoring-and-logging}

```typescript
await $`docker compose --project-name myapp -f compose.production.yaml ps`;
await $`docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app`;
```

請參閱[健康檢查指南](../maintenance/health-checks.md)取得明確的就緒檢查方式，並參閱[日誌彙整指南](../maintenance/log-aggregation.md)了解來源歸屬。

## 使用範例 {#usage-examples}

```bash
APP_IMAGE=registry.example.com/myapp@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef01234567 xec run scripts/deploy-container.ts
```

將快速範例儲存在該路徑下，並將示意用的摘要替換為實際通過驗收的 registry 摘要。

## 最佳實務 {#best-practices}

請讓映像檔身分、Compose 專案名稱與磁碟區擁有權保持明確。在替換應用程式前先檢查資料庫結構（schema）相容性，並保留前一個摘要。`up` 可能會替換容器，因此它本質上並不保證是零中斷的操作。

## 疑難排解 {#troubleshooting}

### 容器無法啟動 {#container-wont-start}

```bash
docker compose --project-name myapp -f compose.production.yaml ps
docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app
```

在修改重啟策略之前，請先檢查確切的映像檔摘要、啟動命令、環境變數與宣告的健康檢查。

### 高記憶體使用率 {#high-memory-usage}

檢查目標容器的指標與組態限制。切勿為了讓測試通過而終止其他專案的容器。

### 網路問題 {#network-issues}

檢查宣告的網路、loopback 連接埠發佈與目標監聽器。Docker 網路連通性與 HTTP 健康檢查回應所驗證的是不同的條件。

## 相關主題 {#related-topics}

- [Node.js 部署](node-app-deploy.md)
- [Kubernetes 部署](k8s-deploy.md)
- [備份與還原](../maintenance/backup-restore.md)
