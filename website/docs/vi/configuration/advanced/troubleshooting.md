---
title: "Khắc phục sự cố cấu hình"
description: "Hướng dẫn khắc phục sự cố cho các vấn đề cấu hình Xec thường gặp"
slug: "/vi/docs/configuration/advanced/troubleshooting"
locale: "vi"
canonicalId: "configuration/advanced/troubleshooting"
canonicalSha256: "5d08b023d11bd4e9"
---

# Khắc phục sự cố cấu hình {#configuration-troubleshooting}

Hướng dẫn này giúp bạn chẩn đoán và giải quyết các sự cố cấu hình thường gặp trong Xec. Mỗi phần đề cập đến các vấn đề cụ thể, nguyên nhân và giải pháp tương ứng.

## Công cụ chẩn đoán {#diagnostic-tools}

### Gỡ lỗi cấu hình {#configuration-debugging}

```bash
# Enable debug output — prints which config files are checked and loaded
XEC_DEBUG=true xec config view

# Validate the merged configuration
xec config validate

# Test configuration resolution for a single key
xec config get vars.database.host
```

### Chẩn đoán tích hợp sẵn {#built-in-diagnostics}

```bash
# Check and fix configuration issues
xec config doctor

# Show all possible configuration options with defaults
xec config doctor --defaults
```

## Các sự cố thường gặp {#common-issues}

## Lỗi cú pháp YAML {#yaml-syntax-errors}

### Sự cố: YAML không hợp lệ {#problem-invalid-yaml}

```yaml
# Error: Mapping values are not allowed here
tasks:
  deploy: echo "test"
    target: production  # Wrong indentation
```

### Giải pháp {#solution}

```yaml
# Correct indentation
tasks:
  deploy:
    command: echo "test"
    target: production
```

### Mẹo gỡ lỗi {#debugging-tips}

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

## Sự cố phân giải biến {#variable-resolution-issues}

### Sự cố: Biến chưa được định nghĩa {#problem-undefined-variable}

```yaml
Error: Variable 'database.password' is not defined

tasks:
  connect:
    command: psql -p ${database.password}
```

### Giải pháp {#solutions}

#### 1. Định nghĩa biến {#1-define-the-variable}

```yaml
vars:
  database:
    password: ${secrets.db_password}
```

#### 2. Cung cấp giá trị mặc định {#2-provide-default-value}

```yaml
tasks:
  connect:
    command: psql -p ${database.password:default_password}
```

#### 3. Kiểm tra đường dẫn biến {#3-check-variable-path}

```bash
# List all variables
xec config list --path vars

# Check specific variable
xec config get vars.database
```

### Sự cố: Tham chiếu biến vòng lặp {#problem-circular-variable-reference}

```yaml
Error: Circular variable reference detected: a -> b -> c -> a

vars:
  a: ${b}
  b: ${c}
  c: ${a}
```

### Giải pháp {#solution-1}

```yaml
# Break the circular dependency
vars:
  a: "initial_value"
  b: ${a}
  c: ${b}
```

## Sự cố kết nối mục tiêu {#target-connection-issues}

### Sự cố: Kết nối SSH thất bại {#problem-ssh-connection-failed}

```
Error: Failed to connect to hosts.production: Connection refused
```

### Các bước chẩn đoán {#diagnostic-steps}

```bash
# Test connectivity by running a command on the target
xec on hosts.production "echo ok" --verbose

# Check SSH configuration
xec config get targets.hosts.production

# Manual SSH test
ssh -v user@host -p 22
```

### Giải pháp phổ biến {#common-solutions}

#### 1. Kiểm tra cấu hình SSH {#1-check-ssh-configuration}

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      port: 22  # Ensure correct port
      username: deploy  # Verify username
      privateKey: ~/.ssh/id_rsa  # Check key path
```

#### 2. Sửa quyền truy cập khóa {#2-fix-key-permissions}

```bash
# SSH keys must have correct permissions
chmod 600 ~/.ssh/id_rsa
chmod 644 ~/.ssh/id_rsa.pub
chmod 700 ~/.ssh
```

#### 3. Thêm máy chủ vào Known Hosts {#3-add-host-to-known-hosts}

```bash
# Add host key
ssh-keyscan -H prod.example.com >> ~/.ssh/known_hosts
```

### Sự cố: Kết nối Docker thất bại {#problem-docker-connection-failed}

```
Error: Cannot connect to Docker daemon
```

### Giải pháp {#solutions-1}

#### 1. Kiểm tra dịch vụ Docker {#1-check-docker-service}

```bash
# Ensure Docker is running
docker info

# Start Docker if needed
sudo systemctl start docker  # Linux
open -a Docker  # macOS
```

#### 2. Cấu hình Docker Socket {#2-configure-docker-socket}

```yaml
targets:
  containers:
    app:
      socketPath: /var/run/docker.sock  # Default
      # Or for remote Docker
      dockerHost: tcp://docker-host:2376
