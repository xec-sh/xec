---
sidebar_position: 5
sidebar_label: "健康檢查"
title: "健康檢查框架"
description: "支援明確取消機制的非同步 HTTP、TCP、命令與自訂檢查"
slug: "/zh-tw/docs/ops/health"
locale: "zh-tw"
canonicalId: "ops/health"
canonicalSha256: "3c5364b479a33a79"
---

# 健康檢查框架 {#health-check-framework}

`HealthChecker` 會評估所宣告的觀測項目，並針對每項檢查回傳結果。檢查預設會並行執行；`run({ sequential: true })` 則會依宣告順序依序執行。

## 使用方式 {#usage}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, timeout: 5000 })
  .tcp('db.example.com', 5432, { timeout: 3000 })
  .command({ command: 'docker', args: ['ps', '--format', '{{.Names}}'], shell: false }, { contains: 'api' })
  .run();
console.log(report.healthy, report.checks);
```

## 檢查類型 {#check-types}

### HTTP {#http}

`http(url, options)` 會將回應狀態碼與 `status`（預設為 200）進行比較。選用的 `contains` 也會檢查回應主體。`method`、`headers` 與 `body` 會傳遞給 fetch。逾時時間涵蓋回應標頭與主體讀取，預設為十秒。

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, contains: '"ok":true', timeout: 5000 })
  .run();
console.log(report.summary);
```

### TCP {#tcp}

`tcp(host, port, { timeout })` 會回報是否能建立 TCP 連線。它不會進行驗證或檢查服務協定。Socket 會在檢查結算前關閉。預設逾時為五秒。

### 命令 {#command}

`command(source, options)` 接受受信任的 shell 原始碼，或是帶有字面 `args` 的核心 `Command`。此命令使用共用的非同步 Xec 執行引擎。其預設期限為十秒。

`exitCode`（預設為零）與選用的 `contains` 兩者皆須符合。非零狀態碼可以被預期為正常結果，但絕不會繞過輸出謂詞（output predicate）。被取消或收到訊號終止的命令不視為健康。謂詞讀取確切的協定輸出；診斷訊息仍維持經淨化處理（sanitized）。

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .command({ command: 'git', args: ['rev-parse', '--is-inside-work-tree'], shell: false }, {
    exitCode: 0, contains: 'true', timeout: 5000, cwd: process.cwd(),
  }).run();
console.log(report.healthy);
```

命令選項也接受 `env`、`cwd` 與 `signal`。當值來自組態或使用者時，請優先使用引數向量（argument vector），而非內插的 shell 字串。

### 自訂 {#custom}

自訂檢查會回傳布林值，或回傳字串代表帶有該訊息的健康結果。它會接收該次執行的選用取消訊號。自訂的非同步工作必須配合取消機制運作。

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .custom('version', async signal => {
    const response = await fetch('https://api.example.com/version', { signal });
    if (!response.ok) { await response.body?.cancel(); return false; }
    return (await response.text()).startsWith('1.');
  }).run({ signal: AbortSignal.timeout(5000) });
console.log(report.healthy);
```

## 等待直到健康 {#wait-until-healthy}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const checker = HealthChecker.create().tcp('127.0.0.1', 8080);
const report = await checker.waitUntilHealthy({ timeout: 60_000, interval: 1000 });
console.log(report.summary);
```

輪詢使用單一整體期限，包含進行中的檢查與重試延遲。期限過後不會再執行額外的無界檢查。呼叫端的 `signal` 會取消輪詢與進行中的命令。取消會拒絕該次執行，而不會偽裝成一般的不健康觀測結果。

## 報告結構 {#report-structure}

報告包含 `healthy`、`timestamp`、總計 `duration`、依序排列的 `checks`，以及健康／不健康數量的摘要。每項檢查皆有 `name`、`healthy`、`duration`，以及選用的 `message` 或 `error`。空的檢查器沒有任何觀測項目；在將報告視為就緒證據之前，請先宣告您的就緒策略所需的檢查。
