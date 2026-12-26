---
title: "通道與檔案"
description: "以明確的擁有權與有界清理使用具型別的 PTY、SFTP 串流與連接埠轉發。"
slug: "/zh-tw/docs/ssh/channels-and-files"
locale: "zh-tw"
canonicalId: "ssh/channels-and-files"
canonicalSha256: "df41c98cd07f508a"
---

# 通道與檔案 {#channels-and-files}

命令執行、互動式終端機、檔案傳輸與連接埠轉發共用同一套 SSH 連線實作。請將資源的生命週期保留在擁有它的回呼之內，或明確處置（dispose）回傳的控制代碼（handle）。

## 互動式通道 {#interactive-channels}

`withShell` 會在回呼的生命週期內擁有一個 PTY。請在回傳之前等待遠端通道關閉。請求逾時（request timeout）用於限制開啟階段；應用程式則需另外對取得後通道的使用設定界限：

```typescript
import { once } from 'node:events';
import { SSHClient } from '@xec-sh/ssh';

async function terminalProbe(ssh: SSHClient): Promise<void> {
  const signal = AbortSignal.timeout(10_000);
  await ssh.withShell(async channel => {
    channel.setWindow(40, 120, 0, 0);
    const closed = once(channel, 'close', { signal });
    channel.end('exit\n');
    await closed;
  }, { term: 'xterm-256color' }, { timeoutMs: 5_000, signal });
}
```

當需要由其他擁有者在回呼之外繼續持有通道時，請使用 `requestShell`。通道是一個具型別的雙工串流，支援 stdout、stderr、調整視窗大小（resize）與訊號操作。傳送訊號只是向遠端發出請求，並不代表一定送達或已終止。寫入之前請先掛載 error 與 terminal 監聽器。請求階段的訊號僅能停止開啟動作；完成交接後，通道擁有者必須自行負責其後續生命週期。在範例中，同一個訊號也用於限制等待關閉的時間，且 `withShell` 會在回呼完成（settle）時銷毀通道。

關於終端機應用程式完整的連線與釘選金鑰（pinned-key）範例，請參閱[互動式 SSH](../targets/ssh/interactive-shell.md)。

## SFTP 串流 {#sftp-streams}

請使用 Node 串流組合，讓讀取錯誤、寫入錯誤與背壓（backpressure）都能傳達至同一個擁有者：

```typescript
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { SSHClient } from '@xec-sh/ssh';

async function download(ssh: SSHClient, destination: string): Promise<void> {
  await ssh.withSFTP(async sftp => {
    await pipeline(
      sftp.createReadStream('/srv/export/data.csv'),
      createWriteStream(destination, { flags: 'wx', mode: 0o600 }),
    );
  }, {
    signal: AbortSignal.timeout(60_000),
    operationTimeoutMs: 15_000,
    maxPendingRequests: 32,
  });
}
```

截止時間（deadline）限制總執行時間；SFTP 閒置限制（inactivity limit）則限制停滯的請求。正常的下游背壓不會被視為網路停滯。中斷的下載可能會在本地留下不完整的檔案。若要正式發佈檔案，請先寫入應用程式擁有的暫存檔、加以驗證，再執行應用程式預期的提交（commit）操作。

當回呼式擁有權不便使用時，`requestSFTP` 可提供具型別的回呼／串流介面，呼叫端必須自行結束或銷毀該子系統。工作階段關閉時會結清（settle）所有進行中的操作；遲到的回呼無法重新取得擁有權。

針對小型檔案，`sftp.readFile(path, options, callback)` 預設最多收集 64 MiB。其 `maxBytes` 選項接受 0 到 1 GiB 的整數，並會在開啟檔案前先檢查；超出上限會讓讀取失敗並關閉所擁有的控制代碼。此上限針對的是實際接收的位元組數，而非伺服器回報的檔案大小。較大的檔案請改用串流。傳輸工作執行緒數與區塊大小皆設有上限；失敗的控制代碼操作不會針對路徑進行靜默重試。

## 便利傳輸方法 {#convenience-transfers}

```typescript
import { SSHClient } from '@xec-sh/ssh';

async function transferAssets(ssh: SSHClient): Promise<void> {
  await ssh.putFile('./dist/app.js', '/srv/assets/app.js');
  await ssh.getFile('./downloaded.log', '/srv/log/app.log');
  await ssh.putFiles([
    { local: './dist/index.html', remote: '/srv/assets/index.html' },
    { local: './dist/app.css', remote: '/srv/assets/app.css' },
  ], { concurrency: 2 });
}
```

`putFile` 與 `getFile` 都是**第一個參數為本地路徑**。若要控制單次傳輸的截止時間或 SFTP 准入限制，請在 `withSFTP` 內呼叫它並將該子系統作為第三個參數傳入。第四個參數包含的是傳輸選項，而非子系統生命週期選項。這類傳輸不提供部署交易（transaction）、內容驗證或回滾機制。成功的寫入確認並不保證遠端檔案系統已完成持久化落盤。當伺服器與應用程式有需要時，請使用受支援的 SFTP fsync 擴充功能並檢查其實際結果。

目錄傳輸方法會保留空目錄、不追蹤符號連結或特殊檔案，並在拼接路徑前拒絕不安全的遠端項目名稱。走訪預設最大深度為 64 層與 10,000 個項目（已過濾的項目亦計入）；可透過目錄選項調整這些限制。下載作業在替換目標前會先以私有權限暫存每個檔案、拒絕已存在的符號連結目的端，並檢查觀測到的目錄身分。在操作期間，目的端必須由呼叫端獨占擁有。可攜式檔案系統 API 無法防範其他本地寫入者同時替換上層祖先目錄的競爭狀況；整個目錄並非原子性交易。`mkdir` 直接使用 SFTP，不會退而組建 shell 命令。

## 轉發 {#forwarding}

| API | 擁有權 |
| --- | --- |
| `forwardOut` | 連出（outgoing）TCP 通道，由呼叫端擁有 |
| `forwardOutStreamLocal` | 連出（outgoing）Unix socket 通道 |
| `forwardIn` / `forwardInStreamLocal` | 已獲確認的遠端監聽器，具 `dispose()` 與 `closed` |
| `SSHConnectionPool.tunnel` | 本地端監聽器及其連線租約（lease） |
| `SSHConnectionPool.reverseTunnel` | 專用連線與遠端監聽器擁有權 |

兩個 StreamLocal 方法皆需要相容 OpenSSH 的對端（peer）。在預設的廠商檢查下，對端必須宣告為 OpenSSH 5 或更新版本。對端也必須支援 Unix socket 轉發，並在其伺服器組態中允許此功能。

命令自動化建議優先使用 [Core 的目標綁定通道 API](../targets/ssh/tunneling.md)。連線池的直接轉發方法則需要明確的連線組態。

在 SSH 回應 FIFO 中，遠端監聽器請求沒有應用程式請求 ID。若遺失配置確認（allocation acknowledgement），會使該連線失效並回報未知結果；系統絕不可靜默發出第二次配置請求。關閉遠端監聽器時會等待解除綁定（unbind）確認。遭到拒絕或逾時的解除綁定會保留擁有權，以供後續協調或刻意重試。

## 延伸閱讀 {#see-also}

- [連線與失敗處理](./connections.md)
- [信任與密碼學](./security.md)
- [Core 中的檔案操作](../core/execution-engine/features/file-operations.md)
