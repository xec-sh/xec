---
title: "forward"
description: "将远端目标的端口转发到本地机器"
slug: "/zh/docs/commands/built-in/forward"
locale: "zh"
canonicalId: "commands/built-in/forward"
canonicalSha256: "89cb639e31cc7713"
---

# forward {#forward}

在本地系统与远端目标（SSH 主机、Docker 容器、Kubernetes Pod）之间转发端口。

## 语法 {#synopsis}

```bash
xec forward [options] <target> <port-mapping>
xec fwd [options] <target> <port-mapping>  # Alias
```

## 说明 {#description}

`forward` 命令会在本地机器与远端目标之间建立端口转发隧道。它支持 SSH 端口转发、Docker 容器端口映射以及 Kubernetes Pod 端口转发。

## 参数 {#arguments}

- `<target>` - 要从中转发端口的目标（SSH 主机、Docker 容器或 Kubernetes Pod）
- `<port-mapping>` - 端口映射规范（参见下方的“端口映射格式”）

### 端口映射格式 {#port-mapping-format}

端口映射可按以下格式指定：
- `PORT` - 转发相同端口号（local:PORT → remote:PORT）
- `LOCAL:REMOTE` - 将本地端口转发到不同的远端端口
- `0:REMOTE` - 自动选择可用的本地端口
- `PORT1,PORT2` - 转发多个端口（逗号分隔）
- `LOCAL1:REMOTE1,LOCAL2:REMOTE2` - 多个自定义映射

## 选项 {#options}

### 通用选项 {#common-options}

- `-o, --output <format>` - 输出格式：`text`（默认）、`json`、`yaml`、`csv`
- `-c, --config <path>` - 配置文件路径

### 常规选项 {#general-options}

- `-p, --profile <profile>` - 要使用的配置 Profile
- `-i, --interactive` - 以交互模式设置端口转发
- `-b, --bind <address>` - 本地绑定地址（默认：127.0.0.1）
- `-r, --reverse` - 反向端口转发（从远端到本地）——仅适用于 SSH 目标
- `--background` - 在后台运行端口转发
- `-v, --verbose` - 启用详细输出
- `-q, --quiet` - 静默输出
- `--dry-run` - 预览端口转发配置但不实际建立连接

## 示例 {#examples}

### 基本端口转发 {#basic-port-forwarding}

转发常用服务端口：

```bash
# Forward PostgreSQL from SSH host
xec forward hosts.db 5432

# Forward MySQL from Docker container
xec forward containers.mysql 3306

# Forward Redis from Kubernetes pod
xec forward pods.redis 6379
```

### 自定义端口映射 {#custom-port-mapping}

映射到不同的本地端口：

```bash
# Forward remote port 80 to local port 8080
xec forward pods.webapp 8080:80

# Forward remote PostgreSQL to local port 15432
xec forward hosts.database 15432:5432

# Forward multiple services
xec forward hosts.server 8080:80,8443:443
```

### 自动端口选择 {#auto-port-selection}

让 Xec 自动选择可用的本地端口：

```bash
# Auto-select local port for remote service
xec forward hosts.api 0:3000

# Auto-select for multiple ports
xec forward containers.app 0:8080,0:9090
```

### 指定绑定地址 {#different-bind-addresses}

控制本地绑定的网络地址：

```bash
# Bind to all interfaces (accessible from network)
xec forward --bind 0.0.0.0 hosts.web 8080:80

# Bind to specific interface
xec forward --bind 192.168.1.100 containers.api 3000

# Default: localhost only (127.0.0.1)
xec forward hosts.db 5432
```

### 后台模式 {#background-mode}

在后台运行端口转发：

```bash
# Start forwarding in background
xec forward --background pods.service 8080

# Multiple background forwards
xec forward --background hosts.db 5432
xec forward --background hosts.cache 6379
```

### 交互模式 {#interactive-mode}

使用交互式提示进行配置：

```bash
# Interactive setup
xec forward -i

# Prompts for:
# - Target type (SSH/Docker/Kubernetes)
# - Specific target selection
# - Remote port
# - Local port configuration
# - Additional options
```

## 目标类型 {#target-types}

### SSH 主机 {#ssh-hosts}

通过 SSH 隧道转发端口：

```bash
# Basic SSH forwarding
xec forward hosts.prod 3000

# Multiple SSH forwards
xec forward hosts.gateway 80,443,3306

# Custom SSH host configuration
xec forward hosts.bastion 22222:22
```

### Docker 容器 {#docker-containers}

转发 Docker 容器的端口：

