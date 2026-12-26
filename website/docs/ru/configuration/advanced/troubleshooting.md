---
title: "Устранение неполадок конфигурации"
description: "Руководство по диагностике и решению типичных проблем конфигурации Xec"
slug: "/ru/docs/configuration/advanced/troubleshooting"
locale: "ru"
canonicalId: "configuration/advanced/troubleshooting"
canonicalSha256: "5d08b023d11bd4e9"
---

# Устранение неполадок конфигурации {#configuration-troubleshooting}

Это руководство поможет диагностировать и устранять распространённые проблемы с конфигурацией в Xec. В каждом разделе разобраны конкретные неполадки, их причины и способы решения.

## Инструменты диагностики {#diagnostic-tools}

### Отладка конфигурации {#configuration-debugging}

```bash
# Enable debug output — prints which config files are checked and loaded
XEC_DEBUG=true xec config view

# Validate the merged configuration
xec config validate

# Test configuration resolution for a single key
xec config get vars.database.host
```

### Встроенная диагностика {#built-in-diagnostics}

```bash
# Check and fix configuration issues
xec config doctor

# Show all possible configuration options with defaults
xec config doctor --defaults
```

## Типичные проблемы {#common-issues}

## Синтаксические ошибки YAML {#yaml-syntax-errors}

### Проблема: некорректный YAML {#problem-invalid-yaml}

```yaml
# Error: Mapping values are not allowed here
tasks:
  deploy: echo "test"
    target: production  # Wrong indentation
```

### Решение {#solution}

```yaml
# Correct indentation
tasks:
  deploy:
    command: echo "test"
    target: production
```

### Советы по отладке {#debugging-tips}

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

## Проблемы с разрешением переменных {#variable-resolution-issues}

### Проблема: неопределённая переменная {#problem-undefined-variable}

```yaml
Error: Variable 'database.password' is not defined

tasks:
  connect:
    command: psql -p ${database.password}
```

### Решения {#solutions}

#### 1. Определите переменную {#1-define-the-variable}

```yaml
vars:
  database:
    password: ${secrets.db_password}
```

#### 2. Задайте значение по умолчанию {#2-provide-default-value}

```yaml
tasks:
  connect:
    command: psql -p ${database.password:default_password}
```

#### 3. Проверьте путь к переменной {#3-check-variable-path}

```bash
# List all variables
xec config list --path vars

# Check specific variable
xec config get vars.database
```

### Проблема: циклическая ссылка на переменную {#problem-circular-variable-reference}

```yaml
Error: Circular variable reference detected: a -> b -> c -> a

vars:
  a: ${b}
  b: ${c}
  c: ${a}
```

### Решение {#solution-1}

```yaml
# Break the circular dependency
vars:
  a: "initial_value"
  b: ${a}
  c: ${b}
```

## Проблемы с подключением к целевым средам {#target-connection-issues}

### Проблема: ошибка подключения по SSH {#problem-ssh-connection-failed}

```
Error: Failed to connect to hosts.production: Connection refused
```

### Шаги диагностики {#diagnostic-steps}

```bash
# Test connectivity by running a command on the target
xec on hosts.production "echo ok" --verbose

# Check SSH configuration
xec config get targets.hosts.production

# Manual SSH test
ssh -v user@host -p 22
```

### Типичные решения {#common-solutions}

#### 1. Проверьте конфигурацию SSH {#1-check-ssh-configuration}

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      port: 22  # Ensure correct port
      username: deploy  # Verify username
      privateKey: ~/.ssh/id_rsa  # Check key path
```

#### 2. Исправьте права доступа к ключам {#2-fix-key-permissions}

```bash
# SSH keys must have correct permissions
chmod 600 ~/.ssh/id_rsa
chmod 644 ~/.ssh/id_rsa.pub
chmod 700 ~/.ssh
```

#### 3. Добавьте хост в known_hosts {#3-add-host-to-known-hosts}

```bash
# Add host key
ssh-keyscan -H prod.example.com >> ~/.ssh/known_hosts
```

### Проблема: ошибка подключения к Docker {#problem-docker-connection-failed}

```
Error: Cannot connect to Docker daemon
```

### Решения {#solutions-1}

#### 1. Проверьте службу Docker {#1-check-docker-service}

```bash
# Ensure Docker is running
docker info

# Start Docker if needed
sudo systemctl start docker  # Linux
open -a Docker  # macOS
```

#### 2. Настройте сокет Docker {#2-configure-docker-socket}

```yaml
targets:
  containers:
    app:
      socketPath: /var/run/docker.sock  # Default
      # Or for remote Docker
      dockerHost: tcp://docker-host:2376
