---
sidebar_position: 4
title: "SSH 通道"
description: "本地與反向 SSH 連接埠轉發"
slug: "/zh-tw/docs/targets/ssh/tunneling"
locale: "zh-tw"
canonicalId: "targets/ssh/tunneling"
canonicalSha256: "5f30f99e6cf32c35"
---

# SSH 通道 {#ssh-tunneling}

## 概觀 {#overview}

SSH 執行內容公開了兩種通道類型：本地轉發（`ssh -L`）與反向轉發（`ssh -R`），兩者皆由 `@xec-sh/ssh` 擁有，並在即將推出的 0.13 版本中透過 Core 配接器公開。不支援動態/SOCKS 轉發，也沒有內建跳板主機串接（jump-host chaining）— 這兩者在配接器中的任何地方皆不存在。

這些範例需要一個執行中的 SSH 代理程式（搭配正確的金鑰）以及 `known_hosts` 中經過驗證的項目；缺少代理程式並不構成隱式驗證。這兩種方法皆會在需要時建立連線。兩種轉發皆直接繫結至 SSH 執行內容的目標，即使不同目標同時開啟通道亦然；不需要任何準備命令。

## 本地轉發 {#local-forwarding}

將本地連接埠轉發至可從遠端主機連線的目的地：

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 5432,           // 0 picks a free port — read back tunnel.localPort
  localHost: '127.0.0.1',    // default; the bind address for the local listener
  remoteHost: 'db.internal', // reachable from bastion, not necessarily from you
  remotePort: 5432,
});

console.log(`listening on localhost:${tunnel.localPort}`);
// connect to localhost:5432 locally — it reaches db.internal:5432 via bastion

await tunnel.close();
```

`tunnel.isOpen` 反映目前狀態。當 `tunnel()` 解析完成時，通道已經在接聽中。舊的無操作 `open()` 方法已在 0.13 中移除；若要建立另一個接聽器，請開啟新的通道。

可同時開啟多個通道，包括透過同一部主機開啟多個通道：

```typescript
const [http, db] = await Promise.all([
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 8080, remoteHost: 'localhost', remotePort: 80 }),
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 5432, remoteHost: 'localhost', remotePort: 5432 }),
]);
```

## 生命週期與復原 {#lifetime-and-recovery}

每個本地或反向通道在關閉前都會持有其池化 SSH 連線的租約（lease）。在通道開啟期間，閒置與最大存留時間清理皆無法逐出該連線。`connectionPool.maxLifetime` 預設為一小時；設為 `0` 可停用存留時間輪替。輪替會在連線不再使用時套用。

`await tunnel.close()` 具備冪等性。它會停止接受用戶端、取消待處理的轉發請求並銷毀現有的轉發 socket；它不會等待半關閉（half-open）的用戶端自行發送 FIN。捨棄通道時請明確關閉。若底層 SSH 傳輸失敗，`closed` Promise 也會解析完成，且 `isOpen` 會變為 false：

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 0, remoteHost: 'db.internal', remotePort: 5432,
});
await tunnel.closed;
// Stop using the old endpoint. Open and authenticate a new connection if needed.
```

開啟每個轉發頻道皆有 15 秒期限。底層 `SSHClient.forwardOut` API 接受選用的 `{ timeoutMs, signal }` 參數；取消、逾時或傳輸關閉皆會拒絕該請求，並釋放取消後回傳的任何頻道。已關閉的通道不會被靜默重新建立：其呼叫端擁有重新連線/退避原則，並決定哪些操作可以安全重試。

## 反向轉發 {#reverse-forwarding}

讓本地服務可從遠端主機連線：

```typescript
const tunnel = await $.ssh({ host: 'public-host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).reverseTunnel({
  remotePort: 8080,        // 0 asks the server to pick a free port — read tunnel.remotePort
  remoteHost: '127.0.0.1', // default; binds loopback-only on the remote side
  localHost: 'localhost',  // default; where the remote's connections are forwarded to
  localPort: 3000,
});

console.log(`remote :${tunnel.remotePort} now reaches local :3000`);

await tunnel.close();
```

`remoteHost` 預設為 `127.0.0.1`，而非 `0.0.0.0` — 除非您明確繫結更寬廣的位址，否則遠端接聽器僅限迴路介面（loopback-only）。將本地服務公開給整個遠端網路是您必須主動選擇開啟的行為，而非預設行為。

反向通道繫結至其 SSH 執行內容的目標。不同伺服器上相同的遠端連接埠仍是彼此獨立的資源，即使同時開啟亦然。不需要先執行任何命令。反向通道擁有專屬的連線租約，因此不確定的全域配置不會使另一個命令的傳輸失效。它與本地轉發一樣公開了 `closed`。

針對反向轉發，`close()` 會在伺服器確認移除接聽器後解析完成。它同時會銷毀本地橋接 socket。失敗的確認會使 `isOpen` 維持為 true 並保留連線租約；請重試同一個控制代碼。未獲回應的 close 會在 15 秒後以 `ETIMEDOUT` 拒絕，因為結果尚未確認。延遲到達的成功確認仍會完成 `closed`。失去 SSH 傳輸會釋放本地資源並解析 `closed`；這證明本地通道已不可用，但並不證明已斷線的伺服器何時察覺到此連線中斷。Xec 絕不會靜默重新連線反向接聽器。

底層的 TCP 與 Unix 遠端轉發（`SSHClient.forwardIn` 與 `forwardInStreamLocal`）使用相同的 `dispose()`/`closed` 合約。本地轉發的關閉是透過關閉其本地接聽器來確認；失敗的關閉同樣會保留租約，直到重試成功或傳輸關閉為止。

## 相關文件 {#related-documentation}

- [SSH 概觀](./overview.md) - 基礎知識與命令執行
- [連線組態](./connection-config.md) - 通道執行於其上的池化連線
- [驗證](./authentication.md) - 連線至通道所經過的主機
