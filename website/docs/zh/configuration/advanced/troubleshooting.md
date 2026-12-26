---
title: "配置故障排查"
description: "Xec 常见配置问题的故障排查指南"
slug: "/zh/docs/configuration/advanced/troubleshooting"
locale: "zh"
canonicalId: "configuration/advanced/troubleshooting"
canonicalSha256: "5d08b023d11bd4e9"
---

# 配置故障排查 {#configuration-troubleshooting}

本指南可帮助您诊断并解决 Xec 中常见的配置问题。各节分别介绍了具体问题、成因及解决方案。

## 诊断工具 {#diagnostic-tools}

### 配置调试 {#configuration-debugging}

```bash
# Enable debug output — prints which config files are checked and loaded
XEC_DEBUG=true xec config view

# Validate the merged configuration
xec config validate

# Test configuration resolution for a single key
xec config get vars.database.host
```

### 内置诊断 {#built-in-diagnostics}

```bash
# Check and fix configuration issues
xec config doctor

# Show all possible configuration options with defaults
xec config doctor --defaults
```

## 常见问题 {#common-issues}

## YAML 语法错误 {#yaml-syntax-errors}

### 问题：YAML 无效 {#problem-invalid-yaml}

```yaml
# Error: Mapping values are not allowed here
tasks:
  deploy: echo "test"
    target: production  # Wrong indentation
```

### 解决方案 {#solution}

```yaml
# Correct indentation
tasks:
  deploy:
    command: echo "test"
    target: production
```

### 调试技巧 {#debugging-tips}

```bash
# Validate YAML syntax
yamllint .xec/config.yaml

# Use YAML validator
python -c "import yaml; yaml.safe_load(open('.xec/config.yaml'))"

# Common YAML issues:
# - Tabs instead of spaces
# - Inconsistent indentation
# - Missing colons
# - Unclosed quotes
```

## 变量解析问题 {#variable-resolution-issues}

### 问题：未定义变量 {#problem-undefined-variable}

```yaml
Error: Variable 'database.password' is not defined

tasks:
  connect:
    command: psql -p ${database.password}
```

### 解决方案 {#solutions}

#### 1. 定义变量 {#1-define-the-variable}

```yaml
vars:
  database:
    password: ${secrets.db_password}
```

#### 2. 提供默认值 {#2-provide-default-value}

```yaml
tasks:
  connect:
    command: psql -p ${database.password:default_password}
```

#### 3. 检查变量路径 {#3-check-variable-path}

```bash
# List all variables
xec config list --path vars

# Check specific variable
xec config get vars.database
```

### 问题：循环变量引用 {#problem-circular-variable-reference}

```yaml
Error: Circular variable reference detected: a -> b -> c -> a

vars:
  a: ${b}
  b: ${c}
  c: ${a}
```

### 解决方案 {#solution-1}

```yaml
# Break the circular dependency
vars:
  a: "initial_value"
  b: ${a}
  c: ${b}
```

## 目标连接问题 {#target-connection-issues}

### 问题：SSH 连接失败 {#problem-ssh-connection-failed}

```
Error: Failed to connect to hosts.production: Connection refused
```

### 诊断步骤 {#diagnostic-steps}

```bash
# Test connectivity by running a command on the target
xec on hosts.production "echo ok" --verbose

# Check SSH configuration
xec config get targets.hosts.production

# Manual SSH test
ssh -v user@host -p 22
```

### 常见解决方案 {#common-solutions}

#### 1. 检查 SSH 配置 {#1-check-ssh-configuration}

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      port: 22  # Ensure correct port
      username: deploy  # Verify username
      privateKey: ~/.ssh/id_rsa  # Check key path
```

#### 2. 修复密钥权限 {#2-fix-key-permissions}

```bash
# SSH keys must have correct permissions
chmod 600 ~/.ssh/id_rsa
chmod 644 ~/.ssh/id_rsa.pub
chmod 700 ~/.ssh
```

#### 3. 将主机添加到 Known Hosts {#3-add-host-to-known-hosts}

```bash
# Add host key
ssh-keyscan -H prod.example.com >> ~/.ssh/known_hosts
```

### 问题：Docker 连接失败 {#problem-docker-connection-failed}

```
Error: Cannot connect to Docker daemon
```

### 解决方案 {#solutions-1}

#### 1. 检查 Docker 服务 {#1-check-docker-service}

```bash
# Ensure Docker is running
docker info

# Start Docker if needed
sudo systemctl start docker  # Linux
open -a Docker  # macOS
```

#### 2. 配置 Docker Socket {#2-configure-docker-socket}

```yaml
targets:
  containers:
    app:
      socketPath: /var/run/docker.sock  # Default
      # Or for remote Docker
      dockerHost: tcp://docker-host:2376
