---
title: "logs"
description: "任意のターゲットからログを表示およびストリーミングする"
slug: "/ja/docs/commands/built-in/logs"
locale: "ja"
canonicalId: "commands/built-in/logs"
canonicalSha256: "4ccb14bc843ee153"
---

# logs {#logs}

ローカル、SSH ホスト、Docker コンテナ、Kubernetes Pod といったあらゆるターゲットのログを、高度なフィルタリングや分析機能とともに表示およびストリーミングします。

## 概要 {#synopsis}

```bash
xec logs [options] [target] [path]
xec l [options] [target] [path]  # Alias
```

## 説明 {#description}

`logs` コマンドは、Xec 環境内のすべてのターゲット種別にわたって統一されたログ表示とストリーミングを提供します。リアルタイムのログストリーミング、パターンフィルタリング、時間ベースのクエリ、およびログ分析タスクをサポートしています。ターゲットを指定しない場合は対話モードが起動し、ターゲットの選択や表示オプションの設定をガイドします。

## 引数 {#arguments}

- `[target]` - ターゲット指定（対話モードでは省略可能）
- `[path]` - ログファイルのパス（SSH / ローカルターゲットでは必須、コンテナ / Pod では省略可能）

### ターゲット形式 {#target-format}

- `local` - ローカルファイルシステム
- `hosts.name` - SSH ホスト
- `containers.name` - Docker コンテナ
- `pods.name` - Kubernetes Pod
- `containers.*` - すべてのコンテナ（ワイルドカード対応）
- `hosts.web-*` - パターンマッチング

## オプション {#options}

### 共通オプション {#common-options}

- `-o, --output <format>` - 出力形式: `text`（デフォルト）、`json`、`yaml`、`csv`
- `-c, --config <path>` - 設定ファイルのパス

### 一般オプション {#general-options}

- `-p, --profile <profile>` - 使用する設定プロファイル
- `-v, --verbose` - デバッグ情報を含む詳細出力を有効にする
- `-q, --quiet` - 進捗およびメタデータ出力を抑制する
- `--dry-run` - 実行せずにログ操作をプレビューする

### ログ表示オプション {#log-viewing-options}

- `-f, --follow` - ログ出力を追跡する（新しいログをリアルタイムでストリーミング）
- `-n, --tail <lines>` - 末尾から表示する行数（デフォルト: 50）
- `--since <time>` - 指定した時刻以降のログを表示する（例: `10m`、`1h`、`2d`）
- `--until <time>` - 指定した時刻以前のログを表示する
- `-t, --timestamps` - ログ行にタイムスタンプを表示する
- `--previous` - 以前のコンテナのログを表示する（Kubernetes のみ）

### コンテナ / Pod 固有のオプション {#containerpod-specific-options}

- `--container <name>` - コンテナ名（複数コンテナを持つ Pod 用）

### フィルタリングオプション {#filtering-options}

- `-g, --grep <pattern>` - 正規表現パターンでログをフィルタリングする
- `-v, --invert` - grep マッチを反転する（一致する行を除外）
- `-A, --after <lines>` - grep マッチの後 N 行を表示する
- `-B, --before <lines>` - grep マッチの前 N 行を表示する
- `-C, --context <lines>` - grep マッチの前後 N 行を表示する

### 出力形式オプション {#output-format-options}

- `--no-color` - ログレベルの色付き出力を無効にする
- `--json` - メタデータ付きの JSON としてログを出力する
- `--prefix` - 各行の先頭にターゲット名を付与する
- `--timestamps` - ログ行にタイムスタンプを追加する

### マルチターゲットオプション {#multi-target-options}

- `--parallel` - 複数ターゲットからのログを並列表示する
- `--aggregate` - 複数ソースからのログを集約する（時系列ソート）

### タスク連携 {#task-integration}

- `--task <task>` - ログに対してログ分析タスクを実行する

## 使用例 {#examples}

### 基本的なログ表示 {#basic-log-viewing}

さまざまなターゲット種別から直近のログを表示します。

```bash
# View container logs
xec logs containers.app

# View SSH host logs
xec logs hosts.web-1 /var/log/nginx/access.log

# View Kubernetes pod logs
xec logs pods.api --tail 100

# View local log file
xec logs local /var/log/system.log
```

### リアルタイムログストリーミング {#real-time-log-streaming}

