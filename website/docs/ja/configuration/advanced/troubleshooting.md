---
title: "設定のトラブルシューティング"
description: "よくある Xec 設定の問題に関するトラブルシューティングガイド"
slug: "/ja/docs/configuration/advanced/troubleshooting"
locale: "ja"
canonicalId: "configuration/advanced/troubleshooting"
canonicalSha256: "5d08b023d11bd4e9"
---

# 設定のトラブルシューティング {#configuration-troubleshooting}

このガイドでは、Xec におけるよくある設定上の問題を診断し解決する方法を説明します。各セクションでは、具体的な問題、その原因、および解決策を取り上げています。

## 診断ツール {#diagnostic-tools}

### 設定のデバッグ {#configuration-debugging}

```bash
# Enable debug output — prints which config files are checked and loaded
XEC_DEBUG=true xec config view

# Validate the merged configuration
xec config validate

# Test configuration resolution for a single key
xec config get vars.database.host
```

### 組み込みの診断機能 {#built-in-diagnostics}

```bash
# Check and fix configuration issues
xec config doctor

# Show all possible configuration options with defaults
xec config doctor --defaults
```

## よくある問題 {#common-issues}

## YAML 構文エラー {#yaml-syntax-errors}

### 問題: 無効な YAML {#problem-invalid-yaml}

```yaml
# Error: Mapping values are not allowed here
tasks:
  deploy: echo "test"
    target: production  # Wrong indentation
```

### 解決策 {#solution}

```yaml
# Correct indentation
tasks:
  deploy:
    command: echo "test"
    target: production
```

### デバッグのヒント {#debugging-tips}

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

## 変数解決の問題 {#variable-resolution-issues}

### 問題: 未定義の変数 {#problem-undefined-variable}

```yaml
Error: Variable 'database.password' is not defined

tasks:
  connect:
    command: psql -p ${database.password}
```

### 解決策 {#solutions}

#### 1. 変数を定義する {#1-define-the-variable}

```yaml
vars:
  database:
    password: ${secrets.db_password}
```

#### 2. デフォルト値を指定する {#2-provide-default-value}

```yaml
tasks:
  connect:
    command: psql -p ${database.password:default_password}
```

#### 3. 変数のパスを確認する {#3-check-variable-path}

```bash
# List all variables
xec config list --path vars

# Check specific variable
xec config get vars.database
```

### 問題: 変数の循環参照 {#problem-circular-variable-reference}

```yaml
Error: Circular variable reference detected: a -> b -> c -> a

vars:
  a: ${b}
  b: ${c}
  c: ${a}
```

### 解決策 {#solution-1}

```yaml
# Break the circular dependency
vars:
  a: "initial_value"
  b: ${a}
  c: ${b}
```

## ターゲット接続の問題 {#target-connection-issues}

### 問題: SSH 接続の失敗 {#problem-ssh-connection-failed}

```
Error: Failed to connect to hosts.production: Connection refused
```

### 診断手順 {#diagnostic-steps}

```bash
# Test connectivity by running a command on the target
xec on hosts.production "echo ok" --verbose

# Check SSH configuration
xec config get targets.hosts.production

# Manual SSH test
ssh -v user@host -p 22
```

### 一般的な解決策 {#common-solutions}

#### 1. SSH 設定を確認する {#1-check-ssh-configuration}

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      port: 22  # Ensure correct port
      username: deploy  # Verify username
      privateKey: ~/.ssh/id_rsa  # Check key path
```

#### 2. 鍵のパーミッションを修正する {#2-fix-key-permissions}

```bash
# SSH keys must have correct permissions
chmod 600 ~/.ssh/id_rsa
chmod 644 ~/.ssh/id_rsa.pub
chmod 700 ~/.ssh
```

#### 3. ホストを known_hosts に追加する {#3-add-host-to-known-hosts}

```bash
# Add host key
ssh-keyscan -H prod.example.com >> ~/.ssh/known_hosts
```

### 問題: Docker 接続の失敗 {#problem-docker-connection-failed}

```
Error: Cannot connect to Docker daemon
```

### 解決策 {#solutions-1}

#### 1. Docker サービスを確認する {#1-check-docker-service}

```bash
# Ensure Docker is running
docker info

# Start Docker if needed
sudo systemctl start docker  # Linux
open -a Docker  # macOS
```

#### 2. Docker ソケットを設定する {#2-configure-docker-socket}

```yaml
targets:
  containers:
    app:
      socketPath: /var/run/docker.sock  # Default
      # Or for remote Docker
      dockerHost: tcp://docker-host:2376
