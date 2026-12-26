---
title: "on"
description: "在 SSH 主机上执行命令"
slug: "/zh/docs/commands/built-in/on"
locale: "zh"
canonicalId: "commands/built-in/on"
canonicalSha256: "aaf4263dad12af43"
---

# on {#on}

在 SSH 主机上执行命令。

## 语法 {#synopsis}

```bash
xec on [options] <hosts> [command...]
```

## 说明 {#description}

`on` 命令用于在远程 SSH 主机上执行命令、脚本或任务。它提供统一的 SSH 执行能力，支持并行操作、模式匹配以及直接 SSH 连接。

## 参数 {#arguments}

- `<hosts>` - SSH 主机指定格式（支持模式匹配）
- `[command...]` - 要执行的命令（在 REPL 或交互模式下可选）

### 主机指定格式 {#host-specification}

主机可以通过以下方式指定：
- `hosts.name` - 已配置的 SSH 主机
- `hosts.*` - 所有已配置的 SSH 主机
- `hosts.web-*` - 模式匹配
- `{hosts.web1,hosts.web2}` - 多个指定主机
- `user@hostname` - 直接 SSH 连接
- `hostname` - 直接连接（使用当前用户）

## 选项 {#options}

### 通用选项 {#common-options}

- `-o, --output <format>` - 输出格式：`text`（默认）、`json`、`yaml`、`csv`
- `-c, --config <path>` - 配置文件路径

### 一般选项 {#general-options}

- `-p, --profile <profile>` - 要使用的配置档（profile）
- `-i, --interactive` - 进入交互模式以选择主机和选项
- `--task <task>` - 在主机上执行已配置的任务
- `--repl` - 启动一个包含 $target 的 REPL 会话
- `-t, --timeout <duration>` - 命令超时时间（例如 30s、5m）
- `-e, --env <key=value>` - 环境变量（可多次指定）
- `-d, --cwd <path>` - 远程主机上的工作目录
- `-u, --user <user>` - 执行命令的用户（覆盖配置）
- `--parallel` - 在多个主机上并行执行
- `--max-concurrent <n>` - 最大并发执行数（默认值：10）
- `--fail-fast` - 并行模式下遇到首个失败时停止
- `--max-failures <n>` - 在累计 `n` 次失败或达到主机集群比例（`20%`）后停止
- `-v, --verbose` - 启用详细输出
- `-q, --quiet` - 抑制输出
- `--dry-run` - 预览执行过程而不实际运行

## 示例 {#examples}

### 基本命令执行 {#basic-command-execution}

在 SSH 主机上执行简单命令：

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

### 并行执行 {#parallel-execution}

同时在多个主机上运行命令：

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

相同的输出会被分组汇总，这样出现异常差异的主机就会直接呈现出来，而无需人工逐台排查：

```console
$ xec on hosts.web-* "cat /etc/os-release | head -1" --parallel
web-1, web-2, web-4, web-5
  PRETTY_NAME="Ubuntu 24.04.1 LTS"
web-3
  PRETTY_NAME="Ubuntu 22.04.5 LTS"
✓ 5/5 in 1.2s
```

两种失败上限都会阻止新主机*启动*。已经在运行中的主机仍会被允许执行完成，因此其结果会被如实报告而不会被丢弃，同时所有未曾启动的主机都会被列出名称。

### 脚本执行 {#script-execution}

在 SSH 上下文中运行脚本：

```bash
# Execute TypeScript script
xec on hosts.db-master ./scripts/backup.ts

# Execute JavaScript file
xec on hosts.worker ./migrate.js

# Script with $target context
xec on hosts.app ./deploy-script.js
```

### 任务执行 {#task-execution}

在主机上运行已配置的任务：

```bash
# Run deploy task
xec on hosts.production --task deploy

# Run backup task on all databases
xec on hosts.db-* --task backup --parallel

# Run health check task
xec on hosts.* --task health-check
```

### REPL 模式 {#repl-mode}

在 SSH 上下文中启动 REPL：

```bash
# Start REPL for single host
xec on hosts.dev --repl

# Access host in REPL
# > await $target`ls -la`
# > const mem = await $target`free -m`
```

### 交互模式 {#interactive-mode}

使用交互式提示进行配置：

```bash
# Interactive host selection and execution
xec on --interactive

# Prompts for:
# - Host selection (single/multiple)
# - Execution type (command/script/task/REPL)
# - Execution options (parallel, timeout, etc.)
```

### 环境变量 {#environment-variables}

为远程执行设置环境变量：

```bash
# Single variable
xec on hosts.app -e NODE_ENV=production "node server.js"

# Multiple variables
xec on hosts.worker -e DB_HOST=localhost -e DB_PORT=5432 "./process.sh"

# Override PATH
xec on hosts.build -e PATH=/custom/bin:$PATH "which node"
```

### 工作目录 {#working-directory}

设置远程工作目录：

```bash
# Change to specific directory
xec on hosts.app -d /var/www/html "git pull"

# Run from user home
xec on hosts.backup -d ~ "./backup.sh"

# Temporary directory
xec on hosts.temp -d /tmp "rm -rf old-files-*"
```

### 超时控制 {#timeout-control}

设置执行超时时间：

