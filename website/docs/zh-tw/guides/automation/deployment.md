---
sidebar_position: 3
title: "部署自動化"
description: "在連線至部署目標前，於本機預演 Xec 金絲雀部署、驗證成品並測試回滾機制。"
slug: "/zh-tw/docs/guides/automation/deployment"
locale: "zh-tw"
canonicalId: "guides/automation/deployment"
canonicalSha256: "25c04a843814c157"
source_files:
  - packages/ops/src/deploy/index.ts
  - .xec/commands/verify.ts
---

# 部署自動化 {#deployment-automation}

從可重現的 [CI 檢查](./ci-cd-pipelines.md) 與不可變的建置成品開始。使用專案指令來決定哪些目標可以變更、如何驗證結果，以及何時停止。在賦予指令存取共用環境的權限前，請先預演失敗路徑。

## 概述 {#overview}

`.xec/config.yaml` 中的任務可以直接呼叫現有的部署工具。當專案需要專屬選項與個別目標復原機制時，請將實作置於 `.xec/commands/`，並使用來自 `@xec-sh/ops/deploy` 的 [`Deployer`](../../ops/deploy.md)。接著即可直接從 CI 與終端機呼叫該指令。

`Deployer` 負責排程目標並執行您的掛鉤函式（hooks）。每個目標都是傳遞給這些掛鉤函式的字串；僅命名伺服器並不會開啟對它的連線。掛鉤函式會自行選擇傳輸方式、檢查目標身份並套用變更。

## 基本部署模式 {#basic-deployment-patterns}

### 簡易檔案式部署 {#simple-file-based-deployment}

請使用本機建置產生的非空白 `dist/index.html` 進行測試。此範例需要專案中已安裝 `@xec-sh/cli`、`@xec-sh/ops` 與 `commander`。請將其儲存為 `.xec/commands/rehearse.ts`。兩個目標皆位於新的暫存目錄中，此指令絕不會修改您的建置結果或連線至任何伺服器。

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

從專案根目錄執行以下兩種情境。第二次呼叫刻意觸發失敗。

```bash
pnpm exec xec rehearse
pnpm exec xec rehearse --fail-canary
```

| 情境 | 第一個目標 | 第二個目標 | 行程結果 |
| --- | --- | --- | --- |
| 有效建置 | 摘要相符 | 摘要相符 | 成功結束 |
| 第一份複本毀損 | 驗證失敗，`rolledBack: true` | `skipped: true` | 以錯誤狀態結束 |

部署收據（receipt）會將跳過的目標計入 `summary.failed`。請檢查 `targets` 欄位，以區分實際驗證失敗的目標與從未觸及的目標。專案指令會將失敗結果轉換為 CI 可辨識的失敗行程結束狀態。

### Git 式部署 {#git-based-deployment}

將原始碼提交雜湊與建置摘要一併記錄下來。在正式環境中，進行任何寫入前，都應先將實際位元組與已核准建置的摘要進行比對。本機預演僅會計算自身的摘要，因此只能偵測複製錯誤。若是套件發布，請使用[發布 API](../../ops/release.md)。

## 零停機部署 {#zero-downtime-deployments}

在候選版本通過真實的就緒探測（readiness probe）前，維持現有版本持續提供服務。在導向流量前，請先檢查容量、資料庫相容性與連線排空（connection draining）狀態，並同時從目標外部量測錯誤率與延遲。

### 藍綠部署 {#blue-green-deployment}

`blue-green` 與 `all-at-once` 會並行啟動所有目標。應用程式仍須準備好非作用中環境、完成驗證，並僅在現行版本符合預期時才切換路由器。在回滾視窗關閉前，請保留先前的路由及其靜態資源。

### 滾動部署 {#rolling-deployment}

當同一時間僅允許一個複本處於不可用狀態時，請搭配 `maxConcurrent: 1` 與 `abortOnFirstFailure: true` 使用 `rolling` 策略。較高的並行數上限會允許在某個目標失敗後，已經在執行中的作業繼續完成。

## 容器部署 {#container-deployments}

在部署記錄中使用映像檔摘要（image digest）。讓容器平台負責服務內部的排程，並使用 Xec 來排序獨立環境之間的部署順序。

### Docker 部署 {#docker-deployment}

檢查執行中容器的映像檔身份與健康狀態。在替換任何持有狀態的容器前，請先驗證持久性掛載（persistent mounts）。

### Docker Compose 部署 {#docker-compose-deployment}

檢視解析後的專案與受影響的服務。將資料庫磁碟區（volumes）與共用網路排除在日常應用程式回滾流程之外。

### Kubernetes 部署 {#kubernetes-deployment}

