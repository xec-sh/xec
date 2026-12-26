---
title: "命令默认选项"
description: "为 Xec 内置命令配置默认选项"
slug: "/zh/docs/configuration/commands/defaults"
locale: "zh"
canonicalId: "configuration/commands/defaults"
canonicalSha256: "6fb16e829e95a7de"
---

# 命令默认选项 {#command-defaults}

Xec 允许你通过配置中的 `commands` 字段为内置命令设置默认选项。这样就能在整个项目中保持一致的行为，而无需反复指定相同的选项。

## 概览 {#overview}

命令默认选项适用于以下 Xec 内置命令：
- `xec in` - 在单个目标上执行
- `xec on` - 在多个目标上执行
- `xec copy` - 在目标之间复制文件
- `xec forward` - 端口转发
- `xec watch` - 监听并执行
- `xec logs` - 查看日志
- `xec run` - 运行任务

## 配置结构 {#configuration-structure}

```yaml
commands:
  # Command name
  in:
    # Default options
    timeout: 30000
    shell: /bin/bash
  
  on:
    parallel: true
    failFast: false
  
  copy:
    compress: true
    progress: true
  
  # Add any command
  logs:
    tail: 100
    follow: true
```

## 特定命令的默认选项 {#command-specific-defaults}

### `in` 命令默认选项 {#in-command-defaults}

在单个目标中执行命令：

```yaml
commands:
  in:
    # Execution timeout in milliseconds
    defaultTimeout: 30000
    
    # Shell to use
    shell: /bin/bash
    
    # Output encoding
    encoding: utf8
    
    # Working directory
    workdir: /app
    
    # Environment variables
    env:
      NODE_ENV: production
    
    # Throw on non-zero exit
    throwOnNonZeroExit: true
    
    # Max output buffer size
    maxBuffer: 10485760
```

用法：
```bash
# Uses configured defaults
xec in hosts.production "npm run build"

# Override specific default
xec in hosts.production --timeout 60000 "long-task"
```

### `on` 命令默认选项 {#on-command-defaults}

在多个目标上执行命令：

```yaml
commands:
  on:
    # Run in parallel
    parallel: true
    
    # Maximum concurrent executions
    maxConcurrent: 5
    
    # Stop on first failure
    failFast: false
    
    # Default timeout per target
    timeout: 30000
    
    # Output format
    output: prefixed  # prefixed, grouped, raw
    
    # Show progress
    progress: true
```

用法：
```bash
# Uses parallel execution by default
xec on "hosts.*" "uptime"

# Override to sequential
xec on --no-parallel "hosts.*" "deploy"
```

### `copy` 命令默认选项 {#copy-command-defaults}

文件传输设置：

```yaml
commands:
  copy:
    # Enable compression
    compress: true
    
    # Show progress bar
    progress: true
    
    # Preserve file modes
    preserveMode: true
    
    # Preserve timestamps
    preserveTimes: true
    
    # Follow symlinks
    followSymlinks: false
    
    # Recursive copy
    recursive: true
    
    # Exclude patterns
    exclude:
      - "*.log"
      - "node_modules"
      - ".git"
    
    # Chunk size for transfers
    chunkSize: 65536
    
    # Concurrent transfers
    concurrency: 3
```

用法：
```bash
# Uses compression and progress by default
xec copy ./dist hosts.production:/var/www

# Override compression
xec copy --no-compress large-file.zip hosts.backup:/backup/
```

### `forward` 命令默认选项 {#forward-command-defaults}

端口转发配置：

```yaml
commands:
  forward:
    # Dynamic port allocation
    dynamic: true
    
    # Privileged port binding (requires root)
    privileged: false
    
    # Bind address
    bindAddress: "127.0.0.1"
    
    # Keep alive interval
    keepAlive: 30000
    
    # Auto-reconnect
    autoReconnect: true
    
    # Reconnect delay
    reconnectDelay: 5000
    
    # Maximum reconnect attempts
    maxReconnectAttempts: 10
```

用法：
```bash
# Uses dynamic port allocation
xec forward hosts.database 5432

# Override bind address
xec forward --bind 0.0.0.0 hosts.web 8080
```

### `watch` 命令默认选项 {#watch-command-defaults}

文件监听设置：

