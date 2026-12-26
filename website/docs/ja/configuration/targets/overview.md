---
title: "ターゲットの概要"
description: "Xec における実行ターゲットの理解"
slug: "/ja/docs/configuration/targets/overview"
locale: "ja"
canonicalId: "configuration/targets/overview"
canonicalSha256: "2f7c6b6aac6d1180"
---

# ターゲットの概要 {#targets-overview}

ターゲットはコマンドを実行する場所を定義します。ターゲットは `.xec/config.yaml` に一度宣言しておけば、コマンドライン、タスク、スクリプトから名前で参照できます。

## ターゲットの種類 {#target-types}

Xec は 4 種類のターゲットをサポートしています:

### 1. ローカル {#1-local}

Xec を実行しているマシンです。設定なしで常に `local` として利用できます:

```bash
xec in local "make build"
```

### 2. SSH ホスト {#2-ssh-hosts}

リモートサーバーです。`targets.hosts` 配下に宣言します:

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/prod_key
```

### 3. Docker コンテナ {#3-docker-containers}

コンテナです。`targets.containers` 配下に宣言します（既存のコンテナ、またはコマンドごとに新規作成するコンテナを指定できます）:

```yaml
targets:
  containers:
    app:
      container: my-app-container   # exec in a running container
    build:
      image: node:22                # fresh container per command
      volumes:
        - .:/src
```

### 4. Kubernetes Pod {#4-kubernetes-pods}

Pod です。`targets.pods` 配下に宣言します:

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: "-l app=api"
      container: app
```

## ターゲットの解決 {#target-resolution}

ターゲットはドット記法で参照します:

```bash
xec in hosts.production "ls -la"
xec in containers.app "ps aux"
xec in pods.api "env"
```

パターンを使って複数のターゲットを一度に選択できます。ワイルドカードとブレース展開の両方が使用可能です:

```bash
# All hosts matching a wildcard, in parallel
xec on "hosts.web-*" "uptime" --parallel

# Brace expansion
xec on "hosts.web-{1,2,3}" "systemctl status nginx"
```

## デフォルト設定 {#defaults}

`targets.defaults` はすべてのターゲットに継承される値を設定し、種類固有のブロックは各種類に適用されます。個別のターゲットはその両方を上書きします:

```yaml
targets:
  defaults:
    ssh:
      user: deploy        # every SSH host logs in as deploy
      port: 22

  hosts:
    web:
      host: web.example.com          # inherits user and port
    special:
      host: special.example.com
      port: 2222                     # overrides only the port
```

## 環境変数 {#environment-variables}

すべてのターゲットタイプは `env` を受け付け、その上で実行される各コマンドに適用されます:

```yaml
targets:
  hosts:
    app:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
```

## タスクでの複数ターゲットの指定 {#multiple-targets-in-tasks}

タスクのステップは複数のターゲットにまたがって実行できます:

```yaml
targets:
  hosts:
    web-1:
      host: web1.example.com
      user: deploy
    web-2:
      host: web2.example.com
      user: deploy

tasks:
  restart-web:
    targets:
      - hosts.web-1
      - hosts.web-2
    command: systemctl restart nginx
```

詳細は [マルチステップタスク](../tasks/multi-step-tasks.md) を参照してください。

## 接続の動作 {#connection-behaviour}

SSH 接続は自動的にプールされ再利用されます。Docker および Kubernetes のコマンドは `docker` および `kubectl` を経由して実行されます。プールサイズ、sudo、SFTP 制限はターゲットごとの YAML ではなく、`@xec-sh/core` におけるプロセス全体のアダプター設定です。詳細は [接続設定](../../targets/ssh/connection-config.md) を参照してください。

## ベストプラクティス {#best-practices}

### わかりやすい名前を付ける {#use-meaningful-names}

```yaml
# Good - the name says what it is
targets:
  hosts:
    web-production:
      host: web1.prod.example.com
      user: deploy

# Bad - unclear
targets:
  hosts:
    srv2:
      host: 10.0.0.2
      user: root
```

### 認証情報はシークレットに保管する {#keep-credentials-in-secrets}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      passphrase: ${secrets.ssh_passphrase}
```

### プロファイルで環境を切り替える {#vary-environments-with-profiles}

```yaml
profiles:
  dev:
    targets:
      hosts:
        app:
          host: localhost
          port: 2222
  prod:
    targets:
      hosts:
        app:
          host: app.example.com
```

[プロファイル](../profiles/overview.md) を参照してください。

## トラブルシューティング {#troubleshooting}

```bash
# Test a target
xec in hosts.production "echo ok"

# Verbose output
xec --verbose in hosts.production "echo ok"

# Show the resolved configuration
xec config get targets.hosts.production

# Validate the whole config file
xec config validate
```

## 次のステップ {#next-steps}

- [SSH ターゲット](./ssh-targets.md) - リモートサーバーの設定
- [Docker ターゲット](./docker-targets.md) - コンテナの設定
- [Kubernetes ターゲット](./kubernetes-targets.md) - Pod の設定

## 関連項目 {#see-also}

- [in コマンド](../../commands/built-in/in.md) - ターゲット上でのコマンド実行
- [on コマンド](../../commands/built-in/on.md) - SSH ホスト上でのコマンド実行
