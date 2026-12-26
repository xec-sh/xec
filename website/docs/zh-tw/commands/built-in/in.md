---
title: "in 指令"
description: "在 Docker 容器或 Kubernetes Pod 中執行指令"
slug: "/zh-tw/docs/commands/built-in/in"
locale: "zh-tw"
canonicalId: "commands/built-in/in"
canonicalSha256: "d24a224d44294ded"
---

# in 指令 {#in}

在 Docker 容器或 Kubernetes Pod 內執行指令。

## 語法概要 {#synopsis}

```bash
xec in [options] <target> [command...]
```

## 說明 {#description}

`in` 指令會在 Docker 容器與 Kubernetes Pod 內執行指令、腳本或任務。它為不同的容器執行階段提供了一致的容器執行介面。

## 引數 {#arguments}

- `<target>` - 目標容器或 Pod（支援模式比對）
- `[command...]` - 要執行的指令（選填，預設為互動式 Shell）

### 目標模式 {#target-patterns}

- `containers.name` - 指定的 Docker 容器
- `pods.name` - 指定的 Kubernetes Pod
- `containers.*` - 所有 Docker 容器
- `pods.*` - 所有 Kubernetes Pod
- `{containers.web,containers.api}` - 多個指定目標

## 選項 {#options}

### 通用選項 {#common-options}

- `-o, --output <format>` - 輸出格式：`text`（預設）、`json`、`yaml`、`csv`
- `-c, --config <path>` - 組態檔案路徑

### 一般選項 {#general-options}

- `-p, --profile <profile>` - 要使用的組態設定檔
- `-i, --interactive` - 互動模式（附加至容器）
- `--task <task>` - 在目標中執行已組態的任務
- `--repl` - 啟動可使用 `$target` 的 REPL 工作階段
- `-t, --timeout <duration>` - 指令逾時時間（例如 `30s`、`5m`）
- `-e, --env <key=value>` - 環境變數（可重複使用多次）
- `-d, --cwd <path>` - 容器中的工作目錄
- `-u, --user <user>` - 執行指令所使用的使用者身分
- `--parallel` - 在多個目標上平行執行
- `--max-concurrent <n>` - 最大並行執行數（預設：10）
- `--fail-fast` - 平行模式下發生第一次失敗即停止
- `--max-failures <n>` - 發生 `n` 次失敗或達到叢集比例（`20%`）後停止
- `-v, --verbose` - 啟用詳細輸出
- `-q, --quiet` - 抑制輸出
- `--dry-run` - 預覽執行而不實際執行

## 範例 {#examples}

### 基本指令執行 {#basic-command-execution}

在容器中執行簡單指令：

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

### 互動式 Shell {#interactive-shell}

啟動互動式 Shell 工作階段：

```bash
# Interactive shell in container (default)
xec in containers.app

# Interactive shell with specific user
xec in -u root containers.web

# Interactive shell with custom working directory
xec in -d /app containers.api
```

### 腳本執行 {#script-execution}

在容器情境下執行腳本：

```bash
# Execute TypeScript script
xec in containers.app ./scripts/deploy.ts

# Execute JavaScript file
xec in pods.worker ./migrate.js

# Script with $target context available
xec in containers.test ./test-runner.js
```

### 任務執行 {#task-execution}

在容器中執行已組態的任務：

```bash
# Run test task
xec in containers.app --task test

# Run build task
xec in pods.builder --task build

# Run custom task
xec in containers.* --task migrate --parallel
```

### REPL 模式 {#repl-mode}

在容器情境下啟動 REPL：

```bash
# Start REPL with $target available
xec in containers.app --repl

# REPL for debugging
xec in pods.api --repl

# Access container filesystem in REPL
# > await $target`ls -la`
# > const config = await $target`cat /app/config.json`
```

### 多重目標執行 {#multiple-target-execution}

在多個目標上執行：

```bash
# Run on all containers
xec in containers.* "date"

# Parallel execution
xec in containers.* "npm test" --parallel

# Specific containers
xec in {containers.web,containers.api} "health-check"
```

### 環境變數 {#environment-variables}

設定執行時的環境變數：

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

#### 來自密鑰儲存區的值 {#values-from-the-secret-store}

`secret://name` 會從本機的密鑰儲存區讀取該值，並透過遠端處理程序的環境傳遞：

```bash
xec secrets set pgpw            # prompts, or reads stdin when piped
xec in containers.app -e PGPASSWORD=secret://pgpw "psql -c '\\dt'"
```

該值絕不會成為命令列的一部分——不會出現在 Shell 歷史記錄、回顯呼叫指令的日誌，或任一機器上的 `ps` 輸出中——且在傳輸前就會向遮罩器註冊，因此即使指令將其印出，在輸出、事件與錯誤訊息中也會被遮罩處理。

若參照了無任何值對應的鍵，會在任何地方執行任何動作前就先行失敗並指出該鍵名稱，而不是在部署進行到一半時才失敗。

### 工作目錄 {#working-directory}

設定指令的工作目錄：

```bash
# Change to specific directory
xec in containers.app -d /app/src "npm test"

# Run from project root
xec in pods.builder -d /workspace "make build"

# Temporary directory
xec in containers.temp -d /tmp "./cleanup.sh"
```

### 逾時控制 {#timeout-control}

設定執行逾時時間：

```bash
# 30 second timeout
xec in containers.app -t 30s "npm test"

# 5 minute timeout
xec in pods.migration -t 5m "./migrate.js"

# 1 hour timeout for long tasks
xec in containers.backup -t 1h "./backup.sh"
```

