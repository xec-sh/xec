---
title: "目標概觀"
description: "瞭解 Xec 中的執行目標"
slug: "/zh-tw/docs/configuration/targets/overview"
locale: "zh-tw"
canonicalId: "configuration/targets/overview"
canonicalSha256: "2f7c6b6aac6d1180"
---

# 目標概觀 {#targets-overview}

目標（Targets）定義命令在何處執行。目標只需在 `.xec/config.yaml` 中宣告一次，之後即可在命令列、任務與腳本中以名稱參照。

## 目標類型 {#target-types}

Xec 支援四種目標類型：

### 1. 本機 {#1-local}

執行 Xec 的本機機器。無須任何組態即可一律以 `local` 使用：

```bash
xec in local "make build"
```

### 2. SSH 主機 {#2-ssh-hosts}

遠端伺服器，宣告於 `targets.hosts` 下：

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/prod_key
```

### 3. Docker 容器 {#3-docker-containers}

容器，宣告於 `targets.containers` 下——可為現有容器，或每次執行命令時建立全新容器：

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

Pod，宣告於 `targets.pods` 下：

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: "-l app=api"
      container: app
```

## 目標解析 {#target-resolution}

目標使用點號表示法參照：

```bash
xec in hosts.production "ls -la"
xec in containers.app "ps aux"
xec in pods.api "env"
```

可使用模式一次選取多個目標——萬用字元與大括號展開皆可運作：

```bash
# All hosts matching a wildcard, in parallel
xec on "hosts.web-*" "uptime" --parallel

# Brace expansion
xec on "hosts.web-{1,2,3}" "systemctl status nginx"
```

## 預設值 {#defaults}

`targets.defaults` 設定所有目標共用的繼承值；各類型專屬區塊則套用於該類型。個別目標設定會覆寫上述兩者：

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

## 環境變數 {#environment-variables}

每種目標類型皆支援 `env`，會套用於在其上執行的每個命令：

```yaml
targets:
  hosts:
    app:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
```

## 任務中的多目標執行 {#multiple-targets-in-tasks}

任務步驟可跨多個目標執行：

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

請參閱[多步驟任務](../tasks/multi-step-tasks.md)。

## 連線行為 {#connection-behaviour}

SSH 連線會自動進行集區化與重複使用；Docker 與 Kubernetes 命令則透過 `docker` 與 `kubectl` 執行。連線池大小、sudo 與 SFTP 限制屬於 `@xec-sh/core` 中的全處理程序配接器組態，而非個別目標的 YAML 設定——請參閱[連線組態](../../targets/ssh/connection-config.md)。

## 最佳實務 {#best-practices}

### 使用具意義的名稱 {#use-meaningful-names}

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

### 將憑證保存在機密中 {#keep-credentials-in-secrets}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      passphrase: ${secrets.ssh_passphrase}
```

### 使用設定檔切換環境 {#vary-environments-with-profiles}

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

請參閱[設定檔](../profiles/overview.md)。

## 疑難排解 {#troubleshooting}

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

## 後續步驟 {#next-steps}

- [SSH 目標](./ssh-targets.md) - 遠端伺服器組態
- [Docker 目標](./docker-targets.md) - 容器組態
- [Kubernetes 目標](./kubernetes-targets.md) - Pod 組態

## 另請參閱 {#see-also}

- [in 命令](../../commands/built-in/in.md) - 在目標上執行命令
- [on 命令](../../commands/built-in/on.md) - 在 SSH 主機上執行命令
