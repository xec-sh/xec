---
sidebar_position: 2
sidebar_label: "什麼是 Xec？"
title: "什麼是 Xec？"
description: "用於命令執行、專案 CLI 與維運工作流程的 TypeScript 工具組"
slug: "/zh-tw/docs/introduction/what-is-xec"
locale: "zh-tw"
canonicalId: "introduction/what-is-xec"
canonicalSha256: "a8a1ccc1dfe7f6da"
---

# 什麼是 Xec？ {#what-is-xec}

Xec 是一個用於處理應用程式周邊工作的 TypeScript 工具組，涵蓋腳本、專案命令、終端機介面、編排（orchestration）與發布流程。其 Core 函式庫透過單一 API，即可在本機、透過 SSH、在 Docker 容器內以及在 Kubernetes Pod 中執行命令。

## 它解決的問題 {#the-problem-xec-solves}

維運工作流程往往始於幾行命令，隨著時間推移，逐漸演變出參數處理、多目標執行、輸出解析、檢查與復原等需求。若同時維護分散的 shell 片段、SSH 用戶端與 CI 實作，行為會變得難以審查與重用。

Xec 讓這些工作流程得以保留在一般程式碼中，並賦予其公開的專案介面。同一個函式既能服務命令列操作，也能供自動化呼叫端使用，並具備明確的目標與結果，而非僅供代理程式（agent）使用的專屬程序。

## 依專案需求彈性採用 {#the-xec-solution}

| 層級 | 職責 |
| --- | --- |
| Core 函式庫 | 建構並執行命令；揭露輸出與失敗資訊。 |
| CLI 腳本 | 不需額外的腳本編譯步驟即可執行 TypeScript 自動化程式。 |
| 組態／任務 | 命名環境與可重複執行的專案動作。 |
| 動態命令 | 呈現引數、說明資訊與操作員決策點。 |
| Ops | 組合管線、工作流程、部署與發布操作。 |
| Kit | 提供一致的終端機使用者介面。 |

僅限本機的儲存庫同樣能受益於 Xec 的任務介面與 TypeScript 腳本，並不以具備多個遠端目標為前提。反之，應用程式也可單獨使用 Core，而不必採用 Xec 的組態或 CLI。

## 共用 API 保證什麼——以及不保證什麼 {#core-concepts}

標籤樣板命令（tagged command templates）會針對所選的 shell 為內插值進行跳脫（escape）。執行結果會揭露結束狀態與擷取的輸出。目標配接器（target adapters）將本機、SSH、Docker 與 Kubernetes 的執行統一於共同介面之後。

然而，目標環境本身仍決定了可用的工具、shell 語法、路徑與存取權限。型別無法授權基礎設施變更；單憑結束代碼（exit code）也無法斷定應用程式的就緒狀態或可復原性。此外，從 YAML 載入的 shell 字串屬於受信任的可執行文字，並非標籤樣板 API。

## 其他工具的定位 {#when-should-you-use-xec}

請使用 Xec 來編排已經擁有狀態所有權的工具：以套件建置工具管理建置圖、以佈建系統管理期望的基礎設施，並以如 Omnitron 的服務管理器管理長期執行的處理程序。Xec 的任務執行器並非持久化的分散式排程器，也不是應用程式監管器（supervisor）。

[使用情境指南](./when-to-use.md)說明了各層級分別適合哪些場景。[快速入門](./quick-start.md)則從本機腳本與完整的任務組態開始，無需假設已具備正式環境基礎設施。

## 延伸閱讀 {#see-also}

- [快速入門](./quick-start.md)。
- [核心概念](./core-concepts.md)。
- [套件生態系](./ecosystem.md)。
- [設計專案工作流程](../guides/automation/workflow-design.md)。
