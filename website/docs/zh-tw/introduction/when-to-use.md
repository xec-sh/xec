---
sidebar_position: 4
sidebar_label: "何時使用 Xec"
title: "何時使用 Xec"
description: "在命令執行、指令碼、專案任務與維運編排之間做出選擇"
slug: "/zh-tw/docs/introduction/when-to-use"
locale: "zh-tw"
canonicalId: "introduction/when-to-use"
canonicalSha256: "de015752e06da9f2"
---

# 何時使用 Xec {#when-to-use-xec}

當維運命令需要可重用且可檢視的介面時，請選擇 Xec：無論是本機開發人員工具、遠端診斷、容器檢查、版本發布交付，或是這些需求的組合。請從最符合您需求職責的最小層級開始。

## 選擇您的切入點 {#choose-your-entry-point}

| 需求 | 從這裡開始 | 邊界 |
| --- | --- | --- |
| 執行單次遠端觀察 | [`xec on` / `xec in`](../commands/overview.md) | 目標與命令本身必須已具備明確意義。 |
| 解析輸出並做出決策 | [TypeScript 指令碼](./quick-start.md) | 明確驗證輸入並自行負責資源清理。 |
| 在服務或工具內部執行命令 | [`@xec-sh/core`](../core/execution-engine/overview.md) | 不需要 CLI 全域變數或任務組態。 |
| 命名可重複執行的專案動作 | [YAML 任務](../configuration/tasks/overview.md) | 單純執行，不提供持久排程或自動復原（rollback）。 |
| 為人員與代理提供結構化選項與說明 | [動態命令](../commands/custom/creating-commands.md) | 由命令程式碼負責原則與驗證。 |
| 協調相依性或矩陣執行 | [Pipeline](../ops/pipeline.md) / [Workflow](../ops/workflow.md) | 請檢視所選 API 的快取、取消與重試契約。 |
| 發布已驗收的 npm 成品 | [發布工作流程](../ops/release.md) | 準備、驗收與發布維持各自獨立。 |
| 建置終端機介面 | [Kit](../kit/index.md) | UI 搭配相同的底層操作 API 使用。 |

## 本機專案自動化 {#development-tooling}

使用專案鎖定的 CLI，讓每位開發人員與 CI 都執行相同的命令。任務可以命名建置或檢查動作；TypeScript 則可處理路徑、解析 JSON 或整合執行結果。您不需要遠端基礎設施也能從中受益。

如果 Turbo 已經負責套件相依圖（package graph）與快取，請將其保留在 Turbo 中。Xec 任務可以呼叫 Turbo；若再引入另一套套件相依性排程器，只會產生互相衝突的真實來源（sources of truth）。

## 遠端診斷與維護 {#system-administration}

請使用明確的目標、最小權限帳號與有界限的並行數。在加入變更狀態的操作之前，先建立唯讀的檢查工作流程是一個很好的起點。

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function inspectServer(host: string) {
  const engine = createCallableEngine(new ExecutionEngine());
  const server = engine.ssh({ host, username: 'deploy' });
  try {
    return {
      host,
      node: await server`node --version`.text(),
      disk: await server`df -h`.text(),
    };
  } finally {
    await engine.dispose();
  }
}

console.log(await inspectServer('build.example.com'));
```

此範例假設該主機上已安裝 Node 與 POSIX 的 `df` 工具。選擇 SSH 會改變執行的位置；它並不會讓本機路徑或程式在遠端主機上變得可用。

## 容器與測試環境 {#container-management}

當測試需要擁有一個臨時容器（ephemeral container）或需要在現有容器中執行命令時，Core 會非常實用。若其輔助工具符合需求，請使用[測試](../guides/automation/testing.md)來建立可拋棄式測試裝置（fixtures）。請區分容器的檔案系統與主機的檔案系統，且切勿將應用程式命令與 Docker daemon 管理混為一談。

運作中的應用程式部署仍然需要生命週期擁有者、就緒條件（readiness criteria）與復原原則。單次成功的 `docker exec` 僅是一次狀態觀察。

## CI、發布與代理工作流程 {#cicd-pipelines}

請向開發人員、CI 與代理（agents）公開相同的專案命令。將驗證與狀態檢查保留在操作本身之中，搭配結構化輸入與可檢視的結果。代理不應該為了執行常規發布而自行重組一段未經公布的 shell 命令序列。

正式環境的工作流程應區分準備與啟用階段、識別確切的成品、保留復原輸入，並在重試前核對不確定的遠端效果。這些保證來自工作流程本身的實作，而非將任意命令包裝在名為 `deploy` 的任務中就能達成。

## 何時需要其他擁有者 {#when-not-to-use-xec}

- **基礎設施預期狀態（desired state）：** 請使用佈建與組態管理系統；需要時再從 Xec 編排其公開介面。
- **長期執行的應用程式監管：** 請使用 Omnitron 或平台的服務管理員來處理重啟原則與持久的生命週期擁有權。
- **持久性分散式工作：** 請使用能在行程或機器失敗後記錄並復原工作的排程器。0.12.0 中的 YAML `schedule:` 並不提供此功能。
- **硬即時（hard real-time）或同行程運算：** 請將對時間敏感或資料繁重的工作留在其適當的執行時期中。Xec 可在行程邊界協調它。
- **單純的一次性 shell 命令：** 可能完全不需要額外的工具。

這些邊界並不排除在本機指令碼或應用程式後端中使用 Xec。匯入 Core 與選擇 UI 框架或監管程式並無衝突。

## 效能與安全性 {#performance-considerations}

請分別量測啟動時間、連線建立、命令執行時間與清理耗時。在其擁有者作用域內重用連線、限制並行數，並避免在已驗收的輸入與輸出未變更時重複建置。沒有任何延遲或記憶體數據能一體適用於所有主機與目標。

標籤樣板跳脫保護的是參數建構，而非授權控制。請將專案命令模組與 YAML shell 文字視為程式碼。避免讓憑證出現在參數與診斷資訊中、驗證 SSH 主機金鑰，並限制目標帳號的權限。切勿將指令碼執行或 `--dry-run` 當作安全沙盒。

## 另請參閱 {#see-also}

- [設計專案工作流程](../guides/automation/workflow-design.md)。
- [核心概念](./core-concepts.md)。
- [與其他工具的比較](./comparison.md)。
- [任務功能與已發布版本的限制](../configuration/tasks/overview.md)。