```bash
# 30 second timeout
xec on hosts.test -t 30s "npm test"

# 5 minute timeout for longer operations
xec on hosts.build -t 5m "make all"

# 1 hour for backup operations
xec on hosts.backup -t 1h "./full-backup.sh"
```

### 覆盖执行用户 {#user-override}

以不同用户身份执行：

```bash
# Run as root
xec on hosts.app -u root "apt-get update"

# Run as deploy user
xec on hosts.production -u deploy "./deploy.sh"

# Override configured user
xec on hosts.db -u postgres "psql -c 'SELECT version()'"
```

## 高级用法 {#advanced-usage}

### 模式匹配 {#pattern-matching}

使用模式选择多个主机：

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

### 直接 SSH 连接 {#direct-ssh-connections}

连接到未在配置文件中定义的主机：

```bash
# User@host format
xec on admin@192.168.1.100 "ls -la"

# Hostname only (uses current user)
xec on example.com "date"

# Multiple direct connections
xec on user@host1,user@host2 "uptime" --parallel
```

### 并行执行控制 {#parallel-execution-control}

精细调整并行执行行为：

```bash
# Limited concurrency
xec on hosts.* "heavy-task.sh" --parallel --max-concurrent 3

# Fail fast on error
xec on hosts.prod-* "test.sh" --parallel --fail-fast

# Progress reporting
xec on hosts.* "backup.sh" --parallel -v
```

### 串联执行命令 {#command-chaining}

执行多个命令：

```bash
# Sequential commands
xec on hosts.app "cd /app && git pull && npm install && npm run build"

# Conditional execution
xec on hosts.db "pg_isready && pg_dump mydb > backup.sql"

# Pipe operations
xec on hosts.log "tail -f /var/log/app.log | grep ERROR"
```

### 脚本上下文 {#script-context}

脚本可以访问 SSH 上下文：

```javascript
// deploy.js
const hostname = await $target`hostname`.text();
console.log(`Deploying to ${hostname}`);

await $target`cd /app && git pull`;
await $target`npm install`;
await $target`npm run build`;
```

## 配置 {#configuration}

在 `.xec/config.yaml` 中配置 SSH 主机：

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

## SSH 特性 {#ssh-features}

### 连接选项 {#connection-options}

该命令会遵循 SSH 配置：

```bash
# Uses SSH config file
xec on hosts.configured "date"

# Direct connection with defaults
xec on new-host.com "uptime"

# Connection pooling for efficiency
xec on hosts.* "quick-check" --parallel
```

### 身份认证 {#authentication}

支持多种身份认证方式：
- SSH 密钥（推荐）
- SSH agent
- 密码认证
- SSH 配置中的 ProxyJump

### 连接池 {#connection-pooling}

通过连接池提高连接效率：
- 复用现有连接
- 并行命令共享连接
- 退出时自动清理

## 错误处理 {#error-handling}

该命令能够优雅地处理各类 SSH 错误：

- 连接被拒绝
- 身份认证失败
- 主机不可达
- 命令未找到
- 权限被拒绝
- 执行超时

使用 `-v, --verbose` 可查看详细的错误信息。

## 性能考量 {#performance-considerations}

- 连接池可减少握手开销
- 支持针对多台主机的并行执行
- 针对大输出提供流式传输
- 适合批量操作场景

## 安全注意事项 {#security-notes}

- 优先使用 SSH 密钥而非密码
- 从环境变量读取密码
- 不记录敏感数据日志
- 遵循 SSH `known_hosts` 校验

## 故障排查 {#troubleshooting}

### 连接问题 {#connection-issues}

```bash
# Test SSH connection
ssh -v user@host

# Check SSH config
cat ~/.ssh/config

# Verify host key
ssh-keyscan hostname
```

### 认证问题 {#authentication-problems}

```bash
# Check SSH agent
ssh-add -l

# Test with specific key
xec on hosts.server "date"
# Check config for correct key path
```

### 超时问题 {#timeout-issues}

```bash
# Increase timeout for slow connections
xec on hosts.remote -t 5m "long-running-task"

# Check network latency
ping hostname
```

## 相关命令 {#related-commands}

- [in](in.md) - 在容器或 Pod 中执行命令
- [run](run.md) - 运行脚本和任务
- [forward](forward.md) - SSH 端口转发

## 输出 {#output}

stdout 承载命令的答案输出；stderr 承载生成该答案过程中产生的所有附加信息。进度、警告、单台主机的失败信息以及最终统计均属于诊断信息，因此 `xec on web-1 "cat /etc/hosts" > hosts` 只会将文件内容写入 `hosts`，不会混入其他内容。

当目标只有一台主机时，其 stdout 会按字节原样透传——不做裁剪，也不加前缀。当目标为多台主机时，输出会如上所示进行分组，分组后的报告本身就是答案，因此会输出到 stdout。

命令自身的 stderr 始终会输出到 stderr，无需额外指定 `--verbose`。

`-o json` 会将上述全部输出替换为单个 JSON 文档：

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

每个字段始终都会存在，包括为空的字段。

## 退出码 {#exit-codes}

- `0` - 所有主机均执行成功
- 当恰好只有一台主机运行且退出码非零时，返回该命令自身的退出码——因此 `xec on web-1 "test -f /etc/nginx.conf"` 可以直接用于 `if` 条件判断
- `1` - 其他所有情况：主机无法连接、模式未匹配到任何主机，或多台主机失败且无法归结为单一退出码
