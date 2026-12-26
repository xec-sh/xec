---
title: "logs"
description: "Просмотр и потоковая передача журналов с любой цели"
slug: "/ru/docs/commands/built-in/logs"
locale: "ru"
canonicalId: "commands/built-in/logs"
canonicalSha256: "4ccb14bc843ee153"
---

# logs {#logs}

Просмотр и потоковая передача журналов с локальной машины, SSH-хостов, контейнеров Docker и подов Kubernetes с расширенными возможностями фильтрации и анализа.

## Синтаксис {#synopsis}

```bash
xec logs [options] [target] [path]
xec l [options] [target] [path]  # Alias
```

## Описание {#description}

Команда `logs` обеспечивает единый просмотр и потоковую передачу журналов для всех типов целей в вашей среде Xec. Она поддерживает потоковый вывод в реальном времени, фильтрацию по шаблону, запросы за период времени и задачи анализа журналов. Если цель не указана, запускается интерактивный режим, помогающий выбрать цели и настроить параметры просмотра.

## Аргументы {#arguments}

- `[target]` — спецификация цели (необязательна в интерактивном режиме)
- `[path]` — путь к файлу журнала (обязателен для целей SSH и локальных целей, необязателен для контейнеров и подов)

### Формат цели {#target-format}

- `local` — локальная файловая система
- `hosts.name` — SSH-хост
- `containers.name` — контейнер Docker
- `pods.name` — под Kubernetes
- `containers.*` — все контейнеры (поддержка подстановочных знаков)
- `hosts.web-*` — сопоставление по шаблону

## Параметры {#options}

### Общие параметры {#common-options}

- `-o, --output <format>` — формат вывода: `text` (по умолчанию), `json`, `yaml`, `csv`
- `-c, --config <path>` — путь к файлу конфигурации

### Основные параметры {#general-options}

- `-p, --profile <profile>` — используемый профиль конфигурации
- `-v, --verbose` — включить подробный вывод с отладочной информацией
- `-q, --quiet` — подавить вывод прогресса и метаданных
- `--dry-run` — предварительный просмотр операций с журналами без выполнения

### Параметры просмотра журналов {#log-viewing-options}

- `-f, --follow` — следить за выводом журнала (потоковая передача новых строк в реальном времени)
- `-n, --tail <lines>` — количество строк, выводимых с конца (по умолчанию: 50)
- `--since <time>` — показать записи с указанного времени (например, `10m`, `1h`, `2d`)
- `--until <time>` — показать записи до указанного времени
- `-t, --timestamps` — показывать временные метки рядом со строками журнала
- `--previous` — показать журналы предыдущего экземпляра контейнера (только для Kubernetes)

### Параметры контейнеров и подов {#containerpod-specific-options}

- `--container <name>` — имя контейнера (для подов с несколькими контейнерами)

### Параметры фильтрации {#filtering-options}

- `-g, --grep <pattern>` — фильтрация журналов по регулярному выражению
- `-v, --invert` — инвертировать совпадение grep (исключить совпадающие строки)
- `-A, --after <lines>` — показать N строк после совпадения grep
- `-B, --before <lines>` — показать N строк до совпадения grep
- `-C, --context <lines>` — показать N строк до и после совпадения grep

### Параметры формата вывода {#output-format-options}

- `--no-color` — отключить цветной вывод уровней логирования
- `--json` — выводить журналы в формате JSON с метаданными
- `--prefix` — добавлять имя цели перед каждой строкой
- `--timestamps` — добавлять временные метки к строкам журнала

### Параметры работы с несколькими целями {#multi-target-options}

- `--parallel` — просматривать журналы с нескольких целей параллельно
- `--aggregate` — агрегировать журналы из нескольких источников (с сортировкой по времени)

### Интеграция с задачами {#task-integration}

- `--task <task>` — запустить задачу анализа журналов на полученных данных

## Примеры {#examples}

### Базовый просмотр журналов {#basic-log-viewing}

Просмотр последних записей журнала для разных типов целей:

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

### Потоковая передача журналов в реальном времени {#real-time-log-streaming}

Потоковый вывод новых записей с флагом `--follow`:

```bash
# Stream container logs
xec logs containers.app -f

# Stream with limited initial lines
xec logs hosts.web-1 /var/log/app.log -f --tail 20

# Stream from specific container in pod
xec logs pods.worker --container sidecar -f
```

