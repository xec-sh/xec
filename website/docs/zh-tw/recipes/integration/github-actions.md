---
title: "GitHub Actions 整合"
description: "在 GitHub 執行器上啟動鎖定版本的 Xec 專案，並呼叫與本地端相同的驗證任務。"
slug: "/zh-tw/docs/recipes/integration/github-actions"
locale: "zh-tw"
canonicalId: "recipes/integration/github-actions"
canonicalSha256: "e07200996bef6dec"
source_files:
  - .github/actions/setup-pnpm/action.yml
  - .github/actions/setup-pnpm/setup.mjs
  - .github/workflows/test.yml
  - .xec/commands/verify.ts
  - apps/xec/src/commands/run.ts
---

# GitHub Actions 整合 {#github-actions-integration}

## 問題 {#problem}

如果工作流程維護了第二份檢查清單，開發者在本地端命令中加入的測試就可能會在 CI 中遺漏。請為作業提供單一的專案進入點，並將執行器（runner）的設定保留在 GitHub Actions 中。

## 解決方案 {#solution}

使用已提交至版本控制的 `.xec/config.yaml` 來定義檢查項目，並將 `@xec-sh/cli` 作為鎖定版本的開發相依套件。如此一來，提取請求（pull request）便能以唯讀的儲存庫存取權限執行相同的程式碼，且不需要任何發布憑證。

## 快速範例 {#quick-example}

從 [`ci` 任務](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)開始。在簽出（checkout）並執行凍結安裝（frozen installation）後，於單一步驟中叫用它。

```yaml
- name: Verify the checkout
  run: pnpm exec xec run ci
```

`ci` 是該專案的任務名稱。在具備強型別驗證命令的儲存庫中，請改用其宣告的介面。例如，Xec 儲存庫使用 `pnpm exec xec verify --ci` 來執行其自動化檢查。

## 完整 GitHub Actions 配方 {#complete-github-actions-recipes}

### Xec Action 設定 {#xec-action-setup}

[setup-pnpm action](https://github.com/xec-sh/xec/tree/main/.github/actions/setup-pnpm) 會在 Xec 安裝之前使用 Node 內建模組執行。它會從已簽出專案的 `package.json` 讀取確切的 `packageManager` 版本，並要求 `pnpm-lock.yaml` 的第一份文件中具有相符的項目。系統會依據執行器的平台與架構選取 `@pnpm/exe.*` 封存檔。該 action 會從 `https://registry.omnitron.dev/` 匿名下載該封存檔，在解壓縮前驗證 SHA-512，並檢查可執行檔的版本。

請先執行 `actions/setup-node`。省略登錄檔（registry）憑證並在**下一個**步驟中執行凍結安裝，使其能看見新的 `PATH` 與隔離的 npm 組態。針對 Linux 上的原生相依套件，請在 `with` 下方設定 `node-gyp: 'true'`，以使用隨所選 Node 執行時期隨附的 shim 與標頭檔。其他平台會忽略此選項。

此範例使用的是來自經過審查之 Xec 提交的 action。您可以直接重複使用它，無須將任何指令碼複製到您的儲存庫中。在 Xec 本身的工作流程中，則是使用 `./.github/actions/setup-pnpm` 來測試已簽出的修訂版。在啟用工作流程前，請先設定[登錄檔存取](../../introduction/installation.md#project-installation)並提交鎖定檔案（lockfile）。

### 完整 CI/CD 工作流程 {#complete-cicd-workflow}

請將其儲存為包含 `ci` 任務之專案中的 `.github/workflows/ci.yml`。此作業涵蓋驗證流程。請將部署作業保留在受保護的作業中，並讓該作業取用來自經過審查之提交的已驗收成品（artifact）。

```yaml
name: Verify project
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    strategy:
      fail-fast: false
      matrix:
        node: ['22.23.4', '24.13.0']
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version: ${{ matrix.node }}
          package-manager-cache: false
      - uses: xec-sh/xec/.github/actions/setup-pnpm@e35983cf7c5ac9a5758e99f61207b5c2121bbdf6
      - name: Install dependencies
        run: pnpm install --frozen-lockfile
      - name: Verify the checkout
        run: pnpm exec xec run ci
```

此範例已鎖定（pin）action 的修訂版本。當專案支援的執行時期變更時，請一併審查這些鎖定版本與 Node 矩陣（matrix）。

### 用於 CI/CD 的 Xec 指令碼 {#xec-scripts-for-cicd}

當任務需要強型別選項或結構化輸出時，請在 `.xec/commands/` 中註冊命令。讓該命令負責引數驗證、步驟順序、期限與失敗傳遞。在作業中使用它之前，請先檢查其產生的說明文件。如果專案實作了對應選項，自動化命令即可在不實際執行的情況下回報執行計畫。

### 矩陣測試 {#matrix-testing}

每個矩陣作業都會在各自的執行時期上安裝已鎖定的相依圖。設定 `fail-fast: false` 後，較舊 Node 版本的失敗仍可讓較新 Node 版本的作業完成執行。請在成品名稱中包含執行時期與平台資訊。請為發布批次保留單一指定的產生者，以確保不同次執行之間不會發布互相競爭的位元組內容。

### 可重複使用的工作流程 {#reusable-workflows}

當多個專案使用相同的合約時，請透過 `workflow_call` 共用執行器設定。保持命令固定，並傳遞受限制的輸入（例如支援的執行時期版本）。避免接受任意的 shell 文字或從呼叫端轉發所有機密資料。

## 使用範例 {#usage-examples}

在已備妥鎖定版本 pnpm 的情況下，使用相同的 Node 版本從乾淨的簽出目錄重現失敗的矩陣作業。

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

預覽有助於檢查執行順序。僅有最後一次叫用才會實際執行檢查。在此範例中，`pnpm exec xec run ci:unit` 會隔離執行單元測試。

## 最佳實踐 {#best-practices}

將具有特權的發布作業與提取請求（pull requests）分開。若發布需要 `main` 分支上的 `push` 成功，請在首次上傳前先驗證工作流程、事件、分支、提交與執行結果（conclusion）。Ops [release API](../../ops/release.md) 為專案命令提供了共用的發布路徑。在 PR 合併參照（merge ref）上通過的測試涵蓋的是不同的來源身分。

## 疑難排解 {#troubleshooting}

### 工作流程除錯 {#workflow-debugging}

| 症狀 | 檢查項目 |
| --- | --- |
| 套件管理員鎖定不符 | 鎖定檔案中確切的 `packageManager` 與第一份 YAML 文件。 |
| 找不到 `pnpm` | 啟動步驟（bootstrap step）、其結束狀態，以及安裝是否於較後的步驟才開始。 |
| `Task 'ci' not found` | 簽出目錄、`.xec/config.yaml` 與任務名稱。 |
| 測試失敗後作業仍回報成功 | 步驟錯誤處理、略過條件，以及命令是否正確傳遞失敗結果。 |

### 權限問題 {#permission-issues}

在相依套件安裝期間若發生讀取失敗，需要檢查登錄檔 URL、作用域（scope）組態以及請求的版本。公開的 Xec 套件無須發布者權杖（publisher token）即可取得。若遇到成品或部署權限錯誤，請分別檢查受影響的作業與受保護的環境。

## 相關主題 {#related-topics}

- [CI/CD 管線](../../guides/automation/ci-cd-pipelines.md)
- [專案命令](../../commands/custom/creating-commands.md)
- [部署自動化](../../guides/automation/deployment.md)