等待預期的 workload generation 進入就緒狀態。來自舊版本的健康 Pod 無法證明候選版本能夠正常服務請求。

## 雲端平台部署 {#cloud-platform-deployments}

將部署操作回傳的雲端供應商版本 ID 傳遞給驗證步驟。若回應遺失，請在嘗試另一次寫入前先查詢該次操作的實際狀態。

### AWS ECS 部署 {#aws-ecs-deployment}

識別候選任務定義（task definition），並將其健康服務中的任務與先前的部署分開驗證。

### Google Cloud Run 部署 {#google-cloud-run-deployment}

檢查候選修訂版本（revision），並在修改流量分配前先記錄原始配置。若新路由失敗，則還原為所記錄的流量分配。

### Azure App Service 部署 {#azure-app-service-deployment}

在執行交換（swap）前，先驗證預備槽位（staging slot）及其專屬設定。交換完成後探測公開端點，確認目前提供服務的是哪一個建置版本。

## 部署策略 {#deployment-strategies}

### 金絲雀部署 {#canary-deployment}

`canary` 會先單獨對 `targets` 的第一個項目執行部署。只有在其成功後，才會開始對其餘目標進行滾動部署。請審慎選擇第一個項目。如果您需要流量百分比控制或觀察時間視窗，請在您的路由與驗證掛鉤函式中實作該策略。

### 功能旗標部署 {#feature-flag-deployment}

分開追蹤版本發布與功能旗標（feature flag）狀態。測試還原為先前的旗標值時，對於新版程式碼已寫入的資料是否依然安全相容。

## 回滾策略 {#rollback-strategies}

### 自動回滾 {#automated-rollback}

如果目標的掛鉤函式失敗，Xec 會依序呼叫已設定的 `rollback` 與 `onError`，並賦予各自獨立的復原範圍。由於回滾可能在 `beforeDeploy` 失敗後觸發，請先檢查是否真的有任何項目被變更。絕不可撤銷另一位操作員後續執行的部署。單一目標失敗並不會自動撤銷其他目標上先前已成功的變更。

`deployer.rollback()` 會透過同一個實例重新部署已知的良好版本，且必須提供 `rollback` 掛鉤函式。其版本歷史記錄僅存於記憶體中。針對跨 CI 工作階段的後續作業，請將先前版本、目標身份與部署結果儲存在受存取控制的儲存區中。在啟用自動回滾前，請先搭配真實的資料相容性檢查演練還原流程。

## 部署組態 {#deployment-configuration}

### 基於環境的組態 {#environment-based-config}

將經過審查的環境名稱解析為允許的目標清單。將密鑰保留在部署環境中。以毫秒為單位設定個別目標的 `timeout`，並將掛鉤函式的 `signal` 傳遞給支援取消的操作。

## 最佳實務 {#best-practices}

### 1. 部署前檢查 {#1-pre-deployment-checks}

在執行首次變更前，先檢查預期身份、成品摘要、目前版本、容量與復原路徑。遇到未知目標時應立即失敗。

### 2. 部署通知 {#2-deployment-notifications}

使用記錄的結果通知負責人。分別回報部署失敗、回滾失敗與通知失敗。

### 3. 部署日誌 {#3-deployment-logging}

保留版本、目標、耗時與結果資訊。本機預演會印出完整的本機結果；在正式環境中，發布任何報告前請先遮蔽敏感錯誤資訊與憑證。

## 疑難排解 {#troubleshooting}

### 常見問題 {#common-issues}

| 觀察現象 | 檢查項目 |
| --- | --- |
| 每個目標都立即通過 | 若未設定 `verify` 或 `healthCheck`，預設的健康檢查會直接回傳成功。 |
| 已設定的探測從未執行 | 自訂的 `verify` 會取代內建檢查。請在該掛鉤函式中呼叫 `await ctx.healthCheck()` 以將其納入。 |
| 分散式推出部分失敗 | 檢查每個目標的狀態，包含 `skipped`、`rollbackError` 與 `handlerError`。在重試前先協調現場實際狀態。 |
| 逾時的請求可能已變更目標 | 讀取現行作用中的版本與操作狀態，避免盲目重試。 |

## 下一步 {#next-steps}

請參閱[自訂指令](../../commands/custom/creating-commands.md)以了解指令註冊方式，以及[測試自動化](./testing.md)以了解如何測試失敗路徑。

## 摘要 {#summary}

使用相同的指令來預演成功與失敗的情境。在進入正式環境前，將暫存檔案操作替換為經過驗證的部署機制，並證明失敗的候選版本仍會保留一個正常運作中的發行版本。
