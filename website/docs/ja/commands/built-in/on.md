---
title: "on"
description: "SSH ホスト上でコマンドを実行します"
slug: "/ja/docs/commands/built-in/on"
locale: "ja"
canonicalId: "commands/built-in/on"
canonicalSha256: "aaf4263dad12af43"
---

# on {#on}

SSH ホスト上でコマンドを実行します。

## 構文 {#synopsis}

```bash
xec on [options] <hosts> [command...]
```

## 説明 {#description}

`on` コマンドは、リモート SSH ホスト上でコマンド、スクリプト、またはタスクを実行します。並列実行、パターンマッチング、および直接 SSH 接続をサポートした統合的な SSH 実行機能を提供します。

## 引数 {#arguments}

- `<hosts>` - SSH ホストの指定（パターンをサポート）
- `[command...]` - 実行するコマンド（REPL / 対話モードでは省略可能）

### ホストの指定 {#host-specification}

ホストは次のように指定できます:
- `hosts.name` - 設定済みの SSH ホスト
- `hosts.*` - すべての設定済み SSH ホスト
- `hosts.web-*` - パターンマッチング
- `{hosts.web1,hosts.web2}` - 複数の特定ホスト
- `user@hostname` - 直接 SSH 接続
- `hostname` - 直接接続（現在のユーザーを使用）

## オプション {#options}

### 共通オプション {#common-options}

- `-o, --output <format>` - 出力形式: `text`（デフォルト）、`json`、`yaml`、`csv`
- `-c, --config <path>` - 設定ファイルへのパス

### 一般オプション {#general-options}

- `-p, --profile <profile>` - 使用する設定プロファイル
- `-i, --interactive` - ホストとオプションを選択するための対話モード
- `--task <task>` - ホスト上で設定済みタスクを実行
- `--repl` - `$target` が利用可能な REPL セッションを開始
- `-t, --timeout <duration>` - コマンドのタイムアウト（例: 30s、5m）
- `-e, --env <key=value>` - 環境変数（複数回指定可能）
- `-d, --cwd <path>` - リモートホスト上の作業ディレクトリ
- `-u, --user <user>` - コマンドを実行するユーザー（設定を上書き）
- `--parallel` - 複数のホストで並列実行
- `--max-concurrent <n>` - 最大同時実行数（デフォルト: 10）
- `--fail-fast` - 並列モードで最初の失敗時に停止
- `--max-failures <n>` - `n` 回の失敗後、またはフリートの一定割合（`20%`）の失敗後に停止
- `-v, --verbose` - 詳細出力を有効化
- `-q, --quiet` - 出力を抑制
- `--dry-run` - 実行せずに実行内容をプレビュー

## 例 {#examples}

### 基本的なコマンド実行 {#basic-command-execution}

SSH ホスト上でシンプルなコマンドを実行します:

```bash
# Single host
xec on hosts.web-1 "uptime"

# Multiple hosts with pattern
xec on hosts.web-* "df -h"

# All SSH hosts
xec on hosts.* "date"

# Direct SSH connection
xec on deploy@server.com "ls -la"
```

### 並列実行 {#parallel-execution}

複数のホスト上で同時にコマンドを実行します:

```bash
# Check service status on all web servers
xec on hosts.web-* "systemctl status nginx" --parallel

# Deploy to multiple servers
xec on hosts.app-* "./deploy.sh" --parallel --max-concurrent 5

# Stop on first failure
xec on hosts.* "npm test" --parallel --fail-fast

# Or tolerate a few: stop once a fifth of the fleet has failed
xec on hosts.* "./deploy.sh" --parallel --max-failures 20%
```

同一の出力はグループ化されるため、他と異なる結果を出しているマシンを探し回る必要がなく、ひと目で把握できます:

```console
$ xec on hosts.web-* "cat /etc/os-release | head -1" --parallel
web-1, web-2, web-4, web-5
  PRETTY_NAME="Ubuntu 24.04.1 LTS"
web-3
  PRETTY_NAME="Ubuntu 22.04.5 LTS"
✓ 5/5 in 1.2s
```

どちらの上限も、新しいホストの*開始*を停止します。すでに実行中のホストは完了まで処理が続けられるため、結果は破棄されずに報告され、開始されなかったホストも名前が一覧表示されます。

### スクリプトの実行 {#script-execution}

SSH コンテキストでスクリプトを実行します:

```bash
# Execute TypeScript script
xec on hosts.db-master ./scripts/backup.ts

# Execute JavaScript file
xec on hosts.worker ./migrate.js

# Script with $target context
xec on hosts.app ./deploy-script.js
```

### タスクの実行 {#task-execution}

ホスト上で設定済みタスクを実行します:

```bash
# Run deploy task
xec on hosts.production --task deploy

# Run backup task on all databases
xec on hosts.db-* --task backup --parallel

# Run health check task
xec on hosts.* --task health-check
```

### REPL モード {#repl-mode}

SSH コンテキストで REPL を開始します:

```bash
# Start REPL for single host
xec on hosts.dev --repl

# Access host in REPL
# > await $target`ls -la`
# > const mem = await $target`free -m`
```

### 対話モード {#interactive-mode}

対話型プロンプトを使用して設定を行います:

```bash
# Interactive host selection and execution
xec on --interactive

# Prompts for:
# - Host selection (single/multiple)
# - Execution type (command/script/task/REPL)
# - Execution options (parallel, timeout, etc.)
```

### 環境変数 {#environment-variables}

リモート実行用の環境変数を設定します:

```bash
# Single variable
xec on hosts.app -e NODE_ENV=production "node server.js"

# Multiple variables
xec on hosts.worker -e DB_HOST=localhost -e DB_PORT=5432 "./process.sh"

# Override PATH
xec on hosts.build -e PATH=/custom/bin:$PATH "which node"
```

### 作業ディレクトリ {#working-directory}

リモートの作業ディレクトリを設定します:

```bash
# Change to specific directory
xec on hosts.app -d /var/www/html "git pull"

# Run from user home
xec on hosts.backup -d ~ "./backup.sh"

# Temporary directory
xec on hosts.temp -d /tmp "rm -rf old-files-*"
```

### タイムアウト制御 {#timeout-control}

実行タイムアウトを設定します:

```bash
# 30 second timeout
xec on hosts.test -t 30s "npm test"

# 5 minute timeout for longer operations
xec on hosts.build -t 5m "make all"

# 1 hour for backup operations
xec on hosts.backup -t 1h "./full-backup.sh"
```

### ユーザーの上書き {#user-override}

別のユーザーとして実行します:

```bash
# Run as root
xec on hosts.app -u root "apt-get update"

# Run as deploy user
xec on hosts.production -u deploy "./deploy.sh"

# Override configured user
xec on hosts.db -u postgres "psql -c 'SELECT version()'"
```

## 高度な使用方法 {#advanced-usage}

### パターンマッチング {#pattern-matching}

パターンを使用して複数のホストを選択します:

```bash
# Wildcard matching
xec on hosts.web-* "nginx -t"

# Brace expansion
xec on {hosts.web1,hosts.web2,hosts.db1} "uptime"

# All hosts
xec on hosts.* "uname -a"

# Complex patterns
xec on "hosts.{prod,staging}-web-*" "systemctl status"
```

### 直接 SSH 接続 {#direct-ssh-connections}

設定ファイルにないホストに接続します:

```bash
# User@host format
xec on admin@192.168.1.100 "ls -la"

# Hostname only (uses current user)
xec on example.com "date"

# Multiple direct connections
xec on user@host1,user@host2 "uptime" --parallel
```

### 並列実行の制御 {#parallel-execution-control}

並列実行をきめ細かく調整します:

```bash
# Limited concurrency
xec on hosts.* "heavy-task.sh" --parallel --max-concurrent 3

# Fail fast on error
xec on hosts.prod-* "test.sh" --parallel --fail-fast

# Progress reporting
xec on hosts.* "backup.sh" --parallel -v
```

### コマンドの連結 {#command-chaining}

複数のコマンドを実行します:

```bash
# Sequential commands
xec on hosts.app "cd /app && git pull && npm install && npm run build"

# Conditional execution
xec on hosts.db "pg_isready && pg_dump mydb > backup.sql"

# Pipe operations
xec on hosts.log "tail -f /var/log/app.log | grep ERROR"
```

### スクリプトコンテキスト {#script-context}

スクリプトは SSH コンテキストにアクセスできます:

```javascript
// deploy.js
const hostname = await $target`hostname`.text();
console.log(`Deploying to ${hostname}`);

await $target`cd /app && git pull`;
await $target`npm install`;
await $target`npm run build`;
```

## 設定 {#configuration}

