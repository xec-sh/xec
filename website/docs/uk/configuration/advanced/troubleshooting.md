---
title: "Усунення несправностей конфігурації"
description: "Посібник з усунення поширених проблем у конфігурації Xec"
slug: "/uk/docs/configuration/advanced/troubleshooting"
locale: "uk"
canonicalId: "configuration/advanced/troubleshooting"
canonicalSha256: "5d08b023d11bd4e9"
---

# Усунення несправностей конфігурації {#configuration-troubleshooting}

Цей посібник допоможе діагностувати та вирішувати типові проблеми з конфігурацією в Xec. Кожен розділ описує конкретні несправності, їхні причини та способи усунення.

## Інструменти діагностики {#diagnostic-tools}

### Налагодження конфігурації {#configuration-debugging}

```bash
# Enable debug output — prints which config files are checked and loaded
XEC_DEBUG=true xec config view

# Validate the merged configuration
xec config validate

# Test configuration resolution for a single key
xec config get vars.database.host
```

### Вбудована діагностика {#built-in-diagnostics}

```bash
# Check and fix configuration issues
xec config doctor

# Show all possible configuration options with defaults
xec config doctor --defaults
```

## Поширені проблеми {#common-issues}

## Синтаксичні помилки YAML {#yaml-syntax-errors}

### Проблема: невалідний YAML {#problem-invalid-yaml}

```yaml
# Error: Mapping values are not allowed here
tasks:
  deploy: echo "test"
    target: production  # Wrong indentation
```

### Рішення {#solution}

```yaml
# Correct indentation
tasks:
  deploy:
    command: echo "test"
    target: production
```

### Поради щодо налагодження {#debugging-tips}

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

## Проблеми з розв'язанням змінних {#variable-resolution-issues}

### Проблема: невизначена змінна {#problem-undefined-variable}

```yaml
Error: Variable 'database.password' is not defined

tasks:
  connect:
    command: psql -p ${database.password}
```

### Рішення {#solutions}

#### 1. Визначте змінну {#1-define-the-variable}

```yaml
vars:
  database:
    password: ${secrets.db_password}
```

#### 2. Задайте значення за замовчуванням {#2-provide-default-value}

```yaml
tasks:
  connect:
    command: psql -p ${database.password:default_password}
```

#### 3. Перевірте шлях до змінної {#3-check-variable-path}

```bash
# List all variables
xec config list --path vars

# Check specific variable
xec config get vars.database
```

### Проблема: циклічне посилання у змінних {#problem-circular-variable-reference}

```yaml
Error: Circular variable reference detected: a -> b -> c -> a

vars:
  a: ${b}
  b: ${c}
  c: ${a}
```

### Рішення {#solution-1}

```yaml
# Break the circular dependency
vars:
  a: "initial_value"
  b: ${a}
  c: ${b}
```

## Проблеми підключення до цілей {#target-connection-issues}

### Проблема: помилка SSH-підключення {#problem-ssh-connection-failed}

```
Error: Failed to connect to hosts.production: Connection refused
```

### Кроки діагностики {#diagnostic-steps}

```bash
# Test connectivity by running a command on the target
xec on hosts.production "echo ok" --verbose

# Check SSH configuration
xec config get targets.hosts.production

# Manual SSH test
ssh -v user@host -p 22
```

### Поширені рішення {#common-solutions}

#### 1. Перевірте конфігурацію SSH {#1-check-ssh-configuration}

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      port: 22  # Ensure correct port
      username: deploy  # Verify username
      privateKey: ~/.ssh/id_rsa  # Check key path
```

#### 2. Виправте права доступу до ключів {#2-fix-key-permissions}

```bash
# SSH keys must have correct permissions
chmod 600 ~/.ssh/id_rsa
chmod 644 ~/.ssh/id_rsa.pub
chmod 700 ~/.ssh
```

#### 3. Додайте хост до known_hosts {#3-add-host-to-known-hosts}

```bash
# Add host key
ssh-keyscan -H prod.example.com >> ~/.ssh/known_hosts
```

### Проблема: помилка підключення до Docker {#problem-docker-connection-failed}

```
Error: Cannot connect to Docker daemon
```

### Рішення {#solutions-1}

#### 1. Перевірте службу Docker {#1-check-docker-service}

```bash
# Ensure Docker is running
docker info

# Start Docker if needed
sudo systemctl start docker  # Linux
open -a Docker  # macOS
```

#### 2. Налаштуйте сокет Docker {#2-configure-docker-socket}

```yaml
targets:
  containers:
    app:
      socketPath: /var/run/docker.sock  # Default
      # Or for remote Docker
      dockerHost: tcp://docker-host:2376
