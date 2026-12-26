---
sidebar_position: 1
title: "目標環境概觀"
description: "橫跨本地端 shell、SSH 主機、Docker 容器與 Kubernetes Pod 的單一執行 API"
slug: "/zh-tw/docs/targets/overview"
locale: "zh-tw"
canonicalId: "targets/overview"
canonicalSha256: "9d21a91d024815f6"
---

# 目標環境概觀 {#targets-overview}

目標（target）是指命令執行的所在地。Xec 內建四種目標：本地端機器、SSH 主機、Docker 容器與 Kubernetes Pod。這四種目標皆位於同一套範本字面值 API 之後，因此當執行地點改變時，負責執行命令的程式碼並不需要跟著修改。

```typescript
import { $ } from '@xec-sh/core';

await $`uptime`;                          // local machine
await $.ssh('deploy@web-1')`uptime`;      // SSH host
await $.docker('my-app')`uptime`;         // Docker container
await $.k8s('prod/api-7d9f')`uptime`;     // Kubernetes pod
```

每個目標都實作為 `@xec-sh/core` 中的一個轉接器（adapter）。轉接器採用延遲載入（lazy load）——從未觸及 Kubernetes 的指令碼，永遠不會承擔載入 Kubernetes 轉接器的成本。

## 四種目標環境 {#the-four-targets}

### [本地端](./local/overview.md) {#local}

預設目標。命令會透過 Node、Bun 與 Deno 共通的 `node:child_process` API 在執行指令碼的機器上執行——無須任何組態。本節涵蓋[shell 選擇](./local/shell-config.md)與本地端執行的[疑難排解](./local/troubleshooting.md)。

### [SSH](./ssh/overview.md) {#ssh}

命令會透過由 `@xec-sh/ssh` 管理的連線池在遠端主機上執行。本節涵蓋[連線組態](./ssh/connection-config.md)、[驗證](./ssh/authentication.md)、[sudo 與安全性](./ssh/sudo-security.md)、[通道轉發](./ssh/tunneling.md)以及跨多台主機的[批次操作](./ssh/batch-operations.md)。

### [Docker](./docker/overview.md) {#docker}

命令會透過呼叫您本地的 `docker` CLI 在容器內執行——可選擇 `exec` 進入執行中的容器，或從映像檔啟動暫時性的 `run`。本節涵蓋[容器生命週期 API](./docker/container-lifecycle.md)、[Compose 整合](./docker/compose-integration.md)、[磁碟區](./docker/volume-management.md)與[網路](./docker/networking.md)。

### [Kubernetes](./kubernetes/overview.md) {#kubernetes}

命令會透過 `kubectl exec` 在 Pod 內執行，並支援指定 namespace、container 與 kubeconfig context。本節涵蓋[Pod 執行](./kubernetes/pod-execution.md)、[多容器 Pod](./kubernetes/multi-container.md)、[連接埠轉發](./kubernetes/port-forwarding.md)、[日誌串流](./kubernetes/log-streaming.md)與[檔案操作](./kubernetes/file-operations.md)。

## 跨目標一致的行為 {#what-stays-the-same-across-targets}

每個目標都會回傳相同的 `ExecutionResult`——包含 `stdout`、`stderr`、`exitCode` 與 `ok`——且在失敗時以相同方式擲出例外（除非您選擇停用）：

```typescript
const result = await $.ssh('deploy@web-1')`systemctl is-active nginx`.nothrow();
if (!result.ok) {
  console.error(`nginx is not active: ${result.stderr.trim()}`);
}
```

每個目標情境在命令實際執行前都接受相同的鏈式組態呼叫：

```typescript
const app = $.docker('my-app')
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000);

await app`npm run build`;
```

插入範本中的值在每個轉接器上都會依目標的 shell 進行跳脫。`$.transfer.copy` 可在本地端、SSH 與 Docker 目標之間搬移檔案（Kubernetes 則有其專屬且建構於 `kubectl cp` 之上的[檔案操作](./kubernetes/file-operations.md)）。正因為介面高度一致，任何接受執行引擎的函式都能不經修改直接針對這四種目標之一運作——[跨環境作業](../guides/infrastructure/multi-environment.md)正是建基於此，涵蓋多主機發佈、重試機制與跨目標管線。

## CLI 中的目標環境 {#targets-in-the-cli}

指令碼會在程式碼中選擇目標（如上所示）；CLI 則會從 `.xec/config.yaml` 挑選目標，其中具名目標會記載連線詳細資訊：

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
  containers:
    app:
      container: my-app
```

```bash
xec on hosts.production "systemctl status nginx"   # SSH host
xec in containers.app "npm test"                   # Docker container
```

[目標組態](../configuration/targets/overview.md)詳細記錄了每種目標類型的完整 YAML 結構定義。