### 使用者情境 {#user-context}

以指定使用者身分執行指令：

```bash
# Run as root
xec in -u root containers.app "apt-get update"

# Run as application user
xec in -u app containers.web "npm install"

# Run as numeric UID
xec in -u 1000 pods.worker "./script.sh"
```

## 目標類型 {#target-types}

### Docker 容器 {#docker-containers}

在 Docker 容器中執行：

```bash
# Named container
xec in containers.myapp "ls"

# Container by ID
xec in containers.abc123 "date"

# All running containers
xec in containers.* "health-check" --parallel
```

### Kubernetes Pod {#kubernetes-pods}

在 Kubernetes Pod 中執行：

```bash
# Pod in default namespace
xec in pods.webapp "kubectl version"

# Pod with specific container
xec in pods.multi-container "date"
# (uses container from config)

# All pods matching pattern
xec in pods.worker-* "./process.sh" --parallel
```

## 進階用法 {#advanced-usage}

### 平行執行 {#parallel-execution}

同時在多個目標上執行指令：

```bash
# Test all services
xec in containers.* --task test --parallel

# Deploy to multiple pods
xec in pods.app-* "./deploy.sh" --parallel

# Collect logs from all containers
xec in containers.* "tail -n 100 /var/log/app.log" --parallel
```

### 指令串接 {#command-chaining}

串接多個指令：

```bash
# Multiple commands
xec in containers.app "cd /app && npm test && npm build"

# Pipe commands
xec in pods.processor "cat data.json | jq '.items[]' | wc -l"

# Conditional execution
xec in containers.db "pg_isready && psql -c 'SELECT 1'"
```

### 腳本情境 {#script-context}

腳本可存取容器情境資訊：

```javascript
// deploy.js
const output = await $target`npm run build`.text();
console.log(output);

await $target`cp -r dist/* /var/www/`;
```

### 互動式測試 {#interactive-testing}

使用互動模式進行除錯：

```bash
# Debug container issues
xec in -i containers.broken

# Inspect pod filesystem
xec in -i pods.debug

# Test connectivity
xec in -i containers.network
```

## 組態設定 {#configuration}

在 `.xec/config.yaml` 中設定預設值：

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

## Docker 專屬功能 {#docker-specific-features}

### Docker Exec 選項 {#docker-exec-options}

此指令會對應至帶有以下選項的 `docker exec`：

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

### 容器狀態 {#container-states}

- 容器必須處於執行中狀態
- 使用容器名稱或 ID
- 支援名稱的模式比對

## Kubernetes 專屬功能 {#kubernetes-specific-features}

### Kubectl Exec 選項 {#kubectl-exec-options}

此指令會對應至帶有以下選項的 `kubectl exec`：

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

### Pod 選取 {#pod-selection}

- Pod 必須處於 Running 狀態
- 命名空間取自組態設定
- 支援多容器 Pod 的容器選取

## 錯誤處理 {#error-handling}

此指令會處理常見錯誤：

- 找不到容器／Pod
- 容器未在執行中
- 容器內找不到指令
- 權限遭拒
- 超過逾時時間

使用 `-v, --verbose` 可取得詳細的錯誤資訊。

## 效能考量 {#performance-considerations}

- 指令直接在容器中執行（無 SSH 額外負擔）
- 支援多個目標的平行執行
- 對大型輸出進行串流處理
- 適合高效率的批次作業

## 安全性注意事項 {#security-notes}

- 遵循容器使用者權限
- 不會記錄環境變數
- 敏感指令應使用 `--quiet`
- 支援以互動模式進行安全輸入

## 疑難排解 {#troubleshooting}

### 找不到容器 {#container-not-found}

```bash
# List available containers
docker ps

# Check configuration
xec inspect containers
```

### Pod 尚未就緒 {#pod-not-ready}

```bash
# Check pod status
kubectl get pods

# Wait for pod ready
kubectl wait --for=condition=ready pod/webapp
```

### 權限遭拒 {#permission-denied}

```bash
# Run as root
xec in -u root containers.app "chmod +x script.sh"

# Check container user
xec in containers.app "whoami"
```

## 相關指令 {#related-commands}

- [on](on.md) - 在 SSH 主機上執行指令
- [run](run.md) - 執行腳本與任務
- [logs](logs.md) - 檢視容器／Pod 日誌

## 輸出格式 {#output}

stdout 傳遞結果本身；stderr 傳遞所有與產生結果相關的說明訊息。單一目標時，其 stdout 會逐位元組直接透傳，因此 `xec in app "cat /etc/hosts" > hosts` 只會寫入檔案內容而不含其他雜訊。多個目標時，相同的輸出會被分組，使不一致的項目一目了然。指令自身的 stderr 一律會送達 stderr，無需加上 `--verbose`。

`-o json` 會將全部輸出替換為單一 JSON 文件——格式與 [on](on.md) 產生的相同，因此能讀取其中一種輸出的腳本也能讀取另一種。

## 結束代碼 {#exit-codes}

- `0` - 所有目標皆成功
- 該指令自身的結束代碼，當僅執行單一目標且以非零代碼結束時——因此 `xec in app "test -f /etc/passwd"` 可直接用於 `if` 條件判斷
- `1` - 其他情況：無法連線的目標、未比對到任何項目的模式，或多個目標失敗而無單一結束代碼可回報
