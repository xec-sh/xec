---
sidebar_position: 6
sidebar_label: "探索"
title: "基礎設施探索"
description: "對 Docker 容器、Kubernetes Pod 與 TCP 目標進行有界的非同步探索"
slug: "/zh-tw/docs/ops/discovery"
locale: "zh-tw"
canonicalId: "ops/discovery"
canonicalSha256: "c6dcf5c0891e3233"
---

# 基礎設施探索 {#infrastructure-discovery}

`Discovery` 會讀取已組態的來源並回傳具型別的目標描述。它透過共用的 Xec 執行引擎並使用字面引數向量來執行本機 Docker 與 kubectl 命令。它不會部署資源，也不會自動為後續命令選取目標。

## 用法 {#usage}

```typescript
import { Discovery } from '@xec-sh/ops';

const targets = await Discovery.create()
  .docker({ label: 'env=prod', status: 'running' })
  .kubernetes({ namespace: 'production', label: 'app=web', context: 'production' })
  .scan({ timeout: 30_000 });
console.log(targets);
```

## 來源 {#sources}

### Docker {#docker}

選項包含 `label`、`name`、`status`（`running`、`exited` 或 `all`）與 `network`。它們會轉換為個別的 Docker 過濾引數。要求已結束或全部容器時，查詢中會包含已停止的容器。

```typescript
import { Discovery } from '@xec-sh/ops';

const containers = await Discovery.create()
  .docker({ status: 'exited', label: 'managed-by=xec' })
  .scan();
console.log(containers.map(target => target.container));
```

### Kubernetes {#kubernetes}

選項包含 `namespace`、`label`、`fieldSelector` 與 `context`。Discovery 會剖析 Pod 清單回應，並保留命名空間、Pod 識別、標籤、階段（phase）、節點與容器名稱。格式錯誤的回應會被視為失敗，而非空的叢集。

```typescript
import { Discovery } from '@xec-sh/ops';

const pods = await Discovery.create().kubernetes({
  namespace: 'production', context: 'prod-cluster',
  label: 'app=api', fieldSelector: 'status.phase=Running',
}).scan();
console.log(pods);
```

### SSH {#ssh}

`ssh({ hosts, port, timeout })` 會探測每個明確指定主機的 TCP 連線能力。預設連接埠為 22，每台主機的逾時時間為兩秒。它不會展開 CIDR 網段、執行 SSH 交握、進行身分驗證或驗證主機金鑰。因此探索成功並不代表 SSH 命令一定會獲得授權。

```typescript
import { Discovery } from '@xec-sh/ops';

const hosts = await Discovery.create()
  .ssh({ hosts: ['10.0.1.1', '10.0.1.2'], port: 22, timeout: 2000 })
  .scan({ timeout: 10_000 });
console.log(hosts);
```

### 自訂來源 {#custom}

自訂來源會接收操作的取消訊號並回傳 `DiscoveredTarget[]`。它必須在回傳前完成本身的工作與清理作業。

```typescript
import { Discovery, type DiscoveredTarget } from '@xec-sh/ops';

const discovery = Discovery.create().custom('inventory', async signal => {
  const response = await fetch('https://inventory.example.com/targets', { signal });
  if (!response.ok) { await response.body?.cancel(); throw new Error(`Inventory HTTP ${response.status}`); }
  const records = await response.json() as Array<{ id: string; host: string }>;
  return records.map((record): DiscoveredTarget => ({ id: record.id, type: 'custom', host: record.host }));
});
console.log(await discovery.scan());
```

## 分組結果 {#grouped-results}

```typescript
import { Discovery } from '@xec-sh/ops';

const grouped = await Discovery.create().docker({ status: 'running' }).scanGrouped();
console.log(grouped.docker ?? []);
```

## 取消與失敗處理 {#cancellation-and-failures}

`scan` 與 `scanGrouped` 接受 `timeout`（預設 30 秒）、`signal`、`env` 與 `cwd`。環境變數可用來指定特定的工具安裝；Kubernetes `context` 則用來明確選取叢集。所有命令與 socket 皆會在操作回傳前完成收尾。

各來源會並行執行。若任一來源失敗，探索程序會等待所有已啟動的來源結束後再拒絕（reject）；請檢視該錯誤的成因（causes）。空集合的成功結果代表受查詢的來源沒有符合條件的目標，而不會再掩蓋遺失執行檔、權限錯誤、非零命令結束狀態或格式錯誤的 JSON。自訂來源必須配合所傳入的訊號運作。

## 目標結構 {#target-structure}

每個目標皆包含 `id` 與 `type`（`docker`、`kubernetes`、`ssh` 或 `custom`）。視來源而定，亦可能包含 `host`、`port`、`container`、`pod`、`namespace`、`labels` 與 `meta`。協定數值（包含標籤）會完整原樣保留；錯誤與診斷事件則會另外進行淨化處理（sanitize）。
