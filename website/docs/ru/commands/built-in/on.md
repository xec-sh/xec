---
title: "on"
description: "Выполнение команд на SSH-хостах"
slug: "/ru/docs/commands/built-in/on"
locale: "ru"
canonicalId: "commands/built-in/on"
canonicalSha256: "aaf4263dad12af43"
---
# on {#on}

Выполнение команд на SSH-хостах.

## Синтаксис {#synopsis}

```bash
xec on [options] <hosts> [command...]
```

## Описание {#description}

Команда `on` выполняет команды, скрипты или задачи на удалённых SSH-хостах. Она обеспечивает унифицированное выполнение по SSH с поддержкой параллельных операций, сопоставления по шаблону и прямых SSH-подключений.

## Аргументы {#arguments}

- `<hosts>` — спецификация SSH-хостов (поддерживаются шаблоны)
- `[command...]` — выполняемая команда (необязательна для REPL и интерактивного режима)

### Спецификация хостов {#host-specification}

Хосты можно указывать следующим образом:
- `hosts.name` — настроенный SSH-хост
- `hosts.*` — все настроенные SSH-хосты
- `hosts.web-*` — сопоставление по шаблону
- `{hosts.web1,hosts.web2}` — несколько конкретных хостов
- `user@hostname` — прямое SSH-подключение
- `hostname` — прямое подключение (используется текущий пользователь)

## Параметры {#options}

### Общие параметры {#common-options}

- `-o, --output <format>` — формат вывода: `text` (по умолчанию), `json`, `yaml`, `csv`
- `-c, --config <path>` — путь к файлу конфигурации

### Основные параметры {#general-options}

- `-p, --profile <profile>` — используемый профиль конфигурации
- `-i, --interactive` — интерактивный режим для выбора хостов и параметров
- `--task <task>` — выполнение настроенной задачи на хостах
- `--repl` — запуск сеанса REPL с доступной переменной $target
- `-t, --timeout <duration>` — тайм-аут выполнения команды (например, 30s, 5m)
- `-e, --env <key=value>` — переменные окружения (можно указывать несколько раз)
- `-d, --cwd <path>` — рабочий каталог на удалённом хосте
- `-u, --user <user>` — пользователь, от имени которого выполняется команда (переопределяет конфигурацию)
- `--parallel` — параллельное выполнение на нескольких хостах
- `--max-concurrent <n>` — максимальное количество одновременных выполнений (по умолчанию: 10)
- `--fail-fast` — остановка при первом сбое в параллельном режиме
- `--max-failures <n>` — остановка после `n` сбоев или при достижении доли парка машин (`20%`)
- `-v, --verbose` — включение подробного вывода
- `-q, --quiet` — подавление вывода
- `--dry-run` — предварительный просмотр без фактического выполнения

## Примеры {#examples}

### Базовое выполнение команд {#basic-command-execution}

Выполнение простых команд на SSH-хостах:

```bash
# Single host
xec on hosts.web-1 "uptime"

# Multiple hosts with pattern
xec on hosts.web-* "df -h"

# All SSH hosts
xec on hosts.* "date"

# Direct SSH connection
xec on deploy@server.com "ls -la"
```

### Параллельное выполнение {#parallel-execution}

Одновременный запуск команд на нескольких хостах:

```bash
# Check service status on all web servers
xec on hosts.web-* "systemctl status nginx" --parallel

# Deploy to multiple servers
xec on hosts.app-* "./deploy.sh" --parallel --max-concurrent 5

# Stop on first failure
xec on hosts.* "npm test" --parallel --fail-fast

# Or tolerate a few: stop once a fifth of the fleet has failed
xec on hosts.* "./deploy.sh" --parallel --max-failures 20%
```

Одинаковый вывод группируется, поэтому вы сразу видите ту машину, результат которой отличается, вместо того чтобы искать её вручную:

```console
$ xec on hosts.web-* "cat /etc/os-release | head -1" --parallel
web-1, web-2, web-4, web-5
  PRETTY_NAME="Ubuntu 24.04.1 LTS"
web-3
  PRETTY_NAME="Ubuntu 22.04.5 LTS"
✓ 5/5 in 1.2s
```

Оба ограничения предотвращают *запуск* новых хостов. Уже запущенные хосты продолжают работу до завершения, чтобы их результаты были включены в отчёт, а не отброшены; каждый хост, который так и не был запущен, указывается отдельно.

### Выполнение скриптов {#script-execution}

Запуск скриптов в контексте SSH:

```bash
# Execute TypeScript script
xec on hosts.db-master ./scripts/backup.ts

# Execute JavaScript file
xec on hosts.worker ./migrate.js

# Script with $target context
xec on hosts.app ./deploy-script.js
```

### Выполнение задач {#task-execution}

Запуск настроенных задач на хостах:

```bash
# Run deploy task
xec on hosts.production --task deploy

# Run backup task on all databases
xec on hosts.db-* --task backup --parallel

# Run health check task
xec on hosts.* --task health-check
```

### Режим REPL {#repl-mode}

Запуск REPL в контексте SSH:

```bash
# Start REPL for single host
xec on hosts.dev --repl

# Access host in REPL
# > await $target`ls -la`
# > const mem = await $target`free -m`
```

### Интерактивный режим {#interactive-mode}

Использование интерактивных запросов для настройки параметров:

```bash
# Interactive host selection and execution
xec on --interactive

# Prompts for:
# - Host selection (single/multiple)
# - Execution type (command/script/task/REPL)
# - Execution options (parallel, timeout, etc.)
```

### Переменные окружения {#environment-variables}

Задание переменных окружения для удалённого выполнения:

```bash
# Single variable
xec on hosts.app -e NODE_ENV=production "node server.js"

# Multiple variables
xec on hosts.worker -e DB_HOST=localhost -e DB_PORT=5432 "./process.sh"

# Override PATH
xec on hosts.build -e PATH=/custom/bin:$PATH "which node"
```

### Рабочий каталог {#working-directory}

Задание удалённого рабочего каталога:

```bash
# Change to specific directory
xec on hosts.app -d /var/www/html "git pull"

# Run from user home
xec on hosts.backup -d ~ "./backup.sh"

# Temporary directory
xec on hosts.temp -d /tmp "rm -rf old-files-*"
```

### Управление тайм-аутами {#timeout-control}

Задание тайм-аутов выполнения:

```bash
# 30 second timeout
xec on hosts.test -t 30s "npm test"

# 5 minute timeout for longer operations
xec on hosts.build -t 5m "make all"

# 1 hour for backup operations
xec on hosts.backup -t 1h "./full-backup.sh"
```

### Переопределение пользователя {#user-override}

Выполнение от имени другого пользователя:

```bash
# Run as root
xec on hosts.app -u root "apt-get update"

# Run as deploy user
xec on hosts.production -u deploy "./deploy.sh"

# Override configured user
xec on hosts.db -u postgres "psql -c 'SELECT version()'"
```

## Расширенное использование {#advanced-usage}

### Сопоставление по шаблону {#pattern-matching}

Использование шаблонов для выбора нескольких хостов:

```bash
# Wildcard matching
xec on hosts.web-* "nginx -t"

# Brace expansion
xec on {hosts.web1,hosts.web2,hosts.db1} "uptime"

# All hosts
xec on hosts.* "uname -a"

# Complex patterns
xec on "hosts.{prod,staging}-web-*" "systemctl status"
```

### Прямые SSH-подключения {#direct-ssh-connections}

Подключение к хостам, не описанным в конфигурации:

```bash
# User@host format
xec on admin@192.168.1.100 "ls -la"

# Hostname only (uses current user)
xec on example.com "date"

# Multiple direct connections
xec on user@host1,user@host2 "uptime" --parallel
```

### Управление параллельным выполнением {#parallel-execution-control}

Тонкая настройка параллельного выполнения:

```bash
# Limited concurrency
xec on hosts.* "heavy-task.sh" --parallel --max-concurrent 3

# Fail fast on error
xec on hosts.prod-* "test.sh" --parallel --fail-fast

# Progress reporting
xec on hosts.* "backup.sh" --parallel -v
```

### Цепочки команд {#command-chaining}

Выполнение нескольких команд:

```bash
# Sequential commands
xec on hosts.app "cd /app && git pull && npm install && npm run build"

# Conditional execution
xec on hosts.db "pg_isready && pg_dump mydb > backup.sql"

# Pipe operations
xec on hosts.log "tail -f /var/log/app.log | grep ERROR"
```

### Контекст скрипта {#script-context}

Скрипты имеют доступ к контексту SSH:

```javascript
// deploy.js
const hostname = await $target`hostname`.text();
console.log(`Deploying to ${hostname}`);

await $target`cd /app && git pull`;
await $target`npm install`;
await $target`npm run build`;
```

## Конфигурация {#configuration}

