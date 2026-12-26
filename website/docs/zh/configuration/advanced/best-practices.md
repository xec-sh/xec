---
title: "配置最佳实践"
description: "Xec 配置的最佳实践与常用模式"
slug: "/zh/docs/configuration/advanced/best-practices"
locale: "zh"
canonicalId: "configuration/advanced/best-practices"
canonicalSha256: "6cd7f81fc849a687"
---

# 配置最佳实践 {#configuration-best-practices}

本指南介绍了创建可维护、安全且高效的 Xec 配置的最佳实践、模式与建议。

## 配置组织 {#configuration-organization}

### 文件结构 {#file-structure}

请按逻辑结构组织配置文件：

:::filetree{title=".xec/"}
- `config.yaml` — 主配置文件
- `profiles/` — 环境配置文件（Profile）
  - `dev.yaml`
  - `staging.yaml`
  - `production.yaml`
- `tasks/` — 可复用的任务定义
  - `deploy.yaml`
  - `backup.yaml`
  - `monitoring.yaml`
- `targets/` — 目标配置
  - `aws.yaml`
  - `on-premise.yaml`
- `scripts/` — 自定义脚本
  - `health-check.js`
  - `data-migration.js`
:::
### 模块化配置 {#modular-configuration}

将大型配置拆分为多个模块：

```yaml
# .xec/config.yaml
version: "1.0"
name: myapp

# Import modular configurations
$import:
  - tasks/*.yaml
  - profiles/*.yaml
  - targets/*.yaml

# Keep main config focused
vars:
  appName: myapp
  version: "2.0.0"
```

### 关注点分离 {#separation-of-concerns}

```yaml
# Separate by functionality
tasks:
  $import:
    - tasks/deployment.yaml    # Deployment tasks
    - tasks/maintenance.yaml   # Maintenance tasks
    - tasks/monitoring.yaml    # Monitoring tasks
```

## 命名规范 {#naming-conventions}

### 一致性命名 {#consistent-naming}

```yaml
# Good - consistent naming pattern
tasks:
  deploy-web:
  deploy-api:
  deploy-worker:
  
  backup-database:
  backup-files:
  backup-configs:

# Bad - inconsistent naming
tasks:
  deployWeb:
  api_deploy:
  worker-dpl:
```

### 描述性命名 {#descriptive-names}

```yaml
# Good - self-documenting
targets:
  hosts:
    production-web-server:
    staging-database-primary:
    development-cache:

# Bad - cryptic names
targets:
  hosts:
    pws1:
    sdb-p:
    d-cache:
```

### 层级命名 {#hierarchical-naming}

```yaml
tasks:
  # Group related tasks with prefixes
  db:backup:
  db:restore:
  db:migrate:
  
  app:deploy:
  app:rollback:
  app:health-check:
```

## 变量管理 {#variable-management}

### 变量层级 {#variable-hierarchy}

```yaml
# 1. Global defaults
vars:
  timeout: 30000
  retries: 3

# 2. Environment-specific
profiles:
  production:
    vars:
      timeout: 60000  # Override for production
      
# 3. Task-specific
tasks:
  long-running:
    vars:
      timeout: 3600000  # Task-specific override
```

### 变量文档 {#variable-documentation}

```yaml
vars:
  # API Configuration
  # ==================
  
  # Base URL for API endpoints (must include protocol)
  apiUrl: https://api.example.com
  
  # API version to use (format: vX)
  apiVersion: v2
  
  # Maximum retry attempts for failed API calls
  apiMaxRetries: 3
  
  # Timeout for API calls in milliseconds
  apiTimeout: 10000
```

### 默认值 {#default-values}

```yaml
vars:
  # Always provide defaults
  port: ${env.PORT:8080}
  environment: ${env.NODE_ENV:development}
  logLevel: ${env.LOG_LEVEL:info}
  
  # Computed values via command substitution
  workers: ${env.WORKERS:4}
  cpu_count: ${cmd:nproc}
```

## 安全最佳实践 {#security-best-practices}

### 密钥管理 {#secret-management}

```yaml
# Good - use secret management
vars:
  apiKey: ${secrets.api_key}
  dbPassword: ${secrets.database_password}
  sshKey: ${secrets.deploy_key}

# Bad - hardcoded secrets
vars:
  apiKey: "sk-1234567890abcdef"  # NEVER DO THIS
  dbPassword: "password123"       # SECURITY RISK
```

### 安全默认值 {#secure-defaults}

```yaml
targets:
  defaults:
    ssh:
      strictHostKeyChecking: yes
      passwordAuthentication: no
      pubkeyAuthentication: yes
    
    docker:
      privileged: false
      readonlyRootfs: true
      noNewPrivileges: true
```

