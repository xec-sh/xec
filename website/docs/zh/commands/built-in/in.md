---
title: "in"
description: "在 Docker 容器或 Kubernetes Pod 中执行命令"
slug: "/zh/docs/commands/built-in/in"
locale: "zh"
canonicalId: "commands/built-in/in"
canonicalSha256: "d24a224d44294ded"
---

# in {#in}

在 Docker 容器或 Kubernetes Pod 内部执行命令。

## 概要 {#synopsis}

```bash
xec in [options] <target> [command...]
```

## 描述 {#description}

`in` 命令在 Docker 容器和 Kubernetes Pod 中执行命令、脚本或任务。它为不同容器运行时提供了统一的容器内执行接口。

## 参数 {#arguments}

- `<target>` - 目标容器或 Pod（支持模式匹配）
- `[command...]` - 要执行的命令（可选，默认进入交互式 Shell）

### 目标模式 {#target-patterns}

- `containers.name` - 指定的 Docker 容器
- `pods.name` - 指定的 Kubernetes Pod
- `containers.*` - 所有 Docker 容器
- `pods.*` - 所有 Kubernetes Pod
- `{containers.web,containers.api}` - 多个指定目标

## 选项 {#options}

### 通用选项 {#common-options}

- `-o, --output <format>` - 输出格式：`text`（默认）、`json`、`yaml`、`csv`
- `-c, --config <path>` - 配置文件路径

### 常规选项 {#general-options}

- `-p, --profile <profile>` - 要使用的配置档案（profile）
- `-i, --interactive` - 交互模式（附加到容器）
- `--task <task>` - 在目标中执行已配置的任务
- `--repl` - 启动包含 `$target` 的 REPL 会话
- `-t, --timeout <duration>` - 命令超时时间（例如 `30s`、`5m`）
- `-e, --env <key=value>` - 环境变量（可多次使用）
- `-d, --cwd <path>` - 容器内的工作目录
- `-u, --user <user>` - 运行命令所使用的用户
- `--parallel` - 在多个目标上并行执行
- `--max-concurrent <n>` - 最大并发执行数（默认：10）
- `--fail-fast` - 并行模式下遇到首个失败时立即停止
- `--max-failures <n>` - 在 `n` 次失败后停止，或按集群比例停止（例如 `20%`）
- `-v, --verbose` - 启用详细输出
- `-q, --quiet` - 抑制输出
- `--dry-run` - 预览执行而不实际运行

## 示例 {#examples}

### 基本命令执行 {#basic-command-execution}

在容器中执行简单命令：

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

### 交互式 Shell {#interactive-shell}

启动交互式 Shell 会话：

```bash
# Interactive shell in container (default)
xec in containers.app

# Interactive shell with specific user
xec in -u root containers.web

# Interactive shell with custom working directory
xec in -d /app containers.api
```

### 脚本执行 {#script-execution}

在容器上下文中运行脚本：

```bash
# Execute TypeScript script
xec in containers.app ./scripts/deploy.ts

# Execute JavaScript file
xec in pods.worker ./migrate.js

# Script with $target context available
xec in containers.test ./test-runner.js
```

### 任务执行 {#task-execution}

在容器中运行已配置的任务：

```bash
# Run test task
xec in containers.app --task test

# Run build task
xec in pods.builder --task build

# Run custom task
xec in containers.* --task migrate --parallel
```

### REPL 模式 {#repl-mode}

在容器上下文中启动 REPL：

```bash
# Start REPL with $target available
xec in containers.app --repl

# REPL for debugging
xec in pods.api --repl

# Access container filesystem in REPL
# > await $target`ls -la`
# > const config = await $target`cat /app/config.json`
```

### 多目标执行 {#multiple-target-execution}

在多个目标上执行：

```bash
# Run on all containers
xec in containers.* "date"

# Parallel execution
xec in containers.* "npm test" --parallel

# Specific containers
xec in {containers.web,containers.api} "health-check"
```

### 环境变量 {#environment-variables}

为执行设置环境变量：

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

#### 来自密钥存储的值 {#values-from-the-secret-store}

`secret://name` 从本机的密钥存储中读取值，并通过远程进程的环境变量传递：

```bash
xec secrets set pgpw            # prompts, or reads stdin when piped
xec in containers.app -e PGPASSWORD=secret://pgpw "psql -c '\\dt'"
```

该值永远不会出现在命令行中——不会进入 Shell 历史记录，不会出现在回显调用的日志中，也不会出现在两台机器的 `ps` 输出中——并且在传输前会先注册到脱敏器（masker），因此即使命令将其打印出来，在输出、事件和错误消息中也会被脱敏。

如果引用的键不存在，命令会在任何位置运行之前就失败并指出该键名，而不是在部署进行到一半时才报错。

### 工作目录 {#working-directory}

设置命令的工作目录：

```bash
# Change to specific directory
xec in containers.app -d /app/src "npm test"

# Run from project root
xec in pods.builder -d /workspace "make build"

# Temporary directory
xec in containers.temp -d /tmp "./cleanup.sh"
```

### 超时控制 {#timeout-control}

设置执行超时时间：

```bash
# 30 second timeout
xec in containers.app -t 30s "npm test"

# 5 minute timeout
xec in pods.migration -t 5m "./migrate.js"

# 1 hour timeout for long tasks
xec in containers.backup -t 1h "./backup.sh"
```

