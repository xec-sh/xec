---
title: "on"
description: "在 SSH 主機上執行命令"
slug: "/zh-tw/docs/commands/built-in/on"
locale: "zh-tw"
canonicalId: "commands/built-in/on"
canonicalSha256: "aaf4263dad12af43"
---

# on {#on}

在 SSH 主機上執行命令。

## 語法概要 {#synopsis}

```bash
xec on [options] <hosts> [command...]
```

## 說明 {#description}

`on` 命令可在遠端 SSH 主機上執行命令、腳本或任務。它提供統一的 SSH 執行介面，並支援平行操作、模式比對（pattern matching）與直接 SSH 連線。

## 引數 {#arguments}

- `<hosts>` - SSH 主機規格（支援模式比對）
- `[command...]` - 要執行的命令（在 REPL／互動模式下為選填）

### 主機規格 {#host-specification}

主機可透過以下方式指定：
- `hosts.name` - 已組態的 SSH 主機
- `hosts.*` - 所有已組態的 SSH 主機
- `hosts.web-*` - 模式比對
- `{hosts.web1,hosts.web2}` - 多個特定主機
- `user@hostname` - 直接 SSH 連線
- `hostname` - 直接連線（使用目前使用者）

## 選項 {#options}

### 一般共用選項 {#common-options}

- `-o, --output <format>` - 輸出格式：`text`（預設）、`json`、`yaml`、`csv`
- `-c, --config <path>` - 組態檔案路徑

### 一般選項 {#general-options}

- `-p, --profile <profile>` - 要使用的組態設定檔
- `-i, --interactive` - 互動模式，用於選擇主機與選項
- `--task <task>` - 在主機上執行已組態的任務
- `--repl` - 啟動提供 `$target` 的 REPL 工作階段
- `-t, --timeout <duration>` - 命令逾時時間（例如 `30s`、`5m`）
- `-e, --env <key=value>` - 環境變數（可多次使用）
- `-d, --cwd <path>` - 遠端主機上的工作目錄
- `-u, --user <user>` - 執行命令的使用者身分（覆寫組態設定）
- `--parallel` - 在多台主機上平行執行
- `--max-concurrent <n>` - 最大並行執行數（預設：10）
- `--fail-fast` - 在平行模式下發生首次失敗時停止
- `--max-failures <n>` - 達到 `n` 次失敗或機群比例（如 `20%`）後停止
- `-v, --verbose` - 啟用詳細輸出
- `-q, --quiet` - 抑制輸出
- `--dry-run` - 預覽執行內容而不實際執行

## 範例 {#examples}

### 基本命令執行 {#basic-command-execution}

在 SSH 主機上執行簡單命令：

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

### 平行執行 {#parallel-execution}

同時在多台主機上執行命令：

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

相同的輸出會被分組彙整，因此出現差異的機器會直接顯示在您眼前，而不需要您自行尋找：

```console
$ xec on hosts.web-* "cat /etc/os-release | head -1" --parallel
web-1, web-2, web-4, web-5
  PRETTY_NAME="Ubuntu 24.04.1 LTS"
web-3
  PRETTY_NAME="Ubuntu 22.04.5 LTS"
✓ 5/5 in 1.2s
```

這兩種限制都會阻止新主機*開始*執行。已在執行中的主機則會被允許完成，因此它們的結果會被回報而非捨棄，且所有未開始執行的主機都會被列出名稱。

### 腳本執行 {#script-execution}

在 SSH 內容（context）中執行腳本：

```bash
# Execute TypeScript script
xec on hosts.db-master ./scripts/backup.ts

# Execute JavaScript file
xec on hosts.worker ./migrate.js

# Script with $target context
xec on hosts.app ./deploy-script.js
```

### 任務執行 {#task-execution}

在主機上執行已組態的任務：

```bash
# Run deploy task
xec on hosts.production --task deploy

# Run backup task on all databases
xec on hosts.db-* --task backup --parallel

# Run health check task
xec on hosts.* --task health-check
```

### REPL 模式 {#repl-mode}

啟動帶有 SSH 內容的 REPL：

```bash
# Start REPL for single host
xec on hosts.dev --repl

# Access host in REPL
# > await $target`ls -la`
# > const mem = await $target`free -m`
```

### 互動模式 {#interactive-mode}

使用互動式提示進行組態：

```bash
# Interactive host selection and execution
xec on --interactive

# Prompts for:
# - Host selection (single/multiple)
# - Execution type (command/script/task/REPL)
# - Execution options (parallel, timeout, etc.)
```

### 環境變數 {#environment-variables}

為遠端執行設定環境變數：

```bash
# Single variable
xec on hosts.app -e NODE_ENV=production "node server.js"

# Multiple variables
xec on hosts.worker -e DB_HOST=localhost -e DB_PORT=5432 "./process.sh"

# Override PATH
xec on hosts.build -e PATH=/custom/bin:$PATH "which node"
```

### 工作目錄 {#working-directory}

設定遠端工作目錄：

```bash
# Change to specific directory
xec on hosts.app -d /var/www/html "git pull"

# Run from user home
xec on hosts.backup -d ~ "./backup.sh"

# Temporary directory
xec on hosts.temp -d /tmp "rm -rf old-files-*"
```

### 逾時控制 {#timeout-control}

設定執行逾時時間：

```bash
# 30 second timeout
xec on hosts.test -t 30s "npm test"

# 5 minute timeout for longer operations
xec on hosts.build -t 5m "make all"

# 1 hour for backup operations
xec on hosts.backup -t 1h "./full-backup.sh"
```

