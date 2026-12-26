---
title: "服務健康監控"
description: "跨多種環境監控服務健康狀態與可用性"
slug: "/zh-tw/docs/recipes/maintenance/health-checks"
locale: "zh-tw"
canonicalId: "recipes/maintenance/health-checks"
canonicalSha256: "65a70c786eca0905"
source_files:
  - packages/ops/src/health/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# 服務健康監控 {#service-health-monitoring}

## 問題 {#problem}

在多種環境（本機、容器、Kubernetes、遠端伺服器）之間監控服務的健康狀態與可用性往往需要不同的工具與做法。團隊需要一致的健康檢查、自動化告警與歷史追蹤機制。

## 解決方案 {#solution}

Xec 提供統一的健康監控方式，透過相同的 API 在所有目標類型上執行健康檢查，無論部署環境為何，都能實現一致的監控。

## 快速範例 {#quick-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .http('http://127.0.0.1:3000/health', { timeout: 2000, status: 200 })
  .tcp('127.0.0.1', 5432, { timeout: 1000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
```

## 完整的健康監控系統 {#complete-health-monitoring-system}

### 1. 多環境健康檢查 {#1-multi-environment-health-checks}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create()
  .http('https://staging.example.com/health', { timeout: 5000 })
  .custom('production-service', async () => {
    const result = await $.ssh({ host: 'prod.example.com', username: 'observer' })
      `curl --fail --silent http://localhost:3000/health`.timeout(5000).nothrow();
    return result.ok;
  });
const report = await checker.run();
for (const check of report.checks) console.log(check.name, check.healthy, check.error ?? check.message);
if (!report.healthy) throw new Error('One or more services failed their declared check');
```

### 2. Docker 容器健康監控 {#2-docker-container-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create().custom('app-container', async () => {
  const result = await $`docker inspect --format=${'{{.State.Health.Status}}'} app-container`.timeout(5000).nothrow();
  return result.ok && result.stdout.trim() === 'healthy';
});
const report = await checker.run();
console.log(report);
// Running without a declared healthcheck is not evidence of application health.
if (!report.healthy) process.exitCode = 1;
```

### 3. Kubernetes Pod 健康監控 {#3-kubernetes-pod-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('kubectl --context staging --namespace myapp wait --for=condition=Ready pod --all --timeout=10s', { timeout: 15_000 })
  .http('https://staging.example.com/health', { timeout: 3000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
// Pod readiness and application health are separate observations.
```

### 4. 持續性健康監控 {#4-continuous-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
import { getExecutionSignal } from '@xec-sh/core';
import { setTimeout as delay } from 'node:timers/promises';
const signal = getExecutionSignal();
const checker = HealthChecker.create().http('http://127.0.0.1:3000/health', { timeout: 2000 });
while (true) {
  signal?.throwIfAborted();
  const report = await checker.run({ signal });
  console.log(JSON.stringify(report));
  await delay(10_000, undefined, { signal });
}
// A supervisor owns this process; alert routing belongs to the monitoring system.
```

### 5. 組態檔案 {#5-configuration-file}

請使用一般的 Xec 組態來命名目標；實際的探測器（probe）則由具型別的 `HealthChecker` 指令碼定義。系統沒有額外的隱式健康檢查 YAML 載入器。

```yaml
version: '1.0'
targets:
  hosts:
    production:
      type: ssh
      host: prod.example.com
      user: observer
```

上方的自訂 SSH 探測器明確指定了其主機。若要改用組態中的名稱，請如[組態指南](../../configuration/overview.md)所示，透過 `ConfigurationManager` 與 `TargetResolver` 解析。

### 6. Xec 任務組態 {#6-xec-task-configuration}

```yaml
version: '1.0'
tasks:
  health:check:
    description: Run the bounded health-check script once
    command: xec run scripts/health-check.ts
  health:monitor:
    description: Run the continuous monitor in the foreground
    command: xec run scripts/continuous-monitor.ts
```

將對應的範例儲存於這些路徑底下。持續執行的任務可由外部監管程式（supervisor）管理；`daemon: true` 並非 Xec 的任務選項。

## 最佳實務 {#best-practices}

### 1. 健康檢查設計 {#1-health-check-design}
- **快速檢查**：將健康檢查維持在 5 秒以內
- **相依性檢查**：驗證關鍵相依項目（資料庫、快取等）
- **優雅降級**：區分關鍵性失敗與非關鍵性失敗
- **詳細回應**：包含版本、運行時間與相依項目狀態

### 2. 監控策略 {#2-monitoring-strategy}
- **多層級檢查**：應用程式、系統與基礎設施層級的健康狀況
- **適當間隔**：在即時性與負載之間取得平衡
- **歷史追蹤**：儲存指標以進行趨勢分析
- **自動復原**：在可行範圍內實作自我修復機制

### 3. 告警管理 {#3-alert-management}
- **智慧告警**：透過合適的閾值避免告警疲勞
- **升級路徑**：定義明確的告警升級程序
- **維運手冊整合**：將告警連結至修復指南
- **關聯分析**：將相關告警分組以找出根本原因

## 常見模式 {#common-patterns}

### 健康端點實作 {#health-endpoint-implementation}
```typescript
// The application owns /health and its DB/cache checks. Xec consumes that contract.
import { HealthChecker } from '@xec-sh/ops';
await HealthChecker.create().http('http://127.0.0.1:3000/health', { status: 200, timeout: 2000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 500 });
```

### 負載平衡器整合 {#load-balancer-integration}
```bash
# HAProxy health check
backend web_servers
    option httpchk GET /health
    http-check expect status 200
    server web1 10.0.1.10:3000 check
    server web2 10.0.1.11:3000 check
```

## 疑難排解 {#troubleshooting}

### 常見問題 {#common-issues}

1. **偽陽性（False positives）**：健康檢查通過，但服務實際上已降級
   - 加入更全面的檢查項目
   - 驗證實際功能，而非僅確認程序是否存在

2. **服務狀態震盪（Flapping services）**：服務反覆失敗並恢復
   - 增加檢查間隔
   - 加入遲滯機制（hysteresis）以防止狀態快速切換

3. **連鎖失敗（Cascading failures）**：單一失敗觸發大量告警
   - 實作相依性對應關係
   - 使用斷路器（circuit breakers）

## 相關主題 {#related-topics}

- [日誌彙整](./log-aggregation.md) - 集中式日誌收集
- [備份與還原](./backup-restore.md) - 資料保護
- [憑證續期](./certificate-renewal.md) - SSL 管理
- [GitHub Actions 整合](../integration/github-actions.md) - CI/CD 健康檢查
