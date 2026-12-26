---
title: "Jenkins 整合指南"
description: "在宣告式與指令碼式 Jenkins 管線中使用相同的 Xec 驗證任務。"
slug: "/zh-tw/docs/recipes/integration/jenkins"
locale: "zh-tw"
canonicalId: "recipes/integration/jenkins"
canonicalSha256: "eea4b669745d8c40"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Jenkins 整合指南 {#jenkins-integration-recipe}

## 實作參考 {#implementation-reference}

`apps/xec/src/commands/run.ts` 實作了指令碼進入點；`packages/ops/src/pipeline/index.ts` 則提供共用的步驟與結果定義。

## 概述 {#overview}

Jenkins 負責選取代理程式（agents）、憑證與工作邊界。使用[共用的 CI 任務](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)可讓開發人員與 Jenkins 共用同一份檢查清單。請從下方選擇任一種管線風格。

## 宣告式管線 {#declarative-pipeline}

### 基本 Jenkins 管線 {#basic-jenkins-pipeline}

準備一個標記為 `node24` 的代理程式，其上需安裝 Node 24 及所需工具。以下範例使用 npm。請將[專案登錄檔設定](../../introduction/installation.md#project-installation)、固定版本的 `@xec-sh/cli` 相依套件以及 npm lockfile 一併提交至版本控制。

```groovy
pipeline {
  agent { label 'node24' }
  options {
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
  }
  stages {
    stage('Install') { steps { sh 'npm ci' } }
    stage('Verify') { steps { sh 'npx --no-install xec run ci' } }
  }
}
```

此範例使用 Unix 代理程式步驟；在 Windows 代理程式上請改用 Jenkins 的 `bat` 或 `powershell` 步驟。關於已安裝的指令與外掛程式，請參閱 [Jenkins 管線語法](https://www.jenkins.io/doc/book/pipeline/syntax/)。

## 進階 Docker 管線 {#advanced-pipeline-with-docker}

### 多階段 Docker 管線 {#multi-stage-docker-pipeline}

當應用程式實際建置或部署映像檔時，請使用經過審查的支援 Docker 代理程式。將映像檔摘要與成品驗收邏輯保留在應用程式的 Xec 部署指令碼中。在容器內執行 Xec 並不會自動賦予對主機 Docker daemon 的安全存取權限。

## 指令碼式管線 {#scripted-pipeline}

### 動態管線產生 {#dynamic-pipeline-generation}

```groovy
node('node24') {
  checkout scm
  stage('Install') { sh 'npm ci' }
  stage('Verify') { sh 'npx --no-install xec run ci' }
}
```

請將動態選取的階段限制在經過審查的專案資料範圍內，切勿從 pull request 文字內容建構 Shell 原始碼。

## Jenkins 共用函式庫 {#jenkins-shared-library}

### Xec 管線函式庫 {#xec-pipeline-library}

將代理程式選取與憑證綁定保留在共用函式庫中，並從已簽出的專案目錄呼叫 `npx --no-install xec run ci`。如此一來，調整檢查項目時僅需在專案儲存庫進行一次審查即可。

## Blue Ocean 管線 {#blue-ocean-pipeline}

### 視覺化管線組態 {#visual-pipeline-configuration}

請以有意義的邊界（例如安裝、驗證與啟用）來命名 Jenkins 階段。Xec 的結構化管線事件會描述階段內部的步驟。視覺化檢視器只會改變呈現方式，不會改變執行合約。

## Jenkins 組態即程式碼 {#jenkins-configuration-as-code}

### 搭配 Xec 工作的 JCasC {#jcasc-with-xec-jobs}

透過已安裝的 Jenkins Configuration as Code 與工作外掛程式來管理代理程式標籤、憑證與工作組態。Xec 並未提供獨立的 JCasC 結構描述；請針對該控制器上確切的外掛程式版本驗證組態。

## 憑證管理 {#credentials-management}

### 使用 Jenkins 憑證 {#using-jenkins-credentials}

在獨立且受保護的工作中，僅於執行經過核准的[專案指令](../../commands/custom/creating-commands.md)期間綁定憑證。此範例假設專案已定義了一個 `activate` 指令，用於驗證經過審查的預備發行版本。切勿在未受信任的簽出程式碼上執行此工作。

```groovy
node('node24') {
  checkout scm
  sh 'npm ci'
  withCredentials([string(credentialsId: 'staging-deploy-token', variable: 'DEPLOY_TOKEN')]) {
    sh 'npx --no-install xec activate'
  }
}
```

該指令會讀取 `process.env.DEPLOY_TOKEN`，且必須確保不將其輸出至日誌中。部署權限依然歸屬於所設定的雲端或目標供應商。

## 效能監控 {#performance-monitoring}

### 管線指標收集 {#pipeline-metrics-collection}

記錄驗證階段的執行時間與結束狀態。當工作已使用 [Ops 管線](../../ops/pipeline.md) 時，其執行結果也會包含 `duration`、`status` 與各步驟的明細資料。請從原始呼叫端收集這些資料；即使指標上傳成功，也應保留原先失敗的執行結果。

## 搭配 Xec 的 Jenkins 代理程式 {#jenkins-agents-with-xec}

### Docker 代理程式組態 {#docker-agent-configuration}

從經過審查的 Node 24 基礎映像檔建置代理程式映像檔，並在 Jenkins 中固定其摘要值。在工作執行期間依據 lockfile 安裝專案相依套件，並將 SSH、登錄檔與雲端憑證排除在映像檔之外。

### Kubernetes 代理程式 {#kubernetes-agent}

Jenkins Kubernetes 外掛程式負責管理代理程式 Pod。其服務帳戶（service account）必須符合工作所需的存取權限，且資源限制應反映所宣告的並行執行需求。Kubernetes 代理程式本身不會自動成為部署目標。

## 針對 Jenkins 的 Xec 組態 {#xec-configuration-for-jenkins}

在修改代理程式組態前，先於相同 Node 版本的儲存庫根目錄中重現該工作執行環境。

```bash
npm ci
npx --no-install xec inspect tasks
npx --no-install xec run ci
```

如果找不到 `ci`，請檢查任務宣告與工作目錄是否正確。

## 效能特性 {#performance-characteristics}

### 管線效能 {#pipeline-performance}

分別量測套件安裝、編譯、測試與傳輸的耗時。重複利用已驗證的成品與套件下載快取，但切勿快取憑證或可變的安裝狀態。

### 最佳化提示 {#optimization-tips}

在代理程式容量範圍內平行化獨立的驗證工作，並對單一安裝目錄序列化寫入操作。切勿在同一台機器上同時執行 Jenkins 矩陣與無上限的內部工作集區（worker pool）。

## 疑難排解 {#troubleshooting}

### 常見問題 {#common-issues}

確認代理程式的 Node 版本、lockfile 安裝狀態、專案根目錄以及供應商憑證的作用範圍。如果工作遭到中斷，請等待所屬清理作業完成，並在重新啟動部署前先檢查目標的已記錄狀態。

## 相關配方 {#related-recipes}

- [GitHub Actions](github-actions.md)
- [GitLab CI](gitlab-ci.md)
- [Docker 部署](../deployment/docker-deploy.md)

## 另請參閱 {#see-also}

- [Pipeline API](../../ops/pipeline.md)
- [CLI Run 指令](../../commands/built-in/run.md)