### 最小权限原则 {#principle-of-least-privilege}

```yaml
targets:
  hosts:
    web-server:
      username: deploy  # Not root
      sudo:
        enabled: false  # Only if needed
    
  containers:
    app:
      user: nobody    # Non-root user
      capDrop: [ALL]  # Drop all capabilities
```

### 审计追踪 {#audit-trail}

```yaml
tasks:
  sensitive-operation:
    hooks:
      before:
        - command: echo "$(date) - ${env.USER} executing sensitive operation" >> audit.log
      after:
        - command: echo "$(date) - Operation completed with exit code $?" >> audit.log
    command: sensitive-command
```

## 错误处理 {#error-handling}

### 优雅降级 {#graceful-failures}

```yaml
tasks:
  resilient-deploy:
    steps:
      - name: Health check
        command: check-health
        onFailure:
          retry: 3
          delay: 10s
      
      - name: Deploy
        command: deploy-app
        onFailure:
          task: rollback
      
      - name: Cleanup
        command: cleanup-temp
        onFailure: continue  # Non-critical
        alwaysRun: true
```

### 验证步骤 {#validation-steps}

```yaml
tasks:
  safe-deploy:
    steps:
      - name: Validate configuration
        command: validate-config
        onFailure: abort
      
      - name: Check prerequisites
        command: check-deps
        onFailure: abort
      
      - name: Deploy
        command: deploy
```

### 错误恢复 {#error-recovery}

```yaml
tasks:
  with-recovery:
    steps:
      - name: Create backup
        command: create-backup
        register: backup_path
      
      - name: Risky operation
        command: modify-data
        onFailure:
          command: restore-backup ${backup_path}
```

## 性能优化 {#performance-optimization}

### 连接池 {#connection-pooling}

```yaml
targets:
  hosts:
    api-server:
      connectionPool:
        min: 2
        max: 10
        idleTimeout: 300000
      keepAlive: true
      keepAliveInterval: 30000
```

### 并行执行 {#parallel-execution}

```yaml
tasks:
  parallel-deploy:
    parallel: true
    maxConcurrent: 5
    failFast: false  # Continue even if one fails
    targets:
      - hosts.web-1
      - hosts.web-2
      - hosts.web-3
```

### 资源限制 {#resource-limits}

```yaml
targets:
  containers:
    worker:
      memory: 512m
      cpus: "0.5"
      pidsLimit: 100
```

### 缓存 {#caching}

```yaml
tasks:
  expensive-operation:
    cache:
      key: "result-${params.date}"
      ttl: 3600
      storage: redis
    command: generate-report
```

## 环境管理 {#environment-management}

### 环境隔离 {#environment-isolation}

```yaml
profiles:
  development:
    vars:
      database: dev_db
      apiUrl: http://localhost:3000
    targets:
      containers:
        db:
          image: postgres:15
          ports: ["5432:5432"]
  
  production:
    vars:
      database: prod_db
      apiUrl: https://api.example.com
    targets:
      hosts:
        db:
          host: db.example.com
```

### 环境验证 {#environment-validation}

```yaml
tasks:
  validate-environment:
    script: |
      const required = {
        development: ['DEBUG', 'LOCAL_DB'],
        production: ['API_KEY', 'DB_PASSWORD']
      };
      
      const profile = xec.profile;
      const missing = required[profile].filter(
        key => !process.env[key]
      );
      
      if (missing.length > 0) {
        throw new Error(`Missing: ${missing.join(', ')}`);
      }
```

## 文档化 {#documentation}

### 任务文档 {#task-documentation}

```yaml
tasks:
  complex-migration:
    description: |
      Database Migration Task
      =======================
      
      Performs a complete database migration with validation.
      
      Prerequisites:
      - Database backup completed
      - All services stopped
      - Migration scripts reviewed
      
      Duration: ~15 minutes
      Risk Level: HIGH
      
      Recovery: Run 'rollback-migration' task if failed
    steps:
      # Implementation...
```

### 行内注释 {#inline-comments}

```yaml
targets:
  hosts:
    legacy-server:
      host: old.example.com
      # DEPRECATED: Will be removed in v3.0
      # Migration deadline: 2024-12-31
      # Contact: ops-team@example.com
```

### README 集成 {#readme-integration}

```yaml
# .xec/README.md
tasks:
  help:
    script: |
      const readme = await fs.readFile('.xec/README.md');
      console.log(readme);
```

## 测试配置 {#testing-configuration}

### 配置验证 {#configuration-validation}

```bash
# Validate before deployment
xec config validate
xec config validate --profile production
```

### 演练测试 {#dry-run-testing}

```yaml
tasks:
  test-deploy:
    description: Test deployment without making changes
    steps:
      - command: deploy --dry-run
      - command: validate-deployment --dry-run
```