```

### Sự cố: Kết nối Kubernetes thất bại {#problem-kubernetes-connection-failed}

```
Error: Unable to connect to kubernetes cluster
```

### Giải pháp {#solutions-2}

#### 1. Kiểm tra Kubeconfig {#1-check-kubeconfig}

```bash
# Verify kubeconfig
kubectl config view
kubectl cluster-info
```

#### 2. Cấu hình ngữ cảnh (Context) {#2-configure-context}

```yaml
targets:
  pods:
    app:
      kubeconfig: ~/.kube/config
      context: production-cluster
      namespace: default
```

## Sự cố thực thi tác vụ {#task-execution-issues}

### Sự cố: Không tìm thấy tác vụ {#problem-task-not-found}

```
Error: Task 'deploy' not found
```

### Giải pháp {#solutions-3}

```bash
# List available tasks
xec config tasks list

# Check task definition
xec config get tasks.deploy
```

### Sự cố: Thiếu tham số tác vụ {#problem-task-parameters-missing}

```
Error: Required parameter 'version' not provided
```

### Giải pháp {#solution-2}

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

### Sự cố: Bước tác vụ thất bại {#problem-task-step-failed}

```
Error: Step 'build' failed with exit code 1
```

### Các bước gỡ lỗi {#debugging-steps}

```bash
# Run task with debug output
XEC_DEBUG=true xec run deploy

# Increase verbosity
xec run deploy --verbose
```

## Sự cố hồ sơ (Profile) {#profile-issues}

### Sự cố: Không tìm thấy hồ sơ {#problem-profile-not-found}

```
Error: Profile 'production' not found
```

### Giải pháp {#solutions-4}

```bash
# List profile definitions
xec config list --path profiles

# Check a specific profile
xec config get profiles.production
```

### Sự cố: Lỗi kế thừa hồ sơ {#problem-profile-inheritance-error}

```
Error: Cannot extend profile 'base': not found
```

### Giải pháp {#solution-3}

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

## Sự cố biến môi trường {#environment-variable-issues}

### Sự cố: Biến môi trường chưa được thiết lập {#problem-environment-variable-not-set}

```
Error: Environment variable 'API_KEY' is required but not set
```

### Giải pháp {#solutions-5}

#### 1. Thiết lập biến môi trường {#1-set-environment-variable}

```bash
export API_KEY="your-api-key"
xec run deploy
```

#### 2. Sử dụng tệp .env {#2-use-env-file}

```bash
# .env
API_KEY=your-api-key

# Load environment
source .env && xec run deploy
```

#### 3. Cung cấp giá trị mặc định {#3-provide-default}

```yaml
# Default values use a plain colon: everything after ':' is the default
vars:
  apiKey: ${env.API_KEY:development-key}
```

## Sự cố phân quyền {#permission-issues}

### Sự cố: Từ chối quyền truy cập {#problem-permission-denied}

```
Error: Permission denied: /var/log/app.log
```

### Giải pháp {#solutions-6}

#### 1. Sử dụng Sudo {#1-use-sudo}

```yaml
targets:
  hosts:
    server:
      sudo:
        enabled: true
        password: ${secrets.sudo_password}
```

#### 2. Sửa quyền truy cập tệp {#2-fix-file-permissions}

```bash
# Change ownership
sudo chown $(whoami) /var/log/app.log

# Change permissions
chmod 644 /var/log/app.log
```

#### 3. Chạy với người dùng khác {#3-run-as-different-user}

```yaml
targets:
  containers:
    app:
      user: root  # Or appropriate user
```

## Sự cố quản lý bí mật {#secret-management-issues}

### Sự cố: Không tìm thấy bí mật {#problem-secret-not-found}

```
Error: Secret 'database_password' not found
```

### Giải pháp {#solutions-7}

#### 1. Thêm bí mật {#1-add-secret}

```bash
# Add secret to local store
xec secrets set database_password

# Or, with the env provider, set the variable (default prefix SECRET_)
export SECRET_DATABASE_PASSWORD="password"
```

#### 2. Cấu hình nhà cung cấp bí mật {#2-configure-secret-provider}

Các nhà cung cấp được hỗ trợ gồm `local` (lưu trữ tệp được mã hóa, mặc định), `env` (biến môi trường) và `git` (tệp được mã hóa trong kho lưu trữ):

```yaml
secrets:
  provider: env
  config:
    prefix: SECRET_
```

## Sự cố hiệu năng {#performance-issues}

### Sự cố: Tải cấu hình chậm {#problem-slow-configuration-loading}

### Giải pháp {#solutions-8}

#### 1. Tránh các biểu thức thay thế lệnh tốn kém {#1-avoid-expensive-command-substitutions}

Mỗi tham chiếu `${cmd:...}` thực thi một lệnh shell tại thời điểm tải cấu hình. Hãy giữ cho các lệnh đó chạy nhanh, hoặc thay thế chúng bằng giá trị tĩnh hay biến môi trường:

```yaml
vars:
  # Runs on every load — keep it cheap
  git_sha: ${cmd:git rev-parse --short HEAD}
