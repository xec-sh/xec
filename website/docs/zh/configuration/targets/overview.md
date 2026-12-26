---
title: "目标概览"
description: "了解 Xec 中的执行目标"
slug: "/zh/docs/configuration/targets/overview"
locale: "zh"
canonicalId: "configuration/targets/overview"
canonicalSha256: "2f7c6b6aac6d1180"
---

# 目标概览 {#targets-overview}

目标（Target）定义了命令在哪里执行。只需在 `.xec/config.yaml` 中声明一次目标，之后即可在命令行、任务和脚本中通过名称引用。

## 目标类型 {#target-types}

Xec 支持四种目标类型：

### 1. 本地（Local） {#1-local}

运行 Xec 的本机。无需任何配置，始终可通过 `local` 直接使用：

```bash
xec in local "make build"
```

### 2. SSH 主机 {#2-ssh-hosts}

远程服务器，声明在 `targets.hosts` 下：

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/prod_key
```

### 3. Docker 容器 {#3-docker-containers}

容器，声明在 `targets.containers` 下 —— 可以是已有容器，也可以为每次命令启动一个全新容器：

```yaml
targets:
  containers:
    app:
      container: my-app-container   # exec in a running container
    build:
      image: node:22                # fresh container per command
      volumes:
        - .:/src
```

### 4. Kubernetes Pod {#4-kubernetes-pods}

Pod，声明在 `targets.pods` 下：

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: "-l app=api"
      container: app
```

## 目标解析 {#target-resolution}

目标使用点分表示法引用：

```bash
xec in hosts.production "ls -la"
xec in containers.app "ps aux"
xec in pods.api "env"
```

也可以使用模式一次选择多个目标 —— 通配符和花括号展开均受支持：

```bash
# All hosts matching a wildcard, in parallel
xec on "hosts.web-*" "uptime" --parallel

# Brace expansion
xec on "hosts.web-{1,2,3}" "systemctl status nginx"
```

## 默认值 {#defaults}

`targets.defaults` 设置所有目标继承的默认值；特定类型的配置块按目标类型生效。单个目标可以覆盖这两者：

```yaml
targets:
  defaults:
    ssh:
      user: deploy        # every SSH host logs in as deploy
      port: 22

  hosts:
    web:
      host: web.example.com          # inherits user and port
    special:
      host: special.example.com
      port: 2222                     # overrides only the port
```

## 环境变量 {#environment-variables}

每种目标类型都接受 `env` 配置，并会应用到在该目标上执行的每条命令：

```yaml
targets:
  hosts:
    app:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
```

## 任务中的多目标 {#multiple-targets-in-tasks}

任务步骤可以在多个目标上运行：

```yaml
targets:
  hosts:
    web-1:
      host: web1.example.com
      user: deploy
    web-2:
      host: web2.example.com
      user: deploy

tasks:
  restart-web:
    targets:
      - hosts.web-1
      - hosts.web-2
    command: systemctl restart nginx
```

参见[多步骤任务](../tasks/multi-step-tasks.md)。

## 连接行为 {#connection-behaviour}

SSH 连接会自动进行连接池化并复用；Docker 和 Kubernetes 命令通过 `docker` 和 `kubectl` 执行。连接池大小、sudo 以及 SFTP 限制属于 `@xec-sh/core` 中的进程级适配器配置，而非每个目标的 YAML 配置 —— 参见[连接配置](../../targets/ssh/connection-config.md)。

## 最佳实践 {#best-practices}

### 使用有意义的名称 {#use-meaningful-names}

```yaml
# Good - the name says what it is
targets:
  hosts:
    web-production:
      host: web1.prod.example.com
      user: deploy

# Bad - unclear
targets:
  hosts:
    srv2:
      host: 10.0.0.2
      user: root
```

### 将凭据存放在密钥管理中 {#keep-credentials-in-secrets}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      passphrase: ${secrets.ssh_passphrase}
```

### 使用配置集区分环境 {#vary-environments-with-profiles}

```yaml
profiles:
  dev:
    targets:
      hosts:
        app:
          host: localhost
          port: 2222
  prod:
    targets:
      hosts:
        app:
          host: app.example.com
```

参见[配置集](../profiles/overview.md)。

## 故障排查 {#troubleshooting}

```bash
# Test a target
xec in hosts.production "echo ok"

# Verbose output
xec --verbose in hosts.production "echo ok"

# Show the resolved configuration
xec config get targets.hosts.production

# Validate the whole config file
xec config validate
```

## 下一步 {#next-steps}

- [SSH 目标](./ssh-targets.md) - 远程服务器配置
- [Docker 目标](./docker-targets.md) - 容器配置
- [Kubernetes 目标](./kubernetes-targets.md) - Pod 配置

## 另请参阅 {#see-also}

- [in 命令](../../commands/built-in/in.md) - 在目标上运行命令
- [on 命令](../../commands/built-in/on.md) - 在 SSH 主机上运行命令
