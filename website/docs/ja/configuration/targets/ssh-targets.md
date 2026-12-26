---
title: "SSH ターゲット"
description: "リモート実行のための SSH ホストターゲットの設定"
slug: "/ja/docs/configuration/targets/ssh-targets"
locale: "ja"
canonicalId: "configuration/targets/ssh-targets"
canonicalSha256: "8dbacf6f5a8c0e7a"
---

# SSH ターゲット {#ssh-targets}

SSH ターゲットはリモートホスト上でコマンドを実行します。`.xec/config.yaml` の `targets.hosts` 配下に宣言し、`hosts.<name>` として参照します。

## 基本設定 {#basic-configuration}

```yaml
targets:
  hosts:
    web-server:
      host: web.example.com
      user: deploy
      privateKey: ~/.ssh/id_rsa
```

```bash
xec on hosts.web-server "uptime"
```

## リファレンス {#reference}

CLI が SSH 接続に転送するフィールドは以下のとおりです：

```yaml
targets:
  hosts:
    server:
      # Required
      host: server.example.com       # Hostname or IP address

      # Authentication (key or password)
      user: deploy                   # SSH username
      privateKey: ~/.ssh/id_rsa      # Path to private key
      password: ${secrets.password}  # Password (store as a secret)
      passphrase: ${secrets.phrase}  # Key passphrase

      # Connection
      port: 22                       # SSH port (default: 22)
      hostKeyChecking: accept-new    # accept-new | strict | off
      knownHostsPath: ~/.ssh/known_hosts

      # Environment for every command on this target
      env:
        NODE_ENV: production
```

ホストエントリ配下のその他のキーはパーサーによって受け入れられますが、接続には影響しません。コネクションプーリング、sudo、SFTP の同時実行数、およびキープアライブはターゲットごとの YAML ではなく、`@xec-sh/core` におけるプロセス全体のアダプター設定です。詳細は [接続設定](../../targets/ssh/connection-config.md) および [Sudo とセキュリティ](../../targets/ssh/sudo-security.md) を参照してください。

## 認証 {#authentication}

### 秘密鍵 {#private-key}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      passphrase: ${secrets.key_passphrase}  # only if the key is encrypted
```

`privateKey` は単一のパスです。SSH エージェント連携はないため、ターゲットには鍵またはパスワードのいずれかが必要です。

### パスワード {#password}

```yaml
targets:
  hosts:
    legacy:
      host: old-server.example.com
      user: admin
      password: ${secrets.legacy_password}  # never hardcode
```

## ホスト鍵の検証 {#host-key-checking}

`hostKeyChecking` のデフォルトは `accept-new` です。初回接続時にホストの鍵が記録され、それ以降の不一致は拒否されます。

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      hostKeyChecking: strict        # refuse hosts not already in known_hosts

    test-fixture:
      host: localhost
      port: 2222
      user: test
      hostKeyChecking: off           # disposable hosts whose keys change on rebuild
      knownHostsPath: ./test/known_hosts
```

`off` は、テストコンテナのような使い捨てホストに対してのみ使用してください。

## 環境変数 {#environment-variables}

`env` は、ターゲット上で実行されるすべてのコマンドに適用されます：

```yaml
targets:
  hosts:
    app-server:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
        API_URL: https://api.example.com
```

## ホストの整理 {#organizing-hosts}

関連するホストは個別のエントリとして定義し、命名規則によってアドレス指定しやすいように整理します：

```yaml
targets:
  hosts:
    web-1:
      host: web1.example.com
      user: deploy
    web-2:
      host: web2.example.com
      user: deploy
    db-primary:
      host: db1.example.com
      user: dba
```

タスクでは 1 つのステップを複数のホストにまたがって実行できます。詳細は [マルチステップタスク](../tasks/multi-step-tasks.md) を参照してください。

## 例 {#examples}

### 本番 Web サーバー {#production-web-server}

```yaml
targets:
  hosts:
    production-web:
      host: prod-web.example.com
      user: deploy
      privateKey: ~/.ssh/prod_deploy_key
      hostKeyChecking: strict
      env:
        NODE_ENV: production
        PORT: "3000"
```

### 開発サーバー {#development-server}

```yaml
targets:
  hosts:
    dev-server:
      host: dev.example.com
      user: developer
      privateKey: ~/.ssh/id_rsa
      env:
        NODE_ENV: development
        DEBUG: "*"
```

## トラブルシューティング {#troubleshooting}

```bash
# Test the connection
xec on hosts.production-web "echo ok"

# Verbose output
xec --verbose on hosts.production-web "echo ok"

# Show the resolved target configuration
xec config get targets.hosts.production-web
```

よくある失敗例：

- **Permission denied** — `user` の誤り、鍵パスの誤り、または鍵のパーミッション不備です。鍵は `chmod 600` にする必要があります。
- **Host key verification failed** — 記録された時点からホストの鍵が変更されています。`known_hosts` から古いエントリを削除するか、`knownHostsPath` で適切なファイルを指定してください。
- **Connection refused** — `port` の誤り、またはターゲット上で sshd が起動していません。

## セキュリティのベストプラクティス {#security-practices}

- パスワードよりも鍵認証を優先してください。
- パスワードやパスフレーズは YAML に直接書かず、[シークレット](../../commands/built-in/secrets.md)（`${secrets.name}`）に保管してください。
- 本番ターゲットには `hostKeyChecking: strict` を使用してください。
- `env` には必要な変数のみを指定し、シークレットを含めないでください。

## 次のステップ {#next-steps}

- [Docker ターゲット](./docker-targets.md) - コンテナ設定
- [Kubernetes ターゲット](./kubernetes-targets.md) - Pod 設定

## 関連項目 {#see-also}

- [SSH 実行](../../targets/ssh/overview.md) - SSH アダプター本体：sudo、SFTP、トンネル
- [on コマンド](../../commands/built-in/on.md) - SSH ホストでのコマンド実行
- [copy コマンド](../../commands/built-in/copy.md) - SSH 経由でのファイルコピー
- [forward コマンド](../../commands/built-in/forward.md) - SSH トンネリング
