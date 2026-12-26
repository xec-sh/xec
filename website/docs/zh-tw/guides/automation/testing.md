---
sidebar_position: 4
title: "測試自動化"
description: "透過 Xec 任務執行聚焦測試，並驗證失敗的前置條件是否會阻斷後續動作。"
slug: "/zh-tw/docs/guides/automation/testing"
locale: "zh-tw"
canonicalId: "guides/automation/testing"
canonicalSha256: "99284f8027e99fdd"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - website/tests/cli-examples.test.js
---

# 測試自動化 {#test-automation}

實用的測試命令能讓您在本機重現失敗狀況，並告知 CI 何時應中止流程。同時也應測試自動化流程本身；特別是當檢查失敗時，必須確保其相依動作不會被執行。

## 概覽 {#overview}

選擇最符合測試套件需求且規模最小的介面。

| 需求 | 權責歸屬 |
| --- | --- |
| 斷言、測試固定資料（fixtures）、快照與測試報告 | 現有的測試執行器 |
| 具名命令或依序執行的檢查 | `.xec/config.yaml` 中的任務 |
| 選項、機器可讀的計畫或相依性圖 | 使用 Ops 的 `.xec/commands/` 專案命令 |
| 執行期版本、服務容器與報告保留 | CI 供應商 |

## 單元測試自動化 {#unit-testing-automation}

### 基本測試執行器 {#basic-test-runner}

