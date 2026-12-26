---
title: "組態疑難排解"
description: "常見 Xec 組態問題的疑難排解指南"
slug: "/zh-tw/docs/configuration/advanced/troubleshooting"
locale: "zh-tw"
canonicalId: "configuration/advanced/troubleshooting"
canonicalSha256: "5d08b023d11bd4e9"
---

# 組態疑難排解 {#configuration-troubleshooting}

本指南協助您診斷並解決 Xec 中常見的組態問題。每個章節均涵蓋特定問題、其成因與解決方案。

## 診斷工具 {#diagnostic-tools}

### 組態偵錯 {#configuration-debugging}

```bash
# Enable debug output — prints which config files are checked and loaded
XEC_DEBUG=true xec config view

# Validate the merged configuration
xec config validate

# Test configuration resolution for a single key
xec config get vars.database.host
```

### 內建診斷功能 {#built-in-diagnostics}

```bash
# Check and fix configuration issues
xec config doctor

# Show all possible configuration options with defaults
xec config doctor --defaults
```

## 常見問題 {#common-issues}

## YAML 語法錯誤 {#yaml-syntax-errors}

### 問題：無效的 YAML {#problem-invalid-yaml}

```yaml
# Error: Mapping values are not allowed here
tasks:
  deploy: echo "test"
    target: production  # Wrong indentation
```

### 解決方案 {#solution}

```yaml
# Correct indentation
tasks:
  deploy:
    command: echo "test"
    target: production
```

### 偵錯提示 {#debugging-tips}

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

## 變數解析問題 {#variable-resolution-issues}

### 問題：未定義的變數 {#problem-undefined-variable}

```yaml
Error: Variable 'database.password' is not defined

tasks:
  connect:
    command: psql -p ${database.password}
```

### 解決方案 {#solutions}

#### 1. 定義變數 {#1-define-the-variable}

```yaml
vars:
  database:
    password: ${secrets.db_password}
```

#### 2. 提供預設值 {#2-provide-default-value}

```yaml
tasks:
  connect:
    command: psql -p ${database.password:default_password}
```

#### 3. 檢查變數路徑 {#3-check-variable-path}

```bash
# List all variables
xec config list --path vars

# Check specific variable
xec config get vars.database
```

### 問題：循環變數參照 {#problem-circular-variable-reference}

```yaml
Error: Circular variable reference detected: a -> b -> c -> a

vars:
  a: ${b}
  b: ${c}
  c: ${a}
```

### 解決方案 {#solution-1}

```yaml
# Break the circular dependency
vars:
  a: "initial_value"
  b: ${a}
  c: ${b}
```

## 目標連線問題 {#target-connection-issues}

### 問題：SSH 連線失敗 {#problem-ssh-connection-failed}

```
Error: Failed to connect to hosts.production: Connection refused
```

### 診斷步驟 {#diagnostic-steps}

```bash
# Test connectivity by running a command on the target
xec on hosts.production "echo ok" --verbose

# Check SSH configuration
xec config get targets.hosts.production

# Manual SSH test
ssh -v user@host -p 22
```

### 常見解決方案 {#common-solutions}

#### 1. 檢查 SSH 組態 {#1-check-ssh-configuration}

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      port: 22  # Ensure correct port
      username: deploy  # Verify username
      privateKey: ~/.ssh/id_rsa  # Check key path
```

#### 2. 修正金鑰權限 {#2-fix-key-permissions}

```bash
# SSH keys must have correct permissions
chmod 600 ~/.ssh/id_rsa
chmod 644 ~/.ssh/id_rsa.pub
chmod 700 ~/.ssh
```

#### 3. 將主機加入已知主機清單 {#3-add-host-to-known-hosts}

```bash
# Add host key
ssh-keyscan -H prod.example.com >> ~/.ssh/known_hosts
```

### 問題：Docker 連線失敗 {#problem-docker-connection-failed}

```
Error: Cannot connect to Docker daemon
```

### 解決方案 {#solutions-1}

#### 1. 檢查 Docker 服務 {#1-check-docker-service}

```bash
# Ensure Docker is running
docker info

# Start Docker if needed
sudo systemctl start docker  # Linux
open -a Docker  # macOS
```

#### 2. 設定 Docker Socket {#2-configure-docker-socket}

```yaml
targets:
  containers:
    app:
      socketPath: /var/run/docker.sock  # Default
      # Or for remote Docker
      dockerHost: tcp://docker-host:2376