```

### Проблема: помилка підключення до Kubernetes {#problem-kubernetes-connection-failed}

```
Error: Unable to connect to kubernetes cluster
```

### Рішення {#solutions-2}

#### 1. Перевірте Kubeconfig {#1-check-kubeconfig}

```bash
# Verify kubeconfig
kubectl config view
kubectl cluster-info
```

#### 2. Налаштуйте контекст {#2-configure-context}

```yaml
targets:
  pods:
    app:
      kubeconfig: ~/.kube/config
      context: production-cluster
      namespace: default
```

## Проблеми виконання завдань {#task-execution-issues}

### Проблема: завдання не знайдено {#problem-task-not-found}

```
Error: Task 'deploy' not found
```

### Рішення {#solutions-3}

```bash
# List available tasks
xec config tasks list

# Check task definition
xec config get tasks.deploy
```

### Проблема: відсутні параметри завдання {#problem-task-parameters-missing}

```
Error: Required parameter 'version' not provided
```

### Рішення {#solution-2}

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

### Проблема: крок завдання завершився з помилкою {#problem-task-step-failed}

```
Error: Step 'build' failed with exit code 1
```

### Кроки налагодження {#debugging-steps}

```bash
# Run task with debug output
XEC_DEBUG=true xec run deploy

# Increase verbosity
xec run deploy --verbose
```

## Проблеми з профілями {#profile-issues}

### Проблема: профіль не знайдено {#problem-profile-not-found}

```
Error: Profile 'production' not found
```

### Рішення {#solutions-4}

```bash
# List profile definitions
xec config list --path profiles

# Check a specific profile
xec config get profiles.production
```

### Проблема: помилка успадкування профілів {#problem-profile-inheritance-error}

```
Error: Cannot extend profile 'base': not found
```

### Рішення {#solution-3}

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

## Проблеми зі змінними середовища {#environment-variable-issues}

### Проблема: змінна середовища не встановлена {#problem-environment-variable-not-set}

```
Error: Environment variable 'API_KEY' is required but not set
```

### Рішення {#solutions-5}

#### 1. Встановіть змінну середовища {#1-set-environment-variable}

```bash
export API_KEY="your-api-key"
xec run deploy
```

#### 2. Використовуйте файл .env {#2-use-env-file}

```bash
# .env
API_KEY=your-api-key

# Load environment
source .env && xec run deploy
```

#### 3. Задайте значення за замовчуванням {#3-provide-default}

```yaml
# Default values use a plain colon: everything after ':' is the default
vars:
  apiKey: ${env.API_KEY:development-key}
```

## Проблеми з правами доступу {#permission-issues}

### Проблема: відмовлено у доступі {#problem-permission-denied}

```
Error: Permission denied: /var/log/app.log
```

### Рішення {#solutions-6}

#### 1. Використовуйте sudo {#1-use-sudo}

```yaml
targets:
  hosts:
    server:
      sudo:
        enabled: true
        password: ${secrets.sudo_password}
```

#### 2. Виправте права доступу до файлів {#2-fix-file-permissions}

```bash
# Change ownership
sudo chown $(whoami) /var/log/app.log

# Change permissions
chmod 644 /var/log/app.log
```

#### 3. Запускайте від імені іншого користувача {#3-run-as-different-user}

```yaml
targets:
  containers:
    app:
      user: root  # Or appropriate user
```

## Проблеми керування секретами {#secret-management-issues}

### Проблема: секрет не знайдено {#problem-secret-not-found}

```
Error: Secret 'database_password' not found
```

### Рішення {#solutions-7}

#### 1. Додайте секрет {#1-add-secret}

```bash
# Add secret to local store
xec secrets set database_password

# Or, with the env provider, set the variable (default prefix SECRET_)
export SECRET_DATABASE_PASSWORD="password"
```

#### 2. Налаштуйте постачальника секретів {#2-configure-secret-provider}

Підтримувані постачальники: `local` (зашифроване сховище файлів, за замовчуванням), `env` (змінні середовища) та `git` (зашифрований файл у репозиторії):

```yaml
secrets:
  provider: env
  config:
    prefix: SECRET_
```

## Проблеми продуктивності {#performance-issues}

### Проблема: повільне завантаження конфігурації {#problem-slow-configuration-loading}

### Рішення {#solutions-8}

#### 1. Уникайте ресурсомістких підстановок команд {#1-avoid-expensive-command-substitutions}

Кожне посилання `${cmd:...}` виконує команду оболонки під час завантаження конфігурації. Тримайте такі команди швидкими або замініть їх статичними значеннями чи змінними середовища:

```yaml
vars:
  # Runs on every load — keep it cheap
  git_sha: ${cmd:git rev-parse --short HEAD}
