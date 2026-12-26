---
sidebar_position: 3
sidebar_label: "設計理念"
title: "設計理念與原則"
description: "決定哪些邏輯該放在測試、任務或命令中，以及如何處理執行失敗。"
slug: "/zh-tw/docs/introduction/philosophy"
locale: "zh-tw"
canonicalId: "introduction/philosophy"
canonicalSha256: "37defeb11d789f73"
---

# 設計理念與原則 {#philosophy--design-principles}

某家商店接受免費試用品，但會拒絕小數點以下的分幣金額。這條規則應該放在哪裡？請放在目錄（catalog）測試中。透過 Xec 任務（task）為該測試賦予一個穩定的名稱。如此一來，開發人員與 CI 現在都可以執行 `xec run check`，而不必重新實作這條規則。

## 核心理念 {#core-philosophy}

### 一次撰寫，隨處執行 {#write-once-execute-anywhere}

Xec 為本地、SSH、Docker 與 Kubernetes 命令提供了一致的執行 API。目標環境仍然決定了有哪些程式、檔案與權限可用。若要重現結果，請將相同的輸入與工具帶往每個目的地。

## 設計原則 {#design-principles}

### 1. 從小處著手 {#1-simplicity-without-sacrifice}

一個帶有單一 `command` 的具名任務，就足以執行測試。當下一個動作取決於執行結果時，再引入 TypeScript。

### 2. 將資料與命令分離 {#2-safety-by-default}

對於檔案名稱等值，請使用引數陣列。在將檔案傳遞給程式之前，先檢查呼叫端是否有權選取這些檔案。

### 3. 組合現有工具 {#3-composability}

讓測試執行器回報斷言結果，讓建置工具排序套件相依性。Xec 負責協調跨越這些邊界的操作。

### 4. 讓執行結果可重現 {#4-predictable-behavior}

將任務、測試與 lockfile 一同提交至版本控制。明確記錄工作目錄與所需的執行時期。

### 5. 清楚指示下一步 {#5-developer-ergonomics}

明確指出失敗的規則與受影響的項目。「Invalid price for mug」能讓目錄編輯者立刻知道該檢查哪裡。

### 6. 按需增添能力 {#6-progressive-enhancement}

當商店新增第二個目錄時，為任務加入參數。當呼叫端需要專屬旗標與說明文件時，再新增[自訂命令](../commands/custom/creating-commands.md)。

### 7. 遇到必要失敗時立即停止 {#7-fail-fast-fail-clearly}

目錄檢查失敗必須阻止發布。選用性報告則可採取不同策略。請在呼叫端清楚呈現這項選擇。

### 8. 清理自有資源 {#8-resource-management}

取得資源時同時註冊清理邏輯。待自行建立的引擎所屬命令結算後再將其關閉；共享的引擎則交由其擁有者管理。

### 9. 重複使用公開介面 {#9-extensibility}

使用 [Kit](../kit/index.md) 建構終端機選擇器，並使用 [Ops](../ops/pipeline.md) 處理相依步驟。將專案專屬的決策保留在專案內部。

### 10. 先量測再加入平行處理 {#10-performance-consciousness}

先量測各項檢查的耗時。僅在記憶體充足且輸出路徑彼此獨立的情況下，才將獨立的檢查一併執行。

## Xec 的實踐方式 {#the-xec-way}

### 選擇可執行檔 {#think-in-commands-not-apis}

[第一個自動化任務](../guides/automation/first-automation.md)使用了任務組態。當現有的 Node 應用程式需要執行同一份測試時，它可以直接呼叫 Core。以下獨立範例是在已安裝 `@xec-sh/core` 的專案根目錄中執行。

```typescript
import { $ } from '@xec-sh/core';

try {
  const result = await $.execute({
    command: process.execPath,
    args: ['--test', 'test/catalog.test.mjs'],
    shell: false,
  });
  process.stdout.write(result.stdout);
} finally {
  await $.dispose();
}
```

### 一次組合一個操作 {#compose-dont-complicate}

此範例使用當前的 Node 可執行檔與相同的測試檔案。商業規則只有單一實作。

### 瞭解預設行為 {#trust-the-defaults}

預設情況下，非零結束代碼會拒絕該命令。當呼叫端要求必須成功時，讓該拒絕繼續向外傳播即可。

### 明確處理預期的結束狀態 {#handle-errors-explicitly}

如果某個工具在文件中將非零狀態定義為預期的回應，請使用 `.nothrow()` 並檢查結果。其他類型的失敗則應分開處理。請參閱[錯誤處理](../core/execution-engine/features/error-handling.md)。

### 檢查型別與行為 {#leverage-type-safety}

TypeScript 可以檢查您傳遞給 Core 的選項。請針對已知的失敗情境執行命令，以測試您圍繞它所建立的處理策略。

## 常見錯誤 {#anti-patterns-to-avoid}

### 讓兩個工具負責相同工作 {#dont-fight-the-abstraction}

如果 CI 重複撰寫任務中的命令，本地端的修正可能會讓 CI 落後脫節。請讓 CI 直接呼叫該任務。

### 遺失失敗狀態 {#dont-ignore-errors}

一個只記錄日誌就回傳的 `catch` 區塊，可能會讓發布作業在檢查失敗後依然繼續。加入內容資訊時，請務必保留原有的失敗狀態。

### 過早開始清理 {#dont-assume-synchronous-behavior}

被拒絕的 Promise 可能會讓其他工作仍在背景執行。在刪除工作區之前，請等待所有寫入者結算完成。

### 信任任意輸入 {#dont-bypass-security-features}

即使沒有透過 shell 執行，程式仍可能將以 `-` 開頭的檔案名稱視為選項旗標。請驗證輸入值，並在可執行檔支援的情況下使用選項結束標記（end-of-options marker）。

## 總結 {#conclusion}

從一個[可運作的檢查](../guides/automation/first-automation.md)開始。使用[工作流程設計指南](../guides/automation/workflow-design.md)來決定何時該新增目標、建置圖或部署步驟。
