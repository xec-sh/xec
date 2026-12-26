---
sidebar_position: 2
title: "SSH 驗證"
description: "透過共用的 Xec SSH 連線合約設定金鑰、代理程式、密碼與嚴格的主機信任驗證。"
slug: "/zh-tw/docs/targets/ssh/authentication"
locale: "zh-tw"
canonicalId: "targets/ssh/authentication"
canonicalSha256: "58ff14a24982d742"
---

# SSH 驗證 {#ssh-authentication}

## 概述 {#overview}

Xec 已發布的 0.13.0 API 使用來自 `@xec-sh/ssh` 的單一 `SSHConnectionConfig`。核心引擎在 `$.ssh(...)` 中接受該連線策略。驗證方式可使用私鑰內容或檔案路徑、密碼、代理程式（agent）或鍵盤互動式（keyboard-interactive）處理函式。主機身份驗證屬於獨立的必要條件，預設採用嚴格的已知主機（known-host）檢查。

## 私鑰驗證 {#private-key-authentication}

`privateKey` 包含金鑰內容，而 `privateKeyPath` 則指定檔案路徑。請僅提供其中一個欄位，不要同時指定兩者。檔案系統 API 不會展開 `~`，請自行建構相對於家目錄的絕對路徑：

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
    passphrase: process.env.SSH_KEY_PASSPHRASE,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

OpenSSH 容器與未加密的 PEM 金鑰在驗證與認證時使用相同的解碼器。加密的 PEM/PKCS8 會在原生解析前遭到拒絕；請改用受限加密的 OpenSSH 金鑰或 SSH 代理程式。支援的演算法以及大小與運算限制記載於[信任與密碼學](../../ssh/security.md#keys-and-signing)。PuTTY PPK 與舊版 DSA 金鑰皆會遭到拒絕。

### 使用前驗證金鑰 {#validating-a-key-before-use}

當設定表單或佈建工具需要在連線前進行檢查時，請使用 SSH 套件。金鑰驗證並不會驗證主機身份或授權該金鑰的使用權限。

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SSHKeyValidator } from '@xec-sh/ssh';

const keyPath = join(homedir(), '.ssh', 'id_ed25519');
const result = await SSHKeyValidator.validateKeyFile(keyPath);
if (!result.isValid) throw new Error(result.issues.join('; '));

const access = await SSHKeyValidator.checkKeyFilePermissions(keyPath);
if (!access.isSecure) throw new Error(access.issues.join('; '));
```

`validatePrivateKey` 與 `validatePublicKey` 皆為非同步函式，會解碼真實的金鑰資料。`validateSSHOptions` 會檢查連線輸入項目以及是否具備明確的驗證方法。驗證流程僅會解析金鑰一次；連線集區在將其交給傳輸層前，不會再次重複解析。

權限檢查獨立於密碼學驗證之外。POSIX 檢查會拒絕群組或其他使用者的存取權限，並要求檔案為擁有者可讀取的一般檔案。Windows ACL 保護需要特定平台的檢查方式，且 POSIX 輔助函式會將其回報為不支援。

## 密碼驗證 {#password-authentication}

在建構目標物件前先取得憑證，並確保其不會出現在指令引數與診斷訊息中：

```typescript
import { $ } from '@xec-sh/core';

const password = process.env.SSH_PASSWORD;
if (!password) throw new Error('Provide SSH_PASSWORD through the credential provider');
try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    password,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

若要使用代理程式，請提供其 socket 路徑或具型別的 `SSHAgent` 實作。轉發代理程式會賦予遠端主機使用其簽章能力的權限；請僅針對預期的目標啟用 `agentForward`。`authHandler` 用於控制明確的驗證順序；`tryKeyboard` 與 `onKeyboardInteractive` 則用於處理互動式驗證挑戰。

## 主機金鑰驗證 {#host-key-verification}

| 組態 | 效果 |
| --- | --- |
| `hostKeyChecking: 'strict'` | 預設值：拒絕未知、已變更或已撤銷的金鑰 |
| `hostKeyChecking: 'accept-new'` | 明確記錄未知金鑰；拒絕變更與撤銷的金鑰 |
| `hostKeyChecking: 'off'` | 明確停用主機身份驗證 |
| `expectedHostFingerprint` | 要求經過獨立驗證的 SHA256 指紋 |
| `hostVerifier` | 套用應用程式提供的原始金鑰布林/Promise 驗證函式 |

設定 `knownHostsPath` 以指定明確的信任檔案；否則用戶端會使用 `~/.ssh/known_hosts`。請勿同時併用指紋固定（pin）與自訂驗證函式。舊版的 `hostHash` 選項會遭到拒絕。系統支援演算法限制，但無法啟用執行階段或套件策略本身不支援的演算法。

驗證失敗或主機金鑰遭到拒絕時不會自動重試。透過 `probeHostKey` 觀察到的全新金鑰在經過獨立驗證前仍屬於不受信任狀態。關於首次使用寫入復原與撤銷行為，請參閱[主機信任](../../ssh/security.md#host-trust)。

## 安全性最佳實務 {#security-best-practices}

在建立正式環境連線前先行佈建主機信任。將私鑰與密碼妥善保存於適當的憑證提供者中。優先選擇具備最小必要權限的代理程式或金鑰；當遠端作業可以使用專用憑證時，應避免轉發代理程式。

金鑰輪替會變更連線集區的驗證身份。快取連線在再次借出前會重新檢查主機信任狀態，但編輯檔案並不會在遠端撤銷已建立的活動工作階段。請依據應用程式的授權策略淘汰這些工作階段。

SSH 登入與 sudo 屬於不同的安全邊界：sudo 憑證傳遞機制請參閱 [sudo 安全性](./sudo-security.md)。

## 相關文件 {#related-documentation}

- [SSH 函式庫](../../ssh/overview.md)
- [連線組態](./connection-config.md)
- [互動式 Shell 與主機固定](./interactive-shell.md)
- [信任與密碼學](../../ssh/security.md)