### 冒烟测试 {#smoke-tests}

```yaml
tasks:
  smoke-test:
    steps:
      - command: curl -f http://localhost/health
      - command: check-database-connection
      - command: verify-critical-services
```

## 版本控制 {#version-control}

### 配置即代码 {#configuration-as-code}

```bash
# Version control your configuration
git add .xec/
git commit -m "feat: Add production deployment configuration"
git tag -a v1.0.0 -m "Initial configuration release"
```

### 变更管理 {#change-management}

```yaml
# Track configuration changes
vars:
  configVersion: "2.1.0"
  lastModified: "2024-01-15"
  approvedBy: "platform-team"
```

### 迁移路径 {#migration-path}

```yaml
# Support multiple versions
tasks:
  migrate-config:
    script: |
      const version = vars.configVersion;
      if (version < "2.0.0") {
        await xec.run('migrate-v1-to-v2');
      }
      if (version < "3.0.0") {
        await xec.run('migrate-v2-to-v3');
      }
```

## 常见模式 {#common-patterns}

### 蓝绿部署 {#blue-green-deployment}

```yaml
vars:
  activeColor: blue
  inactiveColor: green

tasks:
  blue-green-deploy:
    steps:
      - name: Deploy to inactive
        command: deploy --target ${inactiveColor}
      
      - name: Test inactive
        command: test --target ${inactiveColor}
      
      - name: Switch traffic
        command: switch-traffic --to ${inactiveColor}
      
      - name: Update active color
        script: |
          vars.activeColor = vars.inactiveColor;
          vars.inactiveColor = vars.activeColor;
```

### 金丝雀发布 {#canary-deployment}

```yaml
tasks:
  canary-deploy:
    params:
      - name: percentage
        type: number
        min: 1
        max: 100
    steps:
      - command: deploy --canary
      - command: route-traffic --percentage ${params.percentage}
      - command: monitor --duration 5m
      - command: |
          if [ $? -eq 0 ]; then
            route-traffic --percentage 100
          else
            rollback
          fi
```

### 熔断器 {#circuit-breaker}

```yaml
tasks:
  with-circuit-breaker:
    vars:
      maxFailures: 3
      resetTimeout: 60000
    script: |
      const failures = cache.get('failures') || 0;
      
      if (failures >= vars.maxFailures) {
        const lastFailure = cache.get('lastFailure');
        if (Date.now() - lastFailure < vars.resetTimeout) {
          throw new Error('Circuit breaker open');
        }
        cache.set('failures', 0);
      }
      
      try {
        await execute();
        cache.set('failures', 0);
      } catch (error) {
        cache.set('failures', failures + 1);
        cache.set('lastFailure', Date.now());
        throw error;
      }
```

## 应避免的反模式 {#anti-patterns-to-avoid}

### 1. 配置蔓延 {#1-configuration-sprawl}

```yaml
# Bad - everything in one file
# 1000+ line config.yaml

# Good - modular configuration
# Split into logical modules
```

### 2. 魔法值 {#2-magic-values}

```yaml
# Bad - unexplained values
timeout: 47382

# Good - documented and clear
timeout: 45000  # 45 seconds (API gateway timeout - 5s)
```

### 3. 紧耦合 {#3-tight-coupling}

```yaml
# Bad - hardcoded dependencies
tasks:
  deploy:
    command: ssh user@192.168.1.100 deploy

# Good - use targets
tasks:
  deploy:
    command: deploy
    target: hosts.production
```

### 4. 过度设计 {#4-overengineering}

```yaml
# Bad - unnecessary complexity
vars:
  value: ${fn.compute(fn.transform(fn.parse(env.VALUE)))}

# Good - simple and clear
vars:
  value: ${env.VALUE:default}
```

## 监控与可观测性 {#monitoring-and-observability}

### 指标采集 {#metrics-collection}

```yaml
tasks:
  monitored:
    metrics:
      enabled: true
      collector: prometheus
      labels:
        service: api
        environment: ${profile}
```

### 日志记录 {#logging}

```yaml
commands:
  logs:
    tail: 100
    follow: true
    timestamps: true
    prefix: true
```

### 健康检查 {#health-checks}

```yaml
tasks:
  health-check:
    schedule: "*/5 * * * *"  # Every 5 minutes
    command: |
      curl -f http://localhost/health || alert
```

## 下一步 {#next-steps}

- [配置验证](./validation.md) - 验证配置正确性
- [故障排查](./troubleshooting.md) - 常见问题排查

## 另请参阅 {#see-also}

- [配置概览](../overview.md) - 配置基础知识
- [CLI 参考](../../commands/overview.md) - 命令文档
