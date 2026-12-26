---
title: "Обзор профилей"
description: "Управление конфигурациями для разных сред с помощью профилей"
slug: "/ru/docs/configuration/profiles/overview"
locale: "ru"
canonicalId: "configuration/profiles/overview"
canonicalSha256: "e633c896158edf3b"
---

# Обзор профилей {#profiles-overview}

Профили позволяют управлять различными конфигурациями для разных сред (разработка, тестирование, продакшен) или сценариев. Они предоставляют удобный способ переопределить базовые значения конфигурации без дублирования целых файлов настроек.

## Что такое профили? {#what-are-profiles}

Профили — это именованные наборы настроек, которые могут:
- Переопределять глобальные переменные
- Изменять конфигурации целей
- Задавать значения для конкретной среды
- Наследовать настройки других профилей
- Активироваться через командную строку или переменные окружения

## Базовая структура профиля {#basic-profile-structure}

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

## Активация профиля {#profile-activation}

### Переменная окружения {#environment-variable}

```bash
# Set profile via environment
export XEC_PROFILE=production
xec run deploy
```

### Флаг отдельной команды {#per-command-flag}

Некоторые команды (`on`, `in`, `copy`, `logs`, `watch`, `forward`, `inspect`) принимают флаг профиля напрямую:

```bash
xec on -p production hosts.web "systemctl restart app"
```

Глобального флага `--profile` и ключа конфигурации `defaultProfile` не существует — используйте `XEC_PROFILE` для выбора профиля на всю сессию.

## Переопределение переменных {#variable-overrides}

Профили могут переопределять любые переменные, заданные в основной конфигурации:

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

## Переопределение целей {#target-overrides}

Изменение конфигураций целей для каждой среды:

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

## Наследование профилей {#profile-inheritance}

Профили могут расширять другие профили:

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

## Цепочки наследования {#inheritance-chains}

`extends` принимает только один родительский профиль (множественное наследование не поддерживается). Вместо этого стройте многослойные конфигурации в виде цепочки:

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

## Переменные окружения в профилях {#environment-variables-in-profiles}

Задание переменных окружения для выполнения команд:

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

## Условная конфигурация {#conditional-configuration}

### Задачи для конкретного профиля {#profile-specific-tasks}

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

### Определение профиля в скриптах {#profile-detection-in-scripts}

Активный профиль доступен скриптам через окружение:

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

## Файлы профилей {#profile-files}

Профили, которые не определены встроенным образом в `config.yaml`, автоматически ищутся в `.xec/profiles/<name>.yaml`:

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

## Динамический выбор профиля {#dynamic-profile-selection}

Выбор профиля в оболочке перед запуском Xec:

```bash
# Based on git branch
branch=$(git branch --show-current)
XEC_PROFILE=$([ "$branch" = "main" ] && echo production || echo staging) xec run deploy

# Based on CI environment
XEC_PROFILE=${CI:+ci} xec run test
```

## Валидация профилей {#profile-validation}

Убедитесь, что конфигурации профилей корректны:

```bash
# Validate configuration (including the active profile)
XEC_PROFILE=production xec config validate

# Show a profile definition
xec config get profiles.staging
```

## Распространённые паттерны {#common-patterns}

### Профиль разработки {#development-profile}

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

### Профиль стейджинга {#staging-profile}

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

### Профиль продакшена {#production-profile}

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

## Профили для конкретных регионов {#region-specific-profiles}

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

## Флаги функций {#feature-flags}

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

## Композиция профилей {#profile-composition}

Поскольку `extends` принимает одного родителя, выстраивайте базовые настройки в цепочку — каждый следующий слой расширяет предыдущий:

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

## Приоритет профилей {#profile-priority}

Источники конфигурации объединяются в следующем порядке (последующие переопределяют предыдущие):

1. Встроенные значения по умолчанию
2. Глобальная конфигурация (`~/.xec/config.yaml`)
3. Конфигурация проекта (`.xec/config.yaml`)
4. Файл `XEC_CONFIG` и переменные окружения `XEC_*`
5. Активный профиль (цепочка наследования разрешается начиная с родителя)

Активный профиль является источником с наивысшим приоритетом — его значения перекрывают всё остальное.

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

## Тестирование с профилями {#testing-with-profiles}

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

## Профили в CI/CD {#cicd-profiles}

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

## Лучшие практики {#best-practices}

### 1. Используйте описательные имена {#1-use-descriptive-names}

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

### 2. Наследуйте общие настройки {#2-inherit-common-settings}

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

### 3. Храните секреты отдельно {#3-keep-secrets-separate}

```yaml
profiles:
  production:
    vars:
      apiKey: ${secrets.prod_api_key}  # Good
      # apiKey: "sk-12345"             # Bad
```

### 4. Документируйте профили {#4-document-profiles}

```yaml
profiles:
  # Production environment profile.
  # Requires: VPN connection, prod credentials
  # Region: us-east-1
  production:
    vars:
      environment: production
```

### 5. Проверяйте изменения профилей {#5-validate-profile-changes}

```bash
# Before switching profiles
XEC_PROFILE=new-profile xec config validate
XEC_PROFILE=new-profile xec run smoke-test
```

## Устранение неполадок {#troubleshooting}

### Профиль не найден {#profile-not-found}

```bash
# List profile definitions
xec config list --path profiles

# Check the profile definition
xec config get profiles.correct-name
```

### Переменная не переопределена {#variable-not-overridden}

```yaml
# Check inheritance chain
profiles:
  child:
    extends: parent  # Check parent profile
    vars:
      myVar: value  # Ensure correct path
```

### Циклическое наследование {#circular-inheritance}

```yaml
# Avoid circular references
profiles:
  a:
    extends: b  # Error if b extends a
  b:
    extends: a
```

## Смотрите также {#see-also}

- [Команда config](../../commands/built-in/config.md) — управление профилями
- [Переменные](../variables/overview.md) — система переменных
- [Переменные окружения](../variables/environment.md) — настройка окружения
