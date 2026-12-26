---
title: "logs"
description: "查看和流式输出任意目标的日志"
slug: "/zh/docs/commands/built-in/logs"
locale: "zh"
canonicalId: "commands/built-in/logs"
canonicalSha256: "4ccb14bc843ee153"
---

# logs {#logs}

在本地、SSH 主机、Docker 容器和 Kubernetes Pod 之间统一查看和流式传输目标日志，并提供高级过滤和分析能力。

## 语法 {#synopsis}

```bash
xec logs [options] [target] [path]
xec l [options] [target] [path]  # Alias
```

## 说明 {#description}

`logs` 命令在 Xec 环境中的所有目标类型上提供统一的日志查看和流式输出体验。它支持实时日志流、模式过滤、基于时间的查询以及日志分析任务。当未指定目标时，会启动交互模式以帮助你选择目标并配置查看选项。

## 参数 {#arguments}

- `[target]` - 目标标识（交互模式下可选）
- `[path]` - 日志文件路径（对 SSH/本地目标为必填，对容器/Pod 为可选）

### 目标格式 {#target-format}

- `local` - 本地文件系统
- `hosts.name` - SSH 主机
- `containers.name` - Docker 容器
- `pods.name` - Kubernetes Pod
- `containers.*` - 所有容器（支持通配符）
- `hosts.web-*` - 模式匹配

## 选项 {#options}

### 通用选项 {#common-options}

- `-o, --output <format>` - 输出格式：`text`（默认）、`json`、`yaml`、`csv`
- `-c, --config <path>` - 配置文件路径

### 常规选项 {#general-options}

- `-p, --profile <profile>` - 要使用的配置档案（profile）
- `-v, --verbose` - 启用包含调试信息的详细输出
- `-q, --quiet` - 抑制进度和元数据输出
- `--dry-run` - 预览日志操作而不实际执行

### 日志查看选项 {#log-viewing-options}

- `-f, --follow` - 持续跟踪日志输出（实时流式输出新增日志）
- `-n, --tail <lines>` - 从末尾显示的行数（默认：50）
- `--since <time>` - 显示指定时间之后的日志（例如 10m、1h、2d）
- `--until <time>` - 显示指定时间之前的日志
- `-t, --timestamps` - 在日志行中显示时间戳
- `--previous` - 显示前一个容器的日志（仅适用于 Kubernetes）

### 容器/Pod 专属选项 {#containerpod-specific-options}

- `--container <name>` - 容器名称（适用于包含多个容器的 Pod）

### 过滤选项 {#filtering-options}

- `-g, --grep <pattern>` - 按正则表达式模式过滤日志
- `-v, --invert` - 反转 grep 匹配（排除匹配的行）
- `-A, --after <lines>` - 显示 grep 匹配行之后的 N 行
- `-B, --before <lines>` - 显示 grep 匹配行之前的 N 行
- `-C, --context <lines>` - 显示 grep 匹配行前后的各 N 行

### 输出格式选项 {#output-format-options}

- `--no-color` - 禁用日志级别的彩色输出
- `--json` - 以包含元数据的 JSON 格式输出日志
- `--prefix` - 为每行加上目标名称前缀
- `--timestamps` - 为日志行添加时间戳

### 多目标选项 {#multi-target-options}

- `--parallel` - 并行查看多个目标的日志
- `--aggregate` - 聚合来自多个源的日志（按时间排序）

### 任务集成 {#task-integration}

- `--task <task>` - 对日志运行日志分析任务

## 示例 {#examples}

### 基础日志查看 {#basic-log-viewing}

查看不同类型目标的近期日志：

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

### 实时日志流 {#real-time-log-streaming}

使用 `--follow` 标志实时流式查看日志：

```bash
# Stream container logs
xec logs containers.app -f

# Stream with limited initial lines
xec logs hosts.web-1 /var/log/app.log -f --tail 20

# Stream from specific container in pod
xec logs pods.worker --container sidecar -f
```