```

### Проблема: ошибка подключения к Kubernetes {#problem-kubernetes-connection-failed}

```
Error: Unable to connect to kubernetes cluster
```

### Решения {#solutions-2}

#### 1. Проверьте kubeconfig {#1-check-kubeconfig}

```bash
# Verify kubeconfig
kubectl config view
kubectl cluster-info
```

#### 2. Настройте контекст {#2-configure-context}

```yaml
targets:
  pods:
    app:
      kubeconfig: ~/.kube/config
      context: production-cluster
      namespace: default
```

## Проблемы с выполнением задач {#task-execution-issues}

### Проблема: задача не найдена {#problem-task-not-found}

```
Error: Task 'deploy' not found
```

### Решения {#solutions-3}

```bash
# List available tasks
xec config tasks list

# Check task definition
xec config get tasks.deploy
```

### Проблема: отсутствуют параметры задачи {#problem-task-parameters-missing}

```
Error: Required parameter 'version' not provided
```

### Решение {#solution-2}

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

### Проблема: сбой на шаге задачи {#problem-task-step-failed}

```
Error: Step 'build' failed with exit code 1
```

### Шаги отладки {#debugging-steps}

```bash
# Run task with debug output
XEC_DEBUG=true xec run deploy

# Increase verbosity
xec run deploy --verbose
```

## Проблемы с профилями {#profile-issues}

### Проблема: профиль не найден {#problem-profile-not-found}

```
Error: Profile 'production' not found
```

### Решения {#solutions-4}

```bash
# List profile definitions
xec config list --path profiles

# Check a specific profile
xec config get profiles.production
```

### Проблема: ошибка наследования профиля {#problem-profile-inheritance-error}

```
Error: Cannot extend profile 'base': not found
```

### Решение {#solution-3}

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

## Проблемы с переменными окружения {#environment-variable-issues}

### Проблема: переменная окружения не задана {#problem-environment-variable-not-set}

```
Error: Environment variable 'API_KEY' is required but not set
```

### Решения {#solutions-5}

#### 1. Установите переменную окружения {#1-set-environment-variable}

```bash
export API_KEY="your-api-key"
xec run deploy
```

#### 2. Используйте файл .env {#2-use-env-file}

```bash
# .env
API_KEY=your-api-key

# Load environment
source .env && xec run deploy
```

#### 3. Задайте значение по умолчанию {#3-provide-default}

```yaml
# Default values use a plain colon: everything after ':' is the default
vars:
  apiKey: ${env.API_KEY:development-key}
```

## Проблемы с правами доступа {#permission-issues}

### Проблема: доступ запрещён {#problem-permission-denied}

```
Error: Permission denied: /var/log/app.log
```

### Решения {#solutions-6}

#### 1. Используйте sudo {#1-use-sudo}

```yaml
targets:
  hosts:
    server:
      sudo:
        enabled: true
        password: ${secrets.sudo_password}
```

#### 2. Исправьте права на файлы {#2-fix-file-permissions}

```bash
# Change ownership
sudo chown $(whoami) /var/log/app.log

# Change permissions
chmod 644 /var/log/app.log
```

#### 3. Запустите от имени другого пользователя {#3-run-as-different-user}

```yaml
targets:
  containers:
    app:
      user: root  # Or appropriate user
```

## Проблемы с управлением секретами {#secret-management-issues}

### Проблема: секрет не найден {#problem-secret-not-found}

```
Error: Secret 'database_password' not found
```

### Решения {#solutions-7}

#### 1. Добавьте секрет {#1-add-secret}

```bash
# Add secret to local store
xec secrets set database_password

# Or, with the env provider, set the variable (default prefix SECRET_)
export SECRET_DATABASE_PASSWORD="password"
```

#### 2. Настройте провайдер секретов {#2-configure-secret-provider}

Поддерживаются провайдеры `local` (зашифрованное файловое хранилище, используется по умолчанию), `env` (переменные окружения) и `git` (зашифрованный файл в репозитории):

```yaml
secrets:
  provider: env
  config:
    prefix: SECRET_
```

## Проблемы с производительностью {#performance-issues}

### Проблема: медленная загрузка конфигурации {#problem-slow-configuration-loading}

### Решения {#solutions-8}

#### 1. Избегайте тяжёлых подстановок команд {#1-avoid-expensive-command-substitutions}

Каждая ссылка вида `${cmd:...}` запускает shell-команду во время загрузки конфигурации. Следите за тем, чтобы такие команды выполнялись быстро, либо замените их статическими значениями или переменными окружения:

```yaml
vars:
  # Runs on every load — keep it cheap
  git_sha: ${cmd:git rev-parse --short HEAD}
