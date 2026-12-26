---
title: "GitLab CI 整合指南"
description: "重複使用已鎖定的 Xec 驗證任務，並將正式環境存取權限保留在獨立的 GitLab 作業中。"
slug: "/zh-tw/docs/recipes/integration/gitlab-ci"
locale: "zh-tw"
canonicalId: "recipes/integration/gitlab-ci"
canonicalSha256: "d3f5575cf9148cfa"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# GitLab CI 整合指南 {#gitlab-ci-integration-recipe}

## 實作參考 {#implementation-reference}

[run 命令](../../commands/built-in/run.md) 用於執行專案任務。若要在單一作業中定義操作之間的明確相依性，請使用 [Pipeline API](../../ops/pipeline.md)。

## 概觀 {#overview}

在 `.xec/config.yaml` 中宣告[共用 ci 任務](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)。本範例使用 npm。請提交[專案登錄檔設定](../../introduction/installation.md#project-installation)、包含精確 CLI 相依版本的 `package.json` 以及 `package-lock.json`。GitLab 則提供 runner、作業成品、受保護變數與排程功能。

## 基本 GitLab CI 組態 {#basic-gitlab-ci-configuration}

### 使用 Xec 的簡易管線 {#simple-pipeline-with-xec}

```yaml
image: node:24-bookworm-slim
stages: [verify, deploy]
variables:
  npm_config_cache: $CI_PROJECT_DIR/.npm
default:
  before_script:
    - npm ci
  cache:
    key:
      files: [package-lock.json]
    paths: [.npm/]
verify:
  stage: verify
  script:
    - npx --no-install xec run ci
```

請釘選所選 runner 映像檔的摘要值（digest），以確保不可變的 CI 輸入。並使用 [GitLab 的 CI 組態工具](https://docs.gitlab.com/ci/yaml/) 驗證工作流程變更。

## 進階管線組態 {#advanced-pipeline-configuration}

### 多環境部署 {#multi-environment-deployment}

下方範例假設存在一個名為 `activate` 的受保護專案命令。僅當成品產生者能夠提供已核准的發行版本及其摘要值時，才應註冊該命令。上方的驗證任務僅執行測試，不會建立發行版本。

```yaml
# Additional job in the pipeline above.
deploy-production:
  stage: deploy
  needs: [verify]
  environment: production
  resource_group: production
  rules:
    - if: '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH'
      when: manual
  script:
    - npx --no-install xec activate
  variables:
    RELEASE_COMMIT: $CI_COMMIT_SHA
    DEPLOY_TARGET: production
```

該命令必須拒絕遺失發行憑證的情況，並在啟用前驗證成品。在啟用該作業前，請先組態受保護憑證與部署環境。`resource_group` 會將此專案中的作業序列化執行。

## GitLab Runner 組態 {#gitlab-runner-configuration}

### Docker 執行器設定 {#docker-executor-setup}

請選擇一個受維護且內含作業所需工具的 Node 24 runner 映像檔。Node 映像檔預設不會包含 Docker、kubectl、Helm 或雲端 CLI。請透過經過審核的 runner 映像檔預先佈建這些工具，而非在每個腳本內部安裝可變的工具。

### Kubernetes 執行器 {#kubernetes-executor}

Runner 掌管其自身的 Pod 身分識別與資源限制。僅授予該作業其部署所需的命名空間存取權限。切勿僅為了執行 Xec 而掛載未受限制的主機 Docker Socket 或 cluster-admin 等級的 kubeconfig。

## 機密管理 {#secret-management}

### 使用 GitLab CI 變數 {#using-gitlab-ci-variables}

```typescript
// Inside the project's activation command
const commit = process.env.RELEASE_COMMIT;
const target = process.env.DEPLOY_TARGET;
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('A full release commit is required');
if (target !== 'staging' && target !== 'production') throw new Error('Select a declared deployment target');
console.log(`Prepared inputs for ${target} at ${commit}`);
```

請依需求將憑證設為 protected、masked 或 file 變數；切勿印出其值或傾印處理程序環境變數。

### Vault 整合 {#vault-integration}

請使用 runner 所組態的外部機密整合機制，將受限憑證具體化為檔案或環境變數供 Xec 取用。權杖交換、受眾（audience）與信任原則應由該整合機制負責；腳本不得自行實作未經身份驗證的 Vault 讀取路徑。

## 監控與通知 {#monitoring-and-notifications}

### 管線狀態通知 {#pipeline-status-notifications}

建議優先使用平台內建的通知整合功能。若使用自訂 Webhook，必須檢查其回應狀態，並避免將 URL 記錄於日誌中：

```typescript
const webhook = process.env.STATUS_WEBHOOK;
if (!webhook) throw new Error('STATUS_WEBHOOK is required');
const response = await fetch(webhook, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ project: process.env.CI_PROJECT_PATH, pipeline: process.env.CI_PIPELINE_ID, status: process.env.CI_JOB_STATUS }),
  signal: AbortSignal.timeout(5000)
});
if (!response.ok) throw new Error(`Notification failed (${response.status})`);
```

請在平台提供的最終收尾階段（finalization phase）執行此操作；切勿讓成功的通知蓋過原本的作業失敗。

## 快取策略 {#caching-strategies}

### 高效的快取組態 {#efficient-caching-configuration}

如上所示，使用鎖定檔案（lockfile）作為鍵值來快取套件管理器的下載內容。將憑證與可變的部署狀態排除於快取之外。還原快取並不能取代鎖定檔案的安裝程序或成品驗證。

## 效能最佳化 {#performance-optimization}

### 並行作業執行 {#parallel-job-execution}

使用 GitLab 作業處理彼此獨立的 OS／執行階段或測試分片（shard），並在單一作業內部使用共用的 Xec `Pipeline` 處理步驟。避免同時將兩層的並行度乘積設定得超過 runner 容量。

## GitLab 專屬功能 {#gitlab-specific-features}

### 合併請求管線 {#merge-request-pipelines}

在合併請求（Merge Request）上執行驗證時，不應暴露正式環境憑證。合併請求管線並不構成將其原始碼部署至受保護環境的授權。

### 動態子管線 {#dynamic-child-pipelines}

僅能根據經過審核的儲存庫資料產生子組態，並以 GitLab 剖析器驗證之。將 Xec 任務執行保留在子作業的明確腳本進入點中；切勿將任意組態當作 JavaScript 求值執行。

## 適用於 GitLab 的 Xec 組態 {#xec-configuration-for-gitlab}

使用 `npm ci` 安裝完成後，可從專案根目錄預覽同一項任務。

```bash
npx --no-install xec run ci --dry-run
npx --no-install xec run ci
```

將檢查項目清單保留在任務定義中。GitLab 作業則負責定義何時執行該任務以及誰可以取用其結果。

## 效能特性 {#performance-characteristics}

### 管線效能 {#pipeline-performance}

請分別量測安裝、建置、測試與交付各階段的耗時。驗證完成後請重複使用已核可的成品，不要在發布階段重複執行建置。

### 作業執行 {#job-execution}

根據實測工作量設定平台的作業截止期限與操作逾時時間。取消作業時，必須等待受管處理程序完成清理後，另一個作業才能重複使用相同的安裝環境。

## 疑難排解 {#troubleshooting}

### 常見問題 {#common-issues}

找不到 CLI 通常表示鎖定檔案安裝不完整。目標解析失敗表示缺少專案組態。雲端授權失敗則屬於作業的憑證契約問題。請針對失敗的層級進行診斷，而非直接重試整個部署流程。

## 相關指南 {#related-recipes}

- [GitHub Actions](github-actions.md)
- [Jenkins](jenkins.md)
- [Node.js 部署](../deployment/node-app-deploy.md)

## 另請參閱 {#see-also}

- [Pipeline API](../../ops/pipeline.md)
- [組態](../../configuration/overview.md)