`--follow` フラグを使用してライブのログをストリーミングします。

```bash
# Stream container logs
xec logs containers.app -f

# Stream with limited initial lines
xec logs hosts.web-1 /var/log/app.log -f --tail 20

# Stream from specific container in pod
xec logs pods.worker --container sidecar -f
```

### 時間ベースのフィルタリング {#time-based-filtering}

時間範囲でログをフィルタリングします。

```bash
# Logs from last hour
xec logs containers.db --since 1h

# Logs from specific time range
xec logs hosts.api /var/log/app.log --since "2h ago" --until "1h ago"

# Recent logs with timestamps
xec logs pods.frontend --since 30m --timestamps
```

### パターンフィルタリングと検索 {#pattern-filtering-and-search}

ログ分析に grep スタイルのフィルタリングを使用します。

```bash
# Find error logs
xec logs containers.app --grep "ERROR|FATAL"

# Exclude debug logs
xec logs hosts.web-1 /var/log/app.log --grep "DEBUG" --invert

# Search with context lines
xec logs pods.api --grep "exception" --context 5

# Complex regex patterns
xec logs containers.* --grep "user.*login.*failed" --before 2 --after 3
```

### マルチターゲットのログ表示 {#multi-target-log-viewing}

複数のターゲットから同時にログを表示します。

```bash
# Parallel viewing with prefixes
xec logs containers.* --parallel --prefix

# Sequential viewing from pattern
xec logs hosts.web-* /var/log/nginx/error.log

# Mixed target types
xec logs "containers.app,hosts.backup" --parallel
```

有限長の並列読み取りおよび集約読み取りでは、受け入れられたすべてのソースの完了を待ちます。いずれかのソースが失敗するとコマンド全体が失敗になりますが、成功したソースからの出力は保持されます。`--parallel --follow` で複数のソースを追跡している場合、1 つのストリームが失敗すると、他のストリームもキャンセルされて結合（join）されます。

`--aggregate` は有限の結果をソートします。`--follow` との併用は接続前に拒否されます。ライブのマルチソース出力には `--parallel --follow --prefix` を使用してください。`--dry-run` はログストリームを開かずに選択された操作を表示します。

### コンテナおよび Pod 固有の機能 {#container-and-pod-specific-features}

コンテナや Pod 固有の機能を活用します。

```bash
# Kubernetes pod logs with timestamps
xec logs pods.database --timestamps --since 10m

# Previous container instance (after restart)
xec logs pods.api --previous

# Specific container in multi-container pod
xec logs pods.worker --container init --tail 50

# Docker logs with since parameter
xec logs containers.web --since 5m --timestamps
```

### 出力フォーマット {#output-formatting}

出力形式と見た目を制御します。

```bash
# JSON output for parsing
xec logs containers.app --json --tail 10

# Disable colors for pipelines
xec logs hosts.web-1 /var/log/app.log --no-color

# Add prefixes for multi-target clarity
xec logs containers.* --prefix --tail 20

# Combined formatting options
xec logs pods.api --json --timestamps --since 1h
```

### ログ分析タスク {#log-analysis-tasks}

ログデータに対して分析タスクを実行します。

```bash
# Run custom analysis task
xec logs hosts.web-* /var/log/access.log --task analyze-traffic

# Error analysis across containers
xec logs containers.* --task find-errors --since 1d

# Performance analysis with custom task
xec logs pods.database --task performance-check
```

### 対話モード {#interactive-mode}

対話モードを使用してガイド付きでログを表示します。

```bash
# Start interactive mode
xec logs

# The interactive mode will guide you through:
# - Selecting log source type (container, pod, file, syslog)
# - Choosing specific targets
# - Configuring viewing options (tail, follow, search)
# - Setting time ranges and filters
# - Choosing output formats
```

### 高度なユースケース {#advanced-use-cases}

複雑なログ操作やワークフローの例です。

```bash
# Follow logs with filtering and context
xec logs containers.app -f --grep "ERROR|WARN" --context 2

# Multi-target error hunting
xec logs "containers.*,pods.*" --grep "exception" --parallel --prefix

# Time-windowed analysis
xec logs hosts.api-* /var/log/app.log --since "1h ago" --grep "slow.*query" --context 3

# JSON output for log aggregation
xec logs containers.microservice-* --json --since 30m | jq '.[] | select(.level == "ERROR")'

# Continuous monitoring setup
xec logs pods.critical-service -f --grep "CRITICAL|FATAL" --timestamps
```