```yaml
commands:
  watch:
    # Poll interval in seconds
    interval: 2
    
    # Clear screen before each run
    clear: true
    
    # Run command initially
    initialRun: true
    
    # Debounce delay in milliseconds
    debounce: 500
    
    # File patterns to watch
    patterns:
      - "**/*.js"
      - "**/*.ts"
      - "**/*.json"
    
    # Ignore patterns
    ignore:
      - "**/node_modules/**"
      - "**/.git/**"
      - "**/dist/**"
    
    # Use polling (for network drives)
    usePolling: false
```

用法：
```bash
# Uses configured watch settings
xec watch "src/**/*.js" "npm test"

# Override interval
xec watch --interval 5 "**/*.py" "python test.py"
```

### `logs` 命令默认选项 {#logs-command-defaults}

日志查看配置：

```yaml
commands:
  logs:
    # Number of lines to show
    tail: 100
    
    # Follow log output
    follow: false
    
    # Show timestamps
    timestamps: true
    
    # Add target prefix
    prefix: true
    
    # Colorize output
    color: true
    
    # Log level filter
    level: info  # debug, info, warn, error
    
    # Pattern matching
    grep: null
    
    # Output format
    format: text  # text, json, csv
```

用法：
```bash
# Shows last 100 lines with timestamps
xec logs hosts.production

# Override to follow logs
xec logs --follow containers.app
```

### `run` 命令默认选项 {#run-command-defaults}

任务执行默认选项：

```yaml
commands:
  run:
    # Dry run mode
    dryRun: false
    
    # Continue on error
    continueOnError: false
    
    # Show task output
    verbose: false
    
    # Task timeout
    timeout: 3600000  # 1 hour
    
    # Parallel task execution
    parallel: false
    
    # Environment
    env:
      TASK_ENV: production
```

用法：
```bash
# Uses configured defaults
xec run deploy

# Override timeout
xec run --timeout 7200000 long-task
```

## 全局命令选项 {#global-command-options}

部分选项适用于所有命令：

```yaml
commands:
  # Global defaults
  $defaults:
    # Output format
    output: auto  # auto, json, yaml, table
    
    # Quiet mode
    quiet: false
    
    # Verbose mode
    verbose: false
    
    # No color output
    noColor: false
    
    # Debug mode
    debug: false
```

## 特定配置集的默认选项 {#profile-specific-defaults}

按配置集（Profile）覆盖命令默认选项：

```yaml
profiles:
  development:
    commands:
      in:
        defaultTimeout: 60000  # Longer timeout for dev
      logs:
        follow: true  # Always follow in dev
        tail: 500
  
  production:
    commands:
      in:
        defaultTimeout: 30000
        throwOnNonZeroExit: true
      copy:
        compress: true
        progress: false  # No progress in CI
```

## 特定环境的默认选项 {#environment-specific-defaults}

```yaml
commands:
  in:
    # Use environment variable
    defaultTimeout: ${env.COMMAND_TIMEOUT:30000}
    shell: ${env.SHELL:/bin/bash}
  
  logs:
    tail: ${env.LOG_LINES:100}
    follow: ${env.LOG_FOLLOW:false}
```

## 命令别名 {#command-aliases}

创建命令快捷方式：

```yaml
commands:
  # Define aliases
  $aliases:
    deploy: "run deploy --profile production"
    test: "run test --verbose"
    sync: "copy --compress --progress"
    tunnel: "forward --dynamic"
    monitor: "logs --follow --tail 200"
```

用法：
```bash
# Use alias
xec deploy  # Expands to: xec run deploy --profile production
```

## 条件默认选项 {#conditional-defaults}

根据条件设置默认选项：

```yaml
commands:
  copy:
    # Conditional compression
    compress: ${vars.environment === 'production'}
    
    # Dynamic concurrency
    concurrency: ${vars.environment === 'production' ? 10 : 3}
```

## 命令钩子 {#command-hooks}

在内置命令执行前后运行命令：

```yaml
commands:
  in:
    hooks:
      before:
        - command: echo "Executing on ${target}"
      after:
        - command: echo "Completed with exit code $?"
  
  copy:
    hooks:
      before:
        - command: check-disk-space
      after:
        - command: verify-transfer
```

## 校验 {#validation}

Xec 会校验命令配置：

