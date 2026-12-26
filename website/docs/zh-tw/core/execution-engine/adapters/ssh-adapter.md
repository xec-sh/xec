---
title: "SSH 配接器"
description: "Xec SSH API、其擁有權規則以及完整使用指南連結。"
slug: "/zh-tw/docs/core/execution-engine/adapters/ssh-adapter"
locale: "zh-tw"
canonicalId: "core/execution-engine/adapters/ssh-adapter"
canonicalSha256: "ca5af09f43ea8d07"
---

# SSH 配接器 {#ssh-adapter}

使用 SSH 目標來執行命令、傳輸檔案與建立通道（tunnel）。配接器負責命令組合、輸出傳遞與執行結果；`@xec-sh/ssh` 則負責主機信任驗證、連線池與通道生命週期。已發布的 0.13.0 版本邊界已將重複的底層機制從 Core 移除。

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'app.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote.cd('/srv/app').timeout('30s')`./check-health`;
await remote.uploadDirectory('./dist', '/srv/app/candidate', { concurrency: 4 });
await remote.downloadDirectory('/srv/app/reports', './reports', { operationTimeoutMs: 30_000 });
```

| API | 擁有權與結果 |
| --- | --- |
| `$.ssh(target)` | 可呼叫的目標內容（context）；組態方法會保留目標與 SSH 輔助函式。 |
| `uploadFile`、`downloadFile` | 具備取消支援、閒置時間限制與連線池租約保留的 SFTP 傳輸。 |
| `uploadDirectory`、`downloadDirectory` | 受限並行數量的目錄複製，包含隱藏檔與空目錄；傳輸不完整時會拒絕完成。 |
| `tunnel`、`reverseTunnel` | 具備明確目標、關閉確認、`closed` Promise 與連線租約保留的通道轉發。 |
| 來自 `@xec-sh/ssh` 的 `SSHClient` | 用於操作通道、SFTP、自訂驗證、子系統與轉發的進階用戶端。 |
| `SSHAgent`、`SSHChannel`、`SFTPClient` | 公開的 Xec 合約介面；不需額外依賴其他傳輸型別套件。 |

遭到中斷的命令可能會處於結果未知的狀態。Xec 會回報該狀況，而不會自動重播命令。檔案傳輸中斷則可能在目的地留下不完整的檔案。在設計復原邏輯之前，請先參閱[可靠性與擁有權](../../../targets/ssh/reliability.md)。

- [目標概觀](../../../targets/ssh/overview.md)：命令、檔案操作與事件。
- [連線組態](../../../targets/ssh/connection-config.md)：連線池生命週期與逾時設定。
- [驗證機制](../../../targets/ssh/authentication.md)：金鑰、代理程式與主機驗證。
- [互動式 Shell](../../../targets/ssh/interactive-shell.md)：PTY、視窗大小調整與取消操作。
- [通道轉發](../../../targets/ssh/tunneling.md)：本地與反向埠轉發。
- [批次操作](../../../targets/ssh/batch-operations.md)：多目標執行與並行控制。
- [Sudo 安全性](../../../targets/ssh/sudo-security.md)：權限提升與憑證傳遞。
