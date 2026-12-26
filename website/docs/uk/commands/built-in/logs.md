---
title: "logs"
description: "Перегляд і потокова передача журналів із будь-якої цілі"
slug: "/uk/docs/commands/built-in/logs"
locale: "uk"
canonicalId: "commands/built-in/logs"
canonicalSha256: "4ccb14bc843ee153"
---

# logs {#logs}

Перегляд і потокова передача журналів із локальних цілей, хостів SSH, контейнерів Docker і подів Kubernetes із розширеними можливостями фільтрації та аналізу.

## Синтаксис {#synopsis}

```bash
xec logs [options] [target] [path]
xec l [options] [target] [path]  # Alias
```

## Опис {#description}

Команда `logs` забезпечує уніфікований перегляд і потокову передачу журналів для всіх типів цілей у вашому середовищі Xec. Вона підтримує потокову передачу в реальному часі, фільтрацію за шаблоном, запити за часом та завдання аналізу журналів. Якщо ціль не вказано, запускається інтерактивний режим, який допомагає вибрати цілі та налаштувати параметри перегляду.

## Аргументи {#arguments}

- `[target]` — специфікація цілі (необов’язково в інтерактивному режимі)
- `[path]` — шлях до файлу журналу (обов’язковий для цілей SSH/локальної системи, необов’язковий для контейнерів/подів)

### Формат цілі {#target-format}

- `local` — локальна файлова система
- `hosts.name` — хост SSH
- `containers.name` — контейнер Docker
- `pods.name` — под Kubernetes
- `containers.*` — усі контейнери (підтримка підстановки)
- `hosts.web-*` — зіставлення за шаблоном

## Параметри {#options}

### Загальні параметри {#common-options}

- `-o, --output <format>` — формат виводу: `text` (за замовчуванням), `json`, `yaml`, `csv`
- `-c, --config <path>` — шлях до файлу конфігурації

### Основні параметри {#general-options}

- `-p, --profile <profile>` — профіль конфігурації для використання
- `-v, --verbose` — увімкнути докладний вивід із налагоджувальною інформацією
- `-q, --quiet` — приховати вивід прогресу та метаданих
- `--dry-run` — попередній перегляд операцій із журналами без їх виконання

### Параметри перегляду журналів {#log-viewing-options}

- `-f, --follow` — стежити за виводом журналу (потокова передача нових записів у реальному часі)
- `-n, --tail <lines>` — кількість рядків, які слід показати з кінця (за замовчуванням: 50)
- `--since <time>` — показувати журнали починаючи з мітки часу (наприклад, 10m, 1h, 2d)
- `--until <time>` — показувати журнали до мітки часу
- `-t, --timestamps` — показувати мітки часу для рядків журналу
- `--previous` — показувати журнали попереднього контейнера (лише Kubernetes)

### Параметри для контейнерів і подів {#containerpod-specific-options}

- `--container <name>` — ім’я контейнера (для подів із кількома контейнерами)

### Параметри фільтрації {#filtering-options}

- `-g, --grep <pattern>` — фільтрувати журнали за регулярним виразом
- `-v, --invert` — інвертувати збіг grep (виключити рядки, що збігаються)
- `-A, --after <lines>` — показати N рядків після збігу grep
- `-B, --before <lines>` — показати N рядків перед збігом grep
- `-C, --context <lines>` — показати N рядків до і після збігу grep

### Параметри форматування виводу {#output-format-options}

- `--no-color` — вимкнути кольорове оформлення рівнів журналу
- `--json` — виводити журнали у форматі JSON із метаданими
- `--prefix` — додавати префікс з іменем цілі до кожного рядка
- `--timestamps` — додавати мітки часу до рядків журналу

### Параметри для кількох цілей {#multi-target-options}

- `--parallel` — переглядати журнали з кількох цілей паралельно
- `--aggregate` — агрегувати журнали з кількох джерел (відсортовано за часом)

### Інтеграція із завданнями {#task-integration}

- `--task <task>` — виконати завдання аналізу журналів над журналами

## Приклади {#examples}

### Базовий перегляд журналів {#basic-log-viewing}

Переглядайте останні журнали з різних типів цілей:

```bash
# View container logs
xec logs containers.app

# View SSH host logs
xec logs hosts.web-1 /var/log/nginx/access.log

# View Kubernetes pod logs
xec logs pods.api --tail 100

# View local log file
xec logs local /var/log/system.log
```

