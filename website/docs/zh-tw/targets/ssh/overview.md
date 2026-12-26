---
sidebar_position: 1
title: "SSH 目標概觀"
description: "透過連線池、sudo 與通道轉發進行 SSH 遠端指令執行"
slug: "/zh-tw/docs/targets/ssh/overview"
locale: "zh-tw"
canonicalId: "targets/ssh/overview"
canonicalSha256: "cb68d800bb592637"
---

# SSH 目標概觀 {#ssh-target-overview}

## 概觀 {#overview}

SSH 目標會透過 Xec 的連線池、主機驗證、指令生命週期、SFTP 與轉發 API 在遠端主機上執行指令。已發布的 0.13.0 配接器會將連線與通訊協定生命週期委派給 [SSH 函式庫](../../ssh/overview.md)。分派前發生的連線失敗可以重試；遺失的指令回應則無法安全重播。請參閱 [SSH 可靠性與擁有權](./reliability.md)。

```typescript
import { $ } from '@xec-sh/core';
import path from 'node:path';
import os from 'node:os';

// Shorthand: user@host[:port] — omitted user defaults to the local OS user
await $.ssh('deploy@web-1')`systemctl status nginx`;

// Object form — username is required here
await $.ssh({ host: 'web-1', username: 'deploy', privateKeyPath: path.join(os.homedir(), '.ssh/id_ed25519') })`uptime`;
```

## 目標組態 {#target-configuration}

在 `.xec/config.yaml` 中定義的目標會由 CLI（`xec on`、`xec in`、腳本中的 `$target`）解析為完全對應以下欄位——目標 YAML 中的任何其他內容都不會轉發給連線：

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      port: 22                    # optional, default 22
      privateKey: ~/.ssh/id_ed25519
      passphrase: ${SSH_KEY_PASSPHRASE}
      hostKeyChecking: strict     # strict (default) | accept-new | off
      knownHostsPath: ~/.ssh/known_hosts
      env:
        NODE_ENV: production
```

```bash
xec on hosts.production "systemctl status nginx"
xec on "hosts.web-*" "uptime" --parallel
```

連線池、sudo 與 SFTP 平行度並非單一目標的 YAML 設定——它們屬於處理程序層級的配接器組態。請參閱[連線組態](./connection-config.md)。

## 指令執行 {#command-execution}

`$.ssh(target)` 會回傳一個可呼叫的執行內容（context）。以範本字面值呼叫它即可透過 SSH 執行；在呼叫前串接方法即可組態指令：

```typescript
const web = $.ssh('deploy@web-1');

await web`ls -la`;
await web.env({ NODE_ENV: 'production' })`npm run build`;
await web.cd('/app')`git pull`;
await web.timeout(60_000)`./long-script.sh`;

// sudo prepends `sudo` to the command — do not write `sudo` yourself
await web`sudo systemctl restart nginx`.nothrow(); // fails without NOPASSWD; see sudo-security.md
```

這些方法各自會回傳一個新的執行內容，因此可以組合使用：`$.ssh(target).cd('/app').timeout('30s')`。逾時可接受毫秒數或持續時間字串。

所有目標執行內容皆共用標籤範本指令執行與流暢的指令組態方式。當步驟只需要執行指令時，請接受指令函式作為參數：

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

const restart = (target: CallableExecutionEngine['run'], service: string) =>
  target`systemctl restart ${service}`;

await restart($.ssh('deploy@web-1'), 'api');
await restart($.docker('api'), 'nginx');
```

除此之外，SSH 執行內容還提供了唯有 SSH 才能支援的功能：`.tunnel()`、`.reverseTunnel()`、`.uploadFile()`、`.downloadFile()`、`.uploadDirectory()` 與 `.downloadDirectory()`。這些方法在呼叫 `.with()` 之後依然存在，因此組態目標不會讓您失去選擇它的優勢。

### 串流 {#streaming}

呼叫執行內容所回傳的物件是一個標準的 `ProcessPromise`：

```typescript
await $.ssh('deploy@web-1')`tail -f /var/log/app.log`.stdout(process.stdout);

for await (const line of $.ssh('deploy@web-1')`cat large-file.txt`) {
  console.log(line);
}

// Pipe between two hosts
await $.ssh('deploy@host1')`cat data.csv`
  .pipe($.ssh('deploy@host2')`import-data`);
```

## 檔案傳輸 {#file-transfer}

SFTP 操作是 SSH 執行內容上的方法，而非獨立的用戶端：