### 基于时间的过滤 {#time-based-filtering}

按时间范围过滤日志：

```bash
# Logs from last hour
xec logs containers.db --since 1h

# Logs from specific time range
xec logs hosts.api /var/log/app.log --since "2h ago" --until "1h ago"

# Recent logs with timestamps
xec logs pods.frontend --since 30m --timestamps
```

### 模式过滤与搜索 {#pattern-filtering-and-search}

使用 grep 风格的过滤进行日志分析：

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

### 多目标日志查看 {#multi-target-log-viewing}

同时查看来自多个目标的日志：

```bash
# Parallel viewing with prefixes
xec logs containers.* --parallel --prefix

# Sequential viewing from pattern
xec logs hosts.web-* /var/log/nginx/error.log

# Mixed target types
xec logs "containers.app,hosts.backup" --parallel
```

有限的并行读取与聚合读取会等待所有已接入的源完成。如果有任一源失败，整个命令将判定失败，同时仍保留来自成功源的输出。使用 `--parallel --follow` 跟踪多个源时，一旦其中一个流失败，就会取消并汇合其余流。

`--aggregate` 仅对有限结果集进行排序；将其与 `--follow` 组合使用会在连接建立前被拒绝。实时多源输出请使用 `--parallel --follow --prefix`。`--dry-run` 仅展示所选操作，不会打开日志流。

### 容器与 Pod 专属功能 {#container-and-pod-specific-features}

利用容器/Pod 的专属能力：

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

### 输出格式化 {#output-formatting}

控制输出格式与外观：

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

### 日志分析任务 {#log-analysis-tasks}

对日志数据运行分析任务：

```bash
# Run custom analysis task
xec logs hosts.web-* /var/log/access.log --task analyze-traffic

# Error analysis across containers
xec logs containers.* --task find-errors --since 1d

# Performance analysis with custom task
xec logs pods.database --task performance-check
```

### 交互模式 {#interactive-mode}

使用交互模式进行向导式日志查看：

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

### 高级用例 {#advanced-use-cases}

复杂的日志操作与工作流：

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

## 目标配置 {#target-configuration}

目标从 `.xec/config.yaml` 中解析：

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

## 时间规范 {#time-specifications}

时间值支持多种格式：

### 相对时间 {#relative-time}
- `5s`、`30s` - 秒
- `10m`、`45m` - 分钟
- `2h`、`12h` - 小时
- `1d`、`7d` - 天

### 绝对时间 {#absolute-time}
- `2024-01-01T10:00:00Z` - ISO 8601 格式
- `2024-01-01 10:00:00` - 标准格式
- `Jan 1 10:00` - Syslog 格式

### 易读格式 {#human-friendly}
- `1h ago`、`30m ago` - 相对时间描述
- `yesterday`、`today` - 日期引用

## 日志模式过滤 {#log-pattern-filtering}

`--grep` 选项支持完整的正则表达式模式：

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

## 输出格式 {#output-formats}

当 stdout 不是终端时（如管道、CI、`NO_COLOR`），输出仅包含纯日志行：无颜色、无加载动画、无横幅，且 grep 匹配项也不会被 ANSI 转义序列包裹。在终端上使用 `--no-color` 会强制启用相同行为。跟踪模式下，日志行会在到达时持续写入管道。

### 标准输出 {#standard-output}
默认的可读格式，带可选的着色：

```
2024-01-01 10:00:00 [INFO] Application started
2024-01-01 10:00:01 [ERROR] Database connection failed
2024-01-01 10:00:02 [WARN] Retrying connection
```

### JSON 输出 {#json-output}
适合程序化处理的结构化输出：

```json
{
  "target": "containers.app",
  "timestamp": "2024-01-01T10:00:00Z",
  "message": "Application started"
}
```

### 带前缀输出 {#prefixed-output}
带有目标标识的多目标输出：

```
[app [docker]] 2024-01-01 10:00:00 Application started
[web-1 [ssh]] 2024-01-01 10:00:01 HTTP request processed
[api [k8s]] 2024-01-01 10:00:02 API call completed
```

