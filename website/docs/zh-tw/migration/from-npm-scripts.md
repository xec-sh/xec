---
title: "從 npm Scripts 遷移"
description: "在保留命令順序、失敗行為與現有呼叫端的前提下，將 npm 檢查遷移至 Xec。"
slug: "/zh-tw/docs/migration/from-npm-scripts"
locale: "zh-tw"
canonicalId: "migration/from-npm-scripts"
canonicalSha256: "47547b11547d092e"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
---

# 從 npm Scripts 遷移至 Xec {#migrating-from-npm-scripts-to-xec}

## 概觀 {#overview}

一間商店在測試結帳流程前會先檢查目錄價格。錯誤的價格必須中止該次執行。請將這項決策移入單一 Xec 任務中，並將兩項業務規則保留在現有的測試裡。

## 為什麼要遷移？ {#why-migrate-to-xec}

### npm scripts 在哪些情況下難以維護 {#limitations-of-npm-scripts}

假設 `package.json` 包含以下腳本，且兩個測試檔案都存在。

```json
{
  "scripts": {
    "check": "node --test test/catalog.test.mjs && node --test test/checkout.test.mjs"
  }
}
```

這條命令串可以運作。但當 CI 以不同旗標重複執行它，或另一位開發者加上一個掩蓋了結束狀態的清理命令時，問題就會開始浮現。

### Xec 帶來的優勢 {#xec-advantages}

任務為每個步驟賦予了名稱、順序與失敗原則。CI 與開發人員都能從同一個專案根目錄檢視並執行該任務。

## 選擇遷移策略 {#migration-strategies}

### 保留現有呼叫端 {#strategy-1-gradual-migration}

[在本機安裝 CLI](../introduction/installation.md#project-installation)並提交 lockfile。在通過與失敗的輸入上分別比較新舊命令。接著將舊的實作替換為[相容性別名](#compatibility-bridge)。

### 一次切換所有呼叫端 {#strategy-2-full-migration}

如果專案擁有所有的呼叫端，請同步更新 CI、開發者文件與編輯器任務，並在同一次變更中移除舊腳本。

## 遷移常見模式 {#common-patterns-migration}

### 單一命令 {#1-simple-commands}

單一可執行檔可直接放入任務的 `command` 欄位。
[您的第一個自動化](../guides/automation/first-automation.md)包含一個完整的目錄測試，您可以從空專案開始執行。

### 依序執行命令 {#2-sequential-commands}

針對這間商店的案例，請將兩個步驟儲存在 `.xec/config.yaml` 中。預設行為是循序執行，且失敗會停止其餘的一般步驟。

```yaml
version: '1.0'
tasks:
  check:
    description: Check catalog and checkout
    steps:
      - name: Catalog prices
        command: node --test test/catalog.test.mjs
      - name: Checkout rules
        command: node --test test/checkout.test.mjs
```

使用本機安裝的 CLI。先預覽步驟順序，再執行測試。

```bash
npm exec -- xec run check --dry-run
npm exec -- xec run check
```

刻意讓一個目錄價格變成無效。第二個命令必須在結帳測試啟動前就失敗。還原價格並確認兩個測試皆通過。

### 獨立命令 {#3-parallel-commands}

對於彼此獨立的步驟，請在任務上設定 `parallel: true` 與 `maxConcurrent`。由於商店的結帳測試依賴有效的價格，請維持循序執行。

### 環境變數 {#4-environment-variables}

將共用的設定移至任務的 `env`。若僅需套用於單一命令，請使用步驟的 `env`，例如 `env: { NODE_ENV: test }`。機密資訊則透過執行器提供。

### 生命週期掛鉤 {#5-prepost-hooks}

在切換呼叫端之前，先檢查是否有 `precheck` 與 `postcheck`。直接呼叫 Xec 會略過 npm 的生命週期掛鉤。請將必要的前置準備移入較早的步驟；對於失敗後也必須執行的清理作業，請使用 `alwaysRun: true`，並確保它能容忍不完整的初始化狀態。

### 跨平台命令 {#6-cross-platform-commands}

在每個支援的執行器上使用相同的可執行檔與引數。針對 `cp` 或 `export` 等特定於 shell 的命令，請另外檢查其相容性。

## 複雜工作流程 {#complex-workflows}

### 建置與部署 {#build-and-deploy-pipeline}

當多項檢查依賴同一個建置結果時，請使用[管線](../ops/pipeline.md)。在部署前驗證產出的產物。對於套件發佈，請依照[發佈工作流程](../ops/release.md)恢復發佈通過驗證的同一個封存檔。

## 使用 Monorepo {#working-with-monorepos}

從工作區根目錄執行任務。如果 Turbo 已經決定哪些套件必須先建置，請只呼叫一次其建置圖，並將該相依順序保留在 `turbo.json` 中。

## 遷移檢查清單 {#migration-checklist}

### 1. 記錄基準線 {#phase-1-setup}

記錄工作目錄、工具、輸入、輸出與結束代碼。

### 2. 檢查單一命令 {#phase-2-migrate-simple-scripts}

將已知的失敗與成功結果與原始 npm script 進行比對。

### 3. 檢查執行順序 {#phase-3-migrate-complex-workflows}

讓早期步驟失敗，並驗證相依工作是否停止且清理步驟有正確執行。

### 4. 檢查每個環境 {#phase-4-migrate-environment-specific-scripts}

在乾淨的簽出環境中使用 `npm ci` 及與 CI 相同的 Node 版本進行測試。

### 5. 切換呼叫端 {#phase-5-complete-migration}

搜尋剩餘的 `npm run check` 呼叫點。僅在仍有呼叫端需要時才保留別名。

## 相容性橋接 {#compatibility-bridge}

如果其他專案會呼叫 `npm run check`，請在遷移完所有掛鉤後，將原本的腳本替換為以下別名。

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

請將測試命令保留在 Xec 內。在 Xec 任務內部呼叫 `npm run check` 會導致無窮遞迴。

## 下一步 {#advanced-features-after-migration}

### 多個目標 {#1-multi-target-deployment}

定義具名[目標](../configuration/overview.md)。在將命令移往另一台主機前，先確認輸入檔案所在的位置。

### 條件執行 {#2-conditional-execution}

對可選的工作使用步驟的 `when`。必要的檢查請維持無條件執行。

### 互動式提示 {#3-interactive-prompts}

使用 [Kit](../kit/index.md) 收集本機選擇。在無人能回答提示的 CI 環境中，請改為接受明確輸入。

### 進度追蹤 {#4-progress-tracking}

以可觀察的結果為每個步驟命名。失敗的檢查應該要能清楚告訴操作人員該直接重跑哪一個測試。

## 疑難排解 {#common-gotchas}

### 路徑 {#1-path-differences}

若找不到檔案，請比較原本套件目錄與您呼叫 Xec 所在的目錄。

### Shell {#2-shell-differences}

若引號處理改變了引數內容，請改用[不經 Shell 的直接引數 API](../core/execution-engine/template-literals.md#direct-arguments-without-a-shell)。

### 環境 {#3-environment-variables}

如果命令依賴 `npm_package_*` 或 `npm_lifecycle_event`，請明確提供所需的值。檢查變數名稱時切勿記錄其內容。

## 取得協助 {#getting-help}

使用 `npm exec -- xec inspect tasks` 檢查任務探索狀態，並查閱 [run 參考手冊](../commands/built-in/run.md)以確認選項。

## 總結 {#summary}

當本機與 CI 執行對輸入、結果以及失敗後略過的步驟皆達成一致時，遷移即告完成。兩者使用的是完全相同的任務。