`.xec/config.yaml` で SSH ホストを設定します:

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.10
      username: deploy
      port: 22
      privateKey: ~/.ssh/id_rsa
    
    db-master:
      type: ssh
      host: db.example.com
      username: admin
      password: $SSH_PASSWORD  # From environment
      
    bastion:
      type: ssh
      host: bastion.example.com
      username: jump
      # SSH config for ProxyJump handled

commands:
  on:
    parallel: true
    maxConcurrent: 10
    timeout: "1m"
```

## SSH 機能 {#ssh-features}

### 接続オプション {#connection-options}

このコマンドは SSH 設定を尊重します:

```bash
# Uses SSH config file
xec on hosts.configured "date"

# Direct connection with defaults
xec on new-host.com "uptime"

# Connection pooling for efficiency
xec on hosts.* "quick-check" --parallel
```

### 認証 {#authentication}

複数の認証方式をサポートしています:
- SSH 鍵（推奨）
- SSH エージェント
- パスワード認証
- SSH 設定の ProxyJump

### 接続プーリング {#connection-pooling}

効率向上のため接続はプールされます:
- 既存の接続を再利用
- 並列コマンドで接続を共有
- 終了時に自動的にクリーンアップ

## エラーハンドリング {#error-handling}

このコマンドは SSH エラーを適切に処理します:

- 接続拒否（Connection refused）
- 認証失敗（Authentication failed）
- ホスト到達不能（Host unreachable）
- コマンドが見つからない（Command not found）
- 権限拒否（Permission denied）
- タイムアウト超過（Timeout exceeded）

詳細なエラー情報を確認するには `-v, --verbose` を使用してください。

## パフォーマンスに関する考慮事項 {#performance-considerations}

- 接続プーリングによりオーバーヘッドを削減
- 複数ホスト向けの並列実行
- 大容量出力向けのストリーミング
- バッチ操作に効率的

## セキュリティに関する注意 {#security-notes}

- パスワードよりも SSH 鍵を推奨
- パスワードは環境変数から読み取り
- 機密データはログに記録されない
- SSH の `known_hosts` を尊重

## トラブルシューティング {#troubleshooting}

### 接続の問題 {#connection-issues}

```bash
# Test SSH connection
ssh -v user@host

# Check SSH config
cat ~/.ssh/config

# Verify host key
ssh-keyscan hostname
```

### 認証の問題 {#authentication-problems}

```bash
# Check SSH agent
ssh-add -l

# Test with specific key
xec on hosts.server "date"
# Check config for correct key path
```

### タイムアウトの問題 {#timeout-issues}

```bash
# Increase timeout for slow connections
xec on hosts.remote -t 5m "long-running-task"

# Check network latency
ping hostname
```

## 関連コマンド {#related-commands}

- [in](in.md) - コンテナ／Pod 内で実行
- [run](run.md) - スクリプトやタスクを実行
- [forward](forward.md) - SSH ポートフォワーディング

## 出力 {#output}

stdout はコマンドの応答を出力し、stderr はその生成に関するあらゆる情報を出力します。進捗状況、警告、ホストごとの失敗、最終集計はすべて診断情報であるため、`xec on web-1 "cat /etc/hosts" > hosts` を実行すると、ファイル内容のみが書き込まれます。

1 つのホストのみを対象とした場合、その stdout はトリミングやプレフィックスなしでバイト単位でそのままパススルーされます。複数のホストを対象とした場合、出力は上記のようにグループ化され、グループ化されたレポート自体が応答となるため stdout に出力されます。

コマンド自身の stderr は常に stderr に出力されます。`--verbose` は不要です。

`-o json` を指定すると、これらすべてが 1 つのドキュメントに置き換わります:

```json
{
  "command": "uptime",
  "ok": false,
  "total": 3,
  "succeeded": 2,
  "failed": 1,
  "durationMs": 812,
  "targets": [
    { "target": "web-1", "ok": true, "exitCode": 0, "stdout": "…", "stderr": "", "durationMs": 210 }
  ],
  "skipped": []
}
```

空のフィールドも含め、すべてのフィールドが常に出力されます。

## 終了コード {#exit-codes}

- `0` - すべてのホストで成功
- コマンド自身の終了コード（ちょうど 1 つのホストのみが実行され、ゼロ以外で終了した場合）。これにより `xec on web-1 "test -f /etc/nginx.conf"` を `if` 文で使用できます。
- `1` - その他のすべての場合: 到達できなかったホストがある、パターンに一致するホストがない、複数のホストが失敗し単一のコードとして報告できない場合など
