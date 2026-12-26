---
sidebar_position: 2
sidebar_label: "部署"
title: "部署引擎"
description: "明確的部署掛鉤、目標平行度、驗證與復原"
slug: "/zh-tw/docs/ops/deploy"
locale: "zh-tw"
canonicalId: "ops/deploy"
canonicalSha256: "e05bd0ee7d6358a1"
---

# 部署引擎 {#deployment-engine}

`Deployer` 會為一組目標識別碼清單協調掛鉤（hook）。這些掛鉤負責執行部署與任何流量切換。單憑目標名稱並不會選取 SSH 連線：除非 `Command` 明確指定了配接器，否則 `ctx.exec` 會在本地端執行。

## 基本用法 {#basic-usage}

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com', 'web-2.example.com'],
  strategy: 'rolling', maxConcurrent: 1, abortOnFirstFailure: true,
  timeout: 120_000,
  hooks: {
    deploy: async ctx => {
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.version],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
    rollback: async ctx => {
      if (!ctx.previousVersion) throw new Error('No previous version recorded');
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.previousVersion],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
  },
});

const result = await deployer.deploy('v1.2.3');
console.log(result.success, result.targets);
```

此範例中的 `deployctl` 是應用程式自身的部署指令。Xec 負責傳輸、取消控制與執行結果；應用程式則定義版本如何生效。

## 策略 {#strategies}

| 策略 | 排程方式 |
| --- | --- |
| `rolling` | 最多同時執行 `maxConcurrent` 個目標；預設上限為 1。 |
| `canary` | 先執行第一個目標一次並驗證它，然後再依序滾動部署其餘目標。 |
| `all-at-once` | 同時啟動所有目標。 |
| `blue-green` | 採用相同的並行掛鉤排程；環境佈建與流量切換仍由明確的掛鉤負責。 |

`strategy` 為必填項目。設定 `abortOnFirstFailure` 時，滾動排程會在任一目標失敗後停止接收新目標，但會等待所有正在進行中的目標完成。未嘗試執行的目標會被記錄為 `skipped: true` 與 `success: false`。

## 健康檢查 {#health-checks}

除非自訂的 `verify` 掛鉤取代了預設行為，否則已組態的健康檢查會在部署掛鉤之後執行。若同時提供了 URL 與指令，則兩者都必須通過。`retries` 計算嘗試次數；`interval` 是每次失敗嘗試之間的延遲。

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com'], strategy: 'rolling',
  healthCheck: { url: 'https://{{target}}/health', timeout: 5000, retries: 3, interval: 1000 },
  hooks: {
    deploy: async ctx => {
      await ctx.exec`deployment-tool --target ${ctx.target} --version ${ctx.version}`;
    },
  },
});
console.log(await deployer.deploy('v1.2.3'));
```

`healthCheck.command` 是受信任的本機 Shell 原始碼。未加引號的 `{{target}}` 預留位置會被替換為經過 Shell 引號跳脫的引數。請勿在該預留位置周圍加上額外的 Shell 引號。對於較複雜的檢查，建議優先使用 `verify` 搭配一般的 `ctx.exec` 範本或字面引數向量。

## 掛鉤 {#hooks}

| 掛鉤 | 執行時機 |
| --- | --- |
| `beforeDeploy` | 目標部署開始之前。 |
| `deploy` | 必要的部署動作。 |
| `verify` | 選填的驗證；回傳 false 會使該目標判定為失敗。 |
| `afterDeploy` | 成功驗證之後。 |
| `rollback` | 目標失敗後的明確復原動作。 |
| `onError` | 復原結束後的錯誤處理。 |

執行內容（context）包含 `target`、`version`、`previousVersion`、`attempt`、`signal`、`exec`、`healthCheck()` 與 `log()`。範本會跳脫代入的資料。字串指令仍作為受信任的 Shell 原始碼予以支援。兩種形式皆會回傳核心 `ExecutionResult` 的 Promise，並在發生非預期的非零結束代碼時拒絕。

所有已啟動的 `ctx.exec` 指令都會在掛鉤操作完成前會合（join）。若預期會有非零結果，請使用帶有 `throwOnNonZeroExit: false` 的 `Command`。部署組態中的 `env` 與 `cwd` 會套用到本機掛鉤指令。

## 復原 {#rollback}

目標失敗時，只會在原本的操作結束後才呼叫其已組態的復原掛鉤。復原作業會收到一個全新的受限取消範圍。`rolledBack: true` 表示該掛鉤已順利完成；`rollbackError` 與 `handlerError` 則會揭露復原或錯誤處理常式的失敗資訊。

明確呼叫 `deployer.rollback()` 方法會透過部署掛鉤重新部署最後一個已知良好的版本。在成功部署之後，該版本為前一次成功的版本；在失敗的部署之後，則為最後一次成功的版本。版本歷史記錄儲存在記憶體中，且首次部署即失敗時沒有可還原的已知良好版本。

## 結果 {#result}

`success` 要求每一個目標皆取得成功結果。`targets` 會保留組態順序，並包含錯誤、持續時間與復原欄位。`summary` 會統計總目標數、成功目標數、失敗數與成功的復原掛鉤數。

## 取消 {#cancellation}

`deploy(version, { signal })` 與 `rollback({ signal })` 接受 `AbortSignal`。核心指令會繼承取消訊號與單一目標的期限（`timeout`，預設五分鐘）。自訂掛鉤必須將 `ctx.signal` 傳遞給非同步工作。操作會等待掛鉤清理與原生指令完成；在它們仍在執行時不會回傳成功。
