---
title: "in"
description: "Виконання команд у контейнерах Docker або подах Kubernetes"
slug: "/uk/docs/commands/built-in/in"
locale: "uk"
canonicalId: "commands/built-in/in"
canonicalSha256: "d24a224d44294ded"
---

# in {#in}

Виконує команди всередині контейнерів Docker або подів Kubernetes.

## Синтаксис {#synopsis}

```bash
xec in [options] <target> [command...]
```

## Опис {#description}

Команда `in` виконує команди, скрипти або завдання всередині контейнерів Docker та подів Kubernetes. Вона надає уніфікований інтерфейс для виконання в різних середовищах контейнеризації.

## Аргументи {#arguments}

- `<target>` — цільовий контейнер або под (підтримує шаблони)
- `[command...]` — команда для виконання (необов'язково, за замовчуванням запускається інтерактивна оболонка)

### Шаблони цілей {#target-patterns}

- `containers.name` — конкретний контейнер Docker
- `pods.name` — конкретний под Kubernetes
- `containers.*` — усі контейнери Docker
- `pods.*` — усі поди Kubernetes
- `{containers.web,containers.api}` — кілька конкретних цілей

## Параметри {#options}

### Спільні параметри {#common-options}

- `-o, --output <format>` — формат виводу: `text` (за замовчуванням), `json`, `yaml`, `csv`
- `-c, --config <path>` — шлях до файлу конфігурації

### Загальні параметри {#general-options}

- `-p, --profile <profile>` — профіль конфігурації для використання
- `-i, --interactive` — інтерактивний режим (підключення до контейнера)
- `--task <task>` — виконати налаштоване завдання в цілі
- `--repl` — запустити сеанс REPL із доступним `$target`
- `-t, --timeout <duration>` — таймаут команди (наприклад, `30s`, `5m`)
- `-e, --env <key=value>` — змінні середовища (можна вказувати кілька разів)
- `-d, --cwd <path>` — робочий каталог у контейнері
- `-u, --user <user>` — користувач, від імені якого виконується команда
- `--parallel` — виконувати на кількох цілях паралельно
- `--max-concurrent <n>` — максимальна кількість одночасних виконань (за замовчуванням: 10)
- `--fail-fast` — зупинитися після першого збою в паралельному режимі
- `--max-failures <n>` — зупинитися після `n` збоїв або частки парку (`20%`)
- `-v, --verbose` — увімкнути докладний вивід
- `-q, --quiet` — приховати вивід
- `--dry-run` — попередній перегляд виконання без запуску

## Приклади {#examples}

### Базове виконання команд {#basic-command-execution}

Виконання простих команд у контейнерах:

```bash
# Execute in Docker container
xec in containers.app "ls -la"

# Execute in Kubernetes pod
xec in pods.webapp "date"

# Check running processes
xec in containers.db "ps aux"

# Run package manager commands
xec in containers.node "npm test"
```

### Інтерактивна оболонка {#interactive-shell}

Запуск інтерактивних сеансів оболонки:

```bash
# Interactive shell in container (default)
xec in containers.app

# Interactive shell with specific user
xec in -u root containers.web

# Interactive shell with custom working directory
xec in -d /app containers.api
```

### Виконання скриптів {#script-execution}

Запуск скриптів із контекстом контейнера:

```bash
# Execute TypeScript script
xec in containers.app ./scripts/deploy.ts

# Execute JavaScript file
xec in pods.worker ./migrate.js

# Script with $target context available
xec in containers.test ./test-runner.js
```

### Виконання завдань {#task-execution}

Запуск налаштованих завдань у контейнерах:

```bash
# Run test task
xec in containers.app --task test

# Run build task
xec in pods.builder --task build

# Run custom task
xec in containers.* --task migrate --parallel
```

### Режим REPL {#repl-mode}

Запуск REPL із контекстом контейнера:

```bash
# Start REPL with $target available
xec in containers.app --repl

# REPL for debugging
xec in pods.api --repl

# Access container filesystem in REPL
# > await $target`ls -la`
# > const config = await $target`cat /app/config.json`
```

### Виконання на кількох цілях {#multiple-target-execution}

Виконання на кількох цілях:

```bash
# Run on all containers
xec in containers.* "date"

# Parallel execution
xec in containers.* "npm test" --parallel

# Specific containers
xec in {containers.web,containers.api} "health-check"
```

### Змінні середовища {#environment-variables}

Налаштування змінних середовища для виконання:

```bash
# Single environment variable
xec in containers.app -e NODE_ENV=production "npm start"

# Multiple environment variables
xec in pods.worker -e DB_HOST=localhost -e DB_PORT=5432 "./run.sh"

# Override container defaults
xec in containers.test -e DEBUG=true "pytest"

# Forward a variable from this environment, the way `docker run -e` does
xec in containers.app -e AWS_REGION "aws s3 ls"
```

#### Значення зі сховища секретів {#values-from-the-secret-store}

`secret://name` зчитує значення зі сховища цієї машини та передає його через середовище віддаленого процесу:

```bash
xec secrets set pgpw            # prompts, or reads stdin when piped
xec in containers.app -e PGPASSWORD=secret://pgpw "psql -c '\\dt'"
```

Значення ніколи не потрапляє до командного рядка — ані в історію оболонки, ані в журнал, який повторює виклик, ані в `ps` на жодній із машин — і реєструється в маскувальнику до передачі, тож воно приховується у виводі, подіях та повідомленнях про помилки, навіть якщо сама команда його надрукує.

Посилання на ключ, якого не існує, завершується помилкою до запуску будь-чого й називає цей ключ, замість того щоб впасти посеред розгортання.

### Робочий каталог {#working-directory}

Встановлення робочого каталогу для команди:

```bash
# Change to specific directory
xec in containers.app -d /app/src "npm test"

# Run from project root
xec in pods.builder -d /workspace "make build"

# Temporary directory
xec in containers.temp -d /tmp "./cleanup.sh"
```

### Керування таймаутами {#timeout-control}

Налаштування таймаутів виконання:

```bash
# 30 second timeout
xec in containers.app -t 30s "npm test"

# 5 minute timeout
xec in pods.migration -t 5m "./migrate.js"

# 1 hour timeout for long tasks
xec in containers.backup -t 1h "./backup.sh"
```

### Контекст користувача {#user-context}

Запуск команд від імені конкретного користувача:

```bash
# Run as root
xec in -u root containers.app "apt-get update"

# Run as application user
xec in -u app containers.web "npm install"

# Run as numeric UID
xec in -u 1000 pods.worker "./script.sh"
```

## Типи цілей {#target-types}

### Контейнери Docker {#docker-containers}

Виконання в контейнерах Docker:

```bash
# Named container
xec in containers.myapp "ls"

# Container by ID
xec in containers.abc123 "date"

# All running containers
xec in containers.* "health-check" --parallel
```

### Поди Kubernetes {#kubernetes-pods}

Виконання в подах Kubernetes:

```bash
# Pod in default namespace
xec in pods.webapp "kubectl version"

# Pod with specific container
xec in pods.multi-container "date"
# (uses container from config)

# All pods matching pattern
xec in pods.worker-* "./process.sh" --parallel
```

## Розширене використання {#advanced-usage}

### Паралельне виконання {#parallel-execution}

Одночасний запуск команд на кількох цілях:

```bash
# Test all services
xec in containers.* --task test --parallel

# Deploy to multiple pods
xec in pods.app-* "./deploy.sh" --parallel

# Collect logs from all containers
xec in containers.* "tail -n 100 /var/log/app.log" --parallel
```

### Ланцюжки команд {#command-chaining}

Об'єднання кількох команд у ланцюжок:

```bash
# Multiple commands
xec in containers.app "cd /app && npm test && npm build"

# Pipe commands
xec in pods.processor "cat data.json | jq '.items[]' | wc -l"

# Conditional execution
xec in containers.db "pg_isready && psql -c 'SELECT 1'"
```

### Контекст скрипту {#script-context}

Скрипти мають доступ до контексту контейнера:

```javascript
// deploy.js
const output = await $target`npm run build`.text();
console.log(output);

await $target`cp -r dist/* /var/www/`;
```

### Інтерактивне тестування {#interactive-testing}

Використання інтерактивного режиму для налагодження:

```bash
# Debug container issues
xec in -i containers.broken

# Inspect pod filesystem
xec in -i pods.debug

# Test connectivity
xec in -i containers.network
```

## Конфігурація {#configuration}

Налаштування значень за замовчуванням у `.xec/config.yaml`:

```yaml
targets:
  containers:
    app:
      type: docker
      container: my-app
      workdir: /app
      user: node
      shell: /bin/bash
    
  pods:
    worker:
      type: k8s
      namespace: production
      pod: worker-deployment-abc123
      container: worker  # For multi-container pods

commands:
  in:
    timeout: "1m"
    parallel: false
    env:
      - NODE_ENV=production
```

## Особливості Docker {#docker-specific-features}

### Параметри Docker Exec {#docker-exec-options}

Команда трансформується у виклик `docker exec` з параметрами:

```bash
# Basic execution
xec in containers.app "ls"
# → docker exec app ls

# With user and workdir
xec in -u root -d /tmp containers.app "pwd"
# → docker exec -u root -w /tmp app pwd

# Interactive
xec in -i containers.app
# → docker exec -it app /bin/sh
```

### Стани контейнерів {#container-states}

- Контейнер має бути запущеним
- Використовуйте ім'я або ID контейнера
- Підтримується зіставлення імен за шаблонами

## Особливості Kubernetes {#kubernetes-specific-features}

### Параметри Kubectl Exec {#kubectl-exec-options}

Команда трансформується у виклик `kubectl exec` з параметрами:

```bash
# Basic execution
xec in pods.webapp "ls"
# → kubectl exec webapp -- ls

# With namespace (from config)
xec in pods.webapp "date"
# → kubectl exec -n production webapp -- date

# Specific container in pod
xec in pods.multi "ps"
# → kubectl exec multi -c app -- ps
```

### Вибір подів {#pod-selection}

- Под має перебувати в стані Running
- Простір імен береться з конфігурації
- Вибір контейнера для багатоконтейнерних подів

## Обробка помилок {#error-handling}

Команда обробляє поширені помилки:

- Контейнер або под не знайдено
- Контейнер не запущено
- Команду не знайдено в контейнері
- Відмовлено в доступі
- Перевищено таймаут

Використовуйте `-v, --verbose` для отримання докладної інформації про помилки.

## Міркування щодо продуктивності {#performance-considerations}

- Команди виконуються безпосередньо в контейнерах (без накладних витрат SSH)
- Паралельне виконання для кількох цілей
- Потокова обробка для великих обсягів виводу
- Ефективно для пакетних операцій

## Примітки щодо безпеки {#security-notes}

- Дотримуються права доступу користувача в контейнері
- Змінні середовища не записуються до журналу
- Для чутливих команд слід використовувати `--quiet`
- Інтерактивний режим для безпечного введення даних

## Усунення несправностей {#troubleshooting}

### Контейнер не знайдено {#container-not-found}

```bash
# List available containers
docker ps

# Check configuration
xec inspect containers
```

### Под не готовий {#pod-not-ready}

```bash
# Check pod status
kubectl get pods

# Wait for pod ready
kubectl wait --for=condition=ready pod/webapp
```

### Доступ заборонено {#permission-denied}

```bash
# Run as root
xec in -u root containers.app "chmod +x script.sh"

# Check container user
xec in containers.app "whoami"
```

## Пов'язані команди {#related-commands}

- [on](on.md) — виконання команд на SSH-хостах
- [run](run.md) — запуск скриптів і завдань
- [logs](logs.md) — перегляд журналів контейнерів і подів

## Вивід {#output}

`stdout` передає відповідь, а `stderr` — усе, що стосується процесу її отримання. За однієї цілі її `stdout` передається байт за байтом, тож `xec in app "cat /etc/hosts" > hosts` запише у файл саме його вміст і нічого зайвого. За кількох цілей однаковий вивід групується, щоб одразу було видно ту, що відрізняється. Власний `stderr` команди завжди потрапляє в `stderr`, навіть без `--verbose`.

`-o json` замінює все це одним документом — тієї самої структури, що формує [on](on.md), тож скрипт, який читає один вивід, прочитає й інший.

## Коди виходу {#exit-codes}

- `0` — усі цілі завершилися успішно
- Власний код виходу команди, якщо виконувалася рівно одна ціль і вона завершилася з ненульовим кодом — тож `xec in app "test -f /etc/passwd"` можна використовувати в умові `if`
- `1` — усе інше: недосяжна ціль, шаблон без збігів, збій кількох цілей без єдиного коду виходу для звітування