Настройка SSH-хостов в `.xec/config.yaml`:

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.10
      username: deploy
      port: 22
      privateKey: ~/.ssh/id_rsa
    
    db-master:
      type: ssh
      host: db.example.com
      username: admin
      password: $SSH_PASSWORD  # From environment
      
    bastion:
      type: ssh
      host: bastion.example.com
      username: jump
      # SSH config for ProxyJump handled

commands:
  on:
    parallel: true
    maxConcurrent: 10
    timeout: "1m"
```

## Возможности SSH {#ssh-features}

### Параметры подключения {#connection-options}

Команда учитывает конфигурацию SSH:

```bash
# Uses SSH config file
xec on hosts.configured "date"

# Direct connection with defaults
xec on new-host.com "uptime"

# Connection pooling for efficiency
xec on hosts.* "quick-check" --parallel
```

### Аутентификация {#authentication}

Поддерживаются несколько способов аутентификации:
- SSH-ключи (предпочтительно)
- SSH-агент
- Аутентификация по паролю
- ProxyJump из конфигурации SSH

### Пулинг соединений {#connection-pooling}

Соединения объединяются в пул для повышения эффективности:
- Повторное использование существующих соединений
- Совместное использование соединений при параллельном выполнении команд
- Автоматическая очистка при завершении

## Обработка ошибок {#error-handling}

Команда корректно обрабатывает ошибки SSH:

- Отказ в подключении (Connection refused)
- Сбой аутентификации
- Хост недоступен
- Команда не найдена
- Отказ в доступе (Permission denied)
- Превышен тайм-аут

Используйте `-v, --verbose` для получения подробной информации об ошибках.

## Производительность {#performance-considerations}

- Пулинг соединений снижает накладные расходы
- Параллельное выполнение для работы с несколькими хостами
- Потоковая передача при большом объёме вывода
- Высокая эффективность при пакетных операциях

## Примечания по безопасности {#security-notes}

- SSH-ключи предпочтительнее паролей
- Пароли считываются из переменных окружения
- Конфиденциальные данные не записываются в журналы
- Учитывается файл known_hosts SSH

## Устранение неполадок {#troubleshooting}

### Проблемы с подключением {#connection-issues}

```bash
# Test SSH connection
ssh -v user@host

# Check SSH config
cat ~/.ssh/config

# Verify host key
ssh-keyscan hostname
```

### Проблемы с аутентификацией {#authentication-problems}

```bash
# Check SSH agent
ssh-add -l

# Test with specific key
xec on hosts.server "date"
# Check config for correct key path
```

### Проблемы с тайм-аутами {#timeout-issues}

```bash
# Increase timeout for slow connections
xec on hosts.remote -t 5m "long-running-task"

# Check network latency
ping hostname
```

## Связанные команды {#related-commands}

- [in](in.md) — выполнение в контейнерах и подах
- [run](run.md) — запуск скриптов и задач
- [forward](forward.md) — проброс портов SSH

## Вывод {#output}

Поток stdout передаёт сам результат; поток stderr содержит всё, что относится к процессу его получения. Индикация хода выполнения, предупреждения, ошибки отдельных хостов и итоговая сводка являются диагностическими сообщениями, поэтому команда `xec on web-1 "cat /etc/hosts" > hosts` запишет в файл только содержимое без лишнего вывода.

При выполнении на одном хосте его поток stdout передаётся побайтово — без обрезки и без префиксов. При выполнении на нескольких хостах вывод группируется, как показано выше, и сгруппированный отчёт сам по себе является результатом, поэтому он направляется в stdout.

Собственный поток stderr выполняемой команды всегда попадает в stderr. Для этого не требуется флаг `--verbose`.

Флаг `-o json` заменяет весь этот вывод одним документом:

```json
{
  "command": "uptime",
  "ok": false,
  "total": 3,
  "succeeded": 2,
  "failed": 1,
  "durationMs": 812,
  "targets": [
    { "target": "web-1", "ok": true, "exitCode": 0, "stdout": "…", "stderr": "", "durationMs": 210 }
  ],
  "skipped": []
}
```

Присутствуют все поля, включая пустые.

## Коды завершения {#exit-codes}

- `0` — выполнение успешно завершилось на всех хостах
- Собственный код завершения команды, если она запускалась ровно на одном хосте и завершилась с ненулевым кодом — благодаря этому конструкцию `xec on web-1 "test -f /etc/nginx.conf"` можно использовать в условии `if`
- `1` — всё остальное: недоступный хост, шаблон, которому не соответствует ни один хост, или сбой на нескольких хостах, когда невозможно вернуть единый код завершения