```

#### 2. Bật nhật ký gỡ lỗi để tìm điểm nghẽn {#2-enable-debug-logging-to-find-the-bottleneck}

```bash
# Shows which files are checked and loaded
XEC_DEBUG=true xec config view
```

### Sự cố: Cạn kiệt nhóm kết nối (Connection Pool) {#problem-connection-pool-exhausted}

```
Error: Connection pool exhausted for hosts.production
```

### Giải pháp {#solution-4}

```yaml
targets:
  hosts:
    production:
      connectionPool:
        min: 2
        max: 20  # Increase max connections
        idleTimeout: 300000
```

## Lỗi xác thực {#validation-errors}

### Sự cố: Xác thực lược đồ (Schema) thất bại {#problem-schema-validation-failed}

```
Error: Configuration does not match schema: version is required
```

### Giải pháp {#solution-5}

```yaml
# Add required fields
version: "1.0"  # Required
name: myapp     # Optional but recommended
```

### Sự cố: Không khớp kiểu dữ liệu {#problem-type-mismatch}

```
Error: Expected number for 'timeout', got string
```

### Giải pháp {#solution-6}

```yaml
# Use correct types
timeout: 30000      # Number (milliseconds)
# Not: timeout: "30000"  # String
```

## Sự cố nhập và mô-đun {#import-and-module-issues}

### Sự cố: Không tìm thấy tệp được nhập {#problem-import-file-not-found}

```
Error: Cannot import 'profiles/production.yaml': File not found
```

### Giải pháp {#solutions-9}

```bash
# Check file exists
ls -la .xec/profiles/

# Create missing file
touch .xec/profiles/production.yaml

# Use correct path
$import:
  - ./profiles/production.yaml  # Relative to config file
```

## Chiến lược gỡ lỗi {#debugging-strategies}

### 1. Kiểm thử tăng dần {#1-incremental-testing}

```bash
# Test configuration step by step
xec config validate            # Basic validation
xec on hosts.production "echo ok"  # Test connectivity
xec run simple-task            # Test simple task
```

### 2. Kiểm thử cô lập {#2-isolation-testing}

```bash
# Point Xec at a minimal test configuration
XEC_CONFIG=test-config.yaml xec run test
```

### 3. Đầu ra chi tiết {#3-verbose-output}

```bash
# Maximum verbosity
XEC_DEBUG=true xec run deploy --verbose

# Log to file
XEC_DEBUG=true xec run deploy 2>&1 | tee debug.log
```

### 4. Kiểm tra cấu hình {#4-configuration-inspection}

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

## Quy trình khôi phục {#recovery-procedures}

### Sao lưu cấu hình {#configuration-backup}

```bash
# Backup configuration
cp -r .xec .xec.backup

# Version control
git add .xec/
git commit -m "Configuration backup"
```

### Đặt lại cấu hình {#reset-configuration}

```bash
# Restore from backup or version control
cp -r .xec.backup .xec
git checkout -- .xec/

# Regenerate a fresh project configuration
xec new project
```

## Nhận trợ giúp {#getting-help}

### Trợ giúp tích hợp sẵn {#built-in-help}

```bash
# General help
xec --help

# Command-specific help
xec config --help
xec run --help
```

### Tài nguyên hỗ trợ {#support-resources}

1. **Tài liệu**: [Tài liệu Xec](../../introduction/index.md)
2. **GitHub Issues**: https://github.com/xec-sh/xec/issues

### Báo cáo sự cố {#reporting-issues}

Khi báo cáo sự cố, hãy bao gồm:

```bash
# Configuration health check
xec config doctor > doctor-output.txt

# Debug log
XEC_DEBUG=true xec [command] --verbose 2>&1 > debug.log

# Error message
# Include full error message and stack trace
```

## Mẹo phòng tránh {#prevention-tips}

### 1. Sử dụng kiểm soát phiên bản {#1-use-version-control}

```bash
git add .xec/
git commit -m "Working configuration"
```

### 2. Kiểm thử các thay đổi {#2-test-changes}

```bash
# Test before applying
xec config validate
```

### 3. Ghi tài liệu cho các thay đổi {#3-document-changes}

```yaml
# Add comments explaining configuration
vars:
  # Production API endpoint (updated 2024-01-15)
  apiUrl: https://api.example.com
```

### 4. Sử dụng hồ sơ (Profiles) {#4-use-profiles}

```yaml
# Separate environments
profiles:
  development:  # Safe testing
  production:   # Stable configuration
```

### 5. Giám sát cấu hình {#5-monitor-configuration}

```bash
# Validate regularly (e.g. in CI or a cron job)
xec config validate

# Detect configuration drift against version control
git diff .xec/
```

## Các bước tiếp theo {#next-steps}

- [Xác thực](./validation.md) - Xác thực cấu hình
- [Các thực hành tốt nhất](./best-practices.md) - Tránh các sự cố thường gặp

## Xem thêm {#see-also}

- [Tổng quan cấu hình](../overview.md) - Kiến thức cơ bản về cấu hình
- [Các sự cố đã biết](https://github.com/xec-sh/xec/issues) - Các vấn đề trên GitHub