```

### 问题：Kubernetes 连接失败 {#problem-kubernetes-connection-failed}

```
Error: Unable to connect to kubernetes cluster
```

### 解决方案 {#solutions-2}

#### 1. 检查 Kubeconfig {#1-check-kubeconfig}

```bash
# Verify kubeconfig
kubectl config view
kubectl cluster-info
```

#### 2. 配置上下文 {#2-configure-context}

```yaml
targets:
  pods:
    app:
      kubeconfig: ~/.kube/config
      context: production-cluster
      namespace: default
```

## 任务执行问题 {#task-execution-issues}

### 问题：找不到任务 {#problem-task-not-found}

```
Error: Task 'deploy' not found
```

### 解决方案 {#solutions-3}

```bash
# List available tasks
xec config tasks list

# Check task definition
xec config get tasks.deploy
```

### 问题：缺少任务参数 {#problem-task-parameters-missing}

```
Error: Required parameter 'version' not provided
```

### 解决方案 {#solution-2}

```bash
# Provide parameter
xec run deploy --param version=1.2.3
# or, when running the task by name:
xec deploy --version 1.2.3
```

```yaml
# Or set a default in the task definition
tasks:
  deploy:
    params:
      - name: version
        default: "latest"
```

### 问题：任务步骤失败 {#problem-task-step-failed}

```
Error: Step 'build' failed with exit code 1
```

### 调试步骤 {#debugging-steps}

```bash
# Run task with debug output
XEC_DEBUG=true xec run deploy

# Increase verbosity
xec run deploy --verbose
```

## 配置文件（Profile）问题 {#profile-issues}

### 问题：找不到 Profile {#problem-profile-not-found}

```
Error: Profile 'production' not found
```

### 解决方案 {#solutions-4}

```bash
# List profile definitions
xec config list --path profiles

# Check a specific profile
xec config get profiles.production
```

### 问题：Profile 继承错误 {#problem-profile-inheritance-error}

```
Error: Cannot extend profile 'base': not found
```

### 解决方案 {#solution-3}

```yaml
# Ensure base profile exists
profiles:
  base:
    vars:
      environment: base
  
  production:
    extends: base  # Now valid
    vars:
      environment: production
```

## 环境变量问题 {#environment-variable-issues}

### 问题：环境变量未设置 {#problem-environment-variable-not-set}

```
Error: Environment variable 'API_KEY' is required but not set
```

### 解决方案 {#solutions-5}

#### 1. 设置环境变量 {#1-set-environment-variable}

```bash
export API_KEY="your-api-key"
xec run deploy
```

#### 2. 使用 .env 文件 {#2-use-env-file}

```bash
# .env
API_KEY=your-api-key

# Load environment
source .env && xec run deploy
```

#### 3. 提供默认值 {#3-provide-default}

```yaml
# Default values use a plain colon: everything after ':' is the default
vars:
  apiKey: ${env.API_KEY:development-key}
```

## 权限问题 {#permission-issues}

### 问题：权限不足 {#problem-permission-denied}

```
Error: Permission denied: /var/log/app.log
```

### 解决方案 {#solutions-6}

#### 1. 使用 Sudo {#1-use-sudo}

```yaml
targets:
  hosts:
    server:
      sudo:
        enabled: true
        password: ${secrets.sudo_password}
```

#### 2. 修复文件权限 {#2-fix-file-permissions}

```bash
# Change ownership
sudo chown $(whoami) /var/log/app.log

# Change permissions
chmod 644 /var/log/app.log
```

#### 3. 以不同用户身份运行 {#3-run-as-different-user}

```yaml
targets:
  containers:
    app:
      user: root  # Or appropriate user
```

## 密钥管理问题 {#secret-management-issues}

### 问题：找不到密钥 {#problem-secret-not-found}

```
Error: Secret 'database_password' not found
```

### 解决方案 {#solutions-7}

#### 1. 添加密钥 {#1-add-secret}

```bash
# Add secret to local store
xec secrets set database_password

# Or, with the env provider, set the variable (default prefix SECRET_)
export SECRET_DATABASE_PASSWORD="password"
```

#### 2. 配置密钥提供程序 {#2-configure-secret-provider}

支持的提供程序包括 `local`（加密文件存储，默认）、`env`（环境变量）和 `git`（仓库中的加密文件）：

```yaml
secrets:
  provider: env
  config:
    prefix: SECRET_
```

## 性能问题 {#performance-issues}

### 问题：配置加载缓慢 {#problem-slow-configuration-loading}

### 解决方案 {#solutions-8}

#### 1. 避免高开销的命令替换 {#1-avoid-expensive-command-substitutions}

每个 `${cmd:...}` 引用都会在配置加载时执行一次 shell 命令。请确保这些命令足够快速，或将其替换为静态值或环境变量：

```yaml
vars:
  # Runs on every load — keep it cheap
  git_sha: ${cmd:git rev-parse --short HEAD}