```bash
# Forward from running container
xec forward containers.webapp 8080

# Forward multiple container ports
xec forward containers.stack 3000,3001,3002

# Uses Docker networking internally
xec forward containers.db 27017
```

### Kubernetes Pod {#kubernetes-pods}

转发 Kubernetes Pod 的端口：

```bash
# Forward from pod
xec forward pods.frontend 3000

# Forward with namespace (from config)
xec forward pods.backend 8080

# Multiple pod ports
xec forward pods.monitoring 9090,9093,3000
```

## 高级用法 {#advanced-usage}

### 多端口转发 {#multiple-port-forwarding}

同时转发多个端口：

```bash
# Forward web and API ports
xec forward hosts.server 80,443,3000,8080

# Different local/remote mappings
xec forward containers.stack 8080:80,8443:443,13306:3306

# Mix auto and fixed ports
xec forward pods.services 0:9090,8080:8080,0:3000
```

### 隧道链 {#tunnel-chains}

构建复杂的端口转发场景：

```bash
# Forward through jump host (configured in SSH)
xec forward hosts.internal-db 5432

# Access container through SSH tunnel
xec forward hosts.docker-host 8080:80

# Kubernetes through bastion
xec forward hosts.k8s-bastion 6443:6443
```

### 服务发现 {#service-discovery}

结合服务发现模式使用：

```bash
# Forward all database ports
xec forward hosts.db 5432,6379,27017

# Forward monitoring stack
xec forward pods.monitoring 3000,9090,9093,8086

# Forward development services
xec forward containers.dev 3000,3001,4200,8080
```

## 配置 {#configuration}

在 `.xec/config.yaml` 中设置默认转发选项：

```yaml
targets:
  hosts:
    database:
      type: ssh
      host: db.internal
      username: deploy
      # SSH config for tunneling
      localForward:
        - 5432:localhost:5432
        - 6379:localhost:6379

commands:
  forward:
    bind: "127.0.0.1"
    background: false
```

## 网络安全 {#network-security}

### 绑定地址安全性 {#bind-address-security}

- `127.0.0.1`（默认） - 仅限本地访问
- `0.0.0.0` - 允许网络访问（请谨慎使用）
- 指定 IP - 绑定到特定的网络接口

### 防火墙注意事项 {#firewall-considerations}

```bash
# Local-only (safe default)
xec forward hosts.db 5432

# Network accessible (requires firewall rules)
xec forward --bind 0.0.0.0 hosts.api 8080

# Check local port usage
netstat -an | grep LISTEN
```

## 故障排查 {#troubleshooting}

### 常见问题 {#common-issues}

**端口已被占用：**
```bash
# Use different local port
xec forward hosts.service 18080:8080

# Or auto-select
xec forward hosts.service 0:8080
```

**权限不足（端口 < 1024）：**
```bash
# Use higher local port
xec forward hosts.web 8080:80

# Or use sudo (not recommended)
sudo xec forward hosts.web 80
```

**连接被拒绝：**
- 验证目标服务是否正在运行
- 检查防火墙规则
- 确认目标配置是否正确

### 调试 {#debugging}

```bash
# Verbose output for debugging
xec forward -v hosts.service 3000

# Dry run to test configuration
xec forward --dry-run pods.app 8080:80

# Check active forwards
ps aux | grep "xec forward"
netstat -an | grep LISTEN
```

## 清理 {#cleanup}

端口转发会在以下情况下自动清理：
- 进程终止（Ctrl+C）
- 终端会话结束
- 系统关机

对于后台转发任务：
```bash
# Find forward processes
ps aux | grep "xec forward"

# Kill specific forward
kill <pid>

# Kill all forwards
pkill -f "xec forward"
```

## 性能考量 {#performance-considerations}

- SSH 转发会引入加密开销
- Docker 转发使用 socat 以保证效率
- Kubernetes 转发使用原生 kubectl
- 在可能的情况下，多个端口会共享同一条隧道

## 限制 {#limitations}

- 反向转发（`-r`）仅适用于 SSH 目标
- 不支持 UDP 转发
- 不支持动态端口转发（SOCKS）
- 每个目标最多支持 65535 个端口

## 相关命令 {#related-commands}

- [on](on.md) - 在 SSH 主机上执行命令
- [in](in.md) - 在容器/Pod 中执行命令
- [copy](copy.md) - 与目标之间传输文件

## 退出码 {#exit-codes}

- `0` - 成功，转发已建立
- `1` - 一般错误
- `2` - 参数无效
- `3` - 未找到目标
- `4` - 端口绑定失败
- `5` - 网络错误