```

### 問題：Kubernetes 連線失敗 {#problem-kubernetes-connection-failed}

```
Error: Unable to connect to kubernetes cluster
```

### 解決方案 {#solutions-2}

#### 1. 檢查 Kubeconfig {#1-check-kubeconfig}

```bash
# Verify kubeconfig
kubectl config view
kubectl cluster-info
```

#### 2. 設定 Context {#2-configure-context}

```yaml
targets:
  pods:
    app:
      kubeconfig: ~/.kube/config
      context: production-cluster
      namespace: default
```

## 任務執行問題 {#task-execution-issues}

### 問題：找不到任務 {#problem-task-not-found}

```
Error: Task 'deploy' not found
```

### 解決方案 {#solutions-3}

```bash
# List available tasks
xec config tasks list

# Check task definition
xec config get tasks.deploy
```

### 問題：缺少任務參數 {#problem-task-parameters-missing}

```
Error: Required parameter 'version' not provided
```

### 解決方案 {#solution-2}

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

### 問題：任務步驟失敗 {#problem-task-step-failed}

```
Error: Step 'build' failed with exit code 1
```

### 偵錯步驟 {#debugging-steps}

```bash
# Run task with debug output
XEC_DEBUG=true xec run deploy

# Increase verbosity
xec run deploy --verbose
```

## 設定檔問題 {#profile-issues}

### 問題：找不到設定檔 {#problem-profile-not-found}

```
Error: Profile 'production' not found
```

### 解決方案 {#solutions-4}

```bash
# List profile definitions
xec config list --path profiles

# Check a specific profile
xec config get profiles.production
```

### 問題：設定檔繼承錯誤 {#problem-profile-inheritance-error}

```
Error: Cannot extend profile 'base': not found
```

### 解決方案 {#solution-3}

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

## 環境變數問題 {#environment-variable-issues}

### 問題：未設定環境變數 {#problem-environment-variable-not-set}

```
Error: Environment variable 'API_KEY' is required but not set
```

### 解決方案 {#solutions-5}

#### 1. 設定環境變數 {#1-set-environment-variable}

```bash
export API_KEY="your-api-key"
xec run deploy
```

#### 2. 使用 .env 檔案 {#2-use-env-file}

```bash
# .env
API_KEY=your-api-key

# Load environment
source .env && xec run deploy
```

#### 3. 提供預設值 {#3-provide-default}

```yaml
# Default values use a plain colon: everything after ':' is the default
vars:
  apiKey: ${env.API_KEY:development-key}
```

## 權限問題 {#permission-issues}

### 問題：權限遭拒 {#problem-permission-denied}

```
Error: Permission denied: /var/log/app.log
```

### 解決方案 {#solutions-6}

#### 1. 使用 Sudo {#1-use-sudo}

```yaml
targets:
  hosts:
    server:
      sudo:
        enabled: true
        password: ${secrets.sudo_password}
```

#### 2. 修正檔案權限 {#2-fix-file-permissions}

```bash
# Change ownership
sudo chown $(whoami) /var/log/app.log

# Change permissions
chmod 644 /var/log/app.log
```

#### 3. 以不同使用者身分執行 {#3-run-as-different-user}

```yaml
targets:
  containers:
    app:
      user: root  # Or appropriate user
```

## 機密資訊管理問題 {#secret-management-issues}

### 問題：找不到機密資訊 {#problem-secret-not-found}

```
Error: Secret 'database_password' not found
```

### 解決方案 {#solutions-7}

#### 1. 新增機密資訊 {#1-add-secret}

```bash
# Add secret to local store
xec secrets set database_password

# Or, with the env provider, set the variable (default prefix SECRET_)
export SECRET_DATABASE_PASSWORD="password"
```

#### 2. 設定機密資訊提供者 {#2-configure-secret-provider}

支援的提供者包含 `local`（加密檔案儲存，為預設值）、`env`（環境變數），以及 `git`（儲存庫中的加密檔案）：

```yaml
secrets:
  provider: env
  config:
    prefix: SECRET_
```

## 效能問題 {#performance-issues}

### 問題：組態載入緩慢 {#problem-slow-configuration-loading}

### 解決方案 {#solutions-8}

#### 1. 避免高成本的命令替換 {#1-avoid-expensive-command-substitutions}

每個 `${cmd:...}` 參照都會在載入組態時執行一次殼層命令。請確保這些命令執行快速，或將其替換為靜態值或環境變數：

```yaml
vars:
  # Runs on every load — keep it cheap
  git_sha: ${cmd:git rev-parse --short HEAD}
