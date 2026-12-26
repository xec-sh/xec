---
title: "forward"
description: "リモートターゲットからローカルマシンへポートをフォワーディングします"
slug: "/ja/docs/commands/built-in/forward"
locale: "ja"
canonicalId: "commands/built-in/forward"
canonicalSha256: "89cb639e31cc7713"
---

# forward {#forward}

ローカルシステムとリモートターゲット（SSH ホスト、Docker コンテナ、Kubernetes Pod）間でポートをフォワーディングします。

## 構文 {#synopsis}

```bash
xec forward [options] <target> <port-mapping>
xec fwd [options] <target> <port-mapping>  # Alias
```

## 説明 {#description}

`forward` コマンドは、ローカルマシンとリモートターゲット間にポートフォワーディングトンネルを確立します。SSH ポートフォワーディング、Docker コンテナのポートマッピング、および Kubernetes Pod のポートフォワーディングをサポートしています。

## 引数 {#arguments}

- `<target>` - フォワーディング元のターゲット（SSH ホスト、Docker コンテナ、または Kubernetes Pod）
- `<port-mapping>` - ポートマッピングの指定（下記の「ポートマッピングの形式」を参照）

### ポートマッピングの形式 {#port-mapping-format}

ポートマッピングは次のように指定できます:
- `PORT` - 同じポート番号をフォワーディング（local:PORT → remote:PORT）
- `LOCAL:REMOTE` - ローカルポートを異なるリモートポートへフォワーディング
- `0:REMOTE` - 利用可能なローカルポートを自動選択
- `PORT1,PORT2` - 複数のポートをフォワーディング（カンマ区切り）
- `LOCAL1:REMOTE1,LOCAL2:REMOTE2` - 複数のカスタムマッピング

## オプション {#options}

### 共通オプション {#common-options}

- `-o, --output <format>` - 出力形式: `text`（デフォルト）、`json`、`yaml`、`csv`
- `-c, --config <path>` - 設定ファイルへのパス

### 一般オプション {#general-options}

- `-p, --profile <profile>` - 使用する設定プロファイル
- `-i, --interactive` - ポートフォワーディングを設定するための対話モード
- `-b, --bind <address>` - ローカルバインドアドレス（デフォルト: `127.0.0.1`）
- `-r, --reverse` - リバースポートフォワーディング（リモートからローカルへ）- SSH ターゲットのみ
- `--background` - ポートフォワーディングをバックグラウンドで実行
- `-v, --verbose` - 詳細出力を有効化
- `-q, --quiet` - 出力を抑制
- `--dry-run` - 確立せずにポートフォワーディングをプレビュー

## 例 {#examples}

### 基本的なポートフォワーディング {#basic-port-forwarding}

一般的なサービスポートをフォワーディングします:

```bash
# Forward PostgreSQL from SSH host
xec forward hosts.db 5432

# Forward MySQL from Docker container
xec forward containers.mysql 3306

# Forward Redis from Kubernetes pod
xec forward pods.redis 6379
```

### カスタムポートマッピング {#custom-port-mapping}

異なるローカルポートにマッピングします:

```bash
# Forward remote port 80 to local port 8080
xec forward pods.webapp 8080:80

# Forward remote PostgreSQL to local port 15432
xec forward hosts.database 15432:5432

# Forward multiple services
xec forward hosts.server 8080:80,8443:443
```

### 自動ポート選択 {#auto-port-selection}

Xec に利用可能なローカルポートを自動選択させます:

```bash
# Auto-select local port for remote service
xec forward hosts.api 0:3000

# Auto-select for multiple ports
xec forward containers.app 0:8080,0:9090
```

### 異なるバインドアドレス {#different-bind-addresses}

ローカルバインドアドレスを制御します:

```bash
# Bind to all interfaces (accessible from network)
xec forward --bind 0.0.0.0 hosts.web 8080:80

# Bind to specific interface
xec forward --bind 192.168.1.100 containers.api 3000

# Default: localhost only (127.0.0.1)
xec forward hosts.db 5432
```

### バックグラウンドモード {#background-mode}

ポートフォワーディングをバックグラウンドで実行します:

```bash
# Start forwarding in background
xec forward --background pods.service 8080

# Multiple background forwards
xec forward --background hosts.db 5432
xec forward --background hosts.cache 6379
```

### 対話モード {#interactive-mode}

設定に対話形式のプロンプトを使用します:

```bash
# Interactive setup
xec forward -i

# Prompts for:
# - Target type (SSH/Docker/Kubernetes)
# - Specific target selection
# - Remote port
# - Local port configuration
# - Additional options
```

## ターゲットタイプ {#target-types}

### SSH ホスト {#ssh-hosts}

SSH トンネル経由でポートをフォワーディングします:

```bash
# Basic SSH forwarding
xec forward hosts.prod 3000

# Multiple SSH forwards
xec forward hosts.gateway 80,443,3306

# Custom SSH host configuration
xec forward hosts.bastion 22222:22
```

### Docker コンテナ {#docker-containers}

Docker コンテナからポートをフォワーディングします:

