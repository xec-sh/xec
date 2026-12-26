---
sidebar_position: 8
title: "互動式 SSH Shell"
description: "使用現有的 Xec SSHClient 連線來建立具備取消機制與有界 Shell 請求的釘選互動式 PTY。"
slug: "/zh-tw/docs/targets/ssh/interactive-shell"
locale: "zh-tw"
canonicalId: "targets/ssh/interactive-shell"
canonicalSha256: "452cbfc9c8cd3203"
---

# 互動式 SSH Shell {#interactive-ssh-shells}

建構互動式終端機時，請直接匯入現有的 SSH 實作：

```typescript
import { SSHClient, sshHostFingerprint } from '@xec-sh/ssh';
```

這個於 0.13.0 發佈的套件擁有與 Core 的 SSH 配接器相同的用戶端與連線池。公開邊界請參閱[函式庫指南](../../ssh/overview.md)。

## 在傳送憑證前釘選主機 {#pin-the-host-before-sending-credentials}

`SSHClient.probeHostKey({ host, port?, timeoutMs?, signal? })` 會在不進行驗證的情況下觀察 SHA256 主機指紋。在與獨立來源比對之前，所觀察到的數值屬於未受信任的資料。`sshHostFingerprint(rawPublicKey)` 會從二進位公開金鑰計算相同 OpenSSH 格式的指紋；若是授權金鑰文字行，則必須先進行 base64 解碼。

將先前已驗證過的指紋提供給 `connect`：

```typescript
import { SSHClient } from '@xec-sh/ssh';

const privateKey = process.env.SSH_PRIVATE_KEY;
const fingerprint = process.env.SSH_HOST_FINGERPRINT;
if (!privateKey || !fingerprint) throw new Error('Provide a private key and independently verified fingerprint');
const ssh = new SSHClient();
try {
  await ssh.connect({
    host: 'edge-1.example.com',
    username: 'operator',
    privateKey,
    expectedHostFingerprint: fingerprint,
    readyTimeout: 20_000,
    signal: AbortSignal.timeout(20_000),
  });
  const shell = await ssh.requestShell(
    { term: 'xterm-256color', cols: 100, rows: 30 },
    { timeoutMs: 15_000 },
  );
  shell.on('data', (bytes: Buffer) => process.stdout.write(bytes));
  shell.stderr.on('data', (bytes: Buffer) => process.stderr.write(bytes));
  shell.setWindow(40, 120, 0, 0); // rows, columns, pixel height, pixel width
  shell.write("printf 'connected\\n'\n");
  await new Promise<void>((resolve, reject) => {
    shell.once('close', () => resolve());
    shell.once('error', reject);
    shell.end('exit\n');
  });
} finally {
  ssh.dispose(true);
}
```

使用此範例前必須提供這兩個組態值。若未提供釘選指紋，用戶端預設會採用嚴格的 known-host 驗證。切勿在未經獨立驗證的情況下，直接將 `probeHostKey()` 的結果指派為受信任的釘選值。

若釘選值不符，連線會在進行驗證前即以 `EHOSTKEY` 失敗。`expectedHostFingerprint` 無法與自訂 `hostVerifier` 同時使用；它會對原始公開金鑰進行雜湊。舊版的 `hostHash` 選項已被拒絕。現有的配接器使用者仍可保留 `hostKeyChecking` 與 `knownHostsPath`：信任原則會納入連線池鍵值（pool key）中，並在重新連線時一併保留。

## 生命週期與位元組處理 {#lifecycle-and-byte-handling}

`connect` 接受用於連線建立的中止訊號（abort signal）。`requestShell` 則接受其專屬的 `{ timeoutMs, signal }`；預設逾時為 15 秒。發生逾時、中止或連線關閉時，請求會被拒絕、移除其監聽器，並銷毀任何延遲到達的通道。這些選項用於限制建立階段；一旦 Shell 成功建立，其生命週期即由呼叫端負責。

`dispose()` 會請求優雅斷線，並附帶一秒鐘的後備強制機制。`dispose(true)` 則會立即銷毀連線。當擁有者離開或失去授權時，請務必執行處置。連線失敗後絕不可自動重播互動式命令。

在終端機輸出送達串流解碼器或終端機模擬器之前，請將其保留為原始位元組格式。接受輸入時請配合通道的背壓（backpressure）機制。對外公開此 API 的應用程式同時還必須實作授權檢查、主機信任儲存、依擁有者劃分的工作階段限制、輸出上限、斷線逾時與稽核紀錄。Omnitron 的終端機服務便是此類消費者之一；這些控制平面（control-plane）職責並不屬於 Xec 的傳輸層實作。
