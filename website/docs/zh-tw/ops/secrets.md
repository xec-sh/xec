---
sidebar_position: 9
sidebar_label: "機密資訊"
title: "機密管理"
description: "加密機密儲存與 SecretManager API"
slug: "/zh-tw/docs/ops/secrets"
locale: "zh-tw"
canonicalId: "ops/secrets"
canonicalSha256: "f8bbb6b5d9a98f8c"
---

# 機密管理 {#secret-management}

具備多種提供者（provider）後端的加密機密儲存機制。

## 使用方式 {#usage}

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/path/to/secrets' },
});

// Store a secret
await secrets.set('db_password', 'my-secret-value');

// Retrieve a secret
const password = await secrets.get('db_password');

// Delete a secret
await secrets.delete('db_password');
```

## 提供者 {#providers}

| 提供者 | 說明 |
|----------|-------------|
| `local` | 加密檔案儲存（AES-256-GCM） |
| `env` | 環境變數 |
| `dotenv` | .env 檔案 |
| `vault` | HashiCorp Vault |
| `aws-secrets` | AWS Secrets Manager |
| `1password` | 1Password |

## 組態設定 {#configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const config = new ConfigurationManager({
  secretProvider: {
    type: 'local',
    config: { dir: '/var/secrets/myapp' },
  },
  secretsDir: '/var/secrets/myapp',
});
```

## 在組態檔案中使用 {#in-config-files}

在 YAML 組態中參照機密資訊：

```yaml
targets:
  production:
    type: ssh
    host: prod.example.com
    password: "${secret:ssh_password}"
```

`${secret:name}` 語法會在載入組態期間由 `VariableInterpolator` 解析。

## 加密機制 {#encryption}

`local` 提供者使用 **AES-256-GCM** 進行加密，並透過 **scrypt** 從每筆機密資訊各自獨立的隨機鹽值（salt）衍生金鑰。檔案會以僅限擁有者讀寫（`0600`）的權限寫入僅限擁有者存取（`0700`）的目錄中。

### 金鑰的組成及其保護範圍 {#what-the-key-is-made-of-and-what-that-protects}

預設情況下，金鑰材料來自機器識別碼——macOS 上的硬體 UUID，或 Linux 上的 `/etc/machine-id`。這足以讓儲存的檔案在其他地方毫無用處：例如備份、同步資料夾、誤入的版本控制儲存庫，或是遭竊的磁碟。

但它**無法**防範已經能在該台機器上讀取該檔案的人。該識別碼並非秘密——`/etc/machine-id` 是所有人皆可讀取的——因此任何同時擁有密文*與*本地存取權的人都掌握了金鑰的兩半要素。真正阻擋他們的是檔案權限模式，而加密則是其背後的第二道防線。

當您需要讓金鑰依賴於機器本身並未持有的資訊時，請加入密碼片語（passphrase）：

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/var/secrets/myapp', passphrase: process.env.XEC_SECRETS_PASSPHRASE },
});
```

密碼片語會與機器識別碼結合，因此解密時必須同時具備兩者。`changePassphrase()` 會重新加密所有機密資訊；它要嘛全部寫入成功，要嘛完全不寫入，因此中途輸入錯誤的密碼片語不會讓儲存庫分裂成使用兩把不同金鑰的狀態。

對於必須在機器損毀後仍能存活，或需要由多人共享的機密資訊，請使用專為此設計的提供者——`vault`、`aws-secrets` 或 `1password`。