### Фильтрация по времени {#time-based-filtering}

Фильтрация журналов по временному диапазону:

```bash
# Logs from last hour
xec logs containers.db --since 1h

# Logs from specific time range
xec logs hosts.api /var/log/app.log --since "2h ago" --until "1h ago"

# Recent logs with timestamps
xec logs pods.frontend --since 30m --timestamps
```

### Фильтрация по шаблону и поиск {#pattern-filtering-and-search}

Использование фильтрации в стиле grep для анализа журналов:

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

### Просмотр журналов с нескольких целей {#multi-target-log-viewing}

Одновременный просмотр журналов с нескольких целей:

```bash
# Parallel viewing with prefixes
xec logs containers.* --parallel --prefix

# Sequential viewing from pattern
xec logs hosts.web-* /var/log/nginx/error.log

# Mixed target types
xec logs "containers.app,hosts.backup" --parallel
```

Конечные параллельные и агрегированные чтения ожидают завершения каждого допущенного источника. Ошибка одного источника приводит к сбою команды, сохраняя вывод успешных источников. Отслеживание нескольких источников с `--parallel --follow` отменяет и завершает остальные потоки, если один из них завершается с ошибкой.

`--aggregate` сортирует конечный результат. Сочетание этого флага с `--follow` отклоняется ещё до установки соединения. Для живого вывода из нескольких источников используйте `--parallel --follow --prefix`. `--dry-run` показывает выбранные операции без открытия потоков журналов.

### Возможности контейнеров и подов {#container-and-pod-specific-features}

Использование возможностей, специфичных для контейнеров и подов:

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

### Форматирование вывода {#output-formatting}

Управление форматом и внешним видом вывода:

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

### Задачи анализа журналов {#log-analysis-tasks}

Запуск задач анализа на данных журналов:

```bash
# Run custom analysis task
xec logs hosts.web-* /var/log/access.log --task analyze-traffic

# Error analysis across containers
xec logs containers.* --task find-errors --since 1d

# Performance analysis with custom task
xec logs pods.database --task performance-check
```

### Интерактивный режим {#interactive-mode}

Использование интерактивного режима для пошагового выбора параметров просмотра:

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

### Расширенные сценарии использования {#advanced-use-cases}

Сложные операции и рабочие процессы работы с журналами:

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

## Конфигурация целей {#target-configuration}

Цели определяются из файла `.xec/config.yaml`:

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

## Форматы времени {#time-specifications}

Значения времени поддерживают несколько форматов:

### Относительное время {#relative-time}
- `5s`, `30s` — секунды
- `10m`, `45m` — минуты
- `2h`, `12h` — часы
- `1d`, `7d` — дни

### Абсолютное время {#absolute-time}
- `2024-01-01T10:00:00Z` — формат ISO 8601
- `2024-01-01 10:00:00` — стандартный формат
- `Jan 1 10:00` — формат Syslog

### Человекочитаемый формат {#human-friendly}
- `1h ago`, `30m ago` — относительные описания
- `yesterday`, `today` — ссылки на дни

## Фильтрация по шаблону журнала {#log-pattern-filtering}

Параметр `--grep` поддерживает полноценные регулярные выражения:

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

## Форматы вывода {#output-formats}

Когда stdout не является терминалом (конвейер, CI, `NO_COLOR`), выводятся только
строки журнала: без цвета, без спиннера, без баннера, а совпадения grep не
оборачиваются в ANSI-последовательности. `--no-color` включает такое же
поведение в терминале. В режиме отслеживания строки передаются в конвейер по
мере поступления.

### Стандартный вывод {#standard-output}
Человекочитаемый формат по умолчанию с необязательной раскраской:

```
2024-01-01 10:00:00 [INFO] Application started
2024-01-01 10:00:01 [ERROR] Database connection failed
2024-01-01 10:00:02 [WARN] Retrying connection
```

### Вывод в JSON {#json-output}
Структурированный вывод для программной обработки:

```json
{
  "target": "containers.app",
  "timestamp": "2024-01-01T10:00:00Z",
  "message": "Application started"
}
```

### Вывод с префиксами {#prefixed-output}
Вывод с нескольких целей с идентификатором цели:

```
[app [docker]] 2024-01-01 10:00:00 Application started
[web-1 [ssh]] 2024-01-01 10:00:01 HTTP request processed
[api [k8s]] 2024-01-01 10:00:02 API call completed
```

## Задачи анализа журналов {#log-analysis-tasks-1}

Создавайте собственные задачи анализа в конфигурации:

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

## Вопросы производительности {#performance-considerations}

### Производительность потоковой передачи {#streaming-performance}
- Используйте `--tail`, чтобы ограничить начальный объём журналов
- Применяйте фильтры `--grep` для сокращения вывода
- Используйте `--since` для запросов, ограниченных по времени

### Операции с несколькими целями {#multi-target-operations}
- `--parallel` повышает производительность при работе с несколькими целями
- Сетевая задержка влияет на скорость работы с SSH-целями

### Большие файлы журналов {#large-log-files}
- Потоковая передача (`-f`) эффективнее чтения больших объёмов целиком
- Фильтрация по времени (`--since`, `--until`) уменьшает объём обработки
- Фильтрация grep по возможности выполняется на стороне источника

## Обработка ошибок {#error-handling}

Типичные сценарии ошибок и способы их устранения:

### Цель не найдена {#target-not-found}
```bash
Error: Target 'containers.missing' not found
Solution: Check target configuration in .xec/config.yaml
```

### Файл журнала не найден {#log-file-not-found}
```bash
Error: No such file: /var/log/missing.log
Solution: Verify log file path exists on target
```

### Доступ запрещён {#permission-denied}
```bash
Error: Permission denied: /var/log/secure
Solution: Ensure SSH user has read access to log files
```

### Контейнер не запущен {#container-not-running}
```bash
Error: Container 'app' is not running
Solution: Start container or check container name
```

## Соображения безопасности {#security-considerations}

### Аутентификация SSH {#ssh-authentication}
- По возможности используйте аутентификацию по SSH-ключу
- Избегайте аутентификации по паролю в автоматизации
- Настройте корректную проверку ключей хоста SSH

### Содержимое журналов {#log-content}
- Конфиденциальные данные в журналах отображаются как есть
- При необходимости используйте `--grep` для фильтрации чувствительной информации
- Продумайте политики ротации и хранения журналов

### Доступ к файлам {#file-access}
- Пользователям SSH необходим доступ на чтение файлов журналов
- Журналы контейнеров доступны через демон Docker
- Журналы Kubernetes требуют соответствующих прав RBAC

## Связанные команды {#related-commands}

- [on](on.md) — выполнение команд на SSH-хостах
- [in](in.md) — выполнение команд в контейнерах и подах
- [copy](copy.md) — копирование файлов между целями
- [forward](forward.md) — проброс портов

## Конфигурация {#configuration}

Задайте значения по умолчанию для команды в `.xec/config.yaml`:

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

## Коды завершения {#exit-codes}

- `0` — успешное выполнение
- `1` — общая ошибка (цель не найдена, файл недоступен)
- `2` — неверные аргументы или параметры
- `3` — ошибка конфигурации
- `4` — ошибка сети или подключения
- `5` — ошибка обработки журналов

## Советы и рекомендации {#tips-and-best-practices}

### Эффективный мониторинг журналов {#efficient-log-monitoring}
```bash
# Monitor critical services
xec logs containers.critical -f --grep "ERROR|FATAL" --timestamps

# Track deployment progress
xec logs pods.app -f --since 5m --grep "deploy|start|ready"

# Debug application issues
xec logs hosts.api /var/log/app.log --grep "exception" --context 5
```

### Рабочие процессы анализа журналов {#log-analysis-workflows}
```bash
# Error trend analysis
xec logs containers.* --since 1d --grep "ERROR" --json | jq -r '.timestamp' | sort | uniq -c

# Performance monitoring
xec logs pods.database --grep "slow.*query" --context 2 --since 1h

# Security monitoring
xec logs hosts.* /var/log/auth.log --grep "failed.*login" --timestamps
```

### Интеграция в автоматизацию {#automation-integration}
```bash
# CI/CD log monitoring
xec logs pods.deployment -f --grep "DEPLOY" --json > deployment.log

# Health check automation
xec logs containers.healthcheck --tail 1 --grep "healthy" > /dev/null && echo "OK"

# Alert on errors
xec logs pods.critical --since 5m --grep "FATAL" && ./send-alert.sh
```