```

#### 2. 启用调试日志以定位瓶颈 {#2-enable-debug-logging-to-find-the-bottleneck}

```bash
# Shows which files are checked and loaded
XEC_DEBUG=true xec config view
```

### 问题：连接池耗尽 {#problem-connection-pool-exhausted}

```
Error: Connection pool exhausted for hosts.production
```

### 解决方案 {#solution-4}

```yaml
targets:
  hosts:
    production:
      connectionPool:
        min: 2
        max: 20  # Increase max connections
        idleTimeout: 300000
```

## 验证错误 {#validation-errors}

### 问题：Schema 验证失败 {#problem-schema-validation-failed}

```
Error: Configuration does not match schema: version is required
```

### 解决方案 {#solution-5}

```yaml
# Add required fields
version: "1.0"  # Required
name: myapp     # Optional but recommended
```

### 问题：类型不匹配 {#problem-type-mismatch}

```
Error: Expected number for 'timeout', got string
```

### 解决方案 {#solution-6}

```yaml
# Use correct types
timeout: 30000      # Number (milliseconds)
# Not: timeout: "30000"  # String
```

## 导入与模块问题 {#import-and-module-issues}

### 问题：找不到导入文件 {#problem-import-file-not-found}

```
Error: Cannot import 'profiles/production.yaml': File not found
```

### 解决方案 {#solutions-9}

```bash
# Check file exists
ls -la .xec/profiles/

# Create missing file
touch .xec/profiles/production.yaml

# Use correct path
$import:
  - ./profiles/production.yaml  # Relative to config file
```

## 调试策略 {#debugging-strategies}

### 1. 增量测试 {#1-incremental-testing}

```bash
# Test configuration step by step
xec config validate            # Basic validation
xec on hosts.production "echo ok"  # Test connectivity
xec run simple-task            # Test simple task
```

### 2. 隔离测试 {#2-isolation-testing}

```bash
# Point Xec at a minimal test configuration
XEC_CONFIG=test-config.yaml xec run test
```

### 3. 详细输出 {#3-verbose-output}

```bash
# Maximum verbosity
XEC_DEBUG=true xec run deploy --verbose

# Log to file
XEC_DEBUG=true xec run deploy 2>&1 | tee debug.log
```

### 4. 配置检查 {#4-configuration-inspection}

```bash
# Show resolved configuration
xec config view

# Show specific sections
xec config targets list
xec config tasks list
xec config vars list

# Export configuration as JSON
xec config list --json > config-snapshot.json
```

## 恢复流程 {#recovery-procedures}

### 配置备份 {#configuration-backup}

```bash
# Backup configuration
cp -r .xec .xec.backup

# Version control
git add .xec/
git commit -m "Configuration backup"
```

### 重置配置 {#reset-configuration}

```bash
# Restore from backup or version control
cp -r .xec.backup .xec
git checkout -- .xec/

# Regenerate a fresh project configuration
xec new project
```

## 获取帮助 {#getting-help}

### 内置帮助 {#built-in-help}

```bash
# General help
xec --help

# Command-specific help
xec config --help
xec run --help
```

### 支持资源 {#support-resources}

1. **文档**：[Xec 文档](../../introduction/index.md)
2. **GitHub Issues**：https://github.com/xec-sh/xec/issues

### 报告问题 {#reporting-issues}

报告问题时，请附上以下信息：

```bash
# Configuration health check
xec config doctor > doctor-output.txt

# Debug log
XEC_DEBUG=true xec [command] --verbose 2>&1 > debug.log

# Error message
# Include full error message and stack trace
```

## 预防建议 {#prevention-tips}

### 1. 使用版本控制 {#1-use-version-control}

```bash
git add .xec/
git commit -m "Working configuration"
```

### 2. 测试变更 {#2-test-changes}

```bash
# Test before applying
xec config validate
```

### 3. 记录变更 {#3-document-changes}

```yaml
# Add comments explaining configuration
vars:
  # Production API endpoint (updated 2024-01-15)
  apiUrl: https://api.example.com
```

### 4. 使用 Profile {#4-use-profiles}

```yaml
# Separate environments
profiles:
  development:  # Safe testing
  production:   # Stable configuration
```

### 5. 监控配置 {#5-monitor-configuration}

```bash
# Validate regularly (e.g. in CI or a cron job)
xec config validate

# Detect configuration drift against version control
git diff .xec/
```

## 下一步 {#next-steps}

- [配置验证](./validation.md) - 配置验证
- [最佳实践](./best-practices.md) - 避免常见问题

## 另请参阅 {#see-also}

- [配置概览](../overview.md) - 配置基础知识
- [已知问题](https://github.com/xec-sh/xec/issues) - GitHub Issues
