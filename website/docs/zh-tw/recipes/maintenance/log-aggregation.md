---
title: "日誌彙整"
description: "透過 Xec 已組態的目標檢視並關聯日誌"
slug: "/zh-tw/docs/recipes/maintenance/log-aggregation"
locale: "zh-tw"
canonicalId: "recipes/maintenance/log-aggregation"
canonicalSha256: "4000ad360e6f2b9f"
source_files:
  - apps/xec/src/commands/logs.ts
  - packages/ops/src/config/target-resolver.ts
---

# 日誌彙整 {#log-aggregation}

## 問題 {#problem}

一次事故可能橫跨本機檔案、SSH 主機、Docker 容器與 Kubernetes Pod。維運人員需要明確的來源選擇與實用的時間戳記，而無須在部署腳本內重建應用程式的日誌系統。

## 解決方案 {#solution}

使用 Xec 的 `logs` 命令進行檢視。由獨立組態的收集器與儲存服務負責持久交付、保留期限與告警。檢視串流並不能證明每筆紀錄都已送達持久化儲存。

## 快速範例 {#quick-example}

```bash
xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps
xec logs containers.app --tail 100 --timestamps
xec logs pods.api --tail 100 --timestamps
```

## 完整日誌彙整範例 {#complete-log-aggregation-recipes}

### 組態 {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    web-1:
      type: ssh
      host: web-1.example.com
      user: observer
    web-2:
      type: ssh
      host: web-2.example.com
      user: observer
  containers:
    app:
      type: docker
      container: app-container
  pods:
    api:
      type: kubernetes
      pod: api-server
      namespace: production
      context: production-cluster
tasks:
  follow-logs:
    command: xec run scripts/follow-logs.ts
  setup-logging:
    command: xec run scripts/setup-logging.ts
```

目標憑證與讀取權限請另外佈建。Docker 與 Kubernetes 日誌命令會在具備對應客戶端的控制端上執行；它們不會在目標容器內部執行。

### 多來源日誌彙整 {#multi-source-log-aggregation}

若要取得有界限的事故檢視，請使用加上引號的目標模式（target pattern）：

```bash
xec logs 'hosts.web-*' /var/log/app.log --tail 100 --aggregate --prefix
```

彙整會對可辨識的時間戳記進行排序；它不會憑空創造時鐘同步。沒有可辨識時間戳記的行會維持與其來源的關聯。多目標檢視會保留成功的輸出，並在任一選定來源失敗時讓命令失敗。在宣稱涵蓋完整之前，請先檢視每個來源的診斷資訊。

針對嚴謹的腳本，請對每個宣告的來源分別 await 一個命令。單一目標失敗即會拒絕該命令：

```typescript
// scripts/collect-logs.ts
await $`xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps`;
await $`xec logs containers.app --tail 100 --timestamps`;
await $`xec logs pods.api --tail 100 --timestamps`;
```

若要追蹤相同的來源，請讓共用的執行生命週期管理這三個 CLI 程序：

```typescript
// scripts/follow-logs.ts
await $.parallel.all([
  $`xec logs hosts.web-1 /var/log/app.log --follow --prefix`,
  $`xec logs containers.app --follow --prefix`,
  $`xec logs pods.api --follow --prefix`
], { maxConcurrency: 3 });
```

### 設定集中式日誌堆疊 {#setup-centralized-logging-stack}

請在應用程式中保留經過審核的部署宣告。在該處釘選收集器與儲存映像檔、限制監聽位址、組態驗證機制，並定義健康檢查與持久化磁碟區。Xec 會啟動並驗證該宣告：

```typescript
// scripts/setup-logging.ts
await $`docker compose -f observability/compose.yaml config --quiet`;
await $`docker compose -f observability/compose.yaml up -d --wait --wait-timeout 120`;
// This project-owned command sends a unique probe and verifies it in the store.
await $`npm run verify:log-delivery`;
```

`up --wait` 會驗證所宣告的容器健康檢查。只有應用程式的交付探針能確認端對端資料寫入（ingestion）；Xec 不會隱含產生任何 ELK 或 Loki 組態。

### 日誌分析與告警 {#log-analysis-and-alerting}

針對已擷取的應用程式 NDJSON 檔案，請在計數前先驗證每筆紀錄。此範例僅回報數量；它不會將可能包含敏感資訊的日誌訊息轉發至其他服務。

```typescript
// scripts/analyze-logs.ts
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

const file = args[0];
if (!file) throw new Error('Pass an application NDJSON log file');
const input = createReadStream(file, { encoding: 'utf8' });
const lines = createInterface({ input, crlfDelay: Infinity });
const counts = new Map<string, number>();
let records = 0;
try {
  for await (const line of lines) {
    if (!line.trim()) continue;
    const record: unknown = JSON.parse(line);
    if (!record || typeof record !== 'object' || !('level' in record) || typeof record.level !== 'string') {
      throw new Error(`Invalid structured record after ${records} accepted records`);
    }
    counts.set(record.level, (counts.get(record.level) ?? 0) + 1);
    records++;
  }
} finally {
  lines.close();
  input.destroy();
}
console.log(JSON.stringify({ records, counts: Object.fromEntries(counts) }));
```

告警門檻、通知憑證與重複資料刪除屬於監控系統的職責。格式錯誤的檔案會讓此分析失敗，而不會靜默壓低觀測到的錯誤數量。

## 使用範例 {#usage-examples}

```bash
xec logs hosts.web-1 /var/log/app.log --grep ERROR --context 3
xec logs pods.api --previous --tail 100
xec follow-logs
xec run scripts/analyze-logs.ts .observations/app.ndjson
```

## 最佳實務 {#best-practices}

- 使用包含來源、時間戳記與關聯 ID（correlation ID）的結構化應用程式紀錄。
- 區分事件時間戳記與接收（ingestion）時間，並記錄時鐘不確定性。
- 將保留與遮罩（redaction）策略保留在收集器／儲存層，而非臨時性的 shell 清理腳本。
- 在驗收日誌部署前，先使用唯一的探針驗證交付狀況。
- 限制事故查詢範圍並控管日誌讀取權限。

## 疑難排解 {#troubleshooting}

### 日誌量過大 {#high-log-volume}

檢視收集器的背壓（backpressure）、寫入延遲與磁碟使用量。透過應用程式支援的組態變更其日誌層級。切勿壓縮或刪除仍由執行中寫入程序持有的檔案。

```bash
docker compose -f observability/compose.yaml ps
docker compose -f observability/compose.yaml logs --tail 100
```

### 日誌遺失 {#missing-logs}

先檢查單一具名來源，再檢查收集器，最後檢查儲存查詢。失敗的來源、無效的時間戳記與成功的空查詢屬於不同的觀測結果。在事故報告中請保留這項區分。

## 相關主題 {#related-topics}

- [健康檢查](health-checks.md)
- [備份與還原](backup-restore.md)
- [GitHub Actions 整合](../integration/github-actions.md)
