---
sidebar_position: 3
title: "安全性最佳實務"
description: "妥善使用 Xec 憑證、命令邊界與經過驗證的遠端目標"
slug: "/zh-tw/docs/guides/advanced/security"
locale: "zh-tw"
canonicalId: "guides/advanced/security"
canonicalSha256: "956bb70462a56e66"
---

# 安全性最佳實務 {#security-best-practices}

## 問題 {#problem}

自動化流程會繼承執行帳號的權限。請將每個命令綁定至預期的目標、驗證應用程式輸入，並將憑證限制在真正需要它們的操作上。

## 先決條件 {#prerequisites}

- Xec CLI 及其公開套件
- 具備操作所需權限的帳號
- 針對遠端目標獨立驗證過的 SSH 主機身分
- 為環境設定好的憑證提供者（credential provider）

## 解決方案 {#solution}

### 命令診斷資訊 {#command-diagnostics}

Xec 會在命令錯誤、擷取的輸出與事件中遮罩已識別的憑證格式。請在執行時期秘密（secrets）可能出現在命令或其輸出之前先進行註冊。請使用現有的秘密管理員（secret manager）來取得數值。

```typescript
import { registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const password = await secrets.getRequired('service-password');
if (!registerSecret(password)) throw new Error('Secret is too short to register');
```

預設的環境提供者會為此鍵值讀取 `SECRET_SERVICE_PASSWORD`。診斷資訊的遮罩處理涵蓋已註冊的值。請另外限制對行程記憶體、環境變數與外部程式的存取權限。

### 步驟 1：安全的憑證管理 {#step-1-secure-credential-management}

`SecretManager` 提供共用的提供者契約。已實作的提供者類型為 `env`、`local` 與 `git`。請明確設定其中一種，並讓缺少憑證的情況在操作開始前即失敗。環境提供者會為目前行程儲存數值，其來源可以是 CI 秘密存放區或操作人員核准的憑證環境。

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');

