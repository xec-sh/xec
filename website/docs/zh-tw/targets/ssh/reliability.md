---
sidebar_position: 8
title: "SSH 可靠性與所有權"
description: "Xec 負責管理連線原則、有限操作與明確的失敗回報。"
slug: "/zh-tw/docs/targets/ssh/reliability"
locale: "zh-tw"
canonicalId: "targets/ssh/reliability"
canonicalSha256: "bc489996c07a4235"
---

# SSH 可靠性與所有權 {#ssh-reliability-and-ownership}

針對目標導向的操作請使用 `@xec-sh/core`，而當應用程式需要互動式通道或完整的 SFTP 用戶端時，請使用 `@xec-sh/ssh`。公開型別、驗證配接器與操作生命週期皆由 Xec 擁有。應用程式直接匯入所擁有的 SSH 套件及其契約；其私有協定衍生自 ssh2。不需要系統 SSH 執行檔或額外的傳輸型別。本頁說明已發布的 0.13.0 API。

## 命令與不確定的結果 {#commands-and-uncertain-outcomes}

成功的命令必須具有結束狀態（exit status）或訊號，並完成通道傳遞。若通道在未取得上述任一資訊的情況下關閉，將會以 `EXECUTION_OUTCOME_UNKNOWN`、`kind: 'outcome-unknown'` 及 `recoverable: false` 失敗。在命令分派後若連線或確認訊息（acknowledgement）遺失，亦適用相同規則。配接器與 `.retry()` 皆不會重試該操作。這可避免僅因回覆遺失而重複執行部署或資料庫變更。

建立連線在分派之前可以重試。明確的通道開啟拒絕（channel-open refusal）可在有限預算內重試，因為命令尚未開始執行。一旦執行可能已經開始，復原程序必須檢查其產生的影響，或使用應用程式層級的操作 ID 與持久性收據（durable receipt）。

`SSHClient.exec` 預設將每個串流保留的輸出限制為 10 MiB。可設定 `maxBuffer`，或搭配串流消費者使用 `collectStdout: false` / `collectStderr: false`。UTF-8 輸出會在封包組裝完成後解碼；`Buffer` 輸入則會保留其原始位元組。`AbortSignal` 會同時取消已排隊與正在執行中的作業。但它無法保證遠端處理程序或其子處理程序已經終止。