```yaml
commands:
  in:
    defaultTimeout: 30000  # Valid: number
    # defaultTimeout: "30s"  # Invalid: must be number
    
  logs:
    tail: 100  # Valid: positive number
    # tail: -1  # Invalid: must be positive
```

## 最佳实践 {#best-practices}

### 1. 设置合理的默认选项 {#1-set-sensible-defaults}

```yaml
commands:
  in:
    defaultTimeout: 30000  # 30 seconds is reasonable
    throwOnNonZeroExit: true  # Fail fast
  
  copy:
    compress: true  # Save bandwidth
    progress: true  # User feedback
```

### 2. 感知环境的默认选项 {#2-environment-aware-defaults}

```yaml
profiles:
  ci:
    commands:
      # CI-specific settings
      on:
        progress: false  # No interactive output
        output: raw      # Machine-readable
      logs:
        color: false     # No ANSI colors
```

### 3. 为自定义默认选项编写文档 {#3-document-custom-defaults}

```yaml
commands:
  in:
    # Extended timeout for slow network
    defaultTimeout: 60000  # Note: Increased due to VPN latency
    
  copy:
    # Large chunk size for fast network
    chunkSize: 131072  # 128KB chunks
```

### 4. 使用配置集处理环境差异 {#4-use-profiles-for-variations}

```yaml
# Base defaults
commands:
  logs:
    tail: 100

# Profile overrides
profiles:
  debug:
    commands:
      logs:
        tail: 1000  # More context when debugging
        level: debug
```

### 5. 保持默认选项精简 {#5-keep-defaults-minimal}

```yaml
# Good - only essential defaults
commands:
  in:
    defaultTimeout: 30000

# Avoid - too many defaults
commands:
  in:
    defaultTimeout: 30000
    shell: /bin/bash
    encoding: utf8
    maxBuffer: 10485760
    # ... many more
```

## 示例 {#examples}

### 开发环境配置 {#development-configuration}

```yaml
commands:
  in:
    defaultTimeout: 60000  # More time for debugging
    shell: /bin/bash
  
  logs:
    follow: true  # Always follow logs
    tail: 500     # More context
    timestamps: true
    color: true
  
  watch:
    interval: 1   # Faster feedback
    clear: true
    initialRun: true
```

### 生产环境配置 {#production-configuration}

```yaml
commands:
  in:
    defaultTimeout: 30000
    throwOnNonZeroExit: true
  
  on:
    parallel: true
    maxConcurrent: 10
    failFast: true
  
  copy:
    compress: true
    preserveMode: true
    preserveTimes: true
  
  logs:
    tail: 100
    format: json  # Structured logging
```

### CI/CD 配置 {#cicd-configuration}

```yaml
commands:
  # CI-optimized defaults
  in:
    defaultTimeout: 120000  # Longer for builds
    throwOnNonZeroExit: true
  
  on:
    output: raw
    progress: false
  
  logs:
    color: false
    format: text
    timestamps: true
  
  run:
    verbose: true  # Full output in CI
```

## 故障排查 {#troubleshooting}

### 默认选项未生效 {#defaults-not-applied}

```bash
# Check loaded configuration
xec config show --commands

# Verify specific command defaults
xec config get commands.in

# Test with debug output
xec --debug in hosts.production "echo test"
```

### 覆盖未生效 {#override-not-working}

```bash
# Command-line overrides always win
xec in --timeout 5000 hosts.production "echo test"

# Check precedence
# 1. Command-line flags
# 2. Environment variables
# 3. Profile commands
# 4. Global commands
# 5. Built-in defaults
```

### 无效配置 {#invalid-configuration}

```yaml
# Check for type errors
commands:
  in:
    defaultTimeout: "30s"  # Error: must be number
    # Fix:
    defaultTimeout: 30000
```

## 下一步 {#next-steps}

- [命令参考](../../commands/overview.md) - 各个命令的详细文档
- [配置概览](../overview.md) - 配置基础知识
- [最佳实践](../advanced/best-practices.md) - 配置模式与实践

## 另请参阅 {#see-also}

- [in 命令](../../commands/built-in/in.md) - 单目标执行
- [on 命令](../../commands/built-in/on.md) - 多目标执行
- [copy 命令](../../commands/built-in/copy.md) - 文件传输
- [logs 命令](../../commands/built-in/logs.md) - 日志查看
