---
title: "Xec 實戰範例集"
description: "針對常見 Xec 使用情境的實用範例與實務作法"
slug: "/zh-tw/docs/recipes"
locale: "zh-tw"
canonicalId: "recipes/index"
canonicalSha256: "e3304012b7dd5207"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/pipeline/index.ts
---

# Xec 實戰範例集 {#xec-recipes-cookbook}

歡迎來到 Xec 實戰範例集——這是一套可彈性調整的範本集合，幫助您運用 Xec 的通用命令執行系統完成常見的自動化任務。

## 📚 範例分類 {#-recipe-categories}

### 🚀 [部署](deployment/node-app-deploy.md) {#-deployment}
部署策略與明確的驗收檢查

- **[Node.js 應用程式部署](deployment/node-app-deploy.md)** - 以經審查的轉換流程部署 Node.js 應用程式
- **[靜態網站部署](deployment/static-site-deploy.md)** - 部署至 CDN、S3、Nginx 等服務
- **[Docker 容器部署](deployment/docker-deploy.md)** - 容器編排與管理
- **[Kubernetes 部署](deployment/k8s-deploy.md)** - 使用 Helm 部署至 Kubernetes 叢集

### 🔧 [維運](maintenance/backup-restore.md) {#-maintenance}
系統維運與卓越營運實務

- **[日誌彙整](maintenance/log-aggregation.md)** - 檢查來源並驗證集中式傳送
- **[備份與還原](maintenance/backup-restore.md)** - 完整的備份策略
- **[健康檢查](maintenance/health-checks.md)** - 服務監控與告警
- **[憑證續期](maintenance/certificate-renewal.md)** - SSL/TLS 憑證管理

### 💻 [開發](development/database-setup.md) {#-development}
開發工作流程與環境設定

- **[資料庫設定](development/database-setup.md)** - 本機資料庫組態設定
- **[API 模擬](development/api-mocking.md)** - 建立開發用模擬伺服器
- **[測試資料產生](development/test-data.md)** - 產生具決定性的測試固定資料
- **[熱重載工作流程](development/hot-reload.md)** - 搭配熱重載進行即時開發

### 🔌 [整合](integration/github-actions.md) {#-integration}
第三方服務與工具整合

- **[GitHub Actions](integration/github-actions.md)** - 使用 GitHub Actions 建構 CI/CD
- **[GitLab CI](integration/gitlab-ci.md)** - GitLab CI/CD 管線
- **[Jenkins](integration/jenkins.md)** - Jenkins 自動化
- **[AWS 服務](integration/aws-integration.md)** - AWS 服務整合

## 🎯 如何使用本範例集 {#-how-to-use-this-cookbook}

### 範例結構 {#recipe-structure}

每個範例皆遵循一致的結構：

1. **問題（Problem）** - 要解決的挑戰
2. **解決方案（Solution）** - Xec 如何解決該問題
3. **快速範例（Quick Example）** - 最小可行範例
4. **完整範例（Complete Recipe）** - 包含所有細節的完整實作
5. **使用範例（Usage Examples）** - 常見使用模式
6. **最佳實務（Best Practices）** - 建議作法
7. **疑難排解（Troubleshooting）** - 常見問題與解決方案
8. **相關主題（Related Topics）** - 相關範例的連結

### 程式碼驗證 {#code-verification}

JavaScript 與 TypeScript 範例皆已針對 Xec 的公開型別進行檢查。使用遠端服務、資料庫或雲端供應商的命令，仍需具備對應的命令列工具、憑證與應用程式專屬腳本。型別檢查並不代表正式環境的部署或還原保證：請務必在目標環境中執行每個範例的驗收檢查。

### 快速開始 {#getting-started}

1. **選擇範例**：挑選符合您使用情境的範例
2. **複製組態**：將組態複製到您的 `.xec/config.yaml`
3. **調整腳本**：依據實際需求修改腳本內容
4. **執行命令**：依照使用範例中的說明執行命令

## 🔍 尋找合適的範例 {#-finding-the-right-recipe}

### 依使用情境瀏覽 {#by-use-case}

**部署應用程式：**
- Web 應用程式 → [Node.js 部署](deployment/node-app-deploy.md)
- 靜態網站 → [靜態網站部署](deployment/static-site-deploy.md)
- 容器化應用程式 → [Docker 部署](deployment/docker-deploy.md)
- 微服務 → [Kubernetes 部署](deployment/k8s-deploy.md)

**管理基礎設施：**
- 日誌管理 → [日誌彙整](maintenance/log-aggregation.md)
- 資料保護 → [備份與還原](maintenance/backup-restore.md)
- 監控 → [健康檢查](maintenance/health-checks.md)
- SSL 憑證 → [憑證續期](maintenance/certificate-renewal.md)

**開發工作流程：**
- 本機開發 → [熱重載](development/hot-reload.md)
- 資料庫設定 → [資料庫設定](development/database-setup.md)
- API 開發 → [API 模擬](development/api-mocking.md)
- 測試 → [測試資料產生](development/test-data.md)

