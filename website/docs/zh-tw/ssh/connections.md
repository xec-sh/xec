---
title: "連線與失敗處理"
description: "在不重播不確定操作的原則下，管理 SSH 連線租借、取消機制與遠端結果。"
slug: "/zh-tw/docs/ssh/connections"
locale: "zh-tw"
canonicalId: "ssh/connections"
canonicalSha256: "95d4e8940bfb879f"
---

# 連線與失敗處理 {#connections-and-failures}

成功建立連線僅代表已確立經身分驗證的傳輸通道，並不代表後續命令具備交易性（transactional）。請明確區分連線失敗、明確的遠端失敗，以及未收到回應的狀況。

## 連線所有權 {#connection-ownership}

每個 `SSHClient` 皆擁有單一傳輸連線。並行呼叫 `connect` 或取代使用中的連線都會被拒絕。完成後請呼叫 `dispose()`；它會啟動優雅的本機關閉程序，並搭配有上限的強制清理。處置連線（disposal）並非遠端處理程序已停止的證明。

當多個獨立操作需要重複使用已驗證的連線時，請使用連線集區（pool）：

```typescript
import { SSHConnectionPool } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const pool = new SSHConnectionPool({ maxConnections: 4 });
try {
  const lease = await pool.acquire({
    host: 'build.example.net',
    username: 'builder',
    agent,
    hostKeyChecking: 'strict',
  }, { signal: AbortSignal.timeout(10_000) });
  try {
    const result = await lease.client.exec('uname -s');
    if (result.code !== 0) throw new Error('Remote inspection failed');
    process.stdout.write(result.stdout);
  } catch (error) {
    lease.markFailed();
    throw error;
  } finally {
    lease.release();
  }
} finally {
  await pool.dispose();
}
```

租借（lease）具備冪等性（idempotent）的 `release()`：重複呼叫兩次不會釋放其他借用者的所有權。集區容量計算包含正在建立中的連線。連線汰除會等待目前使用中的借用者；閒置清理不會中斷其工作。當所有容量均處於使用中或已保留，且沒有相符連線可重用時，`acquire` 會以 `ENOBUFS` 拒絕；它不會驅逐作用中的租借，也不會在無上限的全域佇列中等待。明確呼叫 `pool.dispose()` 會終止集區內剩餘的連線與通道（tunnels），因此請在處置集區前先等待作用中的操作結束。

集區識別碼涵蓋驗證方式與信任政策，包含回呼函式識別、演算法與私鑰位元組。因此，輪替金鑰檔案後，不會借用到使用舊金鑰內容驗證的連線。外部傳入的 socket 屬於獨佔使用。在再次借出快取連線前，集區會重新檢查當下的主機信任政策；既有的作用中操作則不會被追溯撤銷。

## 期限與取消機制 {#deadlines-and-cancellation}

| 邊界 | 控制項 | 意義 |
| --- | --- | --- |
| 連線與主機驗證 | `readyTimeout`、連線 `signal` | 限制連線建立與等待驗證器的時間 |
| 排隊或執行中的命令 | `exec(..., { signal })` | 取消排隊進入或已擁有的通道 |
| 命令請求確認 | `channelOpenTimeoutMs` | 限制伺服器接受請求的等待時間 |
| Shell、子系統或轉發請求 | `timeoutMs`、`signal` | 限制開啟時間並安全處理延遲回應 |
| SFTP 活動 | `operationTimeoutMs` | 限制無活動逾時；進度更新會重設期限 |
| SFTP 准入控制 | `maxPendingRequests` | 限制未完成的請求與串流數量 |

確認期限（acknowledgement deadline）並非命令執行時間上限。請搭配 `AbortSignal` 設定所需的命令執行期限。在命令派送（dispatch）前取消會回報 `ABORT_ERR`；在派送後失去完成證據則會回報 `SSHOutcomeUnknownError`。關閉本機通道無法證明遠端寫入或處理程序已被復原取消。

## 明確處理執行結果 {#handle-outcomes-explicitly}

```typescript
import { SSHClient, SSHOutcomeUnknownError, SSHOutputLimitError } from '@xec-sh/ssh';

async function inspectHost(ssh: SSHClient): Promise<string> {
  try {
    const result = await ssh.exec('uname -s', {
      signal: AbortSignal.timeout(10_000),
      maxBuffer: 64 * 1024,
    });
    if (result.code !== 0) throw new Error('Remote inspection failed');
    return result.stdout;
  } catch (error) {
    if (error instanceof SSHOutcomeUnknownError || error instanceof SSHOutputLimitError) {
      // Reconcile the operation with its application before deciding to retry.
      console.error('Remote completion is unconfirmed', { code: error.code });
    }
    throw error;
  }
}
```

`SSHError.code` 為機器可讀的錯誤代碼。`SSHOutcomeUnknownError` 帶有 `outcome: 'unknown'` 並保留其原因。`SSHOutputLimitError` 同樣帶有未知結果、串流與位元組上限，以及有界的部分 stdout/stderr。請將部分輸出視為應用程式資料：其中可能包含機密資訊，不應放入未受限制的診斷紀錄中。

連線集區可針對連線建立階段的 `ECONNRESET` 與 `EPIPE` 失敗進行重試。預設為額外嘗試三次、間隔一秒；可透過 `autoReconnect`、`maxReconnectAttempts` 與 `reconnectDelay` 進行組態設定。集區絕不會重播已派送的命令。身分驗證遭拒、主機金鑰遭拒與取消操作均不屬於可自動重試的暫時性權限失敗。

## 資源限制 {#resource-limits}

預設情況下，用戶端允許同時開啟八個命令通道（command channels），以及最多 256 個等待中的請求。在此版本中，這些命令准入限制為固定值；其他通道類型亦會消耗伺服器的工作階段（session）容量。命令輸出保留上限預設為每個串流 10 MiB。請求開啟期限預設為 15 秒；SFTP 無活動逾時預設為 30 秒，每個子系統最多支援 256 個待處理請求與串流。針對大型輸出，請使用停用保留機制的串流模式，並保持下游背壓（backpressure）運作正常。

連線集區預設最多十條連線、五分鐘閒置存留期與一小時最大存留期。這些屬於准入與重用政策，而非遠端處理程序的執行期限。將存留期設為零只會停用該項特定的過期機制，不會停用容量限制。

## 延伸閱讀 {#see-also}

- [信任與密碼學](./security.md)
- [通道與檔案](./channels-and-files.md)
- [核心錯誤處理](../core/execution-engine/features/error-handling.md)
- [SSH 目標可靠性](../targets/ssh/reliability.md)
