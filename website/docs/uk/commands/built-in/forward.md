---
title: "forward"
description: "Перенаправлення портів із віддалених цілей на локальну машину"
slug: "/uk/docs/commands/built-in/forward"
locale: "uk"
canonicalId: "commands/built-in/forward"
canonicalSha256: "89cb639e31cc7713"
---

# forward {#forward}

Перенаправляйте порти між локальною системою та віддаленими цілями (SSH-хостами, Docker-контейнерами, подами Kubernetes).

## Синопсис {#synopsis}

```bash
xec forward [options] <target> <port-mapping>
xec fwd [options] <target> <port-mapping>  # Alias
```

## Опис {#description}

Команда `forward` встановлює тунелі перенаправлення портів між вашою локальною машиною та віддаленими цілями. Вона підтримує перенаправлення портів через SSH, зіставлення портів Docker-контейнерів і перенаправлення портів подів Kubernetes.

## Аргументи {#arguments}

- `<target>` — ціль для перенаправлення (SSH-хост, Docker-контейнер або под Kubernetes)
- `<port-mapping>` — специфікація зіставлення портів (див. формат зіставлення портів нижче)

### Формат зіставлення портів {#port-mapping-format}

Зіставлення портів можна вказувати так:
- `PORT` — перенаправити той самий номер порту (local:PORT → remote:PORT)
- `LOCAL:REMOTE` — перенаправити локальний порт на інший віддалений порт
- `0:REMOTE` — автоматично вибрати вільний локальний порт
- `PORT1,PORT2` — перенаправити кілька портів (через кому)
- `LOCAL1:REMOTE1,LOCAL2:REMOTE2` — кілька власних зіставлень

## Параметри {#options}

### Загальновживані параметри {#common-options}

- `-o, --output <format>` — формат виводу: `text` (типово), `json`, `yaml`, `csv`
- `-c, --config <path>` — шлях до файлу конфігурації

### Основні параметри {#general-options}

- `-p, --profile <profile>` — профіль конфігурації для використання
- `-i, --interactive` — інтерактивний режим для налаштування перенаправлення портів
- `-b, --bind <address>` — локальна адреса прив'язки (типово: 127.0.0.1)
- `-r, --reverse` — зворотне перенаправлення портів (від віддаленої цілі до локальної машини) — лише для SSH-цілей
- `--background` — запускати перенаправлення портів у фоновому режимі
- `-v, --verbose` — увімкнути докладний вивід
- `-q, --quiet` — приглушити вивід
- `--dry-run` — попередньо переглянути перенаправлення портів без фактичного встановлення

## Приклади {#examples}

### Базове перенаправлення портів {#basic-port-forwarding}

Перенаправлення портів поширених сервісів:

```bash
# Forward PostgreSQL from SSH host
xec forward hosts.db 5432

# Forward MySQL from Docker container
xec forward containers.mysql 3306

# Forward Redis from Kubernetes pod
xec forward pods.redis 6379
```

### Власне зіставлення портів {#custom-port-mapping}

Зіставлення з іншими локальними портами:

```bash
# Forward remote port 80 to local port 8080
xec forward pods.webapp 8080:80

# Forward remote PostgreSQL to local port 15432
xec forward hosts.database 15432:5432

# Forward multiple services
xec forward hosts.server 8080:80,8443:443
```

### Автоматичний вибір порту {#auto-port-selection}

Дозволити Xec самостійно обрати вільні локальні порти:

```bash
# Auto-select local port for remote service
xec forward hosts.api 0:3000

# Auto-select for multiple ports
xec forward containers.app 0:8080,0:9090
```

### Різні адреси прив'язки {#different-bind-addresses}

Керування локальною адресою прив'язки:

```bash
# Bind to all interfaces (accessible from network)
xec forward --bind 0.0.0.0 hosts.web 8080:80

# Bind to specific interface
xec forward --bind 192.168.1.100 containers.api 3000

# Default: localhost only (127.0.0.1)
xec forward hosts.db 5432
```

### Фоновий режим {#background-mode}

Запуск перенаправлення портів у фоновому режимі:

```bash
# Start forwarding in background
xec forward --background pods.service 8080

# Multiple background forwards
xec forward --background hosts.db 5432
xec forward --background hosts.cache 6379
```

### Інтерактивний режим {#interactive-mode}

Використання інтерактивних підказок для налаштування:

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

## Типи цілей {#target-types}

### SSH-хости {#ssh-hosts}

Перенаправлення портів через SSH-тунелі:

```bash
# Basic SSH forwarding
xec forward hosts.prod 3000

# Multiple SSH forwards
xec forward hosts.gateway 80,443,3306

# Custom SSH host configuration
xec forward hosts.bastion 22222:22
```

### Docker-контейнери {#docker-containers}