### Потокова передача журналів у реальному часі {#real-time-log-streaming}

Транслюйте поточні журнали за допомогою прапорця `--follow`:

```bash
# Stream container logs
xec logs containers.app -f

# Stream with limited initial lines
xec logs hosts.web-1 /var/log/app.log -f --tail 20

# Stream from specific container in pod
xec logs pods.worker --container sidecar -f
```

### Фільтрація за часом {#time-based-filtering}

Фільтруйте журнали за часовим діапазоном:

```bash
# Logs from last hour
xec logs containers.db --since 1h

# Logs from specific time range
xec logs hosts.api /var/log/app.log --since "2h ago" --until "1h ago"

# Recent logs with timestamps
xec logs pods.frontend --since 30m --timestamps
```

### Фільтрація за шаблоном і пошук {#pattern-filtering-and-search}

Використовуйте фільтрацію у стилі grep для аналізу журналів:

```bash
# Find error logs
xec logs containers.app --grep "ERROR|FATAL"

# Exclude debug logs
xec logs hosts.web-1 /var/log/app.log --grep "DEBUG" --invert

# Search with context lines
xec logs pods.api --grep "exception" --context 5

# Complex regex patterns
xec logs containers.* --grep "user.*login.*failed" --before 2 --after 3
```

### Перегляд журналів із кількох цілей {#multi-target-log-viewing}

Переглядайте журнали з кількох цілей одночасно:

```bash
# Parallel viewing with prefixes
xec logs containers.* --parallel --prefix

# Sequential viewing from pattern
xec logs hosts.web-* /var/log/nginx/error.log

# Mixed target types
xec logs "containers.app,hosts.backup" --parallel
```

Скінченні паралельні та агреговані читання очікують на кожне допущене джерело. Невдале джерело призводить до збою команди, зберігаючи при цьому вивід від успішних джерел. Відстеження кількох джерел за допомогою `--parallel --follow` скасовує й завершує очікування інших потоків, якщо один із них зазнає збою.

`--aggregate` сортує скінченний результат. Поєднання його з `--follow` відхиляється ще до підключення. Використовуйте `--parallel --follow --prefix` для потокового виводу з кількох джерел. `--dry-run` відображає вибрані операції без відкриття потоку журналів.

### Особливості контейнерів і подів {#container-and-pod-specific-features}

Використовуйте можливості, специфічні для контейнерів і подів:

```bash
# Kubernetes pod logs with timestamps
xec logs pods.database --timestamps --since 10m

# Previous container instance (after restart)
xec logs pods.api --previous

# Specific container in multi-container pod
xec logs pods.worker --container init --tail 50

# Docker logs with since parameter
xec logs containers.web --since 5m --timestamps
```

### Форматування виводу {#output-formatting}

Керуйте форматом і виглядом виводу:

```bash
# JSON output for parsing
xec logs containers.app --json --tail 10

# Disable colors for pipelines
xec logs hosts.web-1 /var/log/app.log --no-color

# Add prefixes for multi-target clarity
xec logs containers.* --prefix --tail 20

# Combined formatting options
xec logs pods.api --json --timestamps --since 1h
```

### Завдання аналізу журналів {#log-analysis-tasks}

Виконуйте завдання аналізу над даними журналів:

```bash
# Run custom analysis task
xec logs hosts.web-* /var/log/access.log --task analyze-traffic

# Error analysis across containers
xec logs containers.* --task find-errors --since 1d

# Performance analysis with custom task
xec logs pods.database --task performance-check
```

### Інтерактивний режим {#interactive-mode}

Використовуйте інтерактивний режим для керованого перегляду журналів:

```bash
# Start interactive mode
xec logs

# The interactive mode will guide you through:
# - Selecting log source type (container, pod, file, syslog)
# - Choosing specific targets
# - Configuring viewing options (tail, follow, search)
# - Setting time ranges and filters
# - Choosing output formats
```

### Розширені сценарії використання {#advanced-use-cases}

Складні операції з журналами та робочі процеси:

```bash
# Follow logs with filtering and context
xec logs containers.app -f --grep "ERROR|WARN" --context 2

# Multi-target error hunting
xec logs "containers.*,pods.*" --grep "exception" --parallel --prefix

# Time-windowed analysis
xec logs hosts.api-* /var/log/app.log --since "1h ago" --grep "slow.*query" --context 3

# JSON output for log aggregation
xec logs containers.microservice-* --json --since 30m | jq '.[] | select(.level == "ERROR")'

# Continuous monitoring setup
xec logs pods.critical-service -f --grep "CRITICAL|FATAL" --timestamps
```