## 日志分析任务 {#log-analysis-tasks-1}

在配置中创建自定义分析任务：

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

## 性能考量 {#performance-considerations}

### 流式传输性能 {#streaming-performance}
- 使用 `--tail` 限制初始日志量
- 应用 `--grep` 过滤器减少输出规模
- 对于限定时间范围的查询，优先考虑 `--since`

### 多目标操作 {#multi-target-operations}
- `--parallel` 可提升多目标场景下的性能
- 网络延迟会影响 SSH 目标的性能

### 大型日志文件 {#large-log-files}
- 流式查看（`-f`）比大批量一次性读取更高效
- 基于时间的过滤（`--since`、`--until`）可减少处理开销
- 在条件允许的情况下，grep 过滤会在数据源端执行

## 错误处理 {#error-handling}

常见错误场景与解决方案：

### 目标未找到 {#target-not-found}
```bash
Error: Target 'containers.missing' not found
Solution: Check target configuration in .xec/config.yaml
```

### 日志文件未找到 {#log-file-not-found}
```bash
Error: No such file: /var/log/missing.log
Solution: Verify log file path exists on target
```

### 权限被拒绝 {#permission-denied}
```bash
Error: Permission denied: /var/log/secure
Solution: Ensure SSH user has read access to log files
```

### 容器未运行 {#container-not-running}
```bash
Error: Container 'app' is not running
Solution: Start container or check container name
```

## 安全考量 {#security-considerations}

### SSH 认证 {#ssh-authentication}
- 尽可能使用 SSH 密钥认证
- 在自动化场景中避免使用密码认证
- 正确配置 SSH 主机密钥验证

### 日志内容 {#log-content}
- 日志中的敏感数据将按原样显示
- 如需过滤敏感信息，请使用 `--grep`
- 请妥善规划日志轮转与保留策略

### 文件访问 {#file-access}
- SSH 用户需要具备日志文件的读取权限
- 容器日志通过 Docker 守护进程访问
- Kubernetes 日志需要相应的 RBAC 权限

## 相关命令 {#related-commands}

- [on](on.md) - 在 SSH 主机上执行命令
- [in](in.md) - 在容器/Pod 中执行命令
- [copy](copy.md) - 在目标之间复制文件
- [forward](forward.md) - 端口转发

## 配置 {#configuration}

在 `.xec/config.yaml` 中设置命令默认值：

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

## 退出码 {#exit-codes}

- `0` - 成功
- `1` - 常规错误（未找到目标、文件不可访问）
- `2` - 参数或选项无效
- `3` - 配置错误
- `4` - 网络/连接错误
- `5` - 日志处理错误

## 技巧与最佳实践 {#tips-and-best-practices}

### 高效的日志监控 {#efficient-log-monitoring}
```bash
# Monitor critical services
xec logs containers.critical -f --grep "ERROR|FATAL" --timestamps

# Track deployment progress
xec logs pods.app -f --since 5m --grep "deploy|start|ready"

# Debug application issues
xec logs hosts.api /var/log/app.log --grep "exception" --context 5
```

### 日志分析工作流 {#log-analysis-workflows}
```bash
# Error trend analysis
xec logs containers.* --since 1d --grep "ERROR" --json | jq -r '.timestamp' | sort | uniq -c

# Performance monitoring
xec logs pods.database --grep "slow.*query" --context 2 --since 1h

# Security monitoring
xec logs hosts.* /var/log/auth.log --grep "failed.*login" --timestamps
```

### 自动化集成 {#automation-integration}
```bash
# CI/CD log monitoring
xec logs pods.deployment -f --grep "DEPLOY" --json > deployment.log

# Health check automation
xec logs containers.healthcheck --tail 1 --grep "healthy" > /dev/null && echo "OK"

# Alert on errors
xec logs pods.critical --since 5m --grep "FATAL" && ./send-alert.sh
```
