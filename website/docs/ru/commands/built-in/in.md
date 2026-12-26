---
title: "in"
description: "Выполнение команд в контейнерах Docker или подах Kubernetes"
slug: "/ru/docs/commands/built-in/in"
locale: "ru"
canonicalId: "commands/built-in/in"
canonicalSha256: "d24a224d44294ded"
---

# in {#in}

Выполнение команд внутри контейнеров Docker или подов Kubernetes.

## Синтаксис {#synopsis}

```bash
xec in [options] <target> [command...]
```

## Описание {#description}

Команда `in` выполняет команды, скрипты или задачи внутри контейнеров Docker и подов Kubernetes. Она предоставляет единый интерфейс для выполнения в контейнерах независимо от используемой среды выполнения.

## Аргументы {#arguments}

- `<target>` — целевой контейнер или под (поддерживает шаблоны)
- `[command...]` — команда для выполнения (необязательно; по умолчанию запускается интерактивная оболочка)

### Шаблоны целей {#target-patterns}

- `containers.name` — конкретный контейнер Docker
- `pods.name` — конкретный под Kubernetes
- `containers.*` — все контейнеры Docker
- `pods.*` — все поды Kubernetes
- `{containers.web,containers.api}` — несколько конкретных целей

## Параметры {#options}

### Общие параметры {#common-options}

- `-o, --output <format>` — формат вывода: `text` (по умолчанию), `json`, `yaml`, `csv`
- `-c, --config <path>` — путь к файлу конфигурации

### Основные параметры {#general-options}

- `-p, --profile <profile>` — используемый профиль конфигурации
- `-i, --interactive` — интерактивный режим (подключение к контейнеру)
- `--task <task>` — выполнить настроенную задачу на цели
- `--repl` — запустить сессию REPL с доступным `$target`
- `-t, --timeout <duration>` — таймаут команды (например, `30s`, `5m`)
- `-e, --env <key=value>` — переменные окружения (можно указывать несколько раз)
- `-d, --cwd <path>` — рабочая директория в контейнере
- `-u, --user <user>` — пользователь, от имени которого выполняется команда
- `--parallel` — выполнять на нескольких целях параллельно
- `--max-concurrent <n>` — максимальное число одновременных выполнений (по умолчанию: `10`)
- `--fail-fast` — остановиться при первой ошибке в параллельном режиме
- `--max-failures <n>` — остановиться после `n` ошибок или доли от парка целей (`20%`)
- `-v, --verbose` — включить подробный вывод
- `-q, --quiet` — подавить вывод
- `--dry-run` — предварительный просмотр выполнения без фактического запуска

## Примеры {#examples}

### Базовое выполнение команд {#basic-command-execution}

Выполнение простых команд в контейнерах:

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

### Интерактивная оболочка {#interactive-shell}

Запуск сессий интерактивной оболочки:

```bash
# Interactive shell in container (default)
xec in containers.app

# Interactive shell with specific user
xec in -u root containers.web

# Interactive shell with custom working directory
xec in -d /app containers.api
```

### Выполнение скриптов {#script-execution}

Запуск скриптов в контексте контейнера:

```bash
# Execute TypeScript script
xec in containers.app ./scripts/deploy.ts

# Execute JavaScript file
xec in pods.worker ./migrate.js

# Script with $target context available
xec in containers.test ./test-runner.js
```

### Выполнение задач {#task-execution}

Запуск настроенных задач в контейнерах:

```bash
# Run test task
xec in containers.app --task test

# Run build task
xec in pods.builder --task build

# Run custom task
xec in containers.* --task migrate --parallel
```

### Режим REPL {#repl-mode}

Запуск REPL с контекстом контейнера:

```bash
# Start REPL with $target available
xec in containers.app --repl

# REPL for debugging
xec in pods.api --repl

# Access container filesystem in REPL
# > await $target`ls -la`
# > const config = await $target`cat /app/config.json`
```

### Выполнение на нескольких целях {#multiple-target-execution}

Выполнение на нескольких целях:

```bash
# Run on all containers
xec in containers.* "date"

# Parallel execution
xec in containers.* "npm test" --parallel

# Specific containers
xec in {containers.web,containers.api} "health-check"
```

### Переменные окружения {#environment-variables}

Задание переменных окружения для выполнения:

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

#### Значения из хранилища секретов {#values-from-the-secret-store}

`secret://name` считывает значение из хранилища этой машины и передаёт его в окружение удалённого процесса:

```bash
xec secrets set pgpw            # prompts, or reads stdin when piped
xec in containers.app -e PGPASSWORD=secret://pgpw "psql -c '\\dt'"
```

Значение никогда не попадает в командную строку — ни в историю оболочки, ни в лог, повторяющий вызов, ни в вывод `ps` на любой из машин — и регистрируется в механизме маскирования до отправки, поэтому оно скрывается в выводе, событиях и сообщениях об ошибках, даже если команда выведет его в консоль.

Ссылка на ключ, которого нет в хранилище, вызывает ошибку ещё до запуска чего-либо где-либо, с указанием имени ключа, а не на полпути развёртывания.

### Рабочая директория {#working-directory}

Задание рабочей директории для команды:

```bash
# Change to specific directory
xec in containers.app -d /app/src "npm test"

# Run from project root
xec in pods.builder -d /workspace "make build"

# Temporary directory
xec in containers.temp -d /tmp "./cleanup.sh"
```

### Управление таймаутами {#timeout-control}

Задание таймаутов выполнения:

```bash
# 30 second timeout
xec in containers.app -t 30s "npm test"

# 5 minute timeout
xec in pods.migration -t 5m "./migrate.js"

# 1 hour timeout for long tasks
xec in containers.backup -t 1h "./backup.sh"
```

