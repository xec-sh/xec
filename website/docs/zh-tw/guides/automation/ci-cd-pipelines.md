---
sidebar_position: 2
title: "建置 CI/CD 管線"
description: "在本機與 CI 執行同一個 Xec 任務、測試其失敗路徑，並將通過驗證的產物傳遞至部署階段。"
slug: "/zh-tw/docs/guides/automation/ci-cd-pipelines"
locale: "zh-tw"
canonicalId: "guides/automation/ci-cd-pipelines"
canonicalSha256: "1805ec7df5212c34"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - .xec/commands/verify.ts
  - .xec/tests/first-automation.test.js
---

# 建置 CI/CD 管線 {#building-cicd-pipelines}

讓貢獻者與 CI 執行器使用相同的命令：`pnpm exec xec run ci`。
先從有序任務開始。當您需要強型別介面、相依關係圖或機器可讀的報告時，再新增專案命令。

## 為什麼選擇 Xec 來執行 CI/CD？ {#why-xec-for-cicd}

審查人員應該能夠從相同的 commit 與 lockfile 重現失敗的作業。儲存庫負責定義要檢查的項目，CI 供應商則提供執行器、事件、權限與產物儲存空間。像 Turbo 這類的套件建置系統仍可負責管理工作區排序與快取。

## 基本管線結構 {#basic-pipeline-structure}

### 簡單建置管線 {#simple-build-pipeline}

