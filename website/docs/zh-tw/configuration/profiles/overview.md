---
title: "設定檔概觀"
description: "使用設定檔管理不同環境的專屬組態"
slug: "/zh-tw/docs/configuration/profiles/overview"
locale: "zh-tw"
canonicalId: "configuration/profiles/overview"
canonicalSha256: "e633c896158edf3b"
---

# 設定檔概觀 {#profiles-overview}

設定檔（Profiles）可讓您針對不同環境（開發、預備、正式環境）或情境管理各自的組態。它們提供了一種簡潔的方式來覆寫基礎組態值，而無須複製整份組態檔案。

## 什麼是設定檔？ {#what-are-profiles}

設定檔是具名的組態集合，可用於：
- 覆寫全域變數
- 修改目標組態
- 設定環境專屬的值
- 繼承其他設定檔
- 透過命令列或環境變數啟用

## 基本設定檔結構 {#basic-profile-structure}

```yaml
profiles:
  development:
    vars:
      environment: dev
      debug: true
      logLevel: debug
    
  production:
    vars:
      environment: prod
      debug: false
      logLevel: error
```

## 啟用設定檔 {#profile-activation}

### 環境變數 {#environment-variable}

```bash
# Set profile via environment
export XEC_PROFILE=production
xec run deploy
```

### 個別命令旗標 {#per-command-flag}

部分命令（`on`、`in`、`copy`、`logs`、`watch`、`forward`、`inspect`）可直接接受設定檔旗標：

```bash
xec on -p production hosts.web "systemctl restart app"
```

系統不提供全域 `--profile` 旗標，也沒有 `defaultProfile` 組態鍵——請使用 `XEC_PROFILE` 為整個工作階段選擇設定檔。

## 變數覆寫 {#variable-overrides}

設定檔可覆寫主組態中定義的任何變數：

```yaml
# Base configuration
vars:
  appName: myapp
  version: "1.0.0"
  replicas: 1

profiles:
  production:
    vars:
      replicas: 3      # Override replicas
      version: stable  # Override version
      # appName inherited as "myapp"
```

## 目標覆寫 {#target-overrides}

依環境修改目標組態：

```yaml
# Base targets
targets:
  hosts:
    app-server:
      host: localhost
      port: 2222

profiles:
  production:
    targets:
      hosts:
        app-server:
          host: prod.example.com
          port: 22
          username: deploy
```

## 設定檔繼承 {#profile-inheritance}

設定檔可以擴充（繼承）其他設定檔：

```yaml
profiles:
  base:
    vars:
      region: us-east-1
      monitoring: enabled
  
  staging:
    extends: base
    vars:
      environment: staging
      replicas: 2
  
  production:
    extends: base
    vars:
      environment: production
      replicas: 5
      highAvailability: true
```

## 繼承鏈 {#inheritance-chains}

`extends` 僅接受單一父設定檔（不支援多重父層繼承）。請改以鏈式結構建構分層組態：

```yaml
profiles:
  base:
    vars:
      encryption: true
      auditLog: enabled
  
  hardened:
    extends: base
    vars:
      caching: true
      compression: true
  
  production:
    extends: hardened
    vars:
      environment: production
```

## 設定檔中的環境變數 {#environment-variables-in-profiles}

為命令執行設定環境變數：

```yaml
profiles:
  development:
    env:
      NODE_ENV: development
      DEBUG: "*"
      API_URL: http://localhost:3000
  
  production:
    env:
      NODE_ENV: production
      DEBUG: ""
      API_URL: https://api.example.com
```

## 條件式組態 {#conditional-configuration}

### 設定檔專屬任務 {#profile-specific-tasks}

```yaml
tasks:
  deploy:
    command: |
      if [ "${profile}" = "production" ]; then
        ./deploy-prod.sh
      else
        ./deploy-dev.sh
      fi
```

### 在腳本中偵測設定檔 {#profile-detection-in-scripts}

腳本可透過環境變數取得目前啟用的設定檔：

```yaml
tasks:
  smart-deploy:
    script: |
      const profile = process.env.XEC_PROFILE;
      if (profile === 'production') {
        await $`./production-checks.sh`;
      }
      await $`./deploy.sh`;
```

## 設定檔檔案 {#profile-files}

未內嵌定義於 `config.yaml` 中的設定檔，會自動在 `.xec/profiles/<name>.yaml` 中查找：

```yaml
# .xec/profiles/prod.yaml
extends: base
vars:
  environment: production
  replicas: 5
targets:
  hosts:
    web:
      host: prod-web.example.com
```

```bash
# Activates .xec/profiles/prod.yaml
XEC_PROFILE=prod xec run deploy
```

## 動態選擇設定檔 {#dynamic-profile-selection}

在呼叫 Xec 之前於 Shell 中選擇設定檔：

```bash
# Based on git branch
branch=$(git branch --show-current)
XEC_PROFILE=$([ "$branch" = "main" ] && echo production || echo staging) xec run deploy

# Based on CI environment
XEC_PROFILE=${CI:+ci} xec run test
```

## 設定檔驗證 {#profile-validation}

確保設定檔組態有效：

```bash
# Validate configuration (including the active profile)
XEC_PROFILE=production xec config validate

# Show a profile definition
xec config get profiles.staging
```

## 常見模式 {#common-patterns}

### 開發設定檔 {#development-profile}

```yaml
profiles:
  development:
    vars:
      environment: dev
      debug: true
      logLevel: debug
      replicas: 1
      cache: false
    
    targets:
      hosts:
        app:
          host: localhost
          port: 2222
      containers:
        db:
          image: postgres:15
          ports: ["5432:5432"]
    
    env:
      NODE_ENV: development
      DEBUG: "*"
```