## 受管理的檔案傳輸 {#managed-file-transfers}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'storage.example.com', username: 'deploy', hostKeyChecking: 'strict' });
const controller = new AbortController();
await remote.downloadDirectory('/srv/assets', './assets', {
  signal: controller.signal,
  timeoutMs: 15_000,
  operationTimeoutMs: 30_000,
  maxPendingRequests: 64,
  concurrency: 4,
  validate: path => !path.endsWith('.tmp'),
});
```

相同的請求選項適用於 `uploadFile`、`downloadFile` 與 `uploadDirectory`。`timeoutMs` 限制開啟子系統的時間；`operationTimeoutMs` 則衡量請求的非作用中（inactivity）時間。傳輸進度會重設非作用中期限。取消或停滯的請求會關閉該 SFTP 子系統並結算（settle）其所有未完成的操作，而不會關閉無關的 SSH 通道。串流會尊重消費者的背壓（backpressure）；已開啟但閒置的寫入端不會僅因呼叫端尚未提供更多資料而逾時。

預設值為開啟子系統 15 秒、無請求進度 30 秒，以及每個子系統最多 256 個未完成請求/串流。檔案操作會持續保留集區化的連線直到清理完成；閒置連線池的逐出機制無法中斷該連線。失敗的批次會停止分派新工作，並在釋放其子系統前排空已分派的工作。高階目錄傳輸在傳輸不完整時會直接拒絕，而不會靜默將部分複製視為成功。

中斷的寫入作業會回報未知結果：目的地可能已經存在部分位元組。傳輸並非不可分割的取代（atomic replacement）、快照、可續傳交易，或自動跨伺服器複寫。重試前請依據應用程式的原則驗證或移除部分完成的目的地檔案。隱藏檔案與空目錄皆會包含在內；符號連結與特殊檔案則不會被複製。包含路徑分隔符號的下載目錄名稱將會遭到拒絕。呼叫端仍須選擇受信任的本機目的地：這些輔助函式並非檔案系統沙盒，無法防止本機目錄在並行修改時遭到符號連結替換攻擊。

## 連線與反向接聽器 {#connections-and-reverse-listeners}

`connectionPool.maxConnections` 限制就緒連線**以及進行中的交握**總數（預設為 10）。命令、傳輸與本機通道在連線可被逐出之前會先取得租約（lease）。達到容量上限時，Xec 可以替換閒置連線；若所有插槽皆忙碌中，新操作將以 `ENOBUFS` 失敗。請取消或完成現有作業，或明確提高上限預算。停用重複使用時仍會追蹤連線、套用數量預算，並在其最後一個操作結束後關閉連線。`dispose()` 為終端狀態且會取消擱置中的交握；若需要新的生命週期，請建立新的配接器。

連線池診斷會將持有作用中租約的連線計為作用中（active），將未持有租約的連線計為閒置（idle）。SSH 協定 keepalive 會在不於目標上執行命令的情況下檢查連線存活狀態。過期的閒置連線及其每個目標的鎖定狀態都會被回收；清理作業無法中斷作用中的鎖定佇列。

反向通道擁有一個**專用連線**，並使用與其他操作相同的目標、認證資訊、主機驗證與連線預算。這能將不確定的全域 SSH 請求與命令及傳輸作業隔離。`reverseTunnel({ remotePort: 0, localPort: 3000, timeoutMs: 15_000, signal })` 會等待伺服器確認的連接埠。`timeoutMs` 限制驗證完成後的配置確認時間；連線的 `readyTimeout` 則限制驗證時間。取消機制適用於連線建立與配置階段，不適用於已傳回的通道；請明確關閉該通道。

`SSHClient.forwardIn(address, port, onConnection, request)` 與 `forwardInStreamLocal(path, onConnection, request)` 使用相同的 15 秒預設確認期限。明確的伺服器拒絕會使低階連線保持可重複使用狀態。分派後的逾時、斷線或取消會回報 `SSH_OUTCOME_UNKNOWN`（由 Core 對應為 `EXECUTION_OUTCOME_UNKNOWN`）並使該連線失效，因為接聽器可能已在遠端建立，而 SSH 全域回覆沒有請求 ID。遲來的回覆無法恢復該接聽器。共用用戶端的低階呼叫端必須考量此連線層級的失敗；請為反向接聽器使用專用用戶端。

成功的 `close()` 會等待解除繫結（unbind）確認。若解除繫結遭拒或逾時，該控制代碼仍維持擁有權狀態且可重試關閉。當傳輸連線中斷時，`closed` 也會解析（resolve）；這僅釋放**本機所有權**，並不證明在網路分割期間遠端已完成即時清理。切勿盲目重複具有未知結果的配置操作。

## 互動式與進階用戶端 {#interactive-and-advanced-clients}

```typescript
import { SSHClient, type SFTPClient, type SSHChannel } from '@xec-sh/ssh';

