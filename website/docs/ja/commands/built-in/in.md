---
title: "in"
description: "Docker コンテナまたは Kubernetes Pod 内でコマンドを実行する"
slug: "/ja/docs/commands/built-in/in"
locale: "ja"
canonicalId: "commands/built-in/in"
canonicalSha256: "d24a224d44294ded"
---

# in {#in}

Docker コンテナまたは Kubernetes Pod の内部でコマンドを実行します。

## 構文 {#synopsis}

```bash
xec in [options] <target> [command...]
```

## 説明 {#description}

`in` コマンドは、Docker コンテナおよび Kubernetes Pod 内でコマンド、スクリプト、またはタスクを実行します。異なるコンテナランタイム間で統一されたコンテナ実行インターフェースを提供します。

## 引数 {#arguments}

- `<target>` - ターゲットのコンテナまたは Pod（パターン指定に対応）
- `[command...]` - 実行するコマンド（省略可能、デフォルトはインタラクティブシェル）

### ターゲットパターン {#target-patterns}

- `containers.name` - 特定の Docker コンテナ
- `pods.name` - 特定の Kubernetes Pod
- `containers.*` - すべての Docker コンテナ
- `pods.*` - すべての Kubernetes Pod
- `{containers.web,containers.api}` - 複数の特定ターゲット

## オプション {#options}

### 共通オプション {#common-options}

- `-o, --output <format>` - 出力形式: `text`（デフォルト）、`json`、`yaml`、`csv`
- `-c, --config <path>` - 設定ファイルへのパス

### 一般オプション {#general-options}

- `-p, --profile <profile>` - 使用する設定プロファイル
- `-i, --interactive` - インタラクティブモード（コンテナにアタッチ）
- `--task <task>` - ターゲット内で設定済みのタスクを実行する
- `--repl` - `$target` が利用可能な REPL セッションを開始する
- `-t, --timeout <duration>` - コマンドのタイムアウト（例: 30s、5m）
- `-e, --env <key=value>` - 環境変数（複数回指定可能）
- `-d, --cwd <path>` - コンテナ内の作業ディレクトリ
- `-u, --user <user>` - コマンドを実行するユーザー
- `--parallel` - 複数のターゲットで並列実行する
- `--max-concurrent <n>` - 最大同時実行数（デフォルト: 10）
- `--fail-fast` - 並列モードで最初の失敗時に停止する
- `--max-failures <n>` - `n` 回の失敗、またはフリート全体の割合（`20%`）で停止する
- `-v, --verbose` - 詳細出力を有効にする
- `-q, --quiet` - 出力を抑制する
- `--dry-run` - 実行せずにコマンドの動作をプレビューする

## 使用例 {#examples}

### 基本的なコマンド実行 {#basic-command-execution}

コンテナ内でシンプルなコマンドを実行します。

```bash
# Execute in Docker container
xec in containers.app "ls -la"

# Execute in Kubernetes pod
xec in pods.webapp "date"

# Check running processes
xec in containers.db "ps aux"

# Run package manager commands
xec in containers.node "npm test"
```

### インタラクティブシェル {#interactive-shell}

インタラクティブシェルセッションを開始します。

```bash
# Interactive shell in container (default)
xec in containers.app

# Interactive shell with specific user
xec in -u root containers.web

# Interactive shell with custom working directory
xec in -d /app containers.api
```

### スクリプトの実行 {#script-execution}

コンテナコンテキスト付きでスクリプトを実行します。

```bash
# Execute TypeScript script
xec in containers.app ./scripts/deploy.ts

# Execute JavaScript file
xec in pods.worker ./migrate.js

# Script with $target context available
xec in containers.test ./test-runner.js
```

### タスクの実行 {#task-execution}

コンテナ内で設定済みのタスクを実行します。

```bash
# Run test task
xec in containers.app --task test

# Run build task
xec in pods.builder --task build

# Run custom task
xec in containers.* --task migrate --parallel
```

### REPL モード {#repl-mode}

コンテナコンテキスト付きで REPL を開始します。

```bash
# Start REPL with $target available
xec in containers.app --repl

# REPL for debugging
xec in pods.api --repl

# Access container filesystem in REPL
# > await $target`ls -la`
# > const config = await $target`cat /app/config.json`
```

### 複数ターゲットでの実行 {#multiple-target-execution}

複数のターゲットで実行します。

```bash
# Run on all containers
xec in containers.* "date"

# Parallel execution
xec in containers.* "npm test" --parallel

# Specific containers
xec in {containers.web,containers.api} "health-check"
```

