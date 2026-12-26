---
title: "SSH 目標"
description: "為遠端執行設定 SSH 主機目標"
slug: "/zh-tw/docs/configuration/targets/ssh-targets"
locale: "zh-tw"
canonicalId: "configuration/targets/ssh-targets"
canonicalSha256: "8dbacf6f5a8c0e7a"
---

# SSH 目標 {#ssh-targets}

SSH 目標會在遠端主機上執行命令。在 `.xec/config.yaml` 中的 `targets.hosts` 下宣告這些目標，並以 `hosts.<name>` 來參照它們。

## 基本組態 {#basic-configuration}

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

## 參考說明 {#reference}

CLI 會轉發至 SSH 連線的欄位：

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

主機項目下的其他鍵會由剖析器接受，但不會改變連線行為。連線集區（connection pooling）、sudo、SFTP 並行處理（concurrency）與保持連線（keep-alive）屬於 `@xec-sh/core` 中的全程序（process-wide）配接器組態，而非個別目標的 YAML 設定 —— 請參閱[連線組態](../../targets/ssh/connection-config.md)與 [Sudo 與安全性](../../targets/ssh/sudo-security.md)。

## 驗證機制 {#authentication}

### 私鑰 {#private-key}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      passphrase: ${secrets.key_passphrase}  # only if the key is encrypted
```

`privateKey` 是一個單一路徑。目前沒有 SSH agent 整合：目標必須提供金鑰或密碼其中之一。

### 密碼 {#password}

```yaml
targets:
  hosts:
    legacy:
      host: old-server.example.com
      user: admin
      password: ${secrets.legacy_password}  # never hardcode
```

## 主機金鑰檢查 {#host-key-checking}

`hostKeyChecking` 預設為 `accept-new`：在首次連線時記錄主機的金鑰，若之後發生不符則會拒絕連線。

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

僅對測試容器等用完即棄的主機使用 `off`。

## 環境變數 {#environment-variables}

`env` 會套用至在該目標上執行的每一個命令：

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

## 組織主機 {#organizing-hosts}

相關的主機皆為獨立的項目；透過命名慣例可讓它們更易於定址與管理：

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

任務可以在多台主機上執行同一個步驟 —— 請參閱[多步驟任務](../tasks/multi-step-tasks.md)。

## 範例 {#examples}

### 正式環境 Web 伺服器 {#production-web-server}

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

### 開發環境伺服器 {#development-server}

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

## 疑難排解 {#troubleshooting}

```bash
# Test the connection
xec on hosts.production-web "echo ok"

# Verbose output
xec --verbose on hosts.production-web "echo ok"

# Show the resolved target configuration
xec config get targets.hosts.production-web
```

常見失敗原因：

- **Permission denied（權限被拒）** —— `user` 錯誤、金鑰路徑錯誤，或金鑰檔案權限不正確。金鑰必須設定為 `chmod 600`。
- **Host key verification failed（主機金鑰驗證失敗）** —— 主機的金鑰在記錄後已變更。請從 `known_hosts` 中移除過時的項目，或將 `knownHostsPath` 指向正確的檔案。
- **Connection refused（連線被拒）** —— `port` 錯誤，或目標主機未執行 sshd。

## 安全實踐 {#security-practices}

- 優先使用金鑰驗證，而非密碼驗證。
- 將密碼與密碼片語（passphrase）存放在[機密（secrets）](../../commands/built-in/secrets.md)（`${secrets.name}`）中，切勿直接寫在 YAML 裡。
- 針對正式環境目標使用 `hostKeyChecking: strict`。
- 僅在 `env` 中放入必要的變數；機密資料不應放在該處。

## 下一步 {#next-steps}

- [Docker 目標](./docker-targets.md) - 容器組態
- [Kubernetes 目標](./kubernetes-targets.md) - Pod 組態

## 延伸閱讀 {#see-also}

- [SSH 執行](../../targets/ssh/overview.md) - SSH 配接器本身：sudo、SFTP、通道（tunnels）
- [on 命令](../../commands/built-in/on.md) - 在 SSH 主機上執行命令
- [copy 命令](../../commands/built-in/copy.md) - 透過 SSH 複製檔案
- [forward 命令](../../commands/built-in/forward.md) - SSH 通道轉發
