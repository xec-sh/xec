---
title: "與 ssh2 的比較"
description: "基於實證對 @xec-sh/ssh 與 ssh2 1.17.0 進行比較，涵蓋安全性修復、API 變更與刻意設計的限制。"
slug: "/zh-tw/docs/ssh/comparison"
locale: "zh-tw"
canonicalId: "ssh/comparison"
canonicalSha256: "9d5d07f6483f149a"
---

# 與 ssh2 的比較 {#compared-with-ssh2}

`@xec-sh/ssh` 的私有協定線纜層實作衍生自 [ssh2 1.17.0](https://github.com/mscdex/ssh2/tree/v1.17.0)。
它將該協定系譜與先前在 Xec Core 內部維護的連線、信任、串流與擁有權機制結合在一起。高階用戶端也保留了來自 [node-ssh 系譜](https://github.com/steelbrain/node-ssh) 的 MIT 授權歸屬標示。

以下比較針對該固定版本的上游釋出與 Xec 開發中的 0.13.0 原始碼。它並不主張上游專案已停止維護、之後的每個上游提交都具有相同缺陷，或是 Xec 可作為無痛直接替換品（drop-in replacement）。
[PROVENANCE.json](https://github.com/xec-sh/xec/blob/main/packages/ssh/PROVENANCE.json) 記錄了原始碼與經審閱的修補系譜；上游授權聲明亦完整保留於套件中。

## 架構差異 {#architectural-differences}

| 面向 | ssh2 1.17.0 | @xec-sh/ssh |
| --- | --- | --- |
| 範疇 | 用戶端、伺服器與輔助代理程式 | 用戶端連線、通道、SFTP、連線池與連接埠轉送 |
| 公開 API | 事件／回呼式傳輸 API；外部維護的 TypeScript 宣告檔 | ESM、自有 TypeScript 契約、Promise 操作與具型別的串流 |
| 主機信任 | 由呼叫端自行提供驗證原則 | 預設採用嚴格 `known_hosts`；支援明確指定指紋或自訂驗證器 |
| 連線管理 | 由呼叫端自行管理重用與淘汰 | 租約（lease）、容量保留、即時信任狀態與金鑰身分綁定 |
| 遠端效果 | 由應用程式自行解讀傳輸事件 | 明確回報不明結果（unknown outcome）；禁止自動重播指令 |
| 加密發佈 | 選用性原生繫結（native bindings）與 JavaScript 實作路徑 | 執行時期原生加密；自有 OpenSSH 金鑰衍生；無原生附加元件或安裝編譯 |
| 演算法 | 包含相容性演算法與壓縮 | 嚴格受限且經能力檢查的原則；請參閱[協商原則](./security.md#negotiation) |
| 整合方式 | 取用端需自行建置擁有權管理層 | Core 將 SSH 機制委派給同一個獨立套件 |

上游本身已提供真實的 SSH 多工（multiplexing）、PTY、SFTP、轉送與背壓（backpressure）控制。這些能力皆是繼承並調適而來，而非本分支的原創發明。真正的改變在於它們的擁有權歸屬、支援原則、公開契約與品質驗證。請參閱上游的 [API 文件](https://github.com/mscdex/ssh2/tree/v1.17.0#api) 與[密碼學實作](https://github.com/mscdex/ssh2/blob/v1.17.0/lib/protocol/crypto.js)。

## 具體修復與檢查項目 {#concrete-fixes-and-checks}

下列案例皆具備專屬的迴歸測試基準（regression oracle）。上游的問題回報只是背景脈絡；通過檢查必須實際驗證候選套件的真實實作。

| 邊界 | 所處理的失敗情境 | 必要行為 |
| --- | --- | --- |
| 開啟通道 | 零封包大小可能導致傳送無法推進（[1504](https://github.com/mscdex/ssh2/issues/1504)） | 拒絕對方傳來的無效通道參數 |
| 接收額度 | 過量資料可能使視窗值變成負數（[1505](https://github.com/mscdex/ssh2/issues/1505)） | 在傳遞前拒絕超額位元組；保留有效額度 |
| 傳送額度 | 視窗調整可能溢位協定範圍 | 拒絕溢位；不得膨脹可用額度 |
| 暫駐寫入 | 關閉通道可能讓佇列中的寫入器持續處於未決狀態（[1509](https://github.com/mscdex/ssh2/pull/1509)） | 在通道終止關閉時結算所有自有寫入操作 |
| 封包加密 | 巢狀寫入可能重複使用可變的 nonce 狀態（[1523](https://github.com/mscdex/ssh2/pull/1523)） | 在執行回呼前先保留 nonce／計數器狀態 |
| SFTP 關閉 | 由伺服器主動關閉時可能缺少確認回應（[1522](https://github.com/mscdex/ssh2/issues/1522)） | 回應一次並結算所有待處理操作 |
| SFTP 串流 | 待處理的 OPEN/CLOSE 與取消操作可能使控制代碼（handle）處於未決狀態 | 保留確認回應與清理擁有權 |
| 主機信任 | 快取決策、已撤銷項目與首次使用（first-use）競爭條件 | 讀取即時撤銷狀態；序列化並確認首次使用寫入 |
| 主機模式 | 回溯型正規表示式可能獨佔 CPU | 有界限的萬用字元比對 |
| 金鑰解碼 | 外觀像 PEM 的文字可能被誤判為有效金鑰 | 解碼並驗證實際的金鑰內容 |
| 代理程式簽章 | 超大框架（frame）或回傳演算法不符 | 限制輸入大小並驗證簽章契約 |
| 派送執行 | 遺失完成通知可能被誤判為安全失敗 | 回報不明結果並禁止盲目重播 |

並非每一列都是上游的缺陷。主機信任、連線租約、金鑰檔案存取與結果分類也修正或整合了 Xec 先前的包裝層。在評估來源出處與影響範圍時，區分這一點非常重要。

## 刻意設計的相容性變更 {#intentional-compatibility-changes}

本套件不提供公開的 `Server`、`HTTPAgent`、`HTTPSAgent`、Pageant 橋接或 Cygwin 橋接。它也不保留舊版 Node 相容分支、PuTTY PPK、SHA1 簽章、DSA、CBC/RC4 或壓縮功能。線纜引擎（wire engine）也沒有對外的公開匯入路徑。

部分上游的私有協定檔案仍保留為 JavaScript；公開 API 宣告則以 TypeScript 維護。此套件並不宣稱為完全的 TypeScript 重寫。它沒有任何外部 npm 執行時期相依套件。原生的 IEEE-P1363 簽章移除了對 ASN.1 的相依；精簡且標註出處的 OpenSSH bcrypt 實作則使用原生 SHA512 而非 TweetNaCl。繼承自上游的原始碼皆完整記錄在授權與出處檔案中。

若伺服器強制要求已被移除的演算法，協商將會失敗。請修正該伺服器的原則，或改選另一個經過明確核准的用戶端；系統不會提供靜默的相容性退回機制。

## 遷移應用程式 {#migrating-an-application}

| 先前用法 | 目前 API |
| --- | --- |
| `new ssh2.Client()` 與 `ready` 回呼 | `await new SSHClient().connect(config)` |
| 來自 `@xec-sh/core/ssh` 的 Xec `NodeSSH` | 來自 `@xec-sh/ssh` 的 `SSHClient` |
| `execCommand(command)` | `exec(command, options)` |
| 底層 `cwd` 或 argv 字串拼接 | Core `$.ssh(target).cd(path)` 與標籤樣板字串（tagged templates） |
| 原始傳輸控制代碼 | 具型別的通道／子系統／轉送方法 |
| 每個應用程式自行維護的連線對應表 | `SSHConnectionPool` 與明確的租約 |
| 僅限根目錄的 pnpm patch | 自有原始碼與正常發佈的 SSH 套件封存檔 |
| 斷線後推論為成功 | 檢查結果、協調遠端狀態後再做決定 |

自訂的主機驗證器（host verifier）會接收原始金鑰位元組，並傳回布林值或 Promise。雜湊演算法選擇與傳輸回呼多載（overload）已被移除。切勿為了圖方便而移植 `hostVerifier: () => true`：請預先配置已知主機（known hosts）或經過獨立驗證的金鑰指紋（pin）。

在沒有可比較的實際量測數據前，本文件不對傳輸吞吐量或啟動速度作出任何優越性主張。減少擁有權層級與免除原生安裝編譯屬於結構性變更；實際延遲取決於執行時期環境、伺服器與工作負載。

## 驗證邊界 {#verification-boundaries}

原始碼中包含原生加密／金鑰／代理程式／協定測試、獨立的 ssh2 伺服器測試夾具、連線與取消迴歸測試，以及已打包取用端測試閘門（packed-consumer gate）。後者必須安裝實際即將發佈的 Core 與 SSH 套件封存檔，而非重新打包未經檢驗的變體。

執行時期互通性檢查與原始碼測試並不能取代 Linux/Windows CI 或已安裝成品的驗收。一次通過的發佈閘門僅能為該確切位元組與測試情境背書，並不代表涵蓋所有可能的對端（peer）或生產環境機群。

## 延伸閱讀 {#see-also}

- [SSH 函式庫](./overview.md)
- [信任與密碼學](./security.md)
- [通道與檔案](./channels-and-files.md)
- [經驗證的發佈流程](../ops/release.md)
