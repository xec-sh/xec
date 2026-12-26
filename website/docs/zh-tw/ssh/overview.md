---
title: "SSH 函式庫"
description: "獨立於 Xec 命令執行之外，使用 @xec-sh/ssh 進行強型別連線、通道、SFTP 與轉發操作。"
slug: "/zh-tw/docs/ssh/overview"
locale: "zh-tw"
canonicalId: "ssh/overview"
canonicalSha256: "0acf72fb7148b98e"
---

# SSH 函式庫 {#ssh-library}

`@xec-sh/ssh` 是 Xec Core 所使用的連線與協定層。當您要建構終端機、檔案管理員、傳輸服務或其他需要直接擁有 SSH 通道的應用程式時，請使用此函式庫。若是命令自動化作業，請改用 [SSH 目標](../targets/ssh/overview.md)：Core 會額外提供引數跳脫、工作目錄、環境變數、sudo 原則以及統一的執行結果格式。

**版本可用性：** `@xec-sh/ssh` 自 Xec 0.13.0 起發佈。使用本指南時請釘選該版本或更新版本。Xec 0.12.0 並未包含此 SSH 套件。

## 從單一連線開始 {#start-with-one-connection}

以下範例使用已完成設定 socket 的代理程式（agent）。請先在 `~/.ssh/known_hosts` 中預置經過獨立驗證的伺服器金鑰。

```typescript
import { SSHClient } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const ssh = await new SSHClient().connect({
  host: 'build.example.net',
  username: 'builder',
  agent,
  hostKeyChecking: 'strict',
  readyTimeout: 10_000,
});

try {
  const result = await ssh.exec('uname -s', {
    signal: AbortSignal.timeout(10_000),
    maxBuffer: 64 * 1024,
  });
  if (result.code !== 0) throw new Error('The remote command did not exit successfully');
  process.stdout.write(result.stdout);
} finally {
  ssh.dispose();
}
```

`exec` 接受由遠端伺服器解譯的完整命令字串，它不會對安插進該字串中的任意文字進行跳脫處理。動態引數建議優先使用 Core 的標籤樣板。回傳的輸出會保留空白字元。遠端非零結束代碼會作為結果回傳；若遺失完成確認訊息，則會以明確的未知結果（unknown-outcome）錯誤拒絕。

## 選擇對應的 API {#choose-the-owning-api}

| 需求 | 公開進入點 |
| --- | --- |
| 使用已引號處理的引數與統一結果執行命令 | 來自 `@xec-sh/core` 的 `$` |
| 擁有連線及其通道 | 來自 `@xec-sh/ssh` 的 `SSHClient` |
| 以有上限容量共用已驗證的連線 | `SSHConnectionPool` |
| 在不建立連線的情況下檢查金鑰 | `SSHKeyValidator` |
| 檢查或維護明確的主機信任 | `KnownHostsVerifier` 與 `sshHostFingerprint` |
| 實作由應用程式控制的簽章機制 | `SSHAgent` |
| 編排部署與可恢復的工作流程 | `@xec-sh/ops` |

此套件負責驗證、主機信任、多工傳輸（multiplexing）、通道數量限制、SFTP、轉發以及傳輸層清理。Core 直接使用這套實作，而非另外維護第二個連線池或協定包裝層。協定內部實作並未提供公開套件匯出。

## 執行階段合約 {#runtime-contract}

Node.js 最低版本需求為 20.19.0。實作採用 ESM 與標準 `node:crypto`、`node:net`、`node:fs` 及 `node:stream` API，不包含任何 C++ 原生擴充模組、NAN 相依套件、WASM 密碼學或安裝時期編譯步驟。

Bun 與 Deno 使用其各自的 Node 相容性 API，針對所採用的發佈版本仍須經過互通性驗證。演算法的可用性是根據實際執行階段能力偵測而得，而非依據版本號碼推斷。若某項能力缺失，僅會從協商中移除該演算法，不會自動降級選用較弱的替代方案。

這是一個用戶端函式庫。它不提供 SSH 伺服器、不會重現 OpenSSH 的組態檔解譯器，也不實作瀏覽器端的 SSH 傳輸層。內部實作測試並不構成對所有作業系統或伺服器的認證。

## 延伸閱讀 {#see-also}

- [連線與失敗處理](./connections.md)
- [通道與檔案](./channels-and-files.md)
- [信任與密碼學](./security.md)
- [與 ssh2 的比較與遷移](./comparison.md)