**CI/CD 自動化：**
- GitHub → [GitHub Actions](integration/github-actions.md)
- GitLab → [GitLab CI](integration/gitlab-ci.md)
- Jenkins → [Jenkins 整合](integration/jenkins.md)
- AWS → [AWS 整合](integration/aws-integration.md)

### 依技術分類瀏覽 {#by-technology}

**容器技術：**
- Docker → [Docker 部署](deployment/docker-deploy.md)
- Kubernetes → [Kubernetes 部署](deployment/k8s-deploy.md)
- Docker Compose → 請參閱 Docker 部署範例

**雲端平台：**
- AWS → [AWS 整合](integration/aws-integration.md)、[靜態網站部署](deployment/static-site-deploy.md)
- Google Cloud → 請參閱 Kubernetes 與 Docker 範例
- Azure → 可由 AWS 模式調整套用

**資料庫：**
- PostgreSQL → [備份與還原](maintenance/backup-restore.md)
- MySQL → [資料庫設定](development/database-setup.md)
- MongoDB → [資料庫設定](development/database-setup.md)
- Redis → [資料庫設定](development/database-setup.md)

## 💡 常見模式 {#-common-patterns}

### 平行執行 {#parallel-execution}
```typescript
const hosts = ['web-1.example.com', 'web-2.example.com'];
const results = await $.parallel.map(hosts,
  host => $.ssh({ host, username: 'observer' })`hostname`,
  { maxConcurrency: 2 });
for (const result of results.results) {
  if (result instanceof Error) throw result;
  console.log(result.stdout.trim());
}
```

### 錯誤處理 {#error-handling}
```typescript
const result = await $`node --version`.nothrow();
if (!result.ok) throw new Error(`Runtime probe failed: ${result.cause}`);
console.log(result.stdout.trim());
```

### 進度追蹤 {#progress-tracking}
```typescript
import { Pipeline } from '@xec-sh/ops';
const result = await Pipeline.create('validate')
  .step('runtime', { run: 'node --version' })
  .step('package-manager', { run: 'npm --version', dependsOn: ['runtime'] })
  .run({}, { onEvent: event => { console.log(event); } });
if (result.status !== 'success') throw new Error(`Validation ${result.status}`);
```

### 連線重用 {#connection-reuse}
```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'observer' });
await server`hostname`;
await server`uptime`;
```

## 📝 貢獻範例 {#-contributing-recipes}

歡迎參與貢獻！若要新增範例：

1. **遵循結構** - 以現有範例作為範本
2. **測試程式碼** - 確保所有範例皆可運作
3. **詳盡撰寫文件** - 包含所有必要細節
4. **參照實作** - 連結至實際的 Xec 原始碼檔案
5. **提交 PR** - 附上使用情境說明

## 🔗 快速連結 {#-quick-links}

- [Xec 核心文件](../core/execution-engine/overview.md)
- [命令參考](../commands/overview.md)
- [組態指南](../configuration/overview.md)
- [核心概念](../introduction/core-concepts.md)

## 📊 範例統計 {#-recipe-statistics}

本範例集將範本劃分為部署、維運、開發與整合四大類。範例皆採用共用的 Xec 執行、組態與生命週期 API；應用程式專屬的結構描述（schemas）與服務政策則保留為明確輸入。

## 🚦 範例成熟度 {#-recipe-maturity}

請依實際目標選擇驗收條件：處理程序成功退出、容器狀態健康、HTTP 端點可連線，以及應用程式資料通過驗證，分別屬於各自獨立的保證。在啟用自動化正式環境變更前，請先調整並測試所選範例，並保留適用於該資料與服務的復原路徑。

## 🎓 學習路徑 {#-learning-path}

### 初階 {#beginner}
1. 從適合本機開發的[熱重載](development/hot-reload.md)開始
2. 學習[靜態網站部署](deployment/static-site-deploy.md)
3. 探索 [GitHub Actions](integration/github-actions.md) 整合

### 中階 {#intermediate}
1. 掌握 [Node.js 部署](deployment/node-app-deploy.md)
2. 實作[日誌彙整](maintenance/log-aggregation.md)
3. 設定[備份與還原](maintenance/backup-restore.md)

### 進階 {#advanced}
1. 使用 [Docker](deployment/docker-deploy.md) 進行部署
2. 使用 [Kubernetes](deployment/k8s-deploy.md) 進行編排
3. 建構完整的 CI/CD 管線

## 🆘 取得協助 {#-getting-help}

- **文件**：查閱每個範例的詳細說明文件
- **範例**：參考各範例中的完整程式碼示範
- **疑難排解**：每個範例皆附有疑難排解章節
- **支援**：若遇到特定範例相關問題，請開啟 issue 回報

---

*本範例集將持續更新新範例與改進內容。所有範例均已針對目前的 Xec 實作進行測試，並遵循文件精確性的嚴格要求。*
