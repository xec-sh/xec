---
sidebar_position: 1
title: "您的第一個 Xec 自動化"
description: "將商品目錄價格規則轉化為開發人員與 CI 共用的可重複檢查"
slug: "/zh-tw/docs/guides/automation/first-automation"
locale: "zh-tw"
canonicalId: "guides/automation/first-automation"
canonicalSha256: "3113e423af4c163b"
source_files:
  - .xec/tests/first-automation.test.js
  - apps/xec/src/commands/run.ts
---

# 您的第一個 Xec 自動化 {#your-first-xec-automation}

某間商店以美分（cents）匯入商品價格。若數值為 `12.50`，將會代表十二點五美分，因此團隊希望在發布商品目錄前攔截這類錯誤。請為開發人員與 CI 提供單一命令 `xec run check`，讓它在資料異常時失敗。

## 事前準備 {#prerequisites}

請在已安裝 Node.js 22.18 或更新版本、pnpm 以及[本機安裝的 CLI](../../introduction/installation.md#project-installation) 之專案中開始。從包含 `package.json` 的目錄執行下列範例，並確認 `pnpm exec xec --version` 會印出您所鎖定的版本。

建立兩個目錄：`test` 與 `.xec`。下方三個檔案即構成完整的檢查。Node 負責執行斷言，而 Xec 則為團隊提供一個具名的任務。不需要啟動任何建置流程或背景服務。

## 撰寫商品目錄測試 {#your-first-script}

### 1. 建立簡易的商品目錄 {#1-create-a-simple-script}

將此清單儲存為 `catalog.json`。免費商品屬於有效項目。

```json
[
  { "sku": "mug", "priceCents": 1250 },
  { "sku": "sample", "priceCents": 0 }
]
```

### 2. 讓無效資料使檢查失敗 {#2-add-error-handling}

建立 `test/catalog.test.mjs`。將定價規則寫在測試中，使其能精確指出哪一項產品驗證失敗。

```javascript
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('catalog prices are whole, non-negative cents', async () => {
  const items = JSON.parse(await readFile('catalog.json', 'utf8'));
  assert.ok(Array.isArray(items) && items.length > 0, 'Empty catalog');
  for (const { sku, priceCents } of items) {
    assert.ok(Number.isSafeInteger(priceCents) && priceCents >= 0, `Invalid price for ${sku}`);
  }
});
```

### 3. 決定互動應放在何處 {#3-make-it-interactive}

同一個檔案在終端機與 CI 中的通過或失敗結果應該完全一致。請保持測試為非互動式。若編輯人員需要協助挑選商品目錄，請在啟動檢查前將該選擇放入獨立的 [Kit 提示](../../kit/index.md) 中。

## 使用組態檔案 {#using-configuration-files}

### 建立 `.xec/config.yaml` {#create-xecconfigyaml}

為此檢查賦予名稱與期限。Xec 會直接執行該測試。

```yaml
version: '1.0'
tasks:
  check:
    description: Validate catalog prices
    timeout: 30s
    command: node --test test/catalog.test.mjs
```

### 執行已組態的任務 {#use-configuration-in-scripts}

執行 `pnpm exec xec inspect tasks` 並尋找 `check`。先預覽該任務，再加以執行。

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run check
```

第一個命令會顯示執行計畫。第二個命令會執行測試，並對範例商品目錄順利回傳成功結束狀態。將馬克杯（mug）的 `priceCents` 從 `1250` 改為 `12.50`，再重新執行第二個命令，此時預期會獲得非零的結束代碼。執行 `node --test test/catalog.test.mjs` 可直接檢視斷言錯誤。將數值還原為 `1250` 並重複執行檢查。

## 多環境自動化 {#multi-environment-automation}

### 本機與遠端執行 {#local-and-remote-execution}

在 CI 中，請簽出相同的修訂版本並執行 `pnpm install --frozen-lockfile`。在 [GitHub Actions 實戰配方](../../recipes/integration/github-actions.md#complete-cicd-workflow)的驗證步驟中使用 `pnpm exec xec run check`。該配方針對較大型的測試套件使用了 `ci` 名稱，因此請替換為此專案的任務名稱。

若商品目錄位於另一台主機上，請先決定要驗證哪一份複本。即使指令碼同時執行了 [SSH 命令](../../targets/ssh/overview.md)，本機的 `readFile` 依然只會讀取本機複本。

### Docker 容器自動化 {#docker-container-automation}

若要在容器中執行測試，請在相同的工作目錄結構中備妥 Node、測試檔案與商品目錄，然後在該環境內執行檢查。僅傳入容器名稱並不會自動複製檔案或安裝工具。

## 並行執行 {#parallel-execution}

第二個獨立的商品目錄檢查可以放在同一個測試套件中。請確保所有必要檢查都成功後才進行發布。若需要執行各自擁有不同前置條件的多個獨立命令，請改用 [Pipeline](../../ops/pipeline.md)。

## 最佳實務 {#best-practices}

### 1. 保留失敗資訊 {#1-always-handle-errors}

未捕獲的斷言本身就會使測試執行器失敗。僅在需要補充有用脈絡時才捕獲錯誤，接著再將錯誤向上傳遞。

### 2. 限制環境權限 {#2-use-environment-variables-safely}

這項測試只讀取公開的固定測試資料（fixture data），不需要任何套件庫或部署權杖。

### 3. 提供進度回饋 {#3-provide-progress-feedback}

以所強制執行的規則來命名每個測試，並在失敗訊息中包含產品識別碼，讓編輯人員能夠修正正確的資料列。

### 4. 確保重複執行安全（冪等性） {#4-make-scripts-idempotent}

這項檢查不會修改輸入檔案。在將其加入 CI 前，請先對同一個檔案連續執行兩次確認無誤。

## 常見模式 {#common-patterns}

### 結束時清理 {#cleanup-on-exit}

若後續的測試會建立暫存複本，請在該複本建立後立即向測試執行器註冊清理動作，並僅移除該測試所擁有的複本。

### 條件式執行 {#conditional-execution}

決定缺少商品目錄是否應視為錯誤。在此範例中該檔案為必要項目，因此讀取失敗會立即中止檢查。

### 使用變數範本 {#template-with-variables}

在出現第二份商品目錄前，請先維持固定檔名。當您加入[任務參數](../../commands/built-in/run.md#task-parameters)時，請針對允許的清單驗證所選取的商品目錄。

## 疑難排解 {#troubleshooting}

### 找不到命令 {#command-not-found}

檢查 `node --version` 與 `pnpm exec xec --version`。使用 `pnpm exec xec inspect tasks` 確認 Xec 已偵測到 `check`。

### 權限遭拒 {#permission-denied}

執行器需要對兩個檔案都具備讀取權限。變更權限前，請先檢查其擁有權與工作目錄。

### 除錯指令碼 {#debugging-scripts}

從專案根目錄直接執行 Node 測試。如果直接執行可以通過，請將任務預覽與您剛執行的命令進行比對。

## 總結 {#summary}

測試本身掌握單一商業規則，任務則賦予其穩定的名稱與期限。CI 則針對預計交付的同一個修訂版本執行完全相同的檢查。

## 下一步 {#next-steps}

- [使用現有 Ops 檢查新增具型別的專案命令](./workflow-design.md)
- [依序執行多項檢查](./ci-cd-pipelines.md#simple-build-pipeline)
- [遷移現有的 npm script](../../migration/from-npm-scripts.md)
- [驗證套件發布](../../ops/release.md)
