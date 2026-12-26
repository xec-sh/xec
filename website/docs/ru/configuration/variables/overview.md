---
title: "Обзор переменных"
description: "Как устроена система переменных в конфигурации Xec"
slug: "/ru/docs/configuration/variables/overview"
locale: "ru"
canonicalId: "configuration/variables/overview"
canonicalSha256: "235c22a4a23ea287"
---

# Обзор переменных {#variables-overview}

Переменные предоставляют динамические значения конфигурации, которые можно повторно использовать по всей конфигурации Xec. Они позволяют создавать гибкие конфигурации без дублирования (принцип DRY — Don't Repeat Yourself), адаптирующиеся к различным окружениям и контекстам.

## Типы переменных {#variable-types}

### Простые переменные {#simple-variables}

```yaml
vars:
  # Strings
  appName: myapp
  environment: production
  
  # Numbers
  port: 8080
  replicas: 3
  timeout: 30000
  
  # Booleans
  debug: false
  enableCache: true
```

### Сложные переменные {#complex-variables}

```yaml
vars:
  # Objects
  database:
    host: db.example.com
    port: 5432
    name: production_db
    credentials:
      username: dbuser
      password: ${secrets.db_password}
  
  # Arrays
  servers:
    - web1.example.com
    - web2.example.com
    - web3.example.com
  
  # Mixed structures
  config:
    features:
      - name: feature-a
        enabled: true
      - name: feature-b
        enabled: false
    settings:
      maxConnections: 100
      timeout: 30s
```

## Интерполяция переменных {#variable-interpolation}

### Базовая интерполяция {#basic-interpolation}

```yaml
vars:
  name: myapp
  version: "1.2.3"
  tag: "${name}:${version}"  # Result: myapp:1.2.3

tasks:
  deploy:
    command: docker run ${tag}
```

### Вложенные переменные {#nested-variables}

```yaml
vars:
  env: production
  region: us-east-1
  endpoint: "https://api.${region}.example.com/${env}"
  
  database:
    host: db.example.com
    port: 5432
    url: "postgres://${database.host}:${database.port}/mydb"
```

### Доступ к элементам массива {#array-access}

Обращение к элементам массива выполняется через точку с индексом (синтаксис с квадратными скобками вроде `${servers[0]}` не поддерживается):

```yaml
vars:
  servers:
    - primary.example.com
    - secondary.example.com
  
  primaryServer: ${servers.0}
  backupServer: ${servers.1}
```

## Источники переменных {#variable-sources}

### 1. Переменные конфигурации {#1-configuration-variables}

Определяются в секции `vars`:

```yaml
vars:
  appName: myapp
  version: "2.0.0"
```

### 2. Переменные окружения {#2-environment-variables}

Доступ к системному окружению:

```yaml
vars:
  home: ${env.HOME}
  user: ${env.USER}
  customPath: ${env.CUSTOM_PATH}
  
  # With defaults (everything after ':' is the default)
  apiUrl: ${env.API_URL:http://localhost:3000}
  logLevel: ${env.LOG_LEVEL:info}
```

### 3. Секреты {#3-secrets}

Доступ к защищённым значениям:

```yaml
vars:
  apiKey: ${secrets.api_key}
  dbPassword: ${secrets.database_password}
  sshKey: ${secrets.deploy_key}
```

### 4. Параметры задач {#4-task-parameters}

Доступ к параметрам задач:

```yaml
tasks:
  deploy:
    params:
      - name: version
        required: true
    command: |
      docker pull myapp:${params.version}
      docker run myapp:${params.version}
```

### 5. Подстановка команд {#5-command-substitution}

`${cmd:command}` запускает команду оболочки **во время загрузки конфигурации** и подставляет её обрезанный по краям вывод из stdout:

```yaml
vars:
  git_sha: ${cmd:git rev-parse --short HEAD}
  build_date: ${cmd:date +%Y-%m-%d}
  current_user: ${cmd:whoami}
```

Старайтесь делать эти команды быстрыми — они выполняются при каждой загрузке конфигурации. Если команда завершается с ошибкой, загрузка конфигурации также завершается с подробным описанием ошибки. Вычисленный вывод никогда не записывается обратно на диск при сохранении конфигурации.

:::danger Конфигурация с подстановкой команд — это исполняемый код

Команда выполняется от вашего имени и с вашими учётными данными каждый раз, когда любая команда `xec` читает этот файл. Конфигурация попадает к вам через `git clone`, как и всё остальное, поэтому без защитного механизма простой вход в каталог и запуск `xec` привели бы к выполнению команд её автора.

Поэтому Xec отказывается загружать конфигурацию с `${cmd:...}`, пока вы её явно не одобрите, и предварительно показывает, что именно будет запущено:

```console
$ xec config get vars.sha
Error: /srv/app/.xec/config.yaml runs commands when it is loaded, and has
not been approved.

    git rev-parse --short HEAD

These run as you, with your credentials, every time any xec command reads
this configuration. Review them, then approve with:

    xec config trust
```

Одобрение привязывается к **содержимому** файла, поэтому при его редактировании запрос появится снова — одобренную конфигурацию нельзя незаметно подменить на другую. Команда `xec config trust --revoke` отзывает доверие, а `--list` выводит список всех одобренных конфигураций.

В конвейере (pipeline), запускающем вашу собственную конфигурацию, переменная `XEC_TRUST_CONFIG=1` разрешает выполнение для этого запуска без сохранения записи об одобрении. Устанавливайте её только для конфигураций, которыми вы сами управляете.

Конфигурации без подстановки команд никогда не блокируются и не запрашивают подтверждения.
:::

## Область видимости переменных {#variable-scope}

### Глобальная область видимости {#global-scope}

Доступны повсюду:

```yaml
vars:
  globalVar: "available-everywhere"

tasks:
  use-global:
    command: echo ${globalVar}

profiles:
  prod:
    vars:
      url: "https://${globalVar}.example.com"
```

### Область видимости профиля {#profile-scope}

Переопределяют глобальные переменные:

```yaml
vars:
  environment: development

profiles:
  production:
    vars:
      environment: production  # Overrides global

tasks:
  show-env:
    command: echo ${environment}  # Uses profile value
```

### Область видимости задачи {#task-scope}

У задач нет собственной секции `vars:` — для локальных значений задачи используйте параметры задач со значениями по умолчанию:

```yaml
tasks:
  scoped:
    params:
      - name: taskVar
        default: "only-in-this-task"
    command: echo ${params.taskVar}
```

### Область видимости шага {#step-scope}

Вывод шага можно зарегистрировать как переменную для последующих шагов. Зарегистрированное значение представляет собой **обрезанный по краям вывод шага в виде строки**:

```yaml
tasks:
  multi-step:
    steps:
      - command: echo "test"
        register: output
      
      - command: echo "Result: ${output}"
        # output only available after registration
```

## Значения по умолчанию {#default-values}

Для значений по умолчанию используется обычное двоеточие — всё, что идёт после первого `:`, считается значением по умолчанию. Синтаксис в стиле Bash `:-` **не** поддерживается (при `${env.PORT:-8080}` значением по умолчанию будет буквально `-8080`):

```yaml
vars:
  port: ${env.PORT:8080}
  
  # Nested defaults
  database:
    host: ${env.DB_HOST:localhost}
    port: ${env.DB_PORT:5432}
    name: ${env.DB_NAME:development}
```

Ссылка без значения по умолчанию приводит к ошибке загрузки конфигурации, если её не удаётся разрешить:

```yaml
vars:
  required: ${env.REQUIRED_VAR}       # Fails if not set
  optional: ${env.OPTIONAL_VAR:default}  # Has default
```

## Возможности и ограничения интерполяции {#what-interpolation-can-and-cannot-do}

Интерполяция — это **поиск по пути**, а не язык выражений. Внутри `${...}` нет вызовов методов, арифметики и тернарных операторов:

```yaml
vars:
  name: "My App"
  servers: [web1, web2, web3]

  first: ${servers.0}              # ✅ path lookup
  greeting: "Hello ${name}"        # ✅ string composition
  # lower: ${name.toLowerCase()}   # ❌ not supported
  # port: ${base + offset}         # ❌ not supported
  # replicas: ${env == 'prod' ? 5 : 1}  # ❌ not supported
```

Для вычисляемых значений запускайте команду оболочки во время загрузки с помощью `${cmd:...}`:

```yaml
vars:
  name: "My App"
  slug: ${cmd:echo "My App" | tr ' ' '-' | tr '[:upper:]' '[:lower:]'}
  host_count: ${cmd:wc -l < hosts.txt}
```

Условную логику следует размещать в конструкциях задач `when:` (которые поддерживают `==`, `!=`, `<`, `<=`, `>`, `>=`, `&&`, `||`, `!` и скобки) либо в скриптовых шагах.

## Порядок разрешения переменных {#variable-resolution-order}

Источники конфигурации объединяются в следующем порядке — более поздние источники переопределяют более ранние:

1. **Встроенные значения по умолчанию** — наименьший приоритет
2. **Глобальная конфигурация** — `~/.xec/config.yaml`
3. **Конфигурация проекта** — `.xec/config.yaml` (или `xec.yaml`)
4. **Файл `XEC_CONFIG`** — дополнительный файл, указанный через переменную окружения
5. **Переменные окружения `XEC_*`** — например, `XEC_VARS_PORT=9000` задаёт `vars.port`
6. **Активный профиль** — выбирается через `XEC_PROFILE`; наивысший приоритет

Параметры задач (`${params.name}`) передаются при каждом вызове и разрешаются в собственном пространстве имён вне этого слияния.

## Экранирование переменных {#escaping-variables}

Интерполируются только последовательности `${...}`. Чтобы вывести литеральную строку `${...}`, экранируйте её обратной косой чертой:

```yaml
vars:
  literal: "costs \${amount} dollars"   # stays ${amount}
  price: "Price: $100"                  # no ${...}, left untouched
  command: echo $HOME                   # shell variable, untouched by Xec
```

## Рекомендации {#best-practices}

### 1. Используйте осмысленные имена {#1-use-descriptive-names}

```yaml
# Good
vars:
  apiEndpoint: https://api.example.com
  maxRetries: 3

# Bad
vars:
  url: https://api.example.com
  n: 3
```

### 2. Группируйте связанные переменные {#2-group-related-variables}

```yaml
vars:
  database:
    host: db.example.com
    port: 5432
    name: myapp
  
  cache:
    host: cache.example.com
    port: 6379
```

### 3. Задавайте значения по умолчанию {#3-provide-defaults}

```yaml
vars:
  # Always provide sensible defaults
  port: ${env.PORT:8080}
  environment: ${env.NODE_ENV:development}
```

### 4. Документируйте переменные {#4-document-variables}

```yaml
vars:
  # Maximum number of retry attempts for API calls
  maxRetries: 3
  
  # API endpoint URL (must include protocol)
  apiUrl: https://api.example.com
```

### 5. Проверяйте значения заранее {#5-validate-early}

Ссылки без значений по умолчанию вызывают ошибку при загрузке конфигурации, если их невозможно разрешить, поэтому отсутствие обязательных значений выявляется немедленно:

```yaml
vars:
  apiKey: ${secrets.api_key}       # load fails if the secret is missing
  dbHost: ${env.DB_HOST}           # load fails if DB_HOST is not set
```

```bash
# Check the configuration before running tasks
xec config validate
```

## Частые проблемы {#common-issues}

### Циклические ссылки {#circular-references}

```yaml
# This causes infinite loop
vars:
  a: ${b}
  b: ${a}  # Error: circular reference
```

### Неопределённые переменные {#undefined-variables}

```yaml
vars:
  # This fails if MISSING is not defined
  value: ${env.MISSING}
  
  # Use default to prevent failure
  value: ${env.MISSING:default}
```

### Несовпадение типов {#type-mismatches}

Переменная, представляющая всё значение целиком, сохраняет свой тип YAML (число, логическое значение, объект); переменная, встроенная в более длинную строку, преобразуется в строку:

```yaml
vars:
  port: 8080         # Number — stays a number in ${port}
  portString: "8080" # String

tasks:
  connect:
    command: connect --port ${port}
```

## Отладка переменных {#debugging-variables}

### Просмотр вычисленных значений {#show-resolved-values}

```bash
# Show all variables
xec config list --path vars

# Show specific variable
xec config get vars.database.host

# Debug configuration loading
XEC_DEBUG=true xec run task
```

## Дальнейшие шаги {#next-steps}

- [Переменные окружения](./environment.md) — использование переменных окружения

## Смотрите также {#see-also}

- [Файл конфигурации](../config-file.md) — определение переменных
- [Профили](../profiles/overview.md) — переменные для отдельных профилей
- [Рекомендации](../advanced/best-practices.md) — шаблоны работы с переменными
