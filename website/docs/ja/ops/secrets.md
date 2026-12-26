---
sidebar_position: 9
sidebar_label: "シークレット"
title: "シークレット管理"
description: "暗号化されたシークレットストレージと SecretManager API"
slug: "/ja/docs/ops/secrets"
locale: "ja"
canonicalId: "ops/secrets"
canonicalSha256: "f8bbb6b5d9a98f8c"
---

# シークレット管理 {#secret-management}

複数のプロバイダーバックエンドを備えた暗号化シークレットストレージです。

## 使用方法 {#usage}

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

## プロバイダー {#providers}

| プロバイダー | 説明 |
|----------|-------------|
| `local` | 暗号化ファイルストレージ（AES-256-GCM） |
| `env` | 環境変数 |
| `dotenv` | .env ファイル |
| `vault` | HashiCorp Vault |
| `aws-secrets` | AWS Secrets Manager |
| `1password` | 1Password |

## 設定 {#configuration}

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

## 設定ファイルでの使用 {#in-config-files}

YAML 設定ファイルでシークレットを参照します:

```yaml
targets:
  production:
    type: ssh
    host: prod.example.com
    password: "${secret:ssh_password}"
```

`${secret:name}` 構文は設定の読み込み時に `VariableInterpolator` によって解決されます。

## 暗号化 {#encryption}

`local` プロバイダーは **AES-256-GCM** で暗号化し、シークレットごとのランダムソルトから **scrypt** で鍵を導出します。ファイルは所有者のみ読み書き可能（`0600`）な権限で、所有者のみアクセス可能なディレクトリ（`0700`）に書き込まれます。

### 鍵の構成要素と保護範囲 {#what-the-key-is-made-of-and-what-that-protects}

デフォルトでは、鍵の素材はマシン識別子（macOS ではハードウェア UUID、Linux では `/etc/machine-id`）です。これにより、バックアップ、同期フォルダー、誤って登録されたリポジトリ、盗難されたディスクなど、保存されたファイルを別の場所へ持ち出しても無価値になります。

これは、そのマシン上のファイルをすでに読み取れる攻撃者に対する防御には**なりません**。識別子は秘密ではなく（`/etc/machine-id` は誰でも読み取り可能です）、暗号文*と*ローカルアクセスの両方を持つ者は両方の要素を手に入れることができます。こうしたアクセスを防ぐのはファイルモードであり、暗号化はその背後にある第 2 の防御層です。

マシンが保持していない要素に鍵を依存させる必要がある場合は、パスフレーズを追加してください:

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/var/secrets/myapp', passphrase: process.env.XEC_SECRETS_PASSPHRASE },
});
```

パスフレーズはマシン識別子と組み合わされるため、復号には両方が必要になります。`changePassphrase()` はすべてのシークレットを再暗号化します。すべて書き込むかまったく書き込まないかのいずれかであるため、途中でパスフレーズが誤っていてもストアが 2 つの鍵に分割されたままになることはありません。

マシンの紛失に耐える必要があるシークレットや、複数人で共有するシークレットには、`vault`、`aws-secrets`、または `1password` など、その用途向けに作られたプロバイダーを使用してください。