## Конфігурація цілей {#target-configuration}

Цілі визначаються з вашого файлу `.xec/config.yaml`:

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.100
      username: deploy
      logPath: /var/log/nginx/access.log  # Default log path
    api-server:
      type: ssh
      host: api.example.com
      username: app
      
  containers:
    app:
      type: docker
      container: my-app-container
    database:
      type: docker
      container: postgres-db
      
  pods:
    frontend:
      type: k8s
      namespace: production
      pod: frontend-abc123
    worker:
      type: k8s
      namespace: default
      pod: worker-def456
      container: main  # Default container for multi-container pods
```

## Формати часу {#time-specifications}

Значення часу підтримують кілька форматів:

### Відносний час {#relative-time}
- `5s`, `30s` — секунди
- `10m`, `45m` — хвилини  
- `2h`, `12h` — години
- `1d`, `7d` — дні

### Абсолютний час {#absolute-time}
- `2024-01-01T10:00:00Z` — формат ISO 8601
- `2024-01-01 10:00:00` — стандартний формат
- `Jan 1 10:00` — формат Syslog

### Зручний для читання формат {#human-friendly}
- `1h ago`, `30m ago` — відносні описи
- `yesterday`, `today` — посилання на день

## Фільтрація журналів за шаблоном {#log-pattern-filtering}

Параметр `--grep` підтримує повні регулярні вирази:

```bash
# Basic patterns
--grep "ERROR"                    # Simple string match
--grep "ERROR|WARN|FATAL"        # Multiple levels
--grep "user.*login.*failed"     # Complex patterns
--grep "^\d{4}-\d{2}-\d{2}"      # Timestamp patterns
--grep "exception.*stack"        # Multi-word patterns

# With context
--grep "ERROR" --context 3        # 3 lines before and after
--grep "ERROR" --before 2 --after 5  # Asymmetric context

# Inverted matching
--grep "DEBUG|TRACE" --invert     # Exclude debug logs
```

## Формати виводу {#output-formats}

Коли stdout не є терміналом (конвеєр, CI, `NO_COLOR`), виводяться лише рядки журналу: без кольору, без індикатора завантаження, без банера, а збіги grep не обгортаються в ANSI-коди. `--no-color` примусово вмикає таку саму поведінку і в терміналі. Режим відстеження (`--follow`) передає рядки в конвеєр у міру їх надходження.

### Стандартний вивід {#standard-output}
Стандартний людиночитаний формат з опційним кольоровим підсвічуванням:

```
2024-01-01 10:00:00 [INFO] Application started
2024-01-01 10:00:01 [ERROR] Database connection failed
2024-01-01 10:00:02 [WARN] Retrying connection
```

### Вивід у форматі JSON {#json-output}
Структурований вивід для програмної обробки:

```json
{
  "target": "containers.app",
  "timestamp": "2024-01-01T10:00:00Z",
  "message": "Application started"
}
```

### Вивід із префіксами {#prefixed-output}
Вивід із кількох цілей з ідентифікацією цілі:

```
[app [docker]] 2024-01-01 10:00:00 Application started
[web-1 [ssh]] 2024-01-01 10:00:01 HTTP request processed
[api [k8s]] 2024-01-01 10:00:02 API call completed
```

## Завдання аналізу журналів {#log-analysis-tasks-1}

Створюйте власні завдання аналізу у своїй конфігурації:

```yaml
tasks:
  analyze-errors:
    description: Analyze error patterns in logs
    steps:
      - name: Count errors
        command: |
          grep -c "ERROR" "$LOG_PATH" || echo "0"
      - name: Find common errors
        command: |
          grep "ERROR" "$LOG_PATH" | sort | uniq -c | sort -nr | head -10
          
  performance-check:
    description: Check for performance issues
    steps:
      - name: Slow queries
        command: |
          grep -i "slow.*query" "$LOG_PATH" | wc -l
      - name: High memory usage
        command: |
          grep -i "memory.*high" "$LOG_PATH" | tail -5
