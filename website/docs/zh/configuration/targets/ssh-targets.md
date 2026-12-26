---
title: "SSH 目标"
description: "配置用于远程执行的 SSH 主机目标"
slug: "/zh/docs/configuration/targets/ssh-targets"
locale: "zh"
canonicalId: "configuration/targets/ssh-targets"
canonicalSha256: "8dbacf6f5a8c0e7a"
---

# SSH 目标 {#ssh-targets}

SSH 目标用于在远程主机上执行命令。在 `.xec/config.yaml` 的 `targets.hosts` 下声明它们，并通过 `hosts.<name>` 引用。

## 基本配置 {#basic-configuration}

```yaml
targets:
  hosts:
    web-server:
      host: web.example.com
      user: deploy
      privateKey: ~/.ssh/id_rsa
```

```bash
xec on hosts.web-server "uptime"
```

## 参考 {#reference}

CLI 传递给 SSH 连接的字段：

```yaml
targets:
  hosts:
    server:
      # Required
      host: server.example.com       # Hostname or IP address

      # Authentication (key or password)
      user: deploy                   # SSH username
      privateKey: ~/.ssh/id_rsa      # Path to private key
      password: ${secrets.password}  # Password (store as a secret)
      passphrase: ${secrets.phrase}  # Key passphrase

      # Connection
      port: 22                       # SSH port (default: 22)
      hostKeyChecking: accept-new    # accept-new | strict | off
      knownHostsPath: ~/.ssh/known_hosts

      # Environment for every command on this target
      env:
        NODE_ENV: production
```

解析器会接受主机条目下的其他键，但它们不会改变连接行为。连接池、sudo、SFTP 并发以及保活（keep-alive）属于 `@xec-sh/core` 中的进程级适配器配置，而非单目标 YAML 配置——请参阅[连接配置](../../targets/ssh/connection-config.md)和 [Sudo 与安全性](../../targets/ssh/sudo-security.md)。

## 身份验证 {#authentication}

### 私钥 {#private-key}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      passphrase: ${secrets.key_passphrase}  # only if the key is encrypted
```

`privateKey` 是单个文件路径。这里没有 SSH 代理（agent）集成：每个目标必须提供密钥或密码。

### 密码 {#password}

```yaml
targets:
  hosts:
    legacy:
      host: old-server.example.com
      user: admin
      password: ${secrets.legacy_password}  # never hardcode
```

## 主机密钥检查 {#host-key-checking}

`hostKeyChecking` 默认为 `accept-new`：首次连接时记录主机密钥，后续若出现不匹配则拒绝连接。

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      hostKeyChecking: strict        # refuse hosts not already in known_hosts

    test-fixture:
      host: localhost
      port: 2222
      user: test
      hostKeyChecking: off           # disposable hosts whose keys change on rebuild
      knownHostsPath: ./test/known_hosts
```

仅在对测试容器等一次性主机使用 `off`。

## 环境变量 {#environment-variables}

`env` 会应用于在目标上执行的每一条命令：

```yaml
targets:
  hosts:
    app-server:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
        API_URL: https://api.example.com
```

## 组织主机 {#organizing-hosts}

相关主机各自作为独立条目存在；统一的命名规范便于对其寻址：

```yaml
targets:
  hosts:
    web-1:
      host: web1.example.com
      user: deploy
    web-2:
      host: web2.example.com
      user: deploy
    db-primary:
      host: db1.example.com
      user: dba
```

任务可以在多台主机上运行同一步骤——请参阅[多步骤任务](../tasks/multi-step-tasks.md)。

## 示例 {#examples}

### 生产环境 Web 服务器 {#production-web-server}

```yaml
targets:
  hosts:
    production-web:
      host: prod-web.example.com
      user: deploy
      privateKey: ~/.ssh/prod_deploy_key
      hostKeyChecking: strict
      env:
        NODE_ENV: production
        PORT: "3000"
```

### 开发环境服务器 {#development-server}

```yaml
targets:
  hosts:
    dev-server:
      host: dev.example.com
      user: developer
      privateKey: ~/.ssh/id_rsa
      env:
        NODE_ENV: development
        DEBUG: "*"
```

## 故障排查 {#troubleshooting}

```bash
# Test the connection
xec on hosts.production-web "echo ok"

# Verbose output
xec --verbose on hosts.production-web "echo ok"

# Show the resolved target configuration
xec config get targets.hosts.production-web
```

常见故障：

- **Permission denied** — `user` 错误、密钥路径错误或密钥权限不正确。密钥文件权限必须为 `chmod 600`。
- **Host key verification failed** — 主机密钥自上次记录后发生了变化。请从 `known_hosts` 中移除过期条目，或将 `knownHostsPath` 指向正确的文件。
- **Connection refused** — `port` 错误，或目标主机上未运行 sshd。

## 安全实践 {#security-practices}

- 优先使用密钥认证而非密码。
- 将密码和密钥口令保存在 [secrets](../../commands/built-in/secrets.md)（`${secrets.name}`）中，切勿直接写入 YAML。
- 对生产目标使用 `hostKeyChecking: strict`。
- 在 `env` 中仅放入必要的变量；密钥不应放在这里。

## 下一步 {#next-steps}

- [Docker 目标](./docker-targets.md) - 容器配置
- [Kubernetes 目标](./kubernetes-targets.md) - Pod 配置

## 另请参阅 {#see-also}

- [SSH 执行](../../targets/ssh/overview.md) - SSH 适配器本身：sudo、SFTP、隧道
- [on 命令](../../commands/built-in/on.md) - 在 SSH 主机上运行命令
- [copy 命令](../../commands/built-in/copy.md) - 通过 SSH 复制文件
- [forward 命令](../../commands/built-in/forward.md) - SSH 隧道转发