## ターゲット設定 {#target-configuration}

ターゲットは `.xec/config.yaml` から解決されます。

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.100
      username: deploy
      logPath: /var/log/nginx/access.log  # Default log path
    api-server:
      type: ssh
      host: api.example.com
      username: app
      
  containers:
    app:
      type: docker
      container: my-app-container
    database:
      type: docker
      container: postgres-db
      
  pods:
    frontend:
      type: k8s
      namespace: production
      pod: frontend-abc123
    worker:
      type: k8s
      namespace: default
      pod: worker-def456
      container: main  # Default container for multi-container pods
```

## 時間指定 {#time-specifications}

時刻の値は複数の形式をサポートしています。

### 相対時間 {#relative-time}
- `5s`、`30s` - 秒
- `10m`、`45m` - 分
- `2h`、`12h` - 時間
- `1d`、`7d` - 日

### 絶対時間 {#absolute-time}
- `2024-01-01T10:00:00Z` - ISO 8601 形式
- `2024-01-01 10:00:00` - 標準形式
- `Jan 1 10:00` - Syslog 形式

### 人間が読みやすい形式 {#human-friendly}
- `1h ago`、`30m ago` - 相対的な記述
- `yesterday`、`today` - 日付の参照

## ログパターンフィルタリング {#log-pattern-filtering}

`--grep` オプションは完全な正規表現パターンをサポートしています。

```bash
# Basic patterns
--grep "ERROR"                    # Simple string match
--grep "ERROR|WARN|FATAL"        # Multiple levels
--grep "user.*login.*failed"     # Complex patterns
--grep "^\d{4}-\d{2}-\d{2}"      # Timestamp patterns
--grep "exception.*stack"        # Multi-word patterns

# With context
--grep "ERROR" --context 3        # 3 lines before and after
--grep "ERROR" --before 2 --after 5  # Asymmetric context

# Inverted matching
--grep "DEBUG|TRACE" --invert     # Exclude debug logs
```

## 出力形式 {#output-formats}

stdout がターミナルでない場合（パイプ、CI、`NO_COLOR` 環境下）、出力はログ行のみになります。色付け、スピナー、バナーは出力されず、grep の一致箇所も ANSI シーケンスで装飾されません。`--no-color` を指定すると、ターミナル上でも同じ挙動を強制します。フォローモードでは、到着した行がパイプへ順次ストリーミングされます。

### 標準出力 {#standard-output}
オプションの色付けを備えたデフォルトの人間が読みやすい形式です。

```
2024-01-01 10:00:00 [INFO] Application started
2024-01-01 10:00:01 [ERROR] Database connection failed
2024-01-01 10:00:02 [WARN] Retrying connection
```

### JSON 出力 {#json-output}
プログラムでの処理に適した構造化出力です。

```json
{
  "target": "containers.app",
  "timestamp": "2024-01-01T10:00:00Z",
  "message": "Application started"
}
```

### プレフィックス付き出力 {#prefixed-output}
ターゲット識別子を含むマルチターゲット出力です。

```
[app [docker]] 2024-01-01 10:00:00 Application started
[web-1 [ssh]] 2024-01-01 10:00:01 HTTP request processed
[api [k8s]] 2024-01-01 10:00:02 API call completed
```

## ログ分析タスク {#log-analysis-tasks-1}

設定ファイル内にカスタム分析タスクを作成できます。

```yaml
tasks:
  analyze-errors:
    description: Analyze error patterns in logs
    steps:
      - name: Count errors
        command: |
          grep -c "ERROR" "$LOG_PATH" || echo "0"
      - name: Find common errors
        command: |
          grep "ERROR" "$LOG_PATH" | sort | uniq -c | sort -nr | head -10
          
  performance-check:
    description: Check for performance issues
    steps:
      - name: Slow queries
        command: |
          grep -i "slow.*query" "$LOG_PATH" | wc -l
      - name: High memory usage
        command: |
          grep -i "memory.*high" "$LOG_PATH" | tail -5
