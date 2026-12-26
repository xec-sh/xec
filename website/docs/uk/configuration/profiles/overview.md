---
title: "Огляд профілів"
description: "Керування конфігураціями для окремих середовищ за допомогою профілів"
slug: "/uk/docs/configuration/profiles/overview"
locale: "uk"
canonicalId: "configuration/profiles/overview"
canonicalSha256: "e633c896158edf3b"
---

# Огляд профілів {#profiles-overview}

Профілі дозволяють керувати різними конфігураціями для окремих середовищ (development, staging, production) або сценаріїв. Вони забезпечують чистий спосіб перевизначення базових значень конфігурації без дублювання цілих конфігураційних файлів.

## Що таке профілі? {#what-are-profiles}

Профілі — це іменовані набори конфігурацій, які можуть:
- Перевизначати глобальні змінні
- Змінювати конфігурації цілей
- Задавати значення для конкретного середовища
- Успадковувати налаштування від інших профілів
- Активуватися через командний рядок або змінні оточення

## Базова структура профілю {#basic-profile-structure}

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

## Активація профілю {#profile-activation}

### Змінна оточення {#environment-variable}

```bash
# Set profile via environment
export XEC_PROFILE=production
xec run deploy
```

### Прапорець окремої команди {#per-command-flag}

Деякі команди (`on`, `in`, `copy`, `logs`, `watch`, `forward`, `inspect`) приймають прапорець профілю безпосередньо:

```bash
xec on -p production hosts.web "systemctl restart app"
```

Глобального прапорця `--profile` та ключа конфігурації `defaultProfile` немає — використовуйте `XEC_PROFILE`, щоб вибрати профіль для всієї сесії.

## Перевизначення змінних {#variable-overrides}

Профілі можуть перевизначати будь-які змінні, визначені в основній конфігурації:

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

## Перевизначення цілей {#target-overrides}

Змінюйте конфігурації цілей для кожного середовища:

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

## Успадкування профілів {#profile-inheritance}

Профілі можуть розширювати інші профілі:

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

## Ланцюжки успадкування {#inheritance-chains}

`extends` приймає лише один батьківський профіль (множинне успадкування не підтримується). Натомість будуйте багаторівневі конфігурації як ланцюжок:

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

## Змінні оточення в профілях {#environment-variables-in-profiles}

Задавайте змінні оточення для виконання команд:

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

## Умовна конфігурація {#conditional-configuration}

### Завдання для конкретного профілю {#profile-specific-tasks}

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

### Визначення профілю в скриптах {#profile-detection-in-scripts}

Активний профіль доступний скриптам через змінні оточення:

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

## Файли профілів {#profile-files}

Профілі, які не визначені безпосередньо в `config.yaml`, автоматично шукаються у `.xec/profiles/<name>.yaml`:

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

## Динамічний вибір профілю {#dynamic-profile-selection}

Виберіть профіль в оболонці перед викликом Xec:

```bash
# Based on git branch
branch=$(git branch --show-current)
XEC_PROFILE=$([ "$branch" = "main" ] && echo production || echo staging) xec run deploy

# Based on CI environment
XEC_PROFILE=${CI:+ci} xec run test
```

## Валідація профілю {#profile-validation}

Переконайтеся, що конфігурації профілів є валідними:

```bash
# Validate configuration (including the active profile)
XEC_PROFILE=production xec config validate

# Show a profile definition
xec config get profiles.staging
```

## Поширені патерни {#common-patterns}

### Профіль розробки {#development-profile}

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

### Профіль staging {#staging-profile}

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

### Профіль production {#production-profile}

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

## Профілі для окремих регіонів {#region-specific-profiles}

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

## Прапорці функціональності {#feature-flags}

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

## Композиція профілів {#profile-composition}

`extends` приймає лише одного предка, тому складайте базові рівні в ланцюжок — кожен рівень розширює попередній:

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

## Пріоритет профілів {#profile-priority}

Джерела конфігурації об'єднуються в такому порядку (наступні перевизначають попередні):

1. Вбудовані значення за замовчуванням
2. Глобальна конфігурація (`~/.xec/config.yaml`)
3. Конфігурація проєкту (`.xec/config.yaml`)
4. Файл `XEC_CONFIG` та змінні оточення `XEC_*`
5. Активний профіль (ланцюжок успадкування розгортається від предків до нащадків)

Активний профіль має найвищий пріоритет — його значення перемагають усі інші.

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

## Тестування з профілями {#testing-with-profiles}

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

## Профілі CI/CD {#cicd-profiles}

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

## Найкращі практики {#best-practices}

### 1. Використовуйте змістовні назви {#1-use-descriptive-names}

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

### 2. Успадковуйте спільні налаштування {#2-inherit-common-settings}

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

### 3. Тримайте секрети окремо {#3-keep-secrets-separate}

```yaml
profiles:
  production:
    vars:
      apiKey: ${secrets.prod_api_key}  # Good
      # apiKey: "sk-12345"             # Bad
```

### 4. Документуйте профілі {#4-document-profiles}

```yaml
profiles:
  # Production environment profile.
  # Requires: VPN connection, prod credentials
  # Region: us-east-1
  production:
    vars:
      environment: production
```

### 5. Перевіряйте зміни профілів {#5-validate-profile-changes}

```bash
# Before switching profiles
XEC_PROFILE=new-profile xec config validate
XEC_PROFILE=new-profile xec run smoke-test
```

## Усунення несправностей {#troubleshooting}

### Профіль не знайдено {#profile-not-found}

```bash
# List profile definitions
xec config list --path profiles

# Check the profile definition
xec config get profiles.correct-name
```

### Змінна не перевизначена {#variable-not-overridden}

```yaml
# Check inheritance chain
profiles:
  child:
    extends: parent  # Check parent profile
    vars:
      myVar: value  # Ensure correct path
```

### Циклічне успадкування {#circular-inheritance}

```yaml
# Avoid circular references
profiles:
  a:
    extends: b  # Error if b extends a
  b:
    extends: a
```

## Дивіться також {#see-also}

- [Команда конфігурації](../../commands/built-in/config.md) - Керування профілями
- [Змінні](../variables/overview.md) - Система змінних
- [Змінні оточення](../variables/environment.md) - Налаштування оточення
