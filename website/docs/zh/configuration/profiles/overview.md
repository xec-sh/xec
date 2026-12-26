---
title: "配置集概览"
description: "使用配置集管理不同环境的配置"
slug: "/zh/docs/configuration/profiles/overview"
locale: "zh"
canonicalId: "configuration/profiles/overview"
canonicalSha256: "e633c896158edf3b"
---

# 配置集概览 {#profiles-overview}

配置集（Profile）使你能够为各种环境（如开发、预发布、生产）或不同场景管理差异化配置。它们提供了一种简洁的方式来覆盖基础配置值，而无需复制整份配置文件。

## 什么是配置集？ {#what-are-profiles}

配置集是一组具名配置集合，可用于：
- 覆盖全局变量
- 修改目标配置
- 设置特定于环境的值
- 继承自其他配置集
- 通过命令行参数或环境变量激活

## 基本配置集结构 {#basic-profile-structure}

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

## 激活配置集 {#profile-activation}

### 环境变量 {#environment-variable}

```bash
# Set profile via environment
export XEC_PROFILE=production
xec run deploy
```

### 单条命令标志 {#per-command-flag}

部分命令（`on`、`in`、`copy`、`logs`、`watch`、`forward`、`inspect`）支持直接传入配置集标志：

```bash
xec on -p production hosts.web "systemctl restart app"
```

不存在全局 `--profile` 标志，也不存在 `defaultProfile` 配置键 —— 如需为整个会话选择配置集，请使用 `XEC_PROFILE`。

## 变量覆盖 {#variable-overrides}

配置集可以覆盖主配置中定义的任意变量：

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

## 目标覆盖 {#target-overrides}

按环境修改目标配置：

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

## 配置集继承 {#profile-inheritance}

配置集可以继承自其他配置集：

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

## 继承链 {#inheritance-chains}

`extends` 仅接受单个父配置集（不支持多父继承）。如果需要多层配置，请改为构建继承链：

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

## 配置集中的环境变量 {#environment-variables-in-profiles}

为命令执行设置环境变量：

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

## 条件配置 {#conditional-configuration}

### 特定配置集的任务 {#profile-specific-tasks}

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

### 在脚本中检测配置集 {#profile-detection-in-scripts}

当前激活的配置集可通过环境变量在脚本中获取：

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

## 配置集文件 {#profile-files}

未在 `config.yaml` 中内联定义的配置集，会自动在 `.xec/profiles/<name>.yaml` 中查找：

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

## 动态选择配置集 {#dynamic-profile-selection}

在调用 Xec 之前于 shell 中选择配置集：

```bash
# Based on git branch
branch=$(git branch --show-current)
XEC_PROFILE=$([ "$branch" = "main" ] && echo production || echo staging) xec run deploy

# Based on CI environment
XEC_PROFILE=${CI:+ci} xec run test
```

## 配置集校验 {#profile-validation}

确保配置集配置有效：

```bash
# Validate configuration (including the active profile)
XEC_PROFILE=production xec config validate

# Show a profile definition
xec config get profiles.staging
```

## 常见模式 {#common-patterns}

### 开发环境配置集 {#development-profile}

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

### 预发布环境配置集 {#staging-profile}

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

### 生产环境配置集 {#production-profile}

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

## 特定区域的配置集 {#region-specific-profiles}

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

## 功能开关 {#feature-flags}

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

## 配置集组合 {#profile-composition}

由于 `extends` 只接受单个父配置集，可以通过链式继承来组合基线配置 —— 每一层继承自上一层：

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

## 配置集优先级 {#profile-priority}

配置来源按以下顺序合并（后者覆盖前者）：

1. 内置默认值
2. 全局配置（`~/.xec/config.yaml`）
3. 项目配置（`.xec/config.yaml`）
4. `XEC_CONFIG` 文件和 `XEC_*` 环境变量
5. 当前激活的配置集（按父级优先顺序解析继承链）

当前激活的配置集具有最高优先级 —— 其值会覆盖其他所有来源的值。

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

## 使用配置集进行测试 {#testing-with-profiles}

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

## CI/CD 配置集 {#cicd-profiles}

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

## 最佳实践 {#best-practices}

### 1. 使用描述性名称 {#1-use-descriptive-names}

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

### 2. 继承公共设置 {#2-inherit-common-settings}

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

### 3. 将密钥分开管理 {#3-keep-secrets-separate}

```yaml
profiles:
  production:
    vars:
      apiKey: ${secrets.prod_api_key}  # Good
      # apiKey: "sk-12345"             # Bad
```

### 4. 为配置集编写文档 {#4-document-profiles}

```yaml
profiles:
  # Production environment profile.
  # Requires: VPN connection, prod credentials
  # Region: us-east-1
  production:
    vars:
      environment: production
```

### 5. 校验配置集变更 {#5-validate-profile-changes}

```bash
# Before switching profiles
XEC_PROFILE=new-profile xec config validate
XEC_PROFILE=new-profile xec run smoke-test
```

## 故障排查 {#troubleshooting}

### 未找到配置集 {#profile-not-found}

```bash
# List profile definitions
xec config list --path profiles

# Check the profile definition
xec config get profiles.correct-name
```

### 变量未被覆盖 {#variable-not-overridden}

```yaml
# Check inheritance chain
profiles:
  child:
    extends: parent  # Check parent profile
    vars:
      myVar: value  # Ensure correct path
```

### 循环继承 {#circular-inheritance}

```yaml
# Avoid circular references
profiles:
  a:
    extends: b  # Error if b extends a
  b:
    extends: a
```

## 另请参阅 {#see-also}

- [config 命令](../../commands/built-in/config.md) - 配置集管理
- [变量](../variables/overview.md) - 变量系统
- [环境变量](../variables/environment.md) - 环境变量配置