```

#### 2. Увімкніть налагоджувальне логування для пошуку вузького місця {#2-enable-debug-logging-to-find-the-bottleneck}

```bash
# Shows which files are checked and loaded
XEC_DEBUG=true xec config view
```

### Проблема: вичерпано пул з'єднань {#problem-connection-pool-exhausted}

```
Error: Connection pool exhausted for hosts.production
```

### Рішення {#solution-4}

```yaml
targets:
  hosts:
    production:
      connectionPool:
        min: 2
        max: 20  # Increase max connections
        idleTimeout: 300000
```

## Помилки валідації {#validation-errors}

### Проблема: помилка валідації схеми {#problem-schema-validation-failed}

```
Error: Configuration does not match schema: version is required
```

### Рішення {#solution-5}

```yaml
# Add required fields
version: "1.0"  # Required
name: myapp     # Optional but recommended
```

### Проблема: невідповідність типів {#problem-type-mismatch}

```
Error: Expected number for 'timeout', got string
```

### Рішення {#solution-6}

```yaml
# Use correct types
timeout: 30000      # Number (milliseconds)
# Not: timeout: "30000"  # String
```

## Проблеми з імпортом та модулями {#import-and-module-issues}

### Проблема: файл імпорту не знайдено {#problem-import-file-not-found}

```
Error: Cannot import 'profiles/production.yaml': File not found
```

### Рішення {#solutions-9}

```bash
# Check file exists
ls -la .xec/profiles/

# Create missing file
touch .xec/profiles/production.yaml

# Use correct path
$import:
  - ./profiles/production.yaml  # Relative to config file
```

## Стратегії налагодження {#debugging-strategies}

### 1. Інкрементальне тестування {#1-incremental-testing}

```bash
# Test configuration step by step
xec config validate            # Basic validation
xec on hosts.production "echo ok"  # Test connectivity
xec run simple-task            # Test simple task
```

### 2. Ізольоване тестування {#2-isolation-testing}

```bash
# Point Xec at a minimal test configuration
XEC_CONFIG=test-config.yaml xec run test
```

### 3. Розширений вивід {#3-verbose-output}

```bash
# Maximum verbosity
XEC_DEBUG=true xec run deploy --verbose

# Log to file
XEC_DEBUG=true xec run deploy 2>&1 | tee debug.log
```

### 4. Інспектування конфігурації {#4-configuration-inspection}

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

## Процедури відновлення {#recovery-procedures}

### Резервне копіювання конфігурації {#configuration-backup}

```bash
# Backup configuration
cp -r .xec .xec.backup

# Version control
git add .xec/
git commit -m "Configuration backup"
```

### Скидання конфігурації {#reset-configuration}

```bash
# Restore from backup or version control
cp -r .xec.backup .xec
git checkout -- .xec/

# Regenerate a fresh project configuration
xec new project
```

## Отримання допомоги {#getting-help}

### Вбудована довідка {#built-in-help}

```bash
# General help
xec --help

# Command-specific help
xec config --help
xec run --help
```

### Ресурси підтримки {#support-resources}

1. **Документація**: [Документація Xec](../../introduction/index.md)
2. **GitHub Issues**: https://github.com/xec-sh/xec/issues

### Повідомлення про проблеми {#reporting-issues}

Під час створення звіту про проблему додайте:

```bash
# Configuration health check
xec config doctor > doctor-output.txt

# Debug log
XEC_DEBUG=true xec [command] --verbose 2>&1 > debug.log

# Error message
# Include full error message and stack trace
```

## Поради щодо запобігання проблемам {#prevention-tips}

### 1. Використовуйте контроль версій {#1-use-version-control}

```bash
git add .xec/
git commit -m "Working configuration"
```

### 2. Тестуйте зміни {#2-test-changes}

```bash
# Test before applying
xec config validate
```

### 3. Документуйте зміни {#3-document-changes}

```yaml
# Add comments explaining configuration
vars:
  # Production API endpoint (updated 2024-01-15)
  apiUrl: https://api.example.com
```

### 4. Використовуйте профілі {#4-use-profiles}

```yaml
# Separate environments
profiles:
  development:  # Safe testing
  production:   # Stable configuration
```

### 5. Відстежуйте конфігурацію {#5-monitor-configuration}

```bash
# Validate regularly (e.g. in CI or a cron job)
xec config validate

# Detect configuration drift against version control
git diff .xec/
```

## Наступні кроки {#next-steps}

- [Валідація](./validation.md) — Валідація конфігурації
- [Найкращі практики](./best-practices.md) — Як уникати поширених проблем

## Див. також {#see-also}

- [Огляд конфігурації](../overview.md) — Основи конфігурації
- [Відомі проблеми](https://github.com/xec-sh/xec/issues) — GitHub Issues
