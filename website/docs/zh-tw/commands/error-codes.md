---
title: "錯誤碼"
description: "用來識別失敗類型的錯誤碼"
slug: "/zh-tw/docs/commands/error-codes"
locale: "zh-tw"
canonicalId: "commands/error-codes"
canonicalSha256: "f1389dd64216a4cb"
---

# 錯誤碼 {#error-codes}

每次失敗都會附帶一個 `code`。這是腳本或代理人應該比對的欄位：錯誤訊息是寫給人看的，內容可能會重新調整措辭；錯誤碼則是一項穩定的承諾。

```bash
xec on hosts.web-1 "systemctl restart nginx" -o json
```

```json
{
  "error": true,
  "code": "CONNECTION_FAILED",
  "message": "…",
  "type": "EnhancedConnectionError"
}
```

錯誤文件會輸出至 **stderr**，失敗時 stdout 會維持空白，因此將 stdout 重新導向至檔案的呼叫端絕不會在檔案中讀到一半的診斷訊息。

## 為何使用文字而非數字 {#why-words-and-not-numbers}

`XE0417` 需要對照開啟另一個視窗的文件才能看懂意義；`CONNECTION_FAILED` 則不需要。錯誤碼被直接閱讀的次數遠多於查表的次數，將可讀的文字改名為數字會讓所有既有的比對邏輯失效，卻毫無益處。

作業系統的錯誤編號（如 `ENOENT`、`EACCES`、`ECONNREFUSED`、`ETIMEDOUT`）會原封不動地透傳，而不進行轉譯。它們早已是每位維運人員與每種程式語言都熟知的詞彙。

## 錯誤碼一覽 {#the-codes}

| 錯誤碼 | 意義 |
|---|---|
| `USER_ERROR` | 指令被要求執行無法完成的操作；訊息內容即為完整說明。 |
| `VALIDATION_ERROR` | 選項或參數不符合指令可接受的結構。 |
| `CONFIG_ERROR` | 專案組態遺失、無法讀取，或描述了不可能達成的設定。 |
| `RESOURCE_NOT_FOUND` | 指定的目標、任務或檔案不存在。 |
| `COMMAND_FAILED` | 指令已在目標上執行，但以非零狀態結束。 |
| `TIMEOUT_ERROR` | 時間耗盡時指令仍在執行中。 |
| `MAX_BUFFER_EXCEEDED` | 指令產生的輸出超過緩衝區上限；請改用串流方式讀取。 |
| `OPERATION_FAILED` | 此工具自身執行的操作（例如複製、檔案傳輸）未能完成。 |
| `CONNECTION_FAILED` | 無法連上目標，或連線遭拒絕。 |
| `ADAPTER_ERROR` | 此類型目標的配接器無法完成請求。 |
| `DOCKER_ERROR` | Docker 拒絕了該操作，或無法連線至背景守護程序。 |
| `KUBERNETES_ERROR` | 叢集拒絕了該操作，或 kubectl 無法連線至叢集。 |
| `NETWORK_ERROR` | 網路操作因配接器無法分類的原因而失敗。 |
| `CONTEXT_ERROR` | 目標指定了不存在的叢集 context 或 kubeconfig。 |
| `TASK_ERROR` | 已組態的任務失敗，或其定義方式無法執行。 |
| `RECIPE_ERROR` | 秘訣（recipe）失敗，或其定義方式無法執行。 |
| `MODULE_ERROR` | 無法載入腳本或模組。 |
| `FILESYSTEM_ERROR` | 檔案操作失敗，且沒有更具體的錯誤碼可分類。 |
| `SECRET_NOT_FOUND` | 該名稱下未儲存任何機密資料（secret）。 |
| `GET_ERROR` | 機密資料存在，但無法從儲存區讀取。 |
| `SET_ERROR` | 無法將機密資料寫入儲存區。 |
| `DELETE_ERROR` | 無法從儲存區移除機密資料。 |
| `LIST_ERROR` | 無法列舉儲存區內容。 |
| `DECRYPTION_FAILED` | 找到該筆記錄但無法解密；密語（passphrase）或執行機器與原先不同。 |
| `STORAGE_ACCESS_ERROR` | 機密資料儲存目錄無法讀取或寫入。 |
| `GIT_OPERATION_FAILED` | Git 機密資料提供者無法完成 Git 操作。 |
| `TEAM_MEMBER_NOT_FOUND` | 該名稱下未註冊任何團隊成員。 |
| `UNKNOWN_ERROR` | 無法辨識的失敗類型；僅能透過訊息與（搭配 --verbose 時的）堆疊追蹤判斷。 |
## 結束碼 {#exit-codes}

錯誤碼用來識別「*發生了什麼*失敗」；結束狀態（exit status）則只說明是否成功。兩者刻意區分——Shell 可以依據結束狀態採取行動，而程式則能依據錯誤碼處理。

- `0`：成功。
- 當操作直接揭露子指令的失敗時（包含單一目標的 `on`/`in` 執行），會保留該子指令有效的非零結束狀態。
- 具型別的 Ops 錯誤對應至 `2`–`9`；檔案系統的系統錯誤對應至 `10`–`13`。
- `130` / `143`：收到 `SIGINT` / `SIGTERM` 並在清理完成後取消結束。
- `1`：其他未分類的失敗。

請參閱[完整對照表](cli-reference.md#exit-codes)。錯誤識別碼與程序結束碼是兩份獨立的契約；例如 `KUBERNETES_ERROR` 本身並非數值狀態碼。

## 新增錯誤碼 {#adding-a-code}

錯誤碼是一項承諾，因此清單受到嚴格鎖定：只要有任何錯誤碼被移除、兩個錯誤碼描述相同概念，或原始碼發出目錄中未記載的錯誤碼，`error-codes.test.ts` 就會失敗。凡是呼叫端看得到的錯誤碼，都可能成為其比對的依據。
