---
title: "logs"
description: "從任何目標檢視與串流輸出日誌"
slug: "/zh-tw/docs/commands/built-in/logs"
locale: "zh-tw"
canonicalId: "commands/built-in/logs"
canonicalSha256: "4ccb14bc843ee153"
---

# logs {#logs}

從本機、SSH 主機、Docker 容器與 Kubernetes Pod 等目標檢視與串流輸出日誌，並具備進階篩選與分析功能。

## 語法概要 {#synopsis}

```bash
xec logs [options] [target] [path]
xec l [options] [target] [path]  # Alias
```

## 說明 {#description}

`logs` 指令在 Xec 環境的所有目標類型之間提供統一的日誌檢視與串流體驗。它支援即時日誌串流、模式篩選、時間區間查詢以及日誌分析任務。若未指定目標，將啟動互動模式，協助你選擇目標並設定檢視選項。

## 參數 {#arguments}

- `[target]` - 目標規格（互動模式時可省略）
- `[path]` - 日誌檔案路徑（SSH／本機目標為必填，容器／Pod 則為選填）

### 目標格式 {#target-format}

- `local` - 本機檔案系統
- `hosts.name` - SSH 主機
- `containers.name` - Docker 容器
- `pods.name` - Kubernetes Pod
- `containers.*` - 所有容器（支援萬用字元）
- `hosts.web-*` - 模式比對

## 選項 {#options}

### 一般選項 {#common-options}

- `-o, --output <format>` - 輸出格式：`text`（預設）、`json`、`yaml`、`csv`
- `-c, --config <path>` - 組態檔案路徑

### 通用選項 {#general-options}

- `-p, --profile <profile>` - 要使用的組態設定檔（profile）
- `-v, --verbose` - 啟用詳細輸出與除錯資訊
- `-q, --quiet` - 抑制進度與中繼資料輸出
- `--dry-run` - 預覽日誌操作而不實際執行

### 日誌檢視選項 {#log-viewing-options}

- `-f, --follow` - 追蹤日誌輸出（即時串流新產生的日誌）
- `-n, --tail <lines>` - 從結尾顯示的行數（預設：50）
- `--since <time>` - 顯示指定時間點之後的日誌（例如：10m、1h、2d）
- `--until <time>` - 顯示指定時間點之前的日誌
- `-t, --timestamps` - 在日誌行中顯示時間戳記
- `--previous` - 顯示前一個容器執行個體的日誌（僅限 Kubernetes）

### 容器／Pod 專用選項 {#containerpod-specific-options}

- `--container <name>` - 容器名稱（適用於包含多個容器的 Pod）

### 篩選選項 {#filtering-options}

- `-g, --grep <pattern>` - 依據正規表示式模式篩選日誌
- `-v, --invert` - 反轉 grep 比對結果（排除符合的行）
- `-A, --after <lines>` - 顯示符合 grep 條件之後的 N 行
- `-B, --before <lines>` - 顯示符合 grep 條件之前的 N 行
- `-C, --context <lines>` - 顯示符合 grep 條件前後各 N 行

### 輸出格式選項 {#output-format-options}

- `--no-color` - 停用日誌層級的色彩輸出
- `--json` - 以包含中繼資料的 JSON 格式輸出日誌
- `--prefix` - 在每行開頭加上目標名稱前綴
- `--timestamps` - 為日誌行加上時間戳記

### 多目標選項 {#multi-target-options}

- `--parallel` - 並行檢視來自多個目標的日誌
- `--aggregate` - 彙整來自多個來源的日誌（依時間排序）

### 任務整合 {#task-integration}

- `--task <task>` - 對日誌資料執行日誌分析任務

## 範例 {#examples}

### 基本日誌檢視 {#basic-log-viewing}

檢視不同目標類型的近期日誌：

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

### 即時日誌串流 {#real-time-log-streaming}

使用 `--follow` 旗標即時串流日誌：

```bash
# Stream container logs
xec logs containers.app -f

# Stream with limited initial lines
xec logs hosts.web-1 /var/log/app.log -f --tail 20

# Stream from specific container in pod
xec logs pods.worker --container sidecar -f
```