### 覆寫使用者 {#user-override}

以不同的使用者身分執行：

```bash
# Run as root
xec on hosts.app -u root "apt-get update"

# Run as deploy user
xec on hosts.production -u deploy "./deploy.sh"

# Override configured user
xec on hosts.db -u postgres "psql -c 'SELECT version()'"
```

## 進階用法 {#advanced-usage}

### 模式比對 {#pattern-matching}

使用模式選擇多台主機：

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

### 直接 SSH 連線 {#direct-ssh-connections}

連線至未在組態中定義的主機：

```bash
# User@host format
xec on admin@192.168.1.100 "ls -la"

# Hostname only (uses current user)
xec on example.com "date"

# Multiple direct connections
xec on user@host1,user@host2 "uptime" --parallel
```

### 平行執行控制 {#parallel-execution-control}

微調平行執行行為：

```bash
# Limited concurrency
xec on hosts.* "heavy-task.sh" --parallel --max-concurrent 3

# Fail fast on error
xec on hosts.prod-* "test.sh" --parallel --fail-fast

# Progress reporting
xec on hosts.* "backup.sh" --parallel -v
```

### 命令串接 {#command-chaining}

執行多個命令：

```bash
# Sequential commands
xec on hosts.app "cd /app && git pull && npm install && npm run build"

# Conditional execution
xec on hosts.db "pg_isready && pg_dump mydb > backup.sql"

# Pipe operations
xec on hosts.log "tail -f /var/log/app.log | grep ERROR"
```

### 腳本執行環境 {#script-context}

腳本可存取 SSH 內容：

```javascript
// deploy.js
const hostname = await $target`hostname`.text();
console.log(`Deploying to ${hostname}`);

await $target`cd /app && git pull`;
await $target`npm install`;
await $target`npm run build`;
```

## 組態設定 {#configuration}

在 `.xec/config.yaml` 中組態 SSH 主機：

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

## SSH 功能 {#ssh-features}

### 連線選項 {#connection-options}

此命令會遵循 SSH 組態：

```bash
# Uses SSH config file
xec on hosts.configured "date"

# Direct connection with defaults
xec on new-host.com "uptime"

# Connection pooling for efficiency
xec on hosts.* "quick-check" --parallel
```

### 驗證方式 {#authentication}

支援多種驗證方法：
- SSH 金鑰（建議使用）
- SSH agent
- 密碼驗證
- SSH 組態 ProxyJump

### 連線集區 {#connection-pooling}

透過連線集區提升效率：
- 重複使用現有連線
- 平行命令共用連線
- 結束時自動清理

## 錯誤處理 {#error-handling}

此命令能妥善處理各種 SSH 錯誤：

- 連線遭拒（Connection refused）
- 驗證失敗（Authentication failed）
- 主機無法連線（Host unreachable）
- 找不到命令（Command not found）
- 權限遭拒（Permission denied）
- 超過逾時時間（Timeout exceeded）

使用 `-v, --verbose` 可取得詳細的錯誤資訊。

## 效能考量 {#performance-considerations}

- 連線集區可降低連線額外負擔
- 支援多主機平行執行
- 支援大型輸出的串流傳輸
- 適合高效率的批次操作

## 安全性注意事項 {#security-notes}

- 優先使用 SSH 金鑰而非密碼
- 從環境變數讀取密碼
- 不會將敏感資料寫入日誌
- 遵循 SSH `known_hosts` 檢查

## 疑難排解 {#troubleshooting}

### 連線問題 {#connection-issues}

```bash
# Test SSH connection
ssh -v user@host

# Check SSH config
cat ~/.ssh/config

# Verify host key
ssh-keyscan hostname
```

### 驗證問題 {#authentication-problems}

```bash
# Check SSH agent
ssh-add -l

# Test with specific key
xec on hosts.server "date"
# Check config for correct key path
```

### 逾時問題 {#timeout-issues}

```bash
# Increase timeout for slow connections
xec on hosts.remote -t 5m "long-running-task"

# Check network latency
ping hostname
```

## 相關命令 {#related-commands}

- [in](in.md) - 在容器／Pod 中執行
- [run](run.md) - 執行腳本與任務
- [forward](forward.md) - SSH 連接埠轉發

## 輸出 {#output}

stdout 承載實際結果；stderr 承載與產生結果相關的所有訊息。進度、警告、個別主機的失敗與最終統計皆屬於診斷訊息，因此 `xec on web-1 "cat /etc/hosts" > hosts` 只會將檔案內容寫入目標檔案，不會夾雜其他資訊。

針對單一主機時，其 stdout 會逐位元組（byte for byte）直接傳遞——不修剪、不加前綴。針對多台主機時，輸出會如上方所示進行分組，而這份分組報告本身就是結果，因此會輸出至 stdout。

命令自身的 stderr 永遠會輸出至 stderr，不需要加上 `--verbose`。

`-o json` 會將上述所有輸出替換為單一文件：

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

每個欄位都會固定存在，包含空值欄位在內。

## 結束代碼 {#exit-codes}

- `0` - 所有主機皆成功
- 該命令自身的結束代碼（當僅執行單一主機且其結束代碼非零時）——因此可在 `if` 條件中使用 `xec on web-1 "test -f /etc/nginx.conf"`
- `1` - 其他所有情況：主機無法連線、模式未比對到任何主機，或有多台主機失敗且無法回報單一結束代碼