const ssh = await new SSHClient().connect({
  host: 'storage.example.com', username: 'deploy',
  agent: process.env['SSH_AUTH_SOCK'], hostKeyChecking: 'strict',
});
try {
  ssh.connection?.once('close', () => console.error('SSH connection closed'));
  await ssh.withSFTP(async (sftp: SFTPClient) => {
    await new Promise<void>((resolve, reject) => sftp.stat('/srv/assets', error => error ? reject(error) : resolve()));
  }, { operationTimeoutMs: 10_000 });
  await ssh.withShell(async (channel: SSHChannel) => {
    channel.setWindow(40, 120, 0, 0);
    await new Promise<void>((resolve, reject) => {
      channel.once('close', () => resolve()); channel.once('error', reject);
      channel.end('exit\n');
    });
  }, { term: 'xterm-256color' });
} finally { ssh.dispose(); }
```

此用戶端提供殼層、exec、子系統、TCP 與 Unix Socket 轉發、反向轉發、SFTP 串流/控制代碼/中繼資料/擴充功能、鍵盤互動式驗證、主機金鑰釘選（pin）以及自訂代理程式。匯入 `SSHAgent` 以實作硬體支援或應用程式控制的簽署器；Xec 會將其配接至底層傳輸。`connection` 僅公開生命週期事件。請使用 `requestSubsystem`、`setNoDelay`、`denyNewSessions`、`requestSFTP`、轉發或命令方法來取代直接的傳輸呼叫。在將現有用戶端連線至另一台主機前，請先進行處置（dispose）。直接呼叫 `SSHAdapter.tunnel` 與 `reverseTunnel` 需要明確的目標引數；請使用 `$.ssh(target).tunnel(...)` 來進行自動目標繫結。預先執行命令已不再選取轉發目的地。

使用 `stat` 來區分遺失的檔案與連線錯誤。相容性 `exists` 回呼函式也會提供一個可選的錯誤作為其第二個引數。僅憑否定的布林值無法確立檔案不存在。

## 單一連線契約 {#one-connection-contract}

`$.ssh(...)`、`SSHAdapter` 目標與 `SSHClient.connect(...)` 共用 Xec 的 `SSHConnectionConfig`。代理程式 Socket 與純 `SSHAgent` 物件、鍵盤互動式處理函式、明確的主機指紋、演算法與交握取消機制皆無需匯入傳輸函式庫。配接器預設值提供共通原則；已定義的目標選項會覆寫它。

```typescript
import { $ } from '@xec-sh/core';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const host = $.ssh({
  host: 'build.example.net',
  username: 'builder',
  agent,
  expectedHostFingerprint: 'SHA256:replace-with-an-independently-verified-pin',
  readyTimeout: 10_000,
});
await host`uname -s`;
```

連線池識別資訊涵蓋完整的有效連線原則，包含代理程式/回呼識別與演算法限制。金鑰檔案會在取得連線前讀取，因此輪替後的金鑰位元組無法借用先前的連線。外部提供的 Socket 會維持專屬使用。已取消的借用請求無法取得現有的已驗證 Socket。命令逾時會取消其通道；重複失敗會在剩餘使用者完成後淘汰該連線。每次重複使用前都會重新驗證目前的主機信任狀態；撤銷代理程式或憑證授權機構並不會溯及既往地中止進行中的操作。請依據應用程式原則處置這些工作階段。

## 擁有的傳輸層與發布產物 {#transport-patches-and-release-artifacts}

協定與低階生命週期屬於 @xec-sh/ssh。Core 會委派給該套件；僅限根目錄的相依套件修補（patch）、傳輸層打包與特殊的 prepack 複製皆已移除。關於原始碼出處、特定修正與刻意調整的相容性變更，請參閱[比較說明](../../ssh/comparison.md)。

SSH 發布閘門會安裝已核准發布的精確 Core 與 SSH 封存檔，並檢查其公開 API、嚴格型別宣告以及面對惡意對等端（hostile-peer）的行為。在開發環境的簽出目錄中，相同的命令可以打包現有的建置一次。發布準備階段會提供其已打包好的檔案；驗收階段不會重新建置或重新打包它們。合成網路測試使用 loopback 與外部期限，不依賴 Docker 或有效的應用程式認證資訊。

## 驗證與限制 {#verification-and-limits}

原生協定測試涵蓋密碼學、金鑰、代理程式框架（framing）、金鑰重議（rekeying）、通道信用額度（channel credit）與 SFTP 確認機制。生命週期測試涵蓋遺漏的回呼、取消、遺失的回覆、有限佇列與檔案系統路徑。OpenSSH 互通性測試治具（fixture）為獨立的測試套件；必要的測試治具無法使用時屬於設定失敗，而非通過測試。

這些屬於特定情境的檢查，並不代表已消除所有潛在的協定缺陷。發布與機群啟用（fleet activation）具有獨立的證據與授權邊界。

## 延伸閱讀 {#see-also}

- [SSH 函式庫](../../ssh/overview.md)
- [信任與密碼學](../../ssh/security.md)
- [與 ssh2 的比較](../../ssh/comparison.md)