### 時間區間篩選 {#time-based-filtering}

依時間範圍篩選日誌：

```bash
# Logs from last hour
xec logs containers.db --since 1h

# Logs from specific time range
xec logs hosts.api /var/log/app.log --since "2h ago" --until "1h ago"

# Recent logs with timestamps
xec logs pods.frontend --since 30m --timestamps
```

### 模式篩選與搜尋 {#pattern-filtering-and-search}

使用類似 grep 的篩選方式進行日誌分析：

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

### 多目標日誌檢視 {#multi-target-log-viewing}

同時檢視多個目標的日誌：

```bash
# Parallel viewing with prefixes
xec logs containers.* --parallel --prefix

# Sequential viewing from pattern
xec logs hosts.web-* /var/log/nginx/error.log

# Mixed target types
xec logs "containers.app,hosts.backup" --parallel
```

有限範圍的並行讀取與彙整讀取會等待每一個已接受的來源。若其中一個來源失敗，指令會回報失敗，同時仍會保留成功來源的輸出。當使用 `--parallel --follow` 追蹤多個來源時，若其中一個失敗，系統會取消並等待其餘串流結束。

`--aggregate` 用於對有限結果進行排序。將它與 `--follow` 合併使用會在連線前即被拒絕。請使用 `--parallel --follow --prefix` 來取得即時的多來源輸出。`--dry-run` 會顯示所選的操作，而不會開啟日誌串流。

### 容器與 Pod 專用功能 {#container-and-pod-specific-features}

善用容器／Pod 的專用功能：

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

### 輸出格式化 {#output-formatting}

控制輸出格式與外觀：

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

### 日誌分析任務 {#log-analysis-tasks}

對日誌資料執行分析任務：

```bash
# Run custom analysis task
xec logs hosts.web-* /var/log/access.log --task analyze-traffic

# Error analysis across containers
xec logs containers.* --task find-errors --since 1d

# Performance analysis with custom task
xec logs pods.database --task performance-check
```

### 互動模式 {#interactive-mode}

使用互動模式進行引導式日誌檢視：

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

### 進階使用案例 {#advanced-use-cases}

複雜的日誌操作與工作流程：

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

## 目標組態 {#target-configuration}

目標會從你的 `.xec/config.yaml` 解析：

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

## 時間規格 {#time-specifications}

時間值支援多種格式：

### 相對時間 {#relative-time}
- `5s`、`30s` - 秒
- `10m`、`45m` - 分鐘
- `2h`、`12h` - 小時
- `1d`、`7d` - 天

### 絕對時間 {#absolute-time}
- `2024-01-01T10:00:00Z` - ISO 8601 格式
- `2024-01-01 10:00:00` - 標準格式
- `Jan 1 10:00` - Syslog 格式

### 自然語言格式 {#human-friendly}
- `1h ago`、`30m ago` - 相對時間描述
- `yesterday`、`today` - 日期參考

## 日誌模式篩選 {#log-pattern-filtering}

`--grep` 選項支援完整的正規表示式模式：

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

## 輸出格式 {#output-formats}

當 stdout 不是終端機時（例如管線、CI、`NO_COLOR`），輸出將只包含日誌行本身：不含色彩、旋轉指示器或橫幅，且 grep 比對結果不會以 ANSI 跳脫碼包裹。`--no-color` 會在終端機上強制套用相同行為。追蹤模式（follow mode）會在日誌行抵達時即時將其串流輸出至管線。

### 標準輸出 {#standard-output}
預設的人類可讀格式，支援選擇性著色：

```
2024-01-01 10:00:00 [INFO] Application started
2024-01-01 10:00:01 [ERROR] Database connection failed
2024-01-01 10:00:02 [WARN] Retrying connection
```

### JSON 輸出 {#json-output}
適合程式化處理的結構化輸出：

```json
{
  "target": "containers.app",
  "timestamp": "2024-01-01T10:00:00Z",
  "message": "Application started"
}
```

### 前綴標記輸出 {#prefixed-output}
附帶目標識別的多目標輸出：