```

### 問題: Kubernetes 接続の失敗 {#problem-kubernetes-connection-failed}

```
Error: Unable to connect to kubernetes cluster
```

### 解決策 {#solutions-2}

#### 1. Kubeconfig を確認する {#1-check-kubeconfig}

```bash
# Verify kubeconfig
kubectl config view
kubectl cluster-info
```

#### 2. コンテキストを設定する {#2-configure-context}

```yaml
targets:
  pods:
    app:
      kubeconfig: ~/.kube/config
      context: production-cluster
      namespace: default
```

## タスク実行の問題 {#task-execution-issues}

### 問題: タスクが見つからない {#problem-task-not-found}

```
Error: Task 'deploy' not found
```

### 解決策 {#solutions-3}

```bash
# List available tasks
xec config tasks list

# Check task definition
xec config get tasks.deploy
```

### 問題: タスクパラメーターの不足 {#problem-task-parameters-missing}

```
Error: Required parameter 'version' not provided
```

### 解決策 {#solution-2}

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

### 問題: タスクステップの失敗 {#problem-task-step-failed}

```
Error: Step 'build' failed with exit code 1
```

### 診断手順 {#debugging-steps}

```bash
# Run task with debug output
XEC_DEBUG=true xec run deploy

# Increase verbosity
xec run deploy --verbose
```

## プロファイルの問題 {#profile-issues}

### 問題: プロファイルが見つからない {#problem-profile-not-found}

```
Error: Profile 'production' not found
```

### 解決策 {#solutions-4}

```bash
# List profile definitions
xec config list --path profiles

# Check a specific profile
xec config get profiles.production
```

### 問題: プロファイルの継承エラー {#problem-profile-inheritance-error}

```
Error: Cannot extend profile 'base': not found
```

### 解決策 {#solution-3}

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

## 環境変数の問題 {#environment-variable-issues}

### 問題: 環境変数が設定されていない {#problem-environment-variable-not-set}

```
Error: Environment variable 'API_KEY' is required but not set
```

### 解決策 {#solutions-5}

#### 1. 環境変数を設定する {#1-set-environment-variable}

```bash
export API_KEY="your-api-key"
xec run deploy
```

#### 2. .env ファイルを使用する {#2-use-env-file}

```bash
# .env
API_KEY=your-api-key

# Load environment
source .env && xec run deploy
```

#### 3. デフォルト値を指定する {#3-provide-default}

```yaml
# Default values use a plain colon: everything after ':' is the default
vars:
  apiKey: ${env.API_KEY:development-key}
```

## パーミッションの問題 {#permission-issues}

### 問題: パーミッション拒否 {#problem-permission-denied}

```
Error: Permission denied: /var/log/app.log
```

### 解決策 {#solutions-6}

#### 1. Sudo を使用する {#1-use-sudo}

```yaml
targets:
  hosts:
    server:
      sudo:
        enabled: true
        password: ${secrets.sudo_password}
```

#### 2. ファイルのパーミッションを修正する {#2-fix-file-permissions}

```bash
# Change ownership
sudo chown $(whoami) /var/log/app.log

# Change permissions
chmod 644 /var/log/app.log
```

#### 3. 別のユーザーとして実行する {#3-run-as-different-user}

```yaml
targets:
  containers:
    app:
      user: root  # Or appropriate user
```

## シークレット管理の問題 {#secret-management-issues}

### 問題: シークレットが見つからない {#problem-secret-not-found}

```
Error: Secret 'database_password' not found
```

### 解決策 {#solutions-7}

#### 1. シークレットを追加する {#1-add-secret}

```bash
# Add secret to local store
xec secrets set database_password

# Or, with the env provider, set the variable (default prefix SECRET_)
export SECRET_DATABASE_PASSWORD="password"
```

#### 2. シークレットプロバイダーを設定する {#2-configure-secret-provider}

サポートされているプロバイダーは `local`（暗号化ファイルストレージ、デフォルト）、`env`（環境変数）、および `git`（リポジトリ内の暗号化ファイル）です:

```yaml
secrets:
  provider: env
  config:
    prefix: SECRET_
```

## パフォーマンスの問題 {#performance-issues}

### 問題: 設定の読み込みが遅い {#problem-slow-configuration-loading}

### 解決策 {#solutions-8}

#### 1. コストの高いコマンド置換を避ける {#1-avoid-expensive-command-substitutions}

すべての `${cmd:...}` 参照は、設定の読み込み時にシェルコマンドを実行します。これらのコマンドを高速に保つか、静的な値または環境変数に置き換えてください:

```yaml
vars:
  # Runs on every load — keep it cheap
  git_sha: ${cmd:git rev-parse --short HEAD}
