---
title: "Огляд змінних"
description: "Розуміння системи змінних у конфігурації Xec"
slug: "/uk/docs/configuration/variables/overview"
locale: "uk"
canonicalId: "configuration/variables/overview"
canonicalSha256: "235c22a4a23ea287"
---

# Огляд змінних {#variables-overview}

Змінні забезпечують динамічні значення конфігурації, які можна повторно використовувати в усій конфігурації Xec. Вони дають змогу створювати гнучкі конфігурації без дублювання (DRY — Don't Repeat Yourself), які адаптуються до різних середовищ і контекстів.

## Типи змінних {#variable-types}

### Прості змінні {#simple-variables}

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

### Складні змінні {#complex-variables}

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

## Інтерполяція змінних {#variable-interpolation}

### Базова інтерполяція {#basic-interpolation}

```yaml
vars:
  name: myapp
  version: "1.2.3"
  tag: "${name}:${version}"  # Result: myapp:1.2.3

tasks:
  deploy:
    command: docker run ${tag}
```

### Вкладені змінні {#nested-variables}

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

### Доступ до елементів масиву {#array-access}

Елементи масиву адресуються через крапку з індексом (синтаксис із квадратними дужками на кшталт `${servers[0]}` не підтримується):

```yaml
vars:
  servers:
    - primary.example.com
    - secondary.example.com
  
  primaryServer: ${servers.0}
  backupServer: ${servers.1}
```

## Джерела змінних {#variable-sources}

### 1. Змінні конфігурації {#1-configuration-variables}

Визначаються в секції `vars`:

```yaml
vars:
  appName: myapp
  version: "2.0.0"
```

### 2. Змінні середовища {#2-environment-variables}

Доступ до системного середовища:

```yaml
vars:
  home: ${env.HOME}
  user: ${env.USER}
  customPath: ${env.CUSTOM_PATH}
  
  # With defaults (everything after ':' is the default)
  apiUrl: ${env.API_URL:http://localhost:3000}
  logLevel: ${env.LOG_LEVEL:info}
```

### 3. Секрети {#3-secrets}

Доступ до конфіденційних значень:

```yaml
vars:
  apiKey: ${secrets.api_key}
  dbPassword: ${secrets.database_password}
  sshKey: ${secrets.deploy_key}
```

### 4. Параметри завдань {#4-task-parameters}

Доступ до параметрів завдань:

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

### 5. Підстановка команд {#5-command-substitution}

`${cmd:command}` виконує команду оболонки **під час завантаження конфігурації** та підставляє її стандартний вивід (`stdout`) без початкових і кінцевих пробілів:

```yaml
vars:
  git_sha: ${cmd:git rev-parse --short HEAD}
  build_date: ${cmd:date +%Y-%m-%d}
  current_user: ${cmd:whoami}
```

Такі команди мають бути швидкими — вони виконуються під час кожного завантаження конфігурації. Якщо команда завершується помилкою, завантаження переривається з описовим повідомленням про помилку. Обчислений результат ніколи не записується назад на диск під час збереження конфігурації.

:::danger Конфігурація, що використовує це, є виконуваним кодом

Команда виконується від вашого імені та з вашими обліковими даними щоразу, коли будь-яка команда `xec` зчитує цей файл. Конфігурація потрапляє на машину через `git clone`, як і все інше, тому без механізму перевірки простий вхід до каталогу й запуск `xec` виконали б команди автора конфігурації.

Тому Xec відмовляється завантажувати конфігурацію, яка містить `${cmd:...}`, доки ви її не схвалите, і показує, що саме буде виконано:

```console
$ xec config get vars.sha
Error: /srv/app/.xec/config.yaml runs commands when it is loaded, and has
not been approved.

    git rev-parse --short HEAD

These run as you, with your credentials, every time any xec command reads
this configuration. Review them, then approve with:

    xec config trust
```

Схвалення прив'язується до **вмісту** файлу, тому після його редагування запит з'явиться знову — схвалену конфігурацію неможливо непомітно змінити на іншу. Команда `xec config trust --revoke` відкликає схвалення; `--list` показує всі схвалені конфігурації.

У конвеєрі (pipeline), де виконується ваша власна конфігурація, `XEC_TRUST_CONFIG=1` надає схвалення лише на цей запуск без запису на диск. Встановлюйте цю змінну лише тоді, коли конфігурація належить вам.

Конфігурації, які не використовують підстановку команд, ніколи не блокуються й не виводять запит підтвердження.
:::

## Область видимості змінних {#variable-scope}

### Глобальна область видимості {#global-scope}

Доступна скрізь:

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

### Область видимості профілю {#profile-scope}

Перевизначає глобальні змінні:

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

### Область видимості завдання {#task-scope}

Завдання не мають власної секції `vars:` — для локальних значень завдання використовуйте параметри завдання зі значеннями за замовчуванням:

```yaml
tasks:
  scoped:
    params:
      - name: taskVar
        default: "only-in-this-task"
    command: echo ${params.taskVar}
```

### Область видимості кроку {#step-scope}

Вивід кроку можна зареєструвати як змінну для наступних кроків. Зареєстроване значення — це **вивід кроку без початкових і кінцевих пробілів у вигляді рядка**:

```yaml
tasks:
  multi-step:
    steps:
      - command: echo "test"
        register: output
      
      - command: echo "Result: ${output}"
        # output only available after registration
```

## Значення за замовчуванням {#default-values}

Для значень за замовчуванням використовується звичайна двокрапка — усе після першої `:` є значенням за замовчуванням. Синтаксис у стилі Bash `:-` **не** підтримується (для `${env.PORT:-8080}` значенням за замовчуванням буде буквально `-8080`):

```yaml
vars:
  port: ${env.PORT:8080}
  
  # Nested defaults
  database:
    host: ${env.DB_HOST:localhost}
    port: ${env.DB_PORT:5432}
    name: ${env.DB_NAME:development}
```

Посилання без значення за замовчуванням призводить до помилки завантаження конфігурації, якщо його не вдається обчислити:

```yaml
vars:
  required: ${env.REQUIRED_VAR}       # Fails if not set
  optional: ${env.OPTIONAL_VAR:default}  # Has default
```

## Що вміє та чого не вміє інтерполяція {#what-interpolation-can-and-cannot-do}

Інтерполяція — це **пошук за шляхом**, а не мова виразів. Усередині `${...}` немає викликів методів, арифметичних операцій чи тернарних операторів:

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

Для обчислюваних значень виконуйте команду оболонки під час завантаження за допомогою `${cmd:...}`:

```yaml
vars:
  name: "My App"
  slug: ${cmd:echo "My App" | tr ' ' '-' | tr '[:upper:]' '[:lower:]'}
  host_count: ${cmd:wc -l < hosts.txt}
```

Умовна логіка належить до умов `when:` у завданнях (які підтримують `==`, `!=`, `<`, `<=`, `>`, `>=`, `&&`, `||`, `!` і дужки) або до кроків скрипту.

## Порядок розв'язання змінних {#variable-resolution-order}

Джерела конфігурації об'єднуються в такому порядку — пізніші джерела перевизначають попередні:

1. **Вбудовані значення за замовчуванням** — найнижчий пріоритет
2. **Глобальна конфігурація** — `~/.xec/config.yaml`
3. **Проєктна конфігурація** — `.xec/config.yaml` (або `xec.yaml`)
4. **Файл `XEC_CONFIG`** — додатковий файл, на який вказує змінна середовища
5. **Змінні середовища `XEC_*`** — наприклад, `XEC_VARS_PORT=9000` встановлює `vars.port`
6. **Активний профіль** — вибирається через `XEC_PROFILE`; найвищий пріоритет

Параметри завдань (`${params.name}`) передаються під час кожного виклику й розв'язуються у власному просторі імен, поза межами цього злиття.

## Екранування змінних {#escaping-variables}

Інтерполюються лише послідовності `${...}`. Щоб вивести літеральне `${...}`, екрануйте його зворотною скісною рискою:

```yaml
vars:
  literal: "costs \${amount} dollars"   # stays ${amount}
  price: "Price: $100"                  # no ${...}, left untouched
  command: echo $HOME                   # shell variable, untouched by Xec
```

## Найкращі практики {#best-practices}

### 1. Використовуйте зрозумілі назви {#1-use-descriptive-names}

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

### 2. Групуйте пов'язані змінні {#2-group-related-variables}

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

### 3. Надавайте значення за замовчуванням {#3-provide-defaults}

```yaml
vars:
  # Always provide sensible defaults
  port: ${env.PORT:8080}
  environment: ${env.NODE_ENV:development}
```

### 4. Документуйте змінні {#4-document-variables}

```yaml
vars:
  # Maximum number of retry attempts for API calls
  maxRetries: 3
  
  # API endpoint URL (must include protocol)
  apiUrl: https://api.example.com
```

### 5. Перевіряйте завчасно {#5-validate-early}

Посилання без значень за замовчуванням переривають завантаження конфігурації, якщо їх неможливо обчислити, тому відсутність обов'язкових значень виявляється одразу:

```yaml
vars:
  apiKey: ${secrets.api_key}       # load fails if the secret is missing
  dbHost: ${env.DB_HOST}           # load fails if DB_HOST is not set
```

```bash
# Check the configuration before running tasks
xec config validate
```

## Типові проблеми {#common-issues}

### Циклічні посилання {#circular-references}

```yaml
# This causes infinite loop
vars:
  a: ${b}
  b: ${a}  # Error: circular reference
```

### Невизначені змінні {#undefined-variables}

```yaml
vars:
  # This fails if MISSING is not defined
  value: ${env.MISSING}
  
  # Use default to prevent failure
  value: ${env.MISSING:default}
```

### Невідповідність типів {#type-mismatches}

Змінна, що становить усе значення цілком, зберігає свій тип YAML (число, булеве значення, об'єкт); змінна, вбудована в довший рядок, перетворюється на рядок:

```yaml
vars:
  port: 8080         # Number — stays a number in ${port}
  portString: "8080" # String

tasks:
  connect:
    command: connect --port ${port}
```

## Налагодження змінних {#debugging-variables}

### Показ обчислених значень {#show-resolved-values}

```bash
# Show all variables
xec config list --path vars

# Show specific variable
xec config get vars.database.host

# Debug configuration loading
XEC_DEBUG=true xec run task
```

## Наступні кроки {#next-steps}

- [Змінні середовища](./environment.md) — використання змінних середовища

## Дивіться також {#see-also}

- [Файл конфігурації](../config-file.md) — визначення змінних
- [Профілі](../profiles/overview.md) — змінні для окремих профілів
- [Найкращі практики](../advanced/best-practices.md) — шаблони використання змінних