[CI 範例](./ci-cd-pipelines.md#simple-build-pipeline)定義了 `ci:unit` 與包含它的 `ci` 任務。在已安裝發行版 CLI 的專案中，請先執行範圍最小的失敗測試套件，再驗證完整路徑。

```bash
pnpm exec xec run ci:unit
pnpm exec xec run ci
```

若套件已自行定義單元測試命令，請將任務指向該命令。測試執行器的組態與檔案選取邏輯應集中管理於同一處。

### 測試套件管理器 {#test-suite-manager}

針對相依性圖，請測試失敗時的可觀測結果。將 `@xec-sh/ops` 加入專案的開發相依套件後，把以下內容儲存為 `.xec/tests/gate.test.mjs`。它會啟動一個實際的 Node 處理程序並以結束代碼 7 退出，藉此檢查相依函式是否確實不會執行。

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

將此任務加入 `.xec/config.yaml` 現有的 `tasks` 對應中。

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

當內部管線以預期方式失敗時，測試即通過。請在可拋棄的複本中移除 `dependsOn`，確認測試能偵測出此錯誤。確認無誤後還原設定，再將 `- task: test:automation` 加入 `ci` 步驟。在正式環境檢查中，應將失敗的管線結果傳遞給呼叫端。[Pipeline API](../../ops/pipeline.md) 亦記錄了取消機制與觀察者（observers）用法。

## 整合測試 {#integration-testing}

### API 測試 {#api-testing}

在唯一的連接埠上啟動可拋棄的執行個體。在設有期限（deadline）的條件下，等待預期的服務身分與就緒狀態（readiness）。執行一次公開請求、驗證其回應，並透過第二次請求檢查任何已持久化的變更效果。僅有連接埠接受連線，只代表某個程式正在監聽，並不足以證明服務就緒。

### 資料庫測試 {#database-testing}

為每個背景工作程序（worker）配置其專屬擁有的資料庫或結構描述（schema）。執行真實的資料庫遷移（migrations），並透過應用程式所使用的相同驅動程式執行交易。對於重試的寫入操作，應斷言最終的資料列筆數與數值。當作業承諾提供整合涵蓋率時，若缺乏資料庫則應將其記錄為未滿足的需求。

## 端對端測試 {#end-to-end-testing}

### 使用 Playwright 進行瀏覽器測試 {#browser-testing-with-playwright}

建置一次、檢查產生的路由，並將該份相同的輸出提供給瀏覽器進行測試。測試項目應包含直接 URL 存取、重新載入、用戶端導覽以及鍵盤焦點（keyboard focus）。若產品承諾提供伺服器端算繪內容，請在水合（hydration）完成前加入檢查。

Xec 儲存庫的 `docs:build` 任務會執行 Lumen 與路由檢查。其網站工作流程接著會執行文件記載的 CLI 範例與瀏覽器測試套件。瀏覽器作業會明確佈建 Chromium。請在失敗時保留追蹤紀錄（trace），並在分享前移除憑證與個人資料。

### 行動裝置測試 {#mobile-testing}

在小型檢視區（viewport）下以觸控輸入與鍵盤導覽進行測試。內容應涵蓋開啟選單、切換路由以及返回上一頁。請將實體裝置的測試涵蓋範圍與瀏覽器模擬分開追蹤。

## 效能測試 {#performance-testing}

### 負載測試 {#load-testing}

保持產出物、機器規格、資料集與請求組合固定不變。量測基準值（baseline）、預熱服務，然後在候選版本上執行相同的工作負載。將冷啟動與預熱後的樣本分開統計，並一併報告樣本數、錯誤率、吞吐量與延遲百分位數。

### 壓力測試 {#stress-testing}

在隔離環境中使用壓力測試，並於提高並行度前先行定義停止條件。檢查當流量恢復正常時，服務如何復原。記錄資源使用量與未完成的請求，以免較低的吞吐量在數據上誤導為延遲改善。

## 安全測試 {#security-testing}

### 弱點掃描 {#vulnerability-scanning}

針對鎖定的相依性圖執行專案的相依套件稽核。將稽核報告與其 lockfile 摘要（digest）綁定。若安全公告資料無法取得，應將該次檢查標記為不完整。測試拒絕存取（denied access）時，除了檢查回應狀態外，也應驗證受保護的紀錄確實未被更動。

## 測試資料管理 {#test-data-management}

### 測試資料產生器 {#test-data-generator}

將合成資料保存在測試執行器的固定資料（fixtures）中。每次失敗時記錄隨機種子（seed）與工作程序識別碼。若測試需要推進時間，請注入時鐘或使用測試執行器的時間控制功能；至於期限與取消測試，則應保留真實時鐘。

## 持續測試 {#continuous-testing}

### 監看模式測試 {#watch-mode-testing}

為測試執行器的監看（watch）命令單獨開放一個本機任務。CI 需要具備明確期限的有限次呼叫。已印出通過結果的監看處理程序在退出前仍持續持有資源。

### 測試影響分析 {#test-impact-analysis}

使用工作區工具的相依性圖找出受影響的套件，並納入已變更公開介面（public interfaces）的相依套件。由於 lockfile、共用組態或自動化設定的變更可能影響多個套件，當受影響範圍不確定時，請執行更廣泛的測試套件。

## 測試報告 {#test-reporting}

### 綜合測試報告器 {#comprehensive-test-reporter}

保留測試執行器的報告以查看斷言細節，並使用管線結果來說明實際執行了哪些階段。

| 欄位 | 解讀方式 |
| --- | --- |
| `status` | 整體狀態為 `success`、`failed` 或 `cancelled`。 |
| `steps[].skipped` | 檢查條件或失敗的前置條件。被略過的步驟不構成測試通過的證據。 |
| `steps[].continued` | 失敗的步驟被允許繼續執行。接受結果前請先檢視該步驟。 |
| `steps[].outputTruncated` | 保留的輸出內容僅為部分輸出。請保留適當的測試執行器報告。 |

## 最佳實務 {#best-practices}

### 1. 測試隔離 {#1-test-isolation}

為每次執行建立專屬資源，並在確立所有權後立即註冊清理動作。在停止服務前先關閉用戶端。將清理失敗與原始測試失敗一併回報。

### 2. 不穩定測試管理 {#2-flaky-test-management}

保留首次失敗的紀錄、隨機種子與確切輸入。唯讀的就緒檢查可在其期限內重試；至於失去回應的寫入操作，在發出另一個請求前，必須先對帳確認原始操作的狀態。

### 3. 測試平行化 {#3-test-parallelization}

跨層級編列工作程序（worker）預算。兩個 CI 作業若各自執行三個套件、每個套件使用四個工作程序，總計就會佔用 24 個工作程序。請在排程工作的位置設定上限，並量測資料庫連線數、記憶體與磁碟競爭情形。

## 疑難排解 {#troubleshooting}

### 常見問題 {#common-issues}

| 徵兆 | 診斷方向 |
| --- | --- |
| 相依動作在失敗後仍被執行 | 檢查其 `dependsOn` 名稱以及任何 `continueOnError` 設定。 |
| 測試通過後任務卻卡住 | 檢查監看模式、未關閉的 socket 以及卸載掛勾（teardown hooks）。 |
| 逾時的函式持續執行 | 將 `ctx.signal` 傳遞給所等待的操作並等候清理完成。函式步驟需要配合中止訊號。 |
| 瀏覽器測試針對舊的輸出通過 | 檢查所提供的目錄與建置步驟產出的版本修訂號。 |

## 後續步驟 {#next-steps}

- [測試專案命令](../../commands/custom/command-testing.md)
- [GitHub Actions 整合](../../recipes/integration/github-actions.md)
- [演練部署失敗情境](./deployment.md#simple-file-based-deployment)

## 總結 {#summary}

一份實用的測試報告能指出失敗的斷言、被略過的工作以及仍需清理的資源。在仰賴它作為部署閘門（gate）之前，請先實際演練該報告路徑。