```bash
# Forward from running container
xec forward containers.webapp 8080

# Forward multiple container ports
xec forward containers.stack 3000,3001,3002

# Uses Docker networking internally
xec forward containers.db 27017
```

### Kubernetes Pod {#kubernetes-pods}

Kubernetes Pod からポートをフォワーディングします:

```bash
# Forward from pod
xec forward pods.frontend 3000

# Forward with namespace (from config)
xec forward pods.backend 8080

# Multiple pod ports
xec forward pods.monitoring 9090,9093,3000
```

## 高度な使用方法 {#advanced-usage}

### 複数ポートのフォワーディング {#multiple-port-forwarding}

複数のポートを同時にフォワーディングします:

```bash
# Forward web and API ports
xec forward hosts.server 80,443,3000,8080

# Different local/remote mappings
xec forward containers.stack 8080:80,8443:443,13306:3306

# Mix auto and fixed ports
xec forward pods.services 0:9090,8080:8080,0:3000
```

### トンネルチェーン {#tunnel-chains}

複雑なフォワーディングシナリオを作成します:

```bash
# Forward through jump host (configured in SSH)
xec forward hosts.internal-db 5432

# Access container through SSH tunnel
xec forward hosts.docker-host 8080:80

# Kubernetes through bastion
xec forward hosts.k8s-bastion 6443:6443
```

### サービスディスカバリ {#service-discovery}

サービスディスカバリパターンと組み合わせて使用します:

```bash
# Forward all database ports
xec forward hosts.db 5432,6379,27017

# Forward monitoring stack
xec forward pods.monitoring 3000,9090,9093,8086

# Forward development services
xec forward containers.dev 3000,3001,4200,8080
```

## 設定 {#configuration}

`.xec/config.yaml` にデフォルトのフォワードオプションを設定します:

```yaml
targets:
  hosts:
    database:
      type: ssh
      host: db.internal
      username: deploy
      # SSH config for tunneling
      localForward:
        - 5432:localhost:5432
        - 6379:localhost:6379

commands:
  forward:
    bind: "127.0.0.1"
    background: false
```

## ネットワークセキュリティ {#network-security}

### バインドアドレスのセキュリティ {#bind-address-security}

- `127.0.0.1`（デフォルト）- ローカルアクセスのみ
- `0.0.0.0` - ネットワークからアクセス可能（注意して使用してください）
- 特定の IP - 特定のネットワークインターフェースにバインド

### ファイアウォールの考慮事項 {#firewall-considerations}

```bash
# Local-only (safe default)
xec forward hosts.db 5432

# Network accessible (requires firewall rules)
xec forward --bind 0.0.0.0 hosts.api 8080

# Check local port usage
netstat -an | grep LISTEN
```

## トラブルシューティング {#troubleshooting}

### よくある問題 {#common-issues}

**ポートがすでに使用中（Port already in use）:**
```bash
# Use different local port
xec forward hosts.service 18080:8080

# Or auto-select
xec forward hosts.service 0:8080
```

**権限が拒否された（ポート < 1024）:**
```bash
# Use higher local port
xec forward hosts.web 8080:80

# Or use sudo (not recommended)
sudo xec forward hosts.web 80
```

**接続が拒否された（Connection refused）:**
- ターゲットサービスが実行中であることを確認する
- ファイアウォールルールを確認する
- ターゲット設定を確認する

### デバッグ {#debugging}

```bash
# Verbose output for debugging
xec forward -v hosts.service 3000

# Dry run to test configuration
xec forward --dry-run pods.app 8080:80

# Check active forwards
ps aux | grep "xec forward"
netstat -an | grep LISTEN
```

## クリーンアップ {#cleanup}

ポートフォワードは次の場合に自動的にクリーンアップされます:
- プロセスが終了したとき（Ctrl+C）
- ターミナルセッションが終了したとき
- システムがシャットダウンしたとき

バックグラウンドのフォワードの場合:
```bash
# Find forward processes
ps aux | grep "xec forward"

# Kill specific forward
kill <pid>

# Kill all forwards
pkill -f "xec forward"
```

## パフォーマンスに関する考慮事項 {#performance-considerations}

- SSH フォワーディングには暗号化のオーバーヘッドが加わります
- Docker フォワーディングは効率化のために `socat` を使用します
- Kubernetes フォワーディングはネイティブの `kubectl` を使用します
- 可能な場合、複数のポートは同じトンネルを共有します

## 制限事項 {#limitations}

- リバースフォワーディング（`-r`）は SSH ターゲットでのみ利用可能です
- UDP フォワーディングはサポートされていません
- 動的ポートフォワーディング（SOCKS）は利用できません
- ターゲットあたり最大 65535 ポートまで

## 関連コマンド {#related-commands}

- [on](on.md) - SSH ホスト上でコマンドを実行
- [in](in.md) - コンテナまたは Pod 内でコマンドを実行
- [copy](copy.md) - ターゲットとの間でファイルを転送

## 終了コード {#exit-codes}

- `0` - 成功、フォワーディング確立済み
- `1` - 一般エラー
- `2` - 無効な引数
- `3` - ターゲットが見つかりません
- `4` - ポートのバインドに失敗しました
- `5` - ネットワークエラー
