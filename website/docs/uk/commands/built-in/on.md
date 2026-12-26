---
title: "on"
description: "Виконання команд на SSH-хостах"
slug: "/uk/docs/commands/built-in/on"
locale: "uk"
canonicalId: "commands/built-in/on"
canonicalSha256: "aaf4263dad12af43"
---

# on {#on}

Виконує команди на SSH-хостах.

## Синтаксис {#synopsis}

```bash
xec on [options] <hosts> [command...]
```

## Опис {#description}

Команда `on` виконує команди, скрипти або завдання на віддалених SSH-хостах. Вона забезпечує уніфіковане виконання через SSH із підтримкою паралельних операцій, зіставлення за шаблонами та прямих SSH-підключень.

## Аргументи {#arguments}

- `<hosts>` — специфікація SSH-хостів (підтримуються шаблони)
- `[command...]` — команда для виконання (необов'язкова для режиму REPL або інтерактивного режиму)

### Специфікація хостів {#host-specification}

Хости можна вказати так:
- `hosts.name` — налаштований SSH-хост
- `hosts.*` — усі налаштовані SSH-хости
- `hosts.web-*` — зіставлення за шаблоном
- `{hosts.web1,hosts.web2}` — кілька конкретних хостів
- `user@hostname` — пряме SSH-підключення
- `hostname` — пряме підключення (використовується поточний користувач)

## Параметри {#options}

### Загальні параметри форматування та конфігурації {#common-options}

- `-o, --output <format>` — формат виводу: `text` (за замовчуванням), `json`, `yaml`, `csv`
- `-c, --config <path>` — шлях до файлу конфігурації

### Основні параметри {#general-options}

- `-p, --profile <profile>` — профіль конфігурації, який потрібно використати
- `-i, --interactive` — інтерактивний режим для вибору хостів і параметрів
- `--task <task>` — виконати налаштоване завдання на хостах
- `--repl` — запустити сеанс REPL із доступною змінною $target
- `-t, --timeout <duration>` — тайм-аут команди (наприклад, 30s, 5m)
- `-e, --env <key=value>` — змінні середовища (можна вказувати кілька разів)
- `-d, --cwd <path>` — робочий каталог на віддаленому хості
- `-u, --user <user>` — користувач, від імені якого виконується команда (перевизначає конфігурацію)
- `--parallel` — виконувати на кількох хостах паралельно
- `--max-concurrent <n>` — максимальна кількість одночасних виконань (за замовчуванням: 10)
- `--fail-fast` — зупинитися після першого збою в паралельному режимі
- `--max-failures <n>` — зупинитися після `n` збоїв або частки парку хостів (`20%`)
- `-v, --verbose` — увімкнути докладний вивід
- `-q, --quiet` — приглушити вивід
- `--dry-run` — попередній перегляд виконання без фактичного запуску

## Приклади {#examples}

### Базове виконання команд {#basic-command-execution}

Виконання простих команд на SSH-хостах:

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

### Паралельне виконання {#parallel-execution}

Одночасний запуск команд на кількох хостах:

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

Однаковий вивід групується, тому ви одразу бачите саме той хост, результат якого відрізняється, а не шукаєте його вручну:

```console
$ xec on hosts.web-* "cat /etc/os-release | head -1" --parallel
web-1, web-2, web-4, web-5
  PRETTY_NAME="Ubuntu 24.04.1 LTS"
web-3
  PRETTY_NAME="Ubuntu 22.04.5 LTS"
✓ 5/5 in 1.2s
```

Обидва обмеження зупиняють *запуск* на нових хостах. Хостам, де виконання вже триває, дозволяється завершити роботу, тому їхні результати включаються до звіту, а не відкидаються; кожен хост, на якому запуск так і не відбувся, зазначається поіменно.

### Виконання скриптів {#script-execution}

Запуск скриптів із SSH-контекстом:

```bash
# Execute TypeScript script
xec on hosts.db-master ./scripts/backup.ts

# Execute JavaScript file
xec on hosts.worker ./migrate.js

# Script with $target context
xec on hosts.app ./deploy-script.js
```

### Виконання завдань {#task-execution}

Запуск налаштованих завдань на хостах:

```bash
# Run deploy task
xec on hosts.production --task deploy

# Run backup task on all databases
xec on hosts.db-* --task backup --parallel

# Run health check task
xec on hosts.* --task health-check
```

### Режим REPL {#repl-mode}

Запуск REPL із SSH-контекстом:

```bash
# Start REPL for single host
xec on hosts.dev --repl

# Access host in REPL
# > await $target`ls -la`
# > const mem = await $target`free -m`
```

### Інтерактивний режим {#interactive-mode}

Використання інтерактивних підказок для налаштування параметрів:

```bash
# Interactive host selection and execution
xec on --interactive

# Prompts for:
# - Host selection (single/multiple)
# - Execution type (command/script/task/REPL)
# - Execution options (parallel, timeout, etc.)
```

### Змінні середовища {#environment-variables}

Налаштування змінних середовища для віддаленого виконання:

```bash
# Single variable
xec on hosts.app -e NODE_ENV=production "node server.js"

# Multiple variables
xec on hosts.worker -e DB_HOST=localhost -e DB_PORT=5432 "./process.sh"

# Override PATH
xec on hosts.build -e PATH=/custom/bin:$PATH "which node"
```

### Робочий каталог {#working-directory}

Встановлення віддаленого робочого каталогу:

```bash
# Change to specific directory
xec on hosts.app -d /var/www/html "git pull"

# Run from user home
xec on hosts.backup -d ~ "./backup.sh"

# Temporary directory
xec on hosts.temp -d /tmp "rm -rf old-files-*"
```

### Керування тайм-аутом {#timeout-control}

Встановлення тайм-аутів виконання:

```bash
# 30 second timeout
xec on hosts.test -t 30s "npm test"

# 5 minute timeout for longer operations
xec on hosts.build -t 5m "make all"

# 1 hour for backup operations
xec on hosts.backup -t 1h "./full-backup.sh"
```

### Перевизначення користувача {#user-override}

Виконання від імені іншого користувача:

```bash
# Run as root
xec on hosts.app -u root "apt-get update"

# Run as deploy user
xec on hosts.production -u deploy "./deploy.sh"

# Override configured user
xec on hosts.db -u postgres "psql -c 'SELECT version()'"
```

## Розширене використання {#advanced-usage}

### Зіставлення за шаблонами {#pattern-matching}

Використання шаблонів для вибору кількох хостів:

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

### Прямі SSH-підключення {#direct-ssh-connections}

Підключення до хостів, не зазначених у конфігурації:

```bash
# User@host format
xec on admin@192.168.1.100 "ls -la"

# Hostname only (uses current user)
xec on example.com "date"

# Multiple direct connections
xec on user@host1,user@host2 "uptime" --parallel
```

### Керування паралельним виконанням {#parallel-execution-control}

Тонке налаштування паралельного виконання:

```bash
# Limited concurrency
xec on hosts.* "heavy-task.sh" --parallel --max-concurrent 3

# Fail fast on error
xec on hosts.prod-* "test.sh" --parallel --fail-fast

# Progress reporting
xec on hosts.* "backup.sh" --parallel -v
```

### Ланцюжки команд {#command-chaining}

Виконання кількох команд послідовно:

```bash
# Sequential commands
xec on hosts.app "cd /app && git pull && npm install && npm run build"

# Conditional execution
xec on hosts.db "pg_isready && pg_dump mydb > backup.sql"

# Pipe operations
xec on hosts.log "tail -f /var/log/app.log | grep ERROR"
```

### Контекст скрипту {#script-context}

Скрипти мають доступ до SSH-контексту:

```javascript
// deploy.js
const hostname = await $target`hostname`.text();
console.log(`Deploying to ${hostname}`);

await $target`cd /app && git pull`;
await $target`npm install`;
await $target`npm run build`;
```

## Конфігурація {#configuration}

Налаштування SSH-хостів у `.xec/config.yaml`:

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

## Можливості SSH {#ssh-features}

### Параметри підключення {#connection-options}

Команда враховує конфігурацію SSH:

```bash
# Uses SSH config file
xec on hosts.configured "date"

# Direct connection with defaults
xec on new-host.com "uptime"

# Connection pooling for efficiency
xec on hosts.* "quick-check" --parallel
```

### Автентифікація {#authentication}

Підтримуються кілька методів автентифікації:
- SSH-ключі (рекомендовано)
- SSH-агент
- автентифікація за паролем
- ProxyJump із конфігурації SSH

### Пул з'єднань {#connection-pooling}

З'єднання об'єднуються в пул для підвищення ефективності:
- повторне використання наявних з'єднань;
- спільне використання з'єднань паралельними командами;
- автоматичне очищення під час завершення роботи.

## Обробка помилок {#error-handling}

Команда коректно обробляє помилки SSH:

- відмова в підключенні;
- помилка автентифікації;
- хост недосяжний;
- команду не знайдено;
- відмовлено в доступі;
- перевищено тайм-аут.

Використовуйте `-v, --verbose` для отримання докладної інформації про помилку.

## Зауваження щодо продуктивності {#performance-considerations}

- Пул з'єднань зменшує накладні витрати
- Паралельне виконання для кількох хостів
- Потокова передача для великого виводу
- Висока ефективність для пакетних операцій

## Зауваження щодо безпеки {#security-notes}

- Перевага надається SSH-ключам замість паролів
- Паролі зчитуються зі змінних середовища
- Чутливі дані не записуються до журналів
- Враховується файл SSH known_hosts

## Усунення несправностей {#troubleshooting}

### Проблеми з підключенням {#connection-issues}

```bash
# Test SSH connection
ssh -v user@host

# Check SSH config
cat ~/.ssh/config

# Verify host key
ssh-keyscan hostname
```

### Проблеми з автентифікацією {#authentication-problems}

```bash
# Check SSH agent
ssh-add -l

# Test with specific key
xec on hosts.server "date"
# Check config for correct key path
```

### Проблеми з тайм-аутами {#timeout-issues}

```bash
# Increase timeout for slow connections
xec on hosts.remote -t 5m "long-running-task"

# Check network latency
ping hostname
```

## Пов'язані команди {#related-commands}

- [in](in.md) — виконання в контейнерах і подах
- [run](run.md) — запуск скриптів і завдань
- [forward](forward.md) — переадресація портів SSH

## Вивід {#output}

Потік stdout передає власне результат; stderr містить усе, що стосується процесу його отримання. Прогрес, попередження, збої на окремих хостах і підсумкова статистика є діагностикою, тому команда `xec on web-1 "cat /etc/hosts" > hosts` запише у файл вміст /etc/hosts і нічого зайвого.

Для одного хоста його stdout передається побайтово — без обрізання пробілів і без префіксів. Для кількох хостів вивід групується, як показано вище, і сам згрупований звіт є результатом, тому він спрямовується в stdout.

Власний stderr команди завжди потрапляє в stderr. Для цього не потрібен прапорець `--verbose`.

Прапорець `-o json` замінює весь такий вивід єдиним документом:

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

Усі поля присутні завжди, включно з порожніми.

## Коди завершення {#exit-codes}

- `0` — виконання завершилося успішно на кожному хості.
- Власний код завершення команди, якщо запуск виконувався рівно на одному хості й завершився з ненульовим кодом — завдяки чому `xec on web-1 "test -f /etc/nginx.conf"` можна використовувати в умові `if`.
- `1` — усе інше: недосяжний хост, шаблон, якому не відповідає жоден хост, або збій на кількох хостах без єдиного коду завершення, який можна повідомити.
