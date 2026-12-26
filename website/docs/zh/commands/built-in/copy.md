---
title: "copy"
description: "在目标之间复制文件和目录"
slug: "/zh/docs/commands/built-in/copy"
locale: "zh"
canonicalId: "commands/built-in/copy"
canonicalSha256: "5b38083cf450e5d7"
---

# copy {#copy}

在目标（本地、SSH 主机、Docker 容器、Kubernetes Pod）之间复制文件和目录。

## 概要 {#synopsis}

```bash
xec copy [options] <source> <destination>
xec cp [options] <source> <destination>  # Alias
```

## 描述 {#description}

`copy` 命令用于在 Xec 环境中不同目标之间传输文件和目录。它支持在本地文件系统、SSH 主机、Docker 容器和 Kubernetes Pod 的任意组合之间进行复制。

## 参数 {#arguments}

- `<source>` - 格式为 `[target:]path` 的源路径
- `<destination>` - 格式为 `[target:]path` 的目标路径

### 路径格式 {#path-format}

路径可按以下格式指定：
- `path` - 本地路径（相对路径或绝对路径）
- `local:path` - 显式本地路径
- `hosts.name:path` - SSH 主机路径
- `containers.name:path` - Docker 容器路径
- `pods.name:path` - Kubernetes Pod 路径

## 选项 {#options}

### 通用选项 {#common-options}

- `-o, --output <format>` - 输出格式：`text`（默认）、`json`、`yaml`、`csv`
- `-c, --config <path>` - 配置文件路径

### 常规选项 {#general-options}

- `-p, --profile <profile>` - 要使用的配置档案（profile）
- `-i, --interactive` - 选择文件和选项的交互模式
- `-r, --recursive` - 递归复制目录
- `--preserve` - 保留文件属性（时间戳、权限）
- `-f, --force` - 强制覆盖现有文件
- `--parallel` - 并行复制多个文件
- `--max-concurrent <n>` - 最大并发复制操作数（默认：4）
- `-v, --verbose` - 启用详细输出
- `-q, --quiet` - 抑制输出
- `--dry-run` - 预览复制操作而不实际执行

## 示例 {#examples}

### 基本文件复制 {#basic-file-copy}

将单个文件从本地复制到远程：

```bash
# Copy file to SSH host
xec copy ./config.json hosts.web-server:/etc/app/config.json

# Copy file from Docker container
xec copy containers.app:/app/data.csv ./backup/data.csv

# Copy file from Kubernetes pod
xec copy pods.database:/var/lib/mysql/backup.sql ./backups/
```

### 目录复制 {#directory-copy}

使用 `-r` 标志复制整个目录：

```bash
# Copy directory to Docker container
xec copy -r ./src containers.app:/app/src

# Copy directory from SSH host
xec copy -r hosts.backup:/var/backups/ ./local-backups/

# Copy with attribute preservation
xec copy -r --preserve ./build/ hosts.prod:/var/www/html/
```

### 多目标复制 {#multiple-targets}

使用通配符从多个目标复制或复制到多个目标：

```bash
# Copy from all containers
xec copy containers.*:/app/config.json ./configs/{name}.json

# Copy to multiple SSH hosts
xec copy ./deploy.sh hosts.web-*:/tmp/deploy.sh

# Copy between multiple targets
xec copy containers.app:/data/* hosts.backup:/backup/app/
```

### 跨目标复制 {#cross-target-copy}

直接在不同类型的目标之间复制：

```bash
# From Docker to SSH
xec copy containers.db:/backup.sql hosts.backup:/var/backups/

# From SSH to Kubernetes
xec copy hosts.source:/data/* pods.processor:/input/

# From Kubernetes to Docker
xec copy pods.app:/logs/* containers.logstash:/data/
```

### 高级用法 {#advanced-usage}

```bash
# Interactive mode - prompts for options
xec copy -i

# Parallel copy with concurrency limit
xec copy --parallel --max-concurrent 8 ./files/* hosts.storage:/data/

# Force overwrite existing files
xec copy -f ./config.new hosts.*:/etc/app/config.json

# Dry run to preview operations
xec copy --dry-run -r ./dist/ containers.app:/app/
```

## 模式与通配符 {#patterns-and-wildcards}

`copy` 命令支持多种模式匹配：

- `*` - 匹配任意字符
- `?` - 匹配单个字符
- `{a,b,c}` - 花括号展开
- `**` - 递归匹配（用于路径中时）

```bash
# Copy all log files
xec copy hosts.server:/var/log/*.log ./logs/

# Copy specific file types
xec copy ./src/**/*.js containers.app:/app/src/

# Copy from multiple specific targets
xec copy {hosts.web1,hosts.web2}:/etc/nginx/nginx.conf ./configs/
```

## 目标解析 {#target-resolution}

目标从 `.xec/config.yaml` 中解析：

```yaml
targets:
  hosts:
    web-server:
      type: ssh
      host: 192.168.1.100
      username: deploy
  containers:
    app:
      type: docker
      container: my-app
  pods:
    database:
      type: k8s
      namespace: default
      pod: mysql-abc123
```

## 性能考量 {#performance-considerations}

- 对多文件操作使用 `--parallel`
- 根据网络容量调整 `--max-concurrent`
- 大文件采用流式传输，不会整体加载到内存中
- 长时间操作会显示进度指示

## 错误处理 {#error-handling}

该命令能够优雅地处理常见错误：

- 未找到源文件
- 目标位置权限被拒绝
- 网络连接问题
- 目标不可访问
- 磁盘空间不足

使用 `-v, --verbose` 获取详细的错误信息。

## 安全注意事项 {#security-notes}

- 优先使用 SSH 密钥认证而非密码
- 使用 `--preserve` 保留文件权限
- 失败时会自动清理临时文件
- 详细模式下不会记录敏感数据

## 相关命令 {#related-commands}

- [on](on.md) - 在 SSH 主机上执行命令
- [in](in.md) - 在容器或 Pod 中执行命令
- [watch](watch.md) - 监听文件变更

## 配置 {#configuration}

可在 `.xec/config.yaml` 中设置命令默认值：

```yaml
commands:
  copy:
    recursive: true
    preserve: true
    maxConcurrent: 8
```

## 退出码 {#exit-codes}

- `0` - 成功
- `1` - 常规错误
- `2` - 无效参数
- `3` - 未找到源路径
- `4` - 目标路径错误
- `5` - 网络错误