### 環境変数 {#environment-variables}

実行用の環境変数を設定します。

```bash
# Single environment variable
xec in containers.app -e NODE_ENV=production "npm start"

# Multiple environment variables
xec in pods.worker -e DB_HOST=localhost -e DB_PORT=5432 "./run.sh"

# Override container defaults
xec in containers.test -e DEBUG=true "pytest"

# Forward a variable from this environment, the way `docker run -e` does
xec in containers.app -e AWS_REGION "aws s3 ls"
```

#### シークレットストアからの値 {#values-from-the-secret-store}

`secret://name` はこのマシンのストアから値を読み取り、リモートプロセスの環境変数経由で受け渡します。

```bash
xec secrets set pgpw            # prompts, or reads stdin when piped
xec in containers.app -e PGPASSWORD=secret://pgpw "psql -c '\\dt'"
```

この値がコマンドラインに含まれることは一切ありません（シェル履歴にも、呼び出しを記録するログにも、どちらのマシンの `ps` にも残りません）。さらに値が送信される前にマスカー（masker）に登録されるため、コマンドがその値を出力したとしても、出力・イベント・エラーメッセージの中で自動的にマスク（伏せ字化）されます。

どのキーストアにも存在しないキーを参照した場合は、どこかでコマンドが実行される前に、そのキー名を示して失敗するため、デプロイの途中で失敗することはありません。

### 作業ディレクトリ {#working-directory}

コマンドの作業ディレクトリを設定します。

```bash
# Change to specific directory
xec in containers.app -d /app/src "npm test"

# Run from project root
xec in pods.builder -d /workspace "make build"

# Temporary directory
xec in containers.temp -d /tmp "./cleanup.sh"
```

### タイムアウト制御 {#timeout-control}

実行タイムアウトを設定します。

```bash
# 30 second timeout
xec in containers.app -t 30s "npm test"

# 5 minute timeout
xec in pods.migration -t 5m "./migrate.js"

# 1 hour timeout for long tasks
xec in containers.backup -t 1h "./backup.sh"
```

### ユーザーコンテキスト {#user-context}

特定のユーザーとしてコマンドを実行します。

```bash
# Run as root
xec in -u root containers.app "apt-get update"

# Run as application user
xec in -u app containers.web "npm install"

# Run as numeric UID
xec in -u 1000 pods.worker "./script.sh"
```

## ターゲットの種類 {#target-types}

### Docker コンテナ {#docker-containers}

Docker コンテナ内で実行します。

```bash
# Named container
xec in containers.myapp "ls"

# Container by ID
xec in containers.abc123 "date"

# All running containers
xec in containers.* "health-check" --parallel
```

### Kubernetes Pod {#kubernetes-pods}

Kubernetes Pod 内で実行します。

```bash
# Pod in default namespace
xec in pods.webapp "kubectl version"

# Pod with specific container
xec in pods.multi-container "date"
# (uses container from config)

# All pods matching pattern
xec in pods.worker-* "./process.sh" --parallel
```

## 高度な使用方法 {#advanced-usage}

### 並列実行 {#parallel-execution}

複数のターゲットでコマンドを同時に実行します。

```bash
# Test all services
xec in containers.* --task test --parallel

# Deploy to multiple pods
xec in pods.app-* "./deploy.sh" --parallel

# Collect logs from all containers
xec in containers.* "tail -n 100 /var/log/app.log" --parallel
```

### コマンドの連結 {#command-chaining}

複数のコマンドを連結して実行します。

```bash
# Multiple commands
xec in containers.app "cd /app && npm test && npm build"

# Pipe commands
xec in pods.processor "cat data.json | jq '.items[]' | wc -l"

# Conditional execution
xec in containers.db "pg_isready && psql -c 'SELECT 1'"
```

### スクリプトコンテキスト {#script-context}

スクリプトからはコンテナコンテキストにアクセスできます。

