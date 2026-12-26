---
sidebar_position: 9
sidebar_label: "密钥"
title: "密钥管理"
description: "加密密钥存储与 SecretManager API"
slug: "/zh/docs/ops/secrets"
locale: "zh"
canonicalId: "ops/secrets"
canonicalSha256: "f8bbb6b5d9a98f8c"
---

# 密钥管理 {#secret-management}

支持多种提供方后端的加密密钥存储。

## 用法 {#usage}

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

## 提供方 {#providers}

| 提供方 | 说明 |
|----------|-------------|
| `local` | 加密文件存储（AES-256-GCM） |
| `env` | 环境变量 |
| `dotenv` | .env 文件 |
| `vault` | HashiCorp Vault |
| `aws-secrets` | AWS Secrets Manager |
| `1password` | 1Password |

## 配置 {#configuration}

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

## 在配置文件中使用 {#in-config-files}

在 YAML 配置中引用密钥：

```yaml
targets:
  production:
    type: ssh
    host: prod.example.com
    password: "${secret:ssh_password}"
```

`${secret:name}` 语法会在加载配置时由 `VariableInterpolator` 解析。

## 加密机制 {#encryption}

`local` 提供方使用 **AES-256-GCM** 进行加密，并通过 **scrypt** 结合每个密钥专属的随机盐值派生密钥。文件以仅所有者可读写（`0600`）的权限写入仅所有者可访问（`0700`）的目录中。

### 密钥材料的构成及其防护边界 {#what-the-key-is-made-of-and-what-that-protects}

默认情况下，密钥材料取自机器标识符——macOS 上为硬件 UUID，Linux 上为 `/etc/machine-id`。这足以让存储的文件在其他地方失去可用性：例如备份、同步文件夹、本不应提交进入的代码仓库，或被盗的磁盘。

但它**不能**防住已经能够在该机器上读取文件的人。机器标识符并不是秘密——`/etc/machine-id` 是全局可读的——因此任何同时拥有密文*和*本地访问权限的人就同时拥有了两半信息。真正阻挡他们的是文件权限模式，而加密只是其后的第二道防线。

当您需要让密钥依赖于机器本身并不掌握的信息时，请添加口令（passphrase）：

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/var/secrets/myapp', passphrase: process.env.XEC_SECRETS_PASSPHRASE },
});
```

口令会与机器标识符组合使用，因此解密时必须同时具备两者。`changePassphrase()` 会重新加密所有密钥；它要么全部写入成功，要么全部不写入，从而避免中途输入错误口令导致密钥存储分裂为两套密钥加密的状态。

对于必须在机器损坏后依然保留、或需要多人共享的密钥，请使用专门为此设计的提供方——`vault`、`aws-secrets` 或 `1password`。