### 預備環境設定檔 {#staging-profile}

```yaml
profiles:
  staging:
    extends: development
    vars:
      environment: staging
      debug: false
      logLevel: info
      replicas: 2
      cache: true
    
    targets:
      hosts:
        app:
          host: staging.example.com
          port: 22
```

### 正式環境設定檔 {#production-profile}

```yaml
profiles:
  production:
    vars:
      environment: prod
      debug: false
      logLevel: error
      replicas: 5
      cache: true
      monitoring: enabled
      alerting: enabled
    
    targets:
      hosts:
        app:
          host: prod.example.com
          username: deploy
          privateKey: ~/.ssh/prod_key
      
      kubernetes:
        context: production-cluster
        namespace: production
    
    env:
      NODE_ENV: production
      LOG_LEVEL: error
```

## 區域專屬設定檔 {#region-specific-profiles}

```yaml
profiles:
  us-east:
    vars:
      region: us-east-1
      availability_zones:
        - us-east-1a
        - us-east-1b
    targets:
      hosts:
        api:
          host: api-us-east.example.com
  
  eu-west:
    vars:
      region: eu-west-1
      availability_zones:
        - eu-west-1a
        - eu-west-1b
    targets:
      hosts:
        api:
          host: api-eu-west.example.com
```

## 功能旗標 {#feature-flags}

```yaml
profiles:
  feature-x-enabled:
    vars:
      features:
        x: true
        y: false
    
  feature-y-enabled:
    vars:
      features:
        x: false
        y: true
  
  all-features:
    vars:
      features:
        x: true
        y: true
```

## 設定檔組合 {#profile-composition}

由於 `extends` 僅接受單一父層，請以鏈式方式組合基準設定——每一層擴充前一層：

```yaml
profiles:
  # Security baseline
  secure:
    vars:
      tls: true
      authentication: required
      encryption: aes256
  
  # Performance layer on top of the security baseline
  secure-fast:
    extends: secure
    vars:
      caching: true
      compression: gzip
      connectionPool: 10
  
  # Final profile
  production:
    extends: secure-fast
    vars:
      environment: production
```

## 設定檔優先順序 {#profile-priority}

組態來源依下列順序合併（較後者會覆寫較前者）：

1. 內建預設值
2. 全域組態（`~/.xec/config.yaml`）
3. 專案組態（`.xec/config.yaml`）
4. `XEC_CONFIG` 檔案與 `XEC_*` 環境變數
5. 啟用中的設定檔（繼承鏈會以父層優先順序解析）

啟用中的設定檔擁有最高優先權——其值會覆寫其他所有來源。

```yaml
# Base
vars:
  value: "base"

profiles:
  parent:
    vars:
      value: "parent"
  
  child:
    extends: parent
    vars:
      value: "child"  # This wins when child profile is active
```

## 使用設定檔進行測試 {#testing-with-profiles}

```yaml
profiles:
  test:
    vars:
      environment: test
      database: test_db
      mockServices: true
    
    targets:
      containers:
        test-db:
          image: postgres:15
          env:
            POSTGRES_DB: test_db
    
    env:
      NODE_ENV: test
      MOCK_EXTERNAL_APIS: true
```

## CI/CD 設定檔 {#cicd-profiles}

```yaml
profiles:
  ci:
    vars:
      environment: ci
      parallel: true
      failFast: true
    
    env:
      CI: true
      TERM: dumb
      NO_COLOR: true
```

## 最佳實務 {#best-practices}

### 1. 使用具描述性的名稱 {#1-use-descriptive-names}

```yaml
# Good
profiles:
  production-us-east:
  staging-eu-west:
  development-local:

# Bad
profiles:
  p1:
  s2:
  d3:
```

### 2. 繼承通用設定 {#2-inherit-common-settings}

```yaml
profiles:
  base:
    vars:
      company: acme
      team: platform
  
  production:
    extends: base
    vars:
      environment: production
```

### 3. 將機密分開管理 {#3-keep-secrets-separate}

```yaml
profiles:
  production:
    vars:
      apiKey: ${secrets.prod_api_key}  # Good
      # apiKey: "sk-12345"             # Bad
```

### 4. 為設定檔撰寫文件 {#4-document-profiles}

```yaml
profiles:
  # Production environment profile.
  # Requires: VPN connection, prod credentials
  # Region: us-east-1
  production:
    vars:
      environment: production
```

### 5. 驗證設定檔變更 {#5-validate-profile-changes}

```bash
# Before switching profiles
XEC_PROFILE=new-profile xec config validate
XEC_PROFILE=new-profile xec run smoke-test
```

## 疑難排解 {#troubleshooting}

### 找不到設定檔 {#profile-not-found}

```bash
# List profile definitions
xec config list --path profiles

# Check the profile definition
xec config get profiles.correct-name
```

### 變數未被覆寫 {#variable-not-overridden}

```yaml
# Check inheritance chain
profiles:
  child:
    extends: parent  # Check parent profile
    vars:
      myVar: value  # Ensure correct path
```

### 循環繼承 {#circular-inheritance}

```yaml
# Avoid circular references
profiles:
  a:
    extends: b  # Error if b extends a
  b:
    extends: a
```

## 另請參閱 {#see-also}

- [組態命令](../../commands/built-in/config.md) - 設定檔管理
- [變數](../variables/overview.md) - 變數系統
- [環境變數](../variables/environment.md) - 環境組態