```javascript
// deploy.js
const output = await $target`npm run build`.text();
console.log(output);

await $target`cp -r dist/* /var/www/`;
```

### インタラクティブなテスト {#interactive-testing}

デバッグにインタラクティブモードを使用します。

```bash
# Debug container issues
xec in -i containers.broken

# Inspect pod filesystem
xec in -i pods.debug

# Test connectivity
xec in -i containers.network
```

## 設定 {#configuration}

`.xec/config.yaml` でデフォルト値を設定します。

```yaml
targets:
  containers:
    app:
      type: docker
      container: my-app
      workdir: /app
      user: node
      shell: /bin/bash
    
  pods:
    worker:
      type: k8s
      namespace: production
      pod: worker-deployment-abc123
      container: worker  # For multi-container pods

commands:
  in:
    timeout: "1m"
    parallel: false
    env:
      - NODE_ENV=production
```

## Docker 固有の機能 {#docker-specific-features}

### Docker Exec オプション {#docker-exec-options}

このコマンドはオプション付きで `docker exec` にマッピングされます。

```bash
# Basic execution
xec in containers.app "ls"
# → docker exec app ls

# With user and workdir
xec in -u root -d /tmp containers.app "pwd"
# → docker exec -u root -w /tmp app pwd

# Interactive
xec in -i containers.app
# → docker exec -it app /bin/sh
```

### コンテナの状態 {#container-states}

- コンテナは実行中である必要があります
- コンテナ名または ID を使用します
- 名前のパターンマッチングをサポートしています

## Kubernetes 固有の機能 {#kubernetes-specific-features}

### Kubectl Exec オプション {#kubectl-exec-options}

このコマンドはオプション付きで `kubectl exec` にマッピングされます。

```bash
# Basic execution
xec in pods.webapp "ls"
# → kubectl exec webapp -- ls

# With namespace (from config)
xec in pods.webapp "date"
# → kubectl exec -n production webapp -- date

# Specific container in pod
xec in pods.multi "ps"
# → kubectl exec multi -c app -- ps
```

### Pod の選択 {#pod-selection}

- Pod は Running 状態である必要があります
- 設定ファイルから名前空間を取得します
- マルチコンテナ Pod でのコンテナ選択に対応しています

## エラーハンドリング {#error-handling}

このコマンドは一般的なエラーを処理します。

- コンテナ／Pod が見つからない
- コンテナが実行されていない
- コンテナ内にコマンドが見つからない
- パーミッションが拒否された
- タイムアウト超過

詳細なエラー情報を確認するには `-v, --verbose` を使用してください。

## パフォーマンスに関する考慮事項 {#performance-considerations}

- コンテナ内で直接コマンドが実行されます（SSH のオーバーヘッドなし）
- 複数ターゲットでの並列実行に対応
- 大容量出力のストリーム処理
- バッチ処理に効率的

## セキュリティ上の注意 {#security-notes}

- コンテナのユーザーパーミッションを尊重します
- 環境変数はログに記録されません
- 機密性の高いコマンドでは `--quiet` を使用してください
- 安全な入力のためにインタラクティブモードを利用できます

## トラブルシューティング {#troubleshooting}

### コンテナが見つからない {#container-not-found}

```bash
# List available containers
docker ps

# Check configuration
xec inspect containers
```

### Pod の準備ができていない {#pod-not-ready}

```bash
# Check pod status
kubectl get pods

# Wait for pod ready
kubectl wait --for=condition=ready pod/webapp
```

### アクセスが拒否された {#permission-denied}

```bash
# Run as root
xec in -u root containers.app "chmod +x script.sh"

# Check container user
xec in containers.app "whoami"
```

## 関連コマンド {#related-commands}

- [on](on.md) - SSH ホスト上でコマンドを実行する
- [run](run.md) - スクリプトとタスクを実行する
- [logs](logs.md) - コンテナ／Pod のログを表示する

## 出力 {#output}

stdout は結果を運び、stderr はその結果を生成する過程のすべての情報を運びます。単一ターゲットの場合、その stdout はバイト単位でそのまま出力されるため、`xec in app "cat /etc/hosts" > hosts` を実行すると余計な文字列を含めずファイルのみが書き出されます。複数ターゲットの場合は、同じ出力がグループ化されるため、異なる結果を出したターゲットがすぐに見分けられます。コマンド自身の stderr は、`--verbose` を指定しなくても常に stderr に出力されます。

`-o json` を指定すると、これらすべてが単一の JSON ドキュメントに置き換わります。形式は [on](on.md) が出力するものと同じであるため、一方を読み取るスクリプトはもう一方も読み取ることができます。

## 終了コード {#exit-codes}

- `0` - すべてのターゲットが成功
- 1 つのターゲットのみが実行され、0 以外で終了した場合は、そのコマンド自身の終了コード（これにより `xec in app "test -f /etc/passwd"` のように `if` 文で使用可能）
- `1` - その他のすべての場合（ターゲットに到達できなかった、パターンが何にも一致しなかった、複数のターゲットが失敗して単一の終了コードを報告できないなど）