Перенаправлення портів із Docker-контейнерів:

```bash
# Forward from running container
xec forward containers.webapp 8080

# Forward multiple container ports
xec forward containers.stack 3000,3001,3002

# Uses Docker networking internally
xec forward containers.db 27017
```

### Поди Kubernetes {#kubernetes-pods}

Перенаправлення портів із подів Kubernetes:

```bash
# Forward from pod
xec forward pods.frontend 3000

# Forward with namespace (from config)
xec forward pods.backend 8080

# Multiple pod ports
xec forward pods.monitoring 9090,9093,3000
```

## Розширене використання {#advanced-usage}

### Перенаправлення кількох портів {#multiple-port-forwarding}

Одночасне перенаправлення кількох портів:

```bash
# Forward web and API ports
xec forward hosts.server 80,443,3000,8080

# Different local/remote mappings
xec forward containers.stack 8080:80,8443:443,13306:3306

# Mix auto and fixed ports
xec forward pods.services 0:9090,8080:8080,0:3000
```

### Ланцюжки тунелів {#tunnel-chains}

Створення складних сценаріїв перенаправлення:

```bash
# Forward through jump host (configured in SSH)
xec forward hosts.internal-db 5432

# Access container through SSH tunnel
xec forward hosts.docker-host 8080:80

# Kubernetes through bastion
xec forward hosts.k8s-bastion 6443:6443
```

### Виявлення сервісів {#service-discovery}

Використання разом із патернами виявлення сервісів:

```bash
# Forward all database ports
xec forward hosts.db 5432,6379,27017

# Forward monitoring stack
xec forward pods.monitoring 3000,9090,9093,8086

# Forward development services
xec forward containers.dev 3000,3001,4200,8080
```

## Конфігурація {#configuration}

Задайте типові параметри `forward` у `.xec/config.yaml`:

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

## Мережева безпека {#network-security}

### Безпека адреси прив'язки {#bind-address-security}

- `127.0.0.1` (типово) — доступ лише локально
- `0.0.0.0` — доступний у мережі (використовуйте обережно)
- Конкретна IP-адреса — прив'язка до певного мережевого інтерфейсу

### Особливості брандмауера {#firewall-considerations}

```bash
# Local-only (safe default)
xec forward hosts.db 5432

# Network accessible (requires firewall rules)
xec forward --bind 0.0.0.0 hosts.api 8080

# Check local port usage
netstat -an | grep LISTEN
```

## Усунення несправностей {#troubleshooting}

### Поширені проблеми {#common-issues}

**Порт уже використовується:**
```bash
# Use different local port
xec forward hosts.service 18080:8080

# Or auto-select
xec forward hosts.service 0:8080
```

**Відмовлено в доступі (порти < 1024):**
```bash
# Use higher local port
xec forward hosts.web 8080:80

# Or use sudo (not recommended)
sudo xec forward hosts.web 80
```

**У з'єднанні відмовлено:**
- Перевірте, чи запущений цільовий сервіс
- Перевірте правила брандмауера
- Підтвердіть коректність конфігурації цілі

### Налагодження {#debugging}

```bash
# Verbose output for debugging
xec forward -v hosts.service 3000

# Dry run to test configuration
xec forward --dry-run pods.app 8080:80

# Check active forwards
ps aux | grep "xec forward"
netstat -an | grep LISTEN
```

## Очищення ресурсів {#cleanup}

Перенаправлення портів автоматично завершуються та очищуються, коли:
- Процес переривається (Ctrl+C)
- Завершується сесія термінала
- Система вимикається

Для фонових перенаправлень:
```bash
# Find forward processes
ps aux | grep "xec forward"

# Kill specific forward
kill <pid>

# Kill all forwards
pkill -f "xec forward"
```

## Особливості продуктивності {#performance-considerations}

- SSH-перенаправлення додає накладні витрати на шифрування
- Перенаправлення Docker використовує `socat` для ефективності
- Перенаправлення Kubernetes використовує нативний `kubectl`
- Кілька портів за можливості використовують один спільний тунель

## Обмеження {#limitations}

- Зворотне перенаправлення (`-r`) доступне лише для SSH-цілей
- Перенаправлення UDP не підтримується
- Динамічне перенаправлення портів (SOCKS) недоступне
- Максимум 65535 портів на одну ціль

## Пов'язані команди {#related-commands}

- [on](on.md) — виконання команд на SSH-хостах
- [in](in.md) — виконання команд у контейнерах або подах
- [copy](copy.md) — передавання файлів на цілі та з них

## Коди завершення {#exit-codes}

- `0` — успіх, перенаправлення встановлено
- `1` — загальна помилка
- `2` — некоректні аргументи
- `3` — ціль не знайдено
- `4` — помилка прив'язки порту
- `5` — мережева помилка