```
[app [docker]] 2024-01-01 10:00:00 Application started
[web-1 [ssh]] 2024-01-01 10:00:01 HTTP request processed
[api [k8s]] 2024-01-01 10:00:02 API call completed
```

## 日誌分析任務 {#log-analysis-tasks-1}

在組態中建立自訂的分析任務：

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

## 效能考量 {#performance-considerations}

### 串流效能 {#streaming-performance}
- 使用 `--tail` 限制初始日誌量
- 套用 `--grep` 篩選器以減少輸出
- 考慮使用 `--since` 進行有時間邊界的查詢

### 多目標操作 {#multi-target-operations}
- `--parallel` 可提升多目標操作的效能
- 網路延遲會影響 SSH 目標的效能

### 大型日誌檔案 {#large-log-files}
- 串流模式（`-f`）比大型批次讀取更有效率
- 時間區間篩選（`--since`、`--until`）可減少處理量
- 盡可能在來源端執行 grep 篩選

## 錯誤處理 {#error-handling}

常見的錯誤情境與解決方案：

### 找不到目標 {#target-not-found}
```bash
Error: Target 'containers.missing' not found
Solution: Check target configuration in .xec/config.yaml
```

### 找不到日誌檔案 {#log-file-not-found}
```bash
Error: No such file: /var/log/missing.log
Solution: Verify log file path exists on target
```

### 權限遭拒 {#permission-denied}
```bash
Error: Permission denied: /var/log/secure
Solution: Ensure SSH user has read access to log files
```

### 容器未執行 {#container-not-running}
```bash
Error: Container 'app' is not running
Solution: Start container or check container name
```

## 安全性考量 {#security-considerations}

### SSH 驗證 {#ssh-authentication}
- 盡可能使用 SSH 金鑰驗證
- 避免在自動化流程中使用密碼驗證
- 正確設定 SSH 主機金鑰驗證

### 日誌內容 {#log-content}
- 日誌中的敏感資料會原樣顯示
- 如有需要，請使用 `--grep` 篩選敏感資訊
- 考量日誌輪替（rotation）與保留原則

### 檔案存取 {#file-access}
- SSH 使用者需要日誌檔案的讀取權限
- 容器日誌需透過 Docker 背景守護程序存取
- Kubernetes 日誌需要適當的 RBAC 權限

## 相關指令 {#related-commands}

- [on](on.md) - 在 SSH 主機上執行指令
- [in](in.md) - 在容器／Pod 中執行指令
- [copy](copy.md) - 在目標之間複製檔案
- [forward](forward.md) - 連接埠轉送

## 組態設定 {#configuration}

在 `.xec/config.yaml` 中設定指令預設值：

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

## 結束碼 {#exit-codes}

- `0` - 成功
- `1` - 一般錯誤（找不到目標、無法存取檔案）
- `2` - 無效的參數或選項
- `3` - 組態錯誤
- `4` - 網路／連線錯誤
- `5` - 日誌處理錯誤

## 技巧與最佳實踐 {#tips-and-best-practices}

### 高效率日誌監控 {#efficient-log-monitoring}
```bash
# Monitor critical services
xec logs containers.critical -f --grep "ERROR|FATAL" --timestamps

# Track deployment progress
xec logs pods.app -f --since 5m --grep "deploy|start|ready"

# Debug application issues
xec logs hosts.api /var/log/app.log --grep "exception" --context 5
```

### 日誌分析工作流程 {#log-analysis-workflows}
```bash
# Error trend analysis
xec logs containers.* --since 1d --grep "ERROR" --json | jq -r '.timestamp' | sort | uniq -c

# Performance monitoring
xec logs pods.database --grep "slow.*query" --context 2 --since 1h

# Security monitoring
xec logs hosts.* /var/log/auth.log --grep "failed.*login" --timestamps
```

### 自動化整合 {#automation-integration}
```bash
# CI/CD log monitoring
xec logs pods.deployment -f --grep "DEPLOY" --json > deployment.log

# Health check automation
xec logs containers.healthcheck --tail 1 --grep "healthy" > /dev/null && echo "OK"

# Alert on errors
xec logs pods.critical --since 5m --grep "FATAL" && ./send-alert.sh
```