```

## パフォーマンスに関する考慮事項 {#performance-considerations}

### ストリーミングのパフォーマンス {#streaming-performance}
- `--tail` を使用して初期ログ量を制限する
- `--grep` フィルターを適用して出力を削減する
- 時間を限定したクエリには `--since` の利用を検討する

### マルチターゲット操作 {#multi-target-operations}
- `--parallel` により複数ターゲットでのパフォーマンスが向上します
- ネットワーク遅延は SSH ターゲットのパフォーマンスに影響します

### 大きなログファイル {#large-log-files}
- 大量の一括読み取りよりもストリーミング（`-f`）の方が効率的です
- 時間ベースのフィルタリング（`--since`、`--until`）で処理量を削減できます
- 可能な限り、ソース側で grep フィルタリングが行われます

## エラーハンドリング {#error-handling}

一般的なエラーシナリオと解決策です。

### ターゲットが見つからない {#target-not-found}
```bash
Error: Target 'containers.missing' not found
Solution: Check target configuration in .xec/config.yaml
```

### ログファイルが見つからない {#log-file-not-found}
```bash
Error: No such file: /var/log/missing.log
Solution: Verify log file path exists on target
```

### 権限が拒否された {#permission-denied}
```bash
Error: Permission denied: /var/log/secure
Solution: Ensure SSH user has read access to log files
```

### コンテナが実行されていない {#container-not-running}
```bash
Error: Container 'app' is not running
Solution: Start container or check container name
```

## セキュリティに関する考慮事項 {#security-considerations}

### SSH 認証 {#ssh-authentication}
- 可能な限り SSH 鍵認証を使用する
- 自動化処理ではパスワード認証を避ける
- 適切な SSH ホスト鍵検証を設定する

### ログ内容 {#log-content}
- ログ内の機密データはそのまま表示されます
- 必要に応じて `--grep` を使用し、機密情報をフィルタリングしてください
- ログローテーションおよび保持ポリシーを検討してください

### ファイルアクセス {#file-access}
- SSH ユーザーにはログファイルへの読み取り権限が必要です
- コンテナログには Docker デーモン経由でアクセスします
- Kubernetes ログには適切な RBAC 権限が必要です

## 関連コマンド {#related-commands}

- [on](on.md) - SSH ホスト上でコマンドを実行する
- [in](in.md) - コンテナ / Pod 内でコマンドを実行する
- [copy](copy.md) - ターゲット間でファイルをコピーする
- [forward](forward.md) - ポートフォワーディング

## 設定 {#configuration}

`.xec/config.yaml` でコマンドのデフォルト設定を行えます。

```yaml
commands:
  logs:
    tail: 100              # Default number of lines
    timestamps: true       # Always show timestamps
    color: true           # Enable colors by default
    follow: false         # Default to batch mode
    prefix: false         # Disable prefixes by default
    since: null           # No default time filter
    grep: null            # No default pattern filter
```

## 終了コード {#exit-codes}

- `0` - 成功
- `1` - 一般的なエラー（ターゲットが見つからない、ファイルにアクセスできない）
- `2` - 無効な引数またはオプション
- `3` - 設定エラー
- `4` - ネットワーク / 接続エラー
- `5` - ログ処理エラー

## ヒントとベストプラクティス {#tips-and-best-practices}

### 効率的なログ監視 {#efficient-log-monitoring}
```bash
# Monitor critical services
xec logs containers.critical -f --grep "ERROR|FATAL" --timestamps

# Track deployment progress
xec logs pods.app -f --since 5m --grep "deploy|start|ready"

# Debug application issues
xec logs hosts.api /var/log/app.log --grep "exception" --context 5
```

### ログ分析ワークフロー {#log-analysis-workflows}
```bash
# Error trend analysis
xec logs containers.* --since 1d --grep "ERROR" --json | jq -r '.timestamp' | sort | uniq -c

# Performance monitoring
xec logs pods.database --grep "slow.*query" --context 2 --since 1h

# Security monitoring
xec logs hosts.* /var/log/auth.log --grep "failed.*login" --timestamps
```

### 自動化連携 {#automation-integration}
```bash
# CI/CD log monitoring
xec logs pods.deployment -f --grep "DEPLOY" --json > deployment.log

# Health check automation
xec logs containers.healthcheck --tail 1 --grep "healthy" > /dev/null && echo "OK"

# Alert on errors
xec logs pods.critical --since 5m --grep "FATAL" && ./send-alert.sh
```