使用一個包含 `src/index.mjs` 與 `test/unit.test.mjs` 的 Node 專案。如果您剛完成[目錄檢查](./first-automation.md)，可以保留其中的 `check` 任務，並以 `task: check` 取代下方的單元測試步驟。
若要依照範例直接執行，這兩個檔案都是必需的。請依照[專案安裝](../../introduction/installation.md#project-installation)的說明釘選已發佈的 CLI 並提交 lockfile。將下列任務合併至 `.xec/config.yaml`。

```yaml
version: '1.0'
tasks:
  ci:syntax:
    command: node --check src/index.mjs
  ci:unit:
    command: node --test test/unit.test.mjs
  ci:
    description: Check syntax before starting unit tests
    timeout: 2m
    steps:
      - name: Check source
        task: ci:syntax
      - name: Run unit tests
        task: ci:unit
```

從儲存庫根目錄執行。若為全新簽出的環境，請先安裝鎖定的相依套件。

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

預覽會描述已組態的步驟，而不會實際執行測試。若要在可拋棄的複本中檢查失敗處理，可以在 `src/index.mjs` 中刻意製造語法錯誤。該命令必須在測試執行器啟動前即失敗。修復錯誤後再重新執行。若要單獨執行失敗的測試套件，請使用 `pnpm exec xec run ci:unit`。

### 分階段管線 {#pipeline-with-stages}

預設情況下，步驟會依序執行，並在發生未處理的失敗時停止。如果某個可執行檔需要特定期限，請為該子任務設定逾時。
同時為整個 CI 作業設定獨立的總時間預算。
如果您的專案已經有建置命令，請在檢查完成後於任務中呼叫一次。若工作區本身具有建置圖，則交由其建置工具解析前置相依性。

對於有序檢查或獨立群組，請使用[多步驟任務](../../configuration/tasks/multi-step-tasks.md)。針對特定步驟之間的相依性，請在專案命令中使用來自 `@xec-sh/ops/pipeline` 的 `Pipeline`。
[測試範例](./testing.md#test-suite-manager)示範了如何在不依賴 CI 執行器的情況下測試相依性失敗。

## GitHub Actions 整合 {#github-actions-integration}

### 由 Xec 驅動的 GitHub Action {#xec-powered-github-action}

[GitHub Actions 配方](../../recipes/integration/github-actions.md#complete-cicd-workflow)會簽出原始碼、佈建工具鏈、從凍結的 lockfile 安裝套件並執行 `ci`。測試套件的異動應落在任務定義中。

### CI 管線腳本 {#ci-pipeline-script}

若想參考帶有選項的範例，Xec 儲存庫在 `.xec/commands/verify.ts` 中註冊了 `verify`。在已安裝相依套件的 Xec 簽出目錄中，可以檢視這兩個計畫。

```bash
pnpm exec xec verify --dry-run
pnpm exec xec verify --ci --dry-run
```

本機計畫會檢查專案型別，並執行驗證命令與入門範例。CI 計畫則會加入套件建置與發佈測試治具（fixture）。移除 `--dry-run` 即可執行任一計畫。兩個命令皆會在失敗時停止。`pnpm exec xec verify --audit` 是另外一項針對 OSV 的線上檢查。在受限環境的作業中使用前，請先搭配 `--audit --dry-run` 進行預覽。這些選項屬於本儲存庫的自訂命令。您可以在 [`.xec/commands`](../../commands/custom/creating-commands.md) 下定義自己的命令。

## 多環境部署 {#multi-environment-deployments}

### 漸進式部署管線 {#progressive-deployment-pipeline}

1. 僅建置候選版本一次。記錄原始碼 commit、工具鏈與產物摘要（digest）。
2. 測試實際的產物。將測試結果與其摘要一同保存。
3. 針對預期目標與前一版次要求核准。在傳輸後且啟用前驗證摘要。
4. 在開放其餘目標之前，先檢查第一個目標上的服務版次與健康狀態。[在本機演練失敗的金絲雀部署](./deployment.md#simple-file-based-deployment)。

## 基於 Docker 的 CI/CD {#docker-based-cicd}

### 在容器中建置與測試 {#building-and-testing-in-containers}

使用經過審查的建置映像檔，並為每個作業提供隔離的工作區。在映像檔內部執行相同的任務。跨作業系統、架構與執行階段版本時，請將原生相依套件分開處理。最終映像檔的冒煙測試應該啟動其實際進入點，並在作業記錄映像檔摘要之前驗證就緒狀態。

### Kubernetes 部署管線 {#kubernetes-deployment-pipeline}

將已核准的映像檔摘要以及確切的叢集、namespace 與工作負載交給受保護的部署作業。讓叢集控制器執行滾動更新。在將作業標記為成功之前，請觀察所請求的 generation 與就緒的 replica 數量。請勿讓 pull-request 作業接觸部署憑證。

## 進階管線功能 {#advanced-pipeline-features}

### 條件執行 {#conditional-execution}

在 `Pipeline` 中，當 `condition` 為 false 時，會產生一個成功但標記為已略過的步驟。下游步驟仍可繼續執行。前置步驟失敗通常會使相依步驟略過並回傳 `success: false`。當核准為強制要求時，請在部署動作前要求明確的正面證據；已略過的檢查無法作為有效證據。

### 矩陣測試 {#matrix-testing}

使用供應商矩陣來佈建不同的 Node 版本或作業系統。
對於可共用同一個執行器的輸入組合，則使用 Pipeline 的 `matrix`。
變體會在各自的步驟群組內循序執行，而 `concurrency` 選項可限制同時執行的群組數量。

### 管線監控 {#pipeline-monitoring}

`Pipeline.run` 接受 `onEvent` 觀察器，用於監聽 `step-start`、`step-output` 與 `step-complete`。請勿將敏感輸出寫入紀錄檔。失敗的觀察器可能會拒絕整次執行。對於回傳的結果，請在接受產物前檢查 `success`、`status` 與各個獨立步驟。

## 與 CI/CD 平台整合 {#integration-with-cicd-platforms}

### GitLab CI 整合 {#gitlab-ci-integration}

在具備釘選 Node 與 pnpm 的作業環境中，以凍結安裝與 `pnpm exec xec run ci` 作為兩個作業命令。將暫時性報告保留在作業的產物目錄中，並將任何受保護變數的作用域限制在部署階段。

### Jenkins 管線 {#jenkins-pipeline}

在乾淨的代理程式工作區中使用相同的命令。讓 shell 步驟傳遞結束狀態。如果作業擷取了數值狀態碼，請在出現非零值時明確使該階段失敗。在作業的收尾階段收集報告。

## 最佳實務 {#best-practices}

### 1. 管線即程式碼 {#1-pipeline-as-code}

將任務、專案命令與 lockfile 一同納入審查。讓最短的重現命令成為失敗作業輸出的一部分。

### 2. 環境組態 {#2-environment-configuration}

明確宣告執行階段版本與服務需求。為並行執行保留獨立的連接埠、暫存目錄與資料庫名稱。

### 3. 機密資訊管理 {#3-secrets-management}

讀取公開相依套件時使用匿名存取。僅向受保護的上傳操作提供發佈者身分。將來自 pull request 的程式碼視為不受信任。

### 4. 產物管理 {#4-artifact-management}

在重試過程中保留通過驗收的位元組及其驗證紀錄。對於套件發佈，請使用 [Ops 發佈 API](../../ops/release.md) 來準備、發佈與核對同一個批次。僅靠快取命中本身並不能證明已通過驗收。

## 疑難排解 {#troubleshooting}

### 常見問題 {#common-issues}

| 症狀 | 首要檢查項目 |
| --- | --- |
| 找不到任務 | 確認簽出根目錄與 `.xec/config.yaml` 中的任務名稱。 |
| 預覽通過但實際執行失敗 | 檢查第一個實際執行的命令、已安裝的工具與測試治具。 |
| 必要的檢查被略過 | 檢查相依性結果、條件設定與取消狀態。 |
| 啟用逾時 | 在考慮重試前，先讀取原始操作狀態與目前提供服務的版次。 |

## 後續步驟 {#next-steps}

- [設計專案工作流程](./workflow-design.md)
- [測試自動化](./testing.md)
- [Pipeline API](../../ops/pipeline.md)

## 總結 {#summary}

相同的儲存庫命令應該能在本機重現 CI 失敗。部署階段會取得該命令驗證通過的輸出，並記錄送達每個目標的內容。