### 用户上下文 {#user-context}

以特定用户身份运行命令：

```bash
# Run as root
xec in -u root containers.app "apt-get update"

# Run as application user
xec in -u app containers.web "npm install"

# Run as numeric UID
xec in -u 1000 pods.worker "./script.sh"
```

## 目标类型 {#target-types}

### Docker 容器 {#docker-containers}

在 Docker 容器中执行：

```bash
# Named container
xec in containers.myapp "ls"

# Container by ID
xec in containers.abc123 "date"

# All running containers
xec in containers.* "health-check" --parallel
```

### Kubernetes Pod {#kubernetes-pods}

在 Kubernetes Pod 中执行：

```bash
# Pod in default namespace
xec in pods.webapp "kubectl version"

# Pod with specific container
xec in pods.multi-container "date"
# (uses container from config)

# All pods matching pattern
xec in pods.worker-* "./process.sh" --parallel
```

## 高级用法 {#advanced-usage}

### 并行执行 {#parallel-execution}

在多个目标上同时运行命令：

```bash
# Test all services
xec in containers.* --task test --parallel

# Deploy to multiple pods
xec in pods.app-* "./deploy.sh" --parallel

# Collect logs from all containers
xec in containers.* "tail -n 100 /var/log/app.log" --parallel
```

### 命令链式执行 {#command-chaining}

串联执行多个命令：

```bash
# Multiple commands
xec in containers.app "cd /app && npm test && npm build"

# Pipe commands
xec in pods.processor "cat data.json | jq '.items[]' | wc -l"

# Conditional execution
xec in containers.db "pg_isready && psql -c 'SELECT 1'"
```

### 脚本上下文 {#script-context}

脚本可访问容器上下文：

```javascript
// deploy.js
const output = await $target`npm run build`.text();
console.log(output);

await $target`cp -r dist/* /var/www/`;
```

### 交互式测试 {#interactive-testing}

使用交互模式进行调试：

```bash
# Debug container issues
xec in -i containers.broken

# Inspect pod filesystem
xec in -i pods.debug

# Test connectivity
xec in -i containers.network
```

## 配置 {#configuration}

在 `.xec/config.yaml` 中配置默认值：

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

## Docker 专属特性 {#docker-specific-features}

### Docker Exec 选项 {#docker-exec-options}

该命令映射到带选项的 `docker exec`：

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

### 容器状态 {#container-states}

- 容器必须处于运行状态
- 使用容器名称或 ID
- 支持对名称进行模式匹配

## Kubernetes 专属特性 {#kubernetes-specific-features}

### Kubectl Exec 选项 {#kubectl-exec-options}

该命令映射到带选项的 `kubectl exec`：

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

### Pod 选择 {#pod-selection}

- Pod 必须处于 Running 状态
- 命名空间来自配置
- 多容器 Pod 支持选择指定容器

## 错误处理 {#error-handling}

该命令能够处理以下常见错误：

- 未找到容器或 Pod
- 容器未运行
- 容器内未找到命令
- 权限被拒绝
- 执行超时

使用 `-v, --verbose` 获取详细的错误信息。

## 性能考量 {#performance-considerations}

- 命令直接在容器中执行（无 SSH 开销）
- 支持多目标并行执行
- 对大输出进行流式处理
- 适用于高效的批量操作

## 安全注意事项 {#security-notes}

- 遵循容器用户权限
- 环境变量不会写入日志
- 敏感命令应使用 `--quiet`
- 需要安全输入时可使用交互模式

## 故障排除 {#troubleshooting}

### 未找到容器 {#container-not-found}

```bash
# List available containers
docker ps

# Check configuration
xec inspect containers
```

### Pod 未就绪 {#pod-not-ready}

```bash
# Check pod status
kubectl get pods

# Wait for pod ready
kubectl wait --for=condition=ready pod/webapp
```

### 权限被拒绝 {#permission-denied}

```bash
# Run as root
xec in -u root containers.app "chmod +x script.sh"

# Check container user
xec in containers.app "whoami"
```

## 相关命令 {#related-commands}

- [on](on.md) - 在 SSH 主机上执行命令
- [run](run.md) - 运行脚本和任务
- [logs](logs.md) - 查看容器或 Pod 日志

## 输出 {#output}

stdout 承载命令结果；stderr 承载生成结果过程中的所有说明信息。针对单个目标时，其 stdout 会逐字节透传，因此 `xec in app "cat /etc/hosts" > hosts` 只会写入文件内容而没有其他杂项。针对多个目标时，相同的输出会被分组，以便一眼看出与其他目标不一致的那一个。命令自身的 stderr 始终会输出到 stderr，无需启用 `--verbose`。

`-o json` 会将所有输出替换为单个 JSON 文档——其结构与 [on](on.md) 生成的完全一致，因此能够解析其中一个的脚本同样能解析另一个。

## 退出码 {#exit-codes}

- `0` - 所有目标均执行成功
- 当仅运行一个目标且其以非零状态退出时，返回命令自身的退出码——因此可以将 `xec in app "test -f /etc/passwd"` 直接用于 `if` 语句
- `1` - 其他所有情况：目标不可达、模式未匹配到任何目标，或多个目标失败且无法归结为单一退出码