### Контекст пользователя {#user-context}

Запуск команд от имени определённого пользователя:

```bash
# Run as root
xec in -u root containers.app "apt-get update"

# Run as application user
xec in -u app containers.web "npm install"

# Run as numeric UID
xec in -u 1000 pods.worker "./script.sh"
```

## Типы целей {#target-types}

### Контейнеры Docker {#docker-containers}

Выполнение в контейнерах Docker:

```bash
# Named container
xec in containers.myapp "ls"

# Container by ID
xec in containers.abc123 "date"

# All running containers
xec in containers.* "health-check" --parallel
```

### Поды Kubernetes {#kubernetes-pods}

Выполнение в подах Kubernetes:

```bash
# Pod in default namespace
xec in pods.webapp "kubectl version"

# Pod with specific container
xec in pods.multi-container "date"
# (uses container from config)

# All pods matching pattern
xec in pods.worker-* "./process.sh" --parallel
```

## Продвинутое использование {#advanced-usage}

### Параллельное выполнение {#parallel-execution}

Одновременный запуск команд на нескольких целях:

```bash
# Test all services
xec in containers.* --task test --parallel

# Deploy to multiple pods
xec in pods.app-* "./deploy.sh" --parallel

# Collect logs from all containers
xec in containers.* "tail -n 100 /var/log/app.log" --parallel
```

### Цепочки команд {#command-chaining}

Выполнение нескольких команд цепочкой:

```bash
# Multiple commands
xec in containers.app "cd /app && npm test && npm build"

# Pipe commands
xec in pods.processor "cat data.json | jq '.items[]' | wc -l"

# Conditional execution
xec in containers.db "pg_isready && psql -c 'SELECT 1'"
```

### Контекст скрипта {#script-context}

Скрипты имеют доступ к контексту контейнера:

```javascript
// deploy.js
const output = await $target`npm run build`.text();
console.log(output);

await $target`cp -r dist/* /var/www/`;
```

### Интерактивное тестирование {#interactive-testing}

Использование интерактивного режима для отладки:

```bash
# Debug container issues
xec in -i containers.broken

# Inspect pod filesystem
xec in -i pods.debug

# Test connectivity
xec in -i containers.network
```

## Конфигурация {#configuration}

Настройте значения по умолчанию в `.xec/config.yaml`:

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

## Особенности работы с Docker {#docker-specific-features}

### Параметры Docker Exec {#docker-exec-options}

Команда транслируется в `docker exec` с параметрами:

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

### Состояния контейнера {#container-states}

- Контейнер должен быть запущен
- Используйте имя или ID контейнера
- Поддерживается сопоставление имён по шаблону

## Особенности работы с Kubernetes {#kubernetes-specific-features}

### Параметры Kubectl Exec {#kubectl-exec-options}

Команда транслируется в `kubectl exec` с параметрами:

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

### Выбор пода {#pod-selection}

- Под должен находиться в состоянии Running
- Пространство имён (namespace) берётся из конфигурации
- Выбор контейнера для многоконтейнерных подов

## Обработка ошибок {#error-handling}

Команда обрабатывает распространённые ошибки:

- Контейнер или под не найден
- Контейнер не запущен
- Команда не найдена в контейнере
- Доступ запрещён
- Превышен таймаут

Используйте `-v, --verbose` для получения подробной информации об ошибке.

## Вопросы производительности {#performance-considerations}

- Команды выполняются напрямую в контейнерах (без накладных расходов SSH)
- Параллельное выполнение для нескольких целей
- Потоковая обработка больших объёмов вывода
- Высокая эффективность для пакетных операций

## Замечания по безопасности {#security-notes}

- Соблюдает права доступа пользователя контейнера
- Переменные окружения не записываются в логи
- Для конфиденциальных команд следует использовать `--quiet`
- Интерактивный режим для безопасного ввода

## Устранение неполадок {#troubleshooting}

### Контейнер не найден {#container-not-found}

```bash
# List available containers
docker ps

# Check configuration
xec inspect containers
```

### Под не готов {#pod-not-ready}

```bash
# Check pod status
kubectl get pods

# Wait for pod ready
kubectl wait --for=condition=ready pod/webapp
```

### Доступ запрещён {#permission-denied}

```bash
# Run as root
xec in -u root containers.app "chmod +x script.sh"

# Check container user
xec in containers.app "whoami"
```

## Связанные команды {#related-commands}

- [on](on.md) — выполнение команд на SSH-хостах
- [run](run.md) — запуск скриптов и задач
- [logs](logs.md) — просмотр логов контейнеров и подов

## Вывод {#output}

`stdout` передаёт результат работы; `stderr` содержит всё, что относится к процессу его получения. При работе с одной целью её `stdout` передаётся байт в байт, поэтому `xec in app "cat /etc/hosts" > hosts` запишет в файл только его содержимое и ничего лишнего. При нескольких целях одинаковый вывод группируется, чтобы расхождения сразу были видны. Собственный `stderr` команды всегда попадает в `stderr` без необходимости указывать `--verbose`.

`-o json` заменяет весь вывод единым документом — того же формата, который формирует [on](on.md), поэтому скрипт, читающий один вывод, прочитает и другой.

## Коды завершения {#exit-codes}

- `0` — все цели завершились успешно
- Код завершения самой команды, если выполнялась ровно одна цель и она завершилась с ненулевым кодом — благодаря этому `xec in app "test -f /etc/passwd"` можно использовать в условии `if`
- `1` — всё остальное: цель, к которой не удалось подключиться, шаблон, не совпавший ни с одной целью, или ошибка нескольких целей без единого кода завершения