```typescript
const web = $.ssh('deploy@web-1');

await web.uploadFile('./dist/app.js', '/var/www/app.js');
await web.downloadFile('/var/log/app.log', './app.log');
await web.uploadDirectory('./dist', '/var/www/html');
await web.downloadDirectory('/var/log/app', './logs');
```

除非 `validate` 回呼函式予以排除，否則目錄傳輸會保留空目錄並包含隱藏檔案。符號連結與特殊檔案不會被走訪或複製。SFTP 可在配接器層級全域停用（`sftp: { enabled: false }`）；請參閱[連線組態](./connection-config.md)。

## Sudo {#sudo}

```typescript
await $.ssh({
  host: 'web-1',
  username: 'deploy',
  sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' }
})`apt-get update`;
```

設定 `sudo.enabled` 會將整個指令包裝在 `sudo`（或 `sudo -u <user>`）之中——您撰寫的指令本身不應再以 `sudo` 開頭。關於密碼傳遞方法及其實際安全特性，請參閱[安全 Sudo 密碼處理](./sudo-security.md)。

## 連接埠轉發 {#port-forwarding}

```typescript
const tunnel = await $.ssh('deploy@bastion').tunnel({
  localPort: 5432,
  remoteHost: 'db.internal',
  remotePort: 5432,
});
// localhost:5432 now reaches db.internal:5432 through bastion
await tunnel.close();
```

目前不支援動態（SOCKS）轉發與跳板主機串接（jump-host chaining）——關於這兩種受支援的通道類型實際運作方式，請參閱[通道轉發](./tunneling.md)。

## 錯誤處理 {#error-handling}

```typescript
import { ConnectionError, TimeoutError, CommandError } from '@xec-sh/core';

try {
  await $.ssh('deploy@web-1')`command`;
} catch (error) {
  if (error instanceof ConnectionError) {
    console.error(`Could not reach ${error.host}:`, error.originalError.message);
  } else if (error instanceof TimeoutError) {
    console.error(`Timed out after ${error.timeout}ms`);
  } else if (error instanceof CommandError) {
    console.error(`Exit ${error.exitCode}:`, error.stderr);
  }
}
```

配接器擲出的每個錯誤都繼承自 `ExecutionError`，其帶有穩定的 `.kind`（`'connection-lost' | 'connection-refused' | 'timeout' | 'authentication' | 'host-key-mismatch' | 'command-failed' | ...`）與 `.recoverable` getter——請依據 `.kind` 分支處理，而不要依據不同版本間會變動的 `.message`。`error.code` 是像 `'CONNECTION_FAILED'` 這樣的固定字串，而非作業系統的 errno；對於 `ConnectionError`，errno（如 `ECONNREFUSED` 等）位於 `error.originalError`。

若指令是否完成無法獲得確認，將會以 `kind: 'outcome-unknown'` 與 `recoverable: false` 失敗。Xec 不會重播該指令，包含透過 `.retry()` 亦然。在明確重試之前，請先驗證遠端效果。取消操作與通道關閉並不能證明已分離（detached）的遠端處理程序已經終止。

## 事件 {#events}

```typescript
$.on('ssh:connect', ({ host, port }) => console.log(`connected to ${host}:${port}`));
$.on('ssh:reconnect', ({ host, attempts }) => console.log(`reconnecting to ${host}, attempt ${attempts}`));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
```

其他實際事件包括：`ssh:disconnect`、`ssh:execute`、`ssh:key-validated`、`ssh:pool-cleanup`、`ssh:tunnel-created`、`ssh:tunnel-closed`，以及與配接器無關的 `connection:open`／`connection:close`。

## 互動式終端機 {#interactive-terminals}

若需要[互動式 PTY Shell](./interactive-shell.md)、獨立驗證的主機固定（host pins）、可取消的設定與受限的 Shell 請求，請透過 `@xec-sh/ssh` 使用現有的 `SSHClient` 類別。

## 相關文件 {#related-documentation}

- [驗證](./authentication.md) - 密碼與私鑰驗證、主機金鑰驗證
- [連線組態](./connection-config.md) - 連線池、逾時與配接器層級設定
- [通道轉發](./tunneling.md) - 本機與反向連接埠轉發
- [批次操作](./batch-operations.md) - 跨多台主機執行指令
- [安全 Sudo 密碼處理](./sudo-security.md) - sudo 密碼傳遞方法
- [SSH 配接器 API](../../core/execution-engine/adapters/ssh-adapter.md) - API 參考