```

#### 2. 啟用偵錯日誌以找出瓶頸 {#2-enable-debug-logging-to-find-the-bottleneck}

```bash
# Shows which files are checked and loaded
XEC_DEBUG=true xec config view
```

### 問題：連線池耗盡 {#problem-connection-pool-exhausted}

```
Error: Connection pool exhausted for hosts.production
```

### 解決方案 {#solution-4}

```yaml
targets:
  hosts:
    production:
      connectionPool:
        min: 2
        max: 20  # Increase max connections
        idleTimeout: 300000
```

## 驗證錯誤 {#validation-errors}

### 問題：結構描述驗證失敗 {#problem-schema-validation-failed}

```
Error: Configuration does not match schema: version is required
```

### 解決方案 {#solution-5}

```yaml
# Add required fields
version: "1.0"  # Required
name: myapp     # Optional but recommended
```

### 問題：型別不符 {#problem-type-mismatch}

```
Error: Expected number for 'timeout', got string
```

### 解決方案 {#solution-6}

```yaml
# Use correct types
timeout: 30000      # Number (milliseconds)
# Not: timeout: "30000"  # String
```

## 匯入與模組問題 {#import-and-module-issues}

### 問題：找不到匯入檔案 {#problem-import-file-not-found}

```
Error: Cannot import 'profiles/production.yaml': File not found
```

### 解決方案 {#solutions-9}

```bash
# Check file exists
ls -la .xec/profiles/

# Create missing file
touch .xec/profiles/production.yaml

# Use correct path
$import:
  - ./profiles/production.yaml  # Relative to config file
```

## 偵錯策略 {#debugging-strategies}

### 1. 漸進式測試 {#1-incremental-testing}

```bash
# Test configuration step by step
xec config validate            # Basic validation
xec on hosts.production "echo ok"  # Test connectivity
xec run simple-task            # Test simple task
```

### 2. 隔離測試 {#2-isolation-testing}

```bash
# Point Xec at a minimal test configuration
XEC_CONFIG=test-config.yaml xec run test
```

### 3. 詳細輸出 {#3-verbose-output}

```bash
# Maximum verbosity
XEC_DEBUG=true xec run deploy --verbose

# Log to file
XEC_DEBUG=true xec run deploy 2>&1 | tee debug.log
```

### 4. 組態檢查 {#4-configuration-inspection}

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

## 復原程序 {#recovery-procedures}

### 組態備份 {#configuration-backup}

```bash
# Backup configuration
cp -r .xec .xec.backup

# Version control
git add .xec/
git commit -m "Configuration backup"
```

### 重設組態 {#reset-configuration}

```bash
# Restore from backup or version control
cp -r .xec.backup .xec
git checkout -- .xec/

# Regenerate a fresh project configuration
xec new project
```

## 取得協助 {#getting-help}

### 內建說明 {#built-in-help}

```bash
# General help
xec --help

# Command-specific help
xec config --help
xec run --help
```

### 支援資源 {#support-resources}

1. **文件**：[Xec 文件](../../introduction/index.md)
2. **GitHub Issues**：https://github.com/xec-sh/xec/issues

### 回報問題 {#reporting-issues}

回報問題時，請包含以下資訊：

```bash
# Configuration health check
xec config doctor > doctor-output.txt

# Debug log
XEC_DEBUG=true xec [command] --verbose 2>&1 > debug.log

# Error message
# Include full error message and stack trace
```

## 預防提示 {#prevention-tips}

### 1. 使用版本控制 {#1-use-version-control}

```bash
git add .xec/
git commit -m "Working configuration"
```

### 2. 測試變更 {#2-test-changes}

```bash
# Test before applying
xec config validate
```

### 3. 記錄變更 {#3-document-changes}

```yaml
# Add comments explaining configuration
vars:
  # Production API endpoint (updated 2024-01-15)
  apiUrl: https://api.example.com
```

### 4. 使用設定檔 {#4-use-profiles}

```yaml
# Separate environments
profiles:
  development:  # Safe testing
  production:   # Stable configuration
```

### 5. 監控組態 {#5-monitor-configuration}

```bash
# Validate regularly (e.g. in CI or a cron job)
xec config validate

# Detect configuration drift against version control
git diff .xec/
```

## 後續步驟 {#next-steps}

- [驗證](./validation.md) - 組態驗證
- [最佳實踐](./best-practices.md) - 避免常見問題

## 延伸閱讀 {#see-also}

- [組態概觀](../overview.md) - 組態基礎知識
- [已知問題](https://github.com/xec-sh/xec/issues) - GitHub Issues
