---
sidebar_position: 1
title: "簡介"
description: "為您的工作流程選擇 Xec CLI、TypeScript 執行 API、任務或編排工具"
slug: "/zh-tw/docs/introduction"
locale: "zh-tw"
canonicalId: "introduction/index"
canonicalSha256: "64b1c64f01a4ff86"
---

# Xec {#universal-command-execution-for-the-modern-stack}

Xec 能將維運命令轉化為可重複使用的 TypeScript 工作流程。無論是執行本地檢查、巡檢多台 SSH 主機、在容器內執行指令，或是為專案打造專屬的 CLI，都可以使用同一套執行 API 在這些目標之間一致地傳遞輸出、結束狀態與錯誤資訊；而目標環境本身的 shell、權限與已安裝的工具依然至關重要。

## 選擇進入點 {#choose-an-entry-point}

| 您的任務需求 | 使用工具 | 原因 |
| --- | --- | --- |
| 在主機、容器或 Pod 上執行命令 | [內建 CLI 命令](../commands/overview.md) | 無須撰寫程式即可直接選取目標執行。 |
| 結合命令與解析、條件判斷或清理作業 | [TypeScript 腳本](./quick-start.md) | 使用標準程式控制流程與具型別的執行結果。 |
| 在現有應用程式內部執行命令 | [`@xec-sh/core`](../core/execution-engine/overview.md) | 直接匯入函式庫，無須採用整套 CLI。 |
| 為程式碼儲存庫提供具名的可重複操作 | [YAML 任務](../configuration/tasks/overview.md) | 將命令與其參數集中保存在專案組態中。 |
| 提供選項、說明與明確的操作人員介面 | [動態專案命令](../commands/custom/creating-commands.md) | 在 `.xec/commands/` 中註冊自訂命令。 |
| 協調相依圖、矩陣建置或發布作業 | [Ops](./ecosystem.md) | 透過所屬的編排 API 組合執行引擎。 |
| 建置終端機應用程式 | [Kit](../kit/index.md) | 重複使用互動提示、進度條、格式化與鍵盤互動元件。 |

這些皆為可組合的階層。專案命令可以呼叫 Ops 管線（Pipeline），而管線的步驟又會使用 Core；任務則可以呼叫現有的套件建置工具。您不需要為終端機、CI 與 AI 代理程式各自維護一套不同的實作。

## 從可觀測的操作開始 {#your-first-script}

在已安裝 `@xec-sh/core` 的專案中，以下 ESM 腳本會回報目前的 Git 修訂版本與尚未提交的變更：

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
const changes = await $`git status --short`.text();
console.log({ revision, changes });
```

透過 `xec run inspect.ts` 執行 TypeScript 檔案，或在現有的 TypeScript 應用程式中匯入 Core。[快速入門](./quick-start.md)提供了完整的安裝、檔案建立與命令執行步驟。

## 選擇命令執行的位置 {#execution-engine}

```typescript
import { $ } from '@xec-sh/core';

const localVersion = await $`node --version`.text();
console.log(localVersion);

// Requires an existing SSH host with a configured credential and trusted key.
const host = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await host`node --version`.text());
} finally {
  await $.dispose();
}
```

Docker 執行會在容器內部運作；Kubernetes 執行則會在 Pod 內部運作。像 `kubectl rollout` 這類命令通常是在操作人員的本機端搭配叢集憑證執行，而非在應用程式 Pod 內部執行。有關這些執行邊界的說明，請參閱[目標](../configuration/targets/overview.md)。

## Xec 的職責範圍 {#-architecture}

Xec 負責命令建構、目標配接器以及您選擇使用的工作流程機制。它不會從 shell 命令自行推斷應用程式的部署原則。單一命令執行成功，本身並不足以證明服務已準備就緒、備份可還原或滾動更新可回復。

請將職責保留給合適的元件：

- Turbo 或其他建置工具可負責套件相依圖與建置快取。
- Omnitron 或服務管理員可負責長期執行應用程式的生命週期。
- 組態佈建系統可負責管理基礎設施的期望狀態。
- Xec 可負責編排這些工具，並透過單一專案介面呈現其執行結果。

針對關鍵變更，請在工作流程中明確定義目標、預期前置狀態、驗收檢查與復原行為。若遠端執行結果不確定，請在重複執行該操作前先進行狀態核對（reconcile）。TypeScript 型別與經過跳脫處理的引數雖能提供協助，但無法取代授權控制與狀態驗證。

## 依目標閱讀文件 {#-next-steps}

- [安裝指南](./installation.md)與[快速入門](./quick-start.md)：執行您的第一個專案。
- [核心概念](./core-concepts.md)：了解執行機制、目標與執行結果。
- [何時使用 Xec](./when-to-use.md)：選擇合適的抽象層級與邊界。
- [設計專案工作流程](../guides/automation/workflow-design.md)：從單一腳本演進為完整的專案介面。
- [套件生態系](./ecosystem.md)：選擇您的應用程式所需的 API。