```

#### 2. デバッグログを有効にしてボトルネックを特定する {#2-enable-debug-logging-to-find-the-bottleneck}

```bash
# Shows which files are checked and loaded
XEC_DEBUG=true xec config view
```

### 問題: コネクションプールの枯渇 {#problem-connection-pool-exhausted}

```
Error: Connection pool exhausted for hosts.production
```

### 解決策 {#solution-4}

```yaml
targets:
  hosts:
    production:
      connectionPool:
        min: 2
        max: 20  # Increase max connections
        idleTimeout: 300000
```

## 検証エラー {#validation-errors}

### 問題: スキーマ検証の失敗 {#problem-schema-validation-failed}

```
Error: Configuration does not match schema: version is required
```

### 解決策 {#solution-5}

```yaml
# Add required fields
version: "1.0"  # Required
name: myapp     # Optional but recommended
```

### 問題: 型の不一致 {#problem-type-mismatch}

```
Error: Expected number for 'timeout', got string
```

### 解決策 {#solution-6}

```yaml
# Use correct types
timeout: 30000      # Number (milliseconds)
# Not: timeout: "30000"  # String
```

## インポートとモジュールの問題 {#import-and-module-issues}

### 問題: インポートファイルが見つからない {#problem-import-file-not-found}

```
Error: Cannot import 'profiles/production.yaml': File not found
```

### 解決策 {#solutions-9}

```bash
# Check file exists
ls -la .xec/profiles/

# Create missing file
touch .xec/profiles/production.yaml

# Use correct path
$import:
  - ./profiles/production.yaml  # Relative to config file
```

## デバッグ戦略 {#debugging-strategies}

### 1. 段階的なテスト {#1-incremental-testing}

```bash
# Test configuration step by step
xec config validate            # Basic validation
xec on hosts.production "echo ok"  # Test connectivity
xec run simple-task            # Test simple task
```

### 2. 分離テスト {#2-isolation-testing}

```bash
# Point Xec at a minimal test configuration
XEC_CONFIG=test-config.yaml xec run test
```

### 3. 詳細出力 {#3-verbose-output}

```bash
# Maximum verbosity
XEC_DEBUG=true xec run deploy --verbose

# Log to file
XEC_DEBUG=true xec run deploy 2>&1 | tee debug.log
```

### 4. 設定の検査 {#4-configuration-inspection}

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

## 復旧手順 {#recovery-procedures}

### 設定のバックアップ {#configuration-backup}

```bash
# Backup configuration
cp -r .xec .xec.backup

# Version control
git add .xec/
git commit -m "Configuration backup"
```

### 設定のリセット {#reset-configuration}

```bash
# Restore from backup or version control
cp -r .xec.backup .xec
git checkout -- .xec/

# Regenerate a fresh project configuration
xec new project
```

## ヘルプの入手 {#getting-help}

### 組み込みヘルプ {#built-in-help}

```bash
# General help
xec --help

# Command-specific help
xec config --help
xec run --help
```

### サポートリソース {#support-resources}

1. **ドキュメント**: [Xec ドキュメント](../../introduction/index.md)
2. **GitHub Issues**: https://github.com/xec-sh/xec/issues

### 問題の報告 {#reporting-issues}

問題を報告する際は、以下を含めてください:

```bash
# Configuration health check
xec config doctor > doctor-output.txt

# Debug log
XEC_DEBUG=true xec [command] --verbose 2>&1 > debug.log

# Error message
# Include full error message and stack trace
```

## 予防のヒント {#prevention-tips}

### 1. バージョン管理を使用する {#1-use-version-control}

```bash
git add .xec/
git commit -m "Working configuration"
```

### 2. 変更をテストする {#2-test-changes}

```bash
# Test before applying
xec config validate
```

### 3. 変更をドキュメント化する {#3-document-changes}

```yaml
# Add comments explaining configuration
vars:
  # Production API endpoint (updated 2024-01-15)
  apiUrl: https://api.example.com
```

### 4. プロファイルを使用する {#4-use-profiles}

```yaml
# Separate environments
profiles:
  development:  # Safe testing
  production:   # Stable configuration
```

### 5. 設定を監視する {#5-monitor-configuration}

```bash
# Validate regularly (e.g. in CI or a cron job)
xec config validate

# Detect configuration drift against version control
git diff .xec/
```

## 次のステップ {#next-steps}

- [検証](./validation.md) - 設定の検証
- [ベストプラクティス](./best-practices.md) - よくある問題を回避する

## 関連項目 {#see-also}

- [設定の概要](../overview.md) - 設定の基本
- [既知の問題](https://github.com/xec-sh/xec/issues) - GitHub Issues