await $.exec('docker', {
  args: ['login', 'registry.example.com', '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
  timeout: '30s',
});
```

在此處，權杖（token）透過標準輸入傳遞給 Docker。請將登錄檔（registry）帳號權限限制於所需的儲存庫與操作。Local 與 Git 提供者的儲存方式各有其金鑰與存取要求。[秘密提供者組態](../../ops/secrets.md)

### 步驟 2：輸入驗證與清理 {#step-2-input-validation-and-sanitization}

從應用程式所屬的操作中選擇要執行的命令。將輸入作為參數傳遞，並在支援的情況下使用可執行檔的選項終止符號（option terminator）。`shell: false` 會保留本機的參數向量（argument vector）。

```typescript
import { $ } from '@xec-sh/core';

const branch = process.argv[2];
if (!branch || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(branch)) {
  throw new Error('Provide a branch name');
}
await $.exec('git', { args: ['check-ref-format', '--branch', branch], shell: false });
await $.exec('git', { args: ['show', '--stat', '--end-of-options', branch], shell: false });
```

對於 shell 命令，標籤插值（tagged interpolation）會針對目標 shell 跳脫數值。指令碼本身擁有 shell 語法與可執行檔名稱的控制權。

```typescript
import { $ } from '@xec-sh/core';

const fileName = process.argv[2];
if (!fileName) throw new Error('Provide a file name');
await $`ls -ld -- ${fileName}`;
```

對於限制在特定目錄內的檔案存取，請解析實際路徑（real path）並驗證其包含關係。以下的讀取操作要求該目錄及其上層目錄皆由受信任的帳號擁有，以防其他行為者在檢查後替換路徑。

```typescript
import { realpath, readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const root = await realpath('./reports');
const requested = process.argv[2];
if (!requested) throw new Error('Provide a report path');
const file = await realpath(resolve(root, requested));
const inside = relative(root, file);
if (!inside || isAbsolute(inside) || inside === '..' || inside.startsWith(`..${sep}`)) {
  throw new Error('Report must be inside the configured directory');
}
const content = await readFile(file, 'utf8');
console.log(content);
```

命令逾時與輸出上限可限制資源使用，但它們仍在行程的權限範圍內運作。執行不受信任的程式時，請使用作業系統沙盒、容器原則或專用帳號。

### 步驟 3：安全的 SSH 與遠端連線 {#step-3-secure-ssh-and-remote-connections}

請使用由獨立驗證過的主機身分所填入的 `known_hosts` 檔案。Xec 的嚴格模式會拒絕未知或已變更的金鑰。

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $, dispose } from '@xec-sh/core';

const server = $.ssh({
  host: 'deploy.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'deploy_ed25519'),
  knownHostsPath: join(homedir(), '.ssh', 'known_hosts'),
  hostKeyChecking: 'strict',
});

try {
  console.log(await server`id -un`.timeout('10s').text());
} finally {
  await dispose();
}
```

當主機金鑰發生變更時，必須透過伺服器受信任的管理通道進行驗證。`ssh-keyscan` 雖可收集候選金鑰，但若未經獨立驗證就接受其輸出，等於信任正在測試的網路路徑本身。請使用專用的部署金鑰，並限制遠端帳號的權限。

### 步驟 4：安全的檔案操作 {#step-4-secure-file-operations}

在私有目錄內建立暫存憑證、使用獨占建立（exclusive creation），並等待清理作業完成。此範例僅將合成憑證寫入其專屬的新建目錄中。

```typescript
import { chmod, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = await mkdtemp(join(tmpdir(), 'xec-private-'));
try {
  await chmod(directory, 0o700);
  const file = await open(join(directory, 'credential.txt'), 'wx', 0o600);
  try {
    await file.writeFile('synthetic-example-credential', 'utf8');
    await file.sync();
  } finally {
    await file.close();
  }
} finally {
  await rm(directory, { recursive: true });
}
```

所示權限適用於 POSIX 檔案系統。在 Windows 上請設定同等的 ACL。刪除檔案會釋放其目錄項目；對於快照、備份與儲存裝置所保留的複本，則由靜態加密（encryption at rest）與金鑰生命週期原則提供保護。

### 步驟 5：稽核日誌記錄與監控 {#step-5-audit-logging-and-monitoring}

訂閱引擎事件並記錄精簡且明確的結構化資料（schema）。核心會對命令事件進行遮罩處理。應用程式額外加入的內容應只包含識別碼與執行結果，而非憑證或完整的環境變數。

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '10s' });
engine.on('command:start', event => {
  console.log(JSON.stringify({
    event: 'command:start',
    at: event.timestamp,
    adapter: event.adapter,
    command: event.command,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    event: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});
engine.on('command:error', event => {
  console.error(JSON.stringify({ event: 'command:error', at: event.timestamp, error: event.error }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

請將這些記錄轉送至環境的日誌服務，並設定其保留期限、存取控制與傳遞監控。

## 最佳實務 {#best-practices}

- 鎖定（Pin）遠端目標、主機身分與部署成品。
- 讓秘密值留在共用的提供者與遮罩流程中。
- 為自動化作業配發僅具備所需權限範圍的專用憑證。
- 當目標程式支援時，使用標準輸入傳遞憑證。
- 在命令能夠變更狀態前，先驗證路徑與操作名稱。
- 等待行程終止並驗證應用程式的最終狀態。

## 常見陷阱 {#common-pitfalls}

命令黑名單（blocklist）仍會留下可用的替代語法與其他可執行檔。請明確定義允許的操作並驗證其參數。對於任意程式碼，請在作業系統或容器邊界處強制執行隔離。

傳輸逾時可能會使遠端變更的結果處於未知狀態。在決定是否重試之前，請先檢查應用程式的持久性狀態。[錯誤處理](./error-handling.md)

## 疑難排解 {#troubleshooting}

### 問題：權限遭拒錯誤 {#issue-permission-denied-errors}

在修改權限之前，請先檢查預期的帳號與檔案權限。

```bash
id
ls -ld ~/.ssh
ls -l ~/.ssh/deploy_ed25519
```

對於自有的 POSIX 部署金鑰，通常的權限設定為 `.ssh` 目錄 `0700` 與私鑰 `0600`。請僅調整目標檔案的權限。

### 問題：SSH 金鑰驗證失敗 {#issue-ssh-key-authentication-failing}

請檢查金鑰路徑、遠端使用者名稱與已驗證的主機項目。請在伺服器的存取原則中使用相同的帳號與金鑰。

```bash
ssh-keygen -F deploy.example.com -f ~/.ssh/known_hosts
ssh -o StrictHostKeyChecking=yes -i ~/.ssh/deploy_ed25519 deploy@deploy.example.com id -un
```

### 問題：找不到秘密 {#issue-secret-not-found}

在不印出數值的情況下測試是否存在。

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
console.log(await secrets.has('registry-token') ? 'Credential configured' : 'Credential missing');
```

此提供者使用 `SECRET_REGISTRY_TOKEN`。若憑證是儲存在其他前綴或提供者下，請檢查提供者組態。

### 問題：稽核日誌過於龐大 {#issue-audit-log-growing-too-large}

請在日誌收集器中設定輪替（rotation）與保留原則。在淘汰本機記錄前先確認已成功傳送，並保留部署復原所需的記錄。

## 相關指南 {#related-guides}

- [秘密提供者](../../ops/secrets.md)
- [錯誤處理](./error-handling.md)
- [伺服器管理](../infrastructure/server-management.md)