```

## Міркування щодо продуктивності {#performance-considerations}

### Продуктивність потокової передачі {#streaming-performance}
- Використовуйте `--tail`, щоб обмежити початковий обсяг журналів
- Застосовуйте фільтри `--grep`, щоб зменшити обсяг виводу
- Розгляньте `--since` для запитів, обмежених у часі

### Операції з кількома цілями {#multi-target-operations}
- `--parallel` підвищує продуктивність при роботі з кількома цілями
- Затримка мережі впливає на продуктивність цілей SSH

### Великі файли журналів {#large-log-files}
- Потокова передача (`-f`) ефективніша за читання великих пакетів даних
- Фільтрація за часом (`--since`, `--until`) зменшує обсяг обробки
- Фільтрація через grep виконується на стороні джерела, коли це можливо

## Обробка помилок {#error-handling}

Типові сценарії помилок і способи їх усунення:

### Ціль не знайдено {#target-not-found}
```bash
Error: Target 'containers.missing' not found
Solution: Check target configuration in .xec/config.yaml
```

### Файл журналу не знайдено {#log-file-not-found}
```bash
Error: No such file: /var/log/missing.log
Solution: Verify log file path exists on target
```

### Доступ заборонено {#permission-denied}
```bash
Error: Permission denied: /var/log/secure
Solution: Ensure SSH user has read access to log files
```

### Контейнер не запущено {#container-not-running}
```bash
Error: Container 'app' is not running
Solution: Start container or check container name
```

## Міркування щодо безпеки {#security-considerations}

### Автентифікація SSH {#ssh-authentication}
- За можливості використовуйте автентифікацію за ключем SSH
- Уникайте автентифікації за паролем в автоматизації
- Налаштуйте належну перевірку ключів хоста SSH

### Вміст журналів {#log-content}
- Конфіденційні дані в журналах відображаються як є
- За потреби використовуйте `--grep` для фільтрації конфіденційної інформації
- Враховуйте політики ротації та зберігання журналів

### Доступ до файлів {#file-access}
- Користувачам SSH потрібен дозвіл на читання файлів журналів
- Журнали контейнерів доступні через демон Docker
- Журнали Kubernetes вимагають відповідних дозволів RBAC

## Пов’язані команди {#related-commands}

- [on](on.md) — виконання команд на хостах SSH
- [in](in.md) — виконання команд у контейнерах і подах  
- [copy](copy.md) — копіювання файлів між цілями
- [forward](forward.md) — переадресація портів

## Конфігурація {#configuration}

Задайте типові параметри команди у `.xec/config.yaml`:

```yaml
commands:
  logs:
    tail: 100              # Default number of lines
    timestamps: true       # Always show timestamps
    color: true           # Enable colors by default
    follow: false         # Default to batch mode
    prefix: false         # Disable prefixes by default
    since: null           # No default time filter
    grep: null            # No default pattern filter
```

## Коди виходу {#exit-codes}

- `0` — успіх
- `1` — загальна помилка (ціль не знайдено, файл недоступний)
- `2` — некоректні аргументи або параметри
- `3` — помилка конфігурації
- `4` — помилка мережі або з’єднання
- `5` — помилка обробки журналів

## Поради та найкращі практики {#tips-and-best-practices}

### Ефективний моніторинг журналів {#efficient-log-monitoring}
```bash
# Monitor critical services
xec logs containers.critical -f --grep "ERROR|FATAL" --timestamps

# Track deployment progress
xec logs pods.app -f --since 5m --grep "deploy|start|ready"

# Debug application issues
xec logs hosts.api /var/log/app.log --grep "exception" --context 5
```

### Робочі процеси аналізу журналів {#log-analysis-workflows}
```bash
# Error trend analysis
xec logs containers.* --since 1d --grep "ERROR" --json | jq -r '.timestamp' | sort | uniq -c

# Performance monitoring
xec logs pods.database --grep "slow.*query" --context 2 --since 1h

# Security monitoring
xec logs hosts.* /var/log/auth.log --grep "failed.*login" --timestamps
```

### Інтеграція з автоматизацією {#automation-integration}
```bash
# CI/CD log monitoring
xec logs pods.deployment -f --grep "DEPLOY" --json > deployment.log

# Health check automation
xec logs containers.healthcheck --tail 1 --grep "healthy" > /dev/null && echo "OK"

# Alert on errors
xec logs pods.critical --since 5m --grep "FATAL" && ./send-alert.sh
```
