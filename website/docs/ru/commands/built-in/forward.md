---
title: "Команда forward"
description: "Проброс портов с удалённых целей на локальную машину"
slug: "/ru/docs/commands/built-in/forward"
locale: "ru"
canonicalId: "commands/built-in/forward"
canonicalSha256: "89cb639e31cc7713"
---

# Команда forward {#forward}

Проброс портов между локальной системой и удалёнными целями (SSH-хостами, контейнерами Docker и подами Kubernetes).

## Синопсис {#synopsis}

```bash
xec forward [options] <target> <port-mapping>
xec fwd [options] <target> <port-mapping>  # Alias
```

## Описание {#description}

Команда `forward` создаёт туннели для проброса портов между вашей локальной машиной и удалёнными целями. Она поддерживает проброс портов по SSH, отображение портов контейнеров Docker и проброс портов подов Kubernetes.

## Аргументы {#arguments}

- `<target>` — цель, от которой выполняется проброс (SSH-хост, контейнер Docker или под Kubernetes)
- `<port-mapping>` — спецификация сопоставления портов (см. «Формат сопоставления портов» ниже)

### Формат сопоставления портов {#port-mapping-format}

Сопоставление портов можно задавать следующими способами:
- `PORT` — проброс того же номера порта (local:PORT → remote:PORT)
- `LOCAL:REMOTE` — проброс локального порта на другой удалённый порт
- `0:REMOTE` — автоматический выбор свободного локального порта
- `PORT1,PORT2` — проброс нескольких портов (через запятую)
- `LOCAL1:REMOTE1,LOCAL2:REMOTE2` — несколько пользовательских сопоставлений

## Опции {#options}

### Общие опции {#common-options}

- `-o, --output <format>` — формат вывода: `text` (по умолчанию), `json`, `yaml`, `csv`
- `-c, --config <path>` — путь к файлу конфигурации

### Основные опции {#general-options}

- `-p, --profile <profile>` — используемый профиль конфигурации
- `-i, --interactive` — интерактивный режим настройки проброса портов
- `-b, --bind <address>` — локальный адрес привязки (по умолчанию: 127.0.0.1)
- `-r, --reverse` — обратный проброс портов (с удалённой машины на локальную) — только для SSH-целей
- `--background` — запуск проброса портов в фоновом режиме
- `-v, --verbose` — подробный вывод
- `-q, --quiet` — подавление вывода
- `--dry-run` — предварительный просмотр параметров проброса без установки соединения

## Примеры {#examples}

### Базовый проброс портов {#basic-port-forwarding}

Проброс портов распространённых сервисов:

```bash
# Forward PostgreSQL from SSH host
xec forward hosts.db 5432

# Forward MySQL from Docker container
xec forward containers.mysql 3306

# Forward Redis from Kubernetes pod
xec forward pods.redis 6379
```

### Пользовательское сопоставление портов {#custom-port-mapping}

Сопоставление с другими локальными портами:

```bash
# Forward remote port 80 to local port 8080
xec forward pods.webapp 8080:80

# Forward remote PostgreSQL to local port 15432
xec forward hosts.database 15432:5432

# Forward multiple services
xec forward hosts.server 8080:80,8443:443
```

### Автоматический выбор порта {#auto-port-selection}

Позволяет Xec самостоятельно выбрать свободные локальные порты:

```bash
# Auto-select local port for remote service
xec forward hosts.api 0:3000

# Auto-select for multiple ports
xec forward containers.app 0:8080,0:9090
```

### Различные адреса привязки {#different-bind-addresses}

Управление локальным адресом привязки:

```bash
# Bind to all interfaces (accessible from network)
xec forward --bind 0.0.0.0 hosts.web 8080:80

# Bind to specific interface
xec forward --bind 192.168.1.100 containers.api 3000

# Default: localhost only (127.0.0.1)
xec forward hosts.db 5432
```

### Фоновый режим {#background-mode}

Запуск проброса портов в фоновом режиме:

```bash
# Start forwarding in background
xec forward --background pods.service 8080

# Multiple background forwards
xec forward --background hosts.db 5432
xec forward --background hosts.cache 6379
```

### Интерактивный режим {#interactive-mode}

Использование интерактивных подсказок для настройки:

```bash
# Interactive setup
xec forward -i

# Prompts for:
# - Target type (SSH/Docker/Kubernetes)
# - Specific target selection
# - Remote port
# - Local port configuration
# - Additional options
```

## Типы целей {#target-types}

### Хосты SSH {#ssh-hosts}

Проброс портов через SSH-туннели:

```bash
# Basic SSH forwarding
xec forward hosts.prod 3000

# Multiple SSH forwards
xec forward hosts.gateway 80,443,3306

# Custom SSH host configuration
xec forward hosts.bastion 22222:22
```

### Контейнеры Docker {#docker-containers}

Проброс портов из контейнеров Docker:

```bash
# Forward from running container
xec forward containers.webapp 8080

# Forward multiple container ports
xec forward containers.stack 3000,3001,3002

# Uses Docker networking internally
xec forward containers.db 27017
```

### Поды Kubernetes {#kubernetes-pods}

Проброс портов из подов Kubernetes:

```bash
# Forward from pod
xec forward pods.frontend 3000

# Forward with namespace (from config)
xec forward pods.backend 8080

# Multiple pod ports
xec forward pods.monitoring 9090,9093,3000
```

## Продвинутое использование {#advanced-usage}

### Проброс нескольких портов {#multiple-port-forwarding}

Одновременный проброс нескольких портов:

```bash
# Forward web and API ports
xec forward hosts.server 80,443,3000,8080

# Different local/remote mappings
xec forward containers.stack 8080:80,8443:443,13306:3306

# Mix auto and fixed ports
xec forward pods.services 0:9090,8080:8080,0:3000
```

### Цепочки туннелей {#tunnel-chains}

Создание сложных сценариев проброса:

```bash
# Forward through jump host (configured in SSH)
xec forward hosts.internal-db 5432

# Access container through SSH tunnel
xec forward hosts.docker-host 8080:80

# Kubernetes through bastion
xec forward hosts.k8s-bastion 6443:6443
```

### Обнаружение сервисов {#service-discovery}

Использование совместно с паттернами обнаружения сервисов:

```bash
# Forward all database ports
xec forward hosts.db 5432,6379,27017

# Forward monitoring stack
xec forward pods.monitoring 3000,9090,9093,8086

# Forward development services
xec forward containers.dev 3000,3001,4200,8080
```

## Конфигурация {#configuration}

Задание параметров проброса по умолчанию в `.xec/config.yaml`:

```yaml
targets:
  hosts:
    database:
      type: ssh
      host: db.internal
      username: deploy
      # SSH config for tunneling
      localForward:
        - 5432:localhost:5432
        - 6379:localhost:6379

commands:
  forward:
    bind: "127.0.0.1"
    background: false
```

## Сетевая безопасность {#network-security}

### Безопасность адреса привязки {#bind-address-security}

- `127.0.0.1` (по умолчанию) — доступ только с локальной машины
- `0.0.0.0` — доступ по сети (используйте с осторожностью)
- Конкретный IP-адрес — привязка к определённому сетевому интерфейсу

### Настройка межсетевого экрана {#firewall-considerations}

```bash
# Local-only (safe default)
xec forward hosts.db 5432

# Network accessible (requires firewall rules)
xec forward --bind 0.0.0.0 hosts.api 8080

# Check local port usage
netstat -an | grep LISTEN
```

## Устранение неполадок {#troubleshooting}

### Частые проблемы {#common-issues}

**Порт уже занят:**
```bash
# Use different local port
xec forward hosts.service 18080:8080

# Or auto-select
xec forward hosts.service 0:8080
```

**Доступ запрещён (порты < 1024):**
```bash
# Use higher local port
xec forward hosts.web 8080:80

# Or use sudo (not recommended)
sudo xec forward hosts.web 80
```

**Соединение отклонено:**
- Убедитесь, что целевой сервис запущен
- Проверьте правила межсетевого экрана
- Подтвердите корректность конфигурации цели

### Отладка {#debugging}

```bash
# Verbose output for debugging
xec forward -v hosts.service 3000

# Dry run to test configuration
xec forward --dry-run pods.app 8080:80

# Check active forwards
ps aux | grep "xec forward"
netstat -an | grep LISTEN
```

## Завершение работы и очистка {#cleanup}

Пробросы портов автоматически закрываются при:
- завершении процесса (Ctrl+C);
- окончании сеанса терминала;
- выключении системы.

Для фоновых пробросов:
```bash
# Find forward processes
ps aux | grep "xec forward"

# Kill specific forward
kill <pid>

# Kill all forwards
pkill -f "xec forward"
```

## Вопросы производительности {#performance-considerations}

- Проброс по SSH добавляет накладные расходы на шифрование
- Проброс в Docker для эффективности использует `socat`
- Проброс в Kubernetes использует встроенный `kubectl`
- При возможности несколько портов разделяют один и тот же туннель

## Ограничения {#limitations}

- Обратный проброс (`-r`) доступен только для SSH-целей
- Проброс UDP не поддерживается
- Динамический проброс портов (SOCKS) недоступен
- Максимум 65535 портов на одну цель

## Связанные команды {#related-commands}

- [on](on.md) — выполнение команд на SSH-хостах
- [in](in.md) — выполнение команд в контейнерах и подах
- [copy](copy.md) — передача файлов на цели и обратно

## Коды возврата {#exit-codes}

- `0` — успех, проброс установлен
- `1` — общая ошибка
- `2` — некорректные аргументы
- `3` — цель не найдена
- `4` — ошибка привязки порта
- `5` — сетевая ошибка