```

#### 2. Включите отладочное логирование для поиска узкого места {#2-enable-debug-logging-to-find-the-bottleneck}

```bash
# Shows which files are checked and loaded
XEC_DEBUG=true xec config view
```

### Проблема: исчерпан пул соединений {#problem-connection-pool-exhausted}

```
Error: Connection pool exhausted for hosts.production
```

### Решение {#solution-4}

```yaml
targets:
  hosts:
    production:
      connectionPool:
        min: 2
        max: 20  # Increase max connections
        idleTimeout: 300000
```

## Ошибки валидации {#validation-errors}

### Проблема: ошибка валидации по схеме {#problem-schema-validation-failed}

```
Error: Configuration does not match schema: version is required
```

### Решение {#solution-5}

```yaml
# Add required fields
version: "1.0"  # Required
name: myapp     # Optional but recommended
```

### Проблема: несоответствие типов {#problem-type-mismatch}

```
Error: Expected number for 'timeout', got string
```

### Решение {#solution-6}

```yaml
# Use correct types
timeout: 30000      # Number (milliseconds)
# Not: timeout: "30000"  # String
```

## Проблемы с импортом и модулями {#import-and-module-issues}

### Проблема: импортируемый файл не найден {#problem-import-file-not-found}

```
Error: Cannot import 'profiles/production.yaml': File not found
```

### Решения {#solutions-9}

```bash
# Check file exists
ls -la .xec/profiles/

# Create missing file
touch .xec/profiles/production.yaml

# Use correct path
$import:
  - ./profiles/production.yaml  # Relative to config file
```

## Стратегии отладки {#debugging-strategies}

### 1. Пошаговое тестирование {#1-incremental-testing}

```bash
# Test configuration step by step
xec config validate            # Basic validation
xec on hosts.production "echo ok"  # Test connectivity
xec run simple-task            # Test simple task
```

### 2. Изолированное тестирование {#2-isolation-testing}

```bash
# Point Xec at a minimal test configuration
XEC_CONFIG=test-config.yaml xec run test
```

### 3. Подробный вывод {#3-verbose-output}

```bash
# Maximum verbosity
XEC_DEBUG=true xec run deploy --verbose

# Log to file
XEC_DEBUG=true xec run deploy 2>&1 | tee debug.log
```

### 4. Инспекция конфигурации {#4-configuration-inspection}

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

## Процедуры восстановления {#recovery-procedures}

### Резервное копирование конфигурации {#configuration-backup}

```bash
# Backup configuration
cp -r .xec .xec.backup

# Version control
git add .xec/
git commit -m "Configuration backup"
```

### Сброс конфигурации {#reset-configuration}

```bash
# Restore from backup or version control
cp -r .xec.backup .xec
git checkout -- .xec/

# Regenerate a fresh project configuration
xec new project
```

## Получение помощи {#getting-help}

### Встроенная справка {#built-in-help}

```bash
# General help
xec --help

# Command-specific help
xec config --help
xec run --help
```

### Ресурсы поддержки {#support-resources}

1. **Документация**: [Документация Xec](../../introduction/index.md)
2. **GitHub Issues**: https://github.com/xec-sh/xec/issues

### Сообщение об ошибках {#reporting-issues}

При создании отчёта о проблеме приложите следующую информацию:

```bash
# Configuration health check
xec config doctor > doctor-output.txt

# Debug log
XEC_DEBUG=true xec [command] --verbose 2>&1 > debug.log

# Error message
# Include full error message and stack trace
```

## Советы по профилактике {#prevention-tips}

### 1. Используйте контроль версий {#1-use-version-control}

```bash
git add .xec/
git commit -m "Working configuration"
```

### 2. Тестируйте изменения {#2-test-changes}

```bash
# Test before applying
xec config validate
```

### 3. Документируйте изменения {#3-document-changes}

```yaml
# Add comments explaining configuration
vars:
  # Production API endpoint (updated 2024-01-15)
  apiUrl: https://api.example.com
```

### 4. Используйте профили {#4-use-profiles}

```yaml
# Separate environments
profiles:
  development:  # Safe testing
  production:   # Stable configuration
```

### 5. Отслеживайте состояние конфигурации {#5-monitor-configuration}

```bash
# Validate regularly (e.g. in CI or a cron job)
xec config validate

# Detect configuration drift against version control
git diff .xec/
```

## Следующие шаги {#next-steps}

- [Валидация](./validation.md) — проверка корректности конфигурации
- [Рекомендации](./best-practices.md) — как избегать типичных проблем

## См. также {#see-also}

- [Обзор конфигурации](../overview.md) — основы работы с конфигурацией
- [Известные проблемы](https://github.com/xec-sh/xec/issues) — задачи на GitHub
