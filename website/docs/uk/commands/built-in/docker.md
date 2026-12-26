---
title: "docker"
description: "Керуйте контейнерами, образами, мережами та томами Docker з інтерфейсу командного рядка Xec"
slug: "/uk/docs/commands/built-in/docker"
locale: "uk"
canonicalId: "commands/built-in/docker"
canonicalSha256: "d2af537bcfee58bf"
---

# docker {#docker}

Керування контейнерами, образами, мережами та томами Docker.

## Синтаксис {#synopsis}

```bash
xec docker [options] <subcommand>
xec d <subcommand>              # alias
```

## Опис {#description}

Команда `docker` обгортає типові операції Docker: життєвий цикл контейнерів, збирання образів, мережі, томи, Compose, Swarm, а також набір попередньо налаштованих сервісів для розробки (Redis, PostgreSQL, Kafka та інші), які запускаються одним рядком.

Docker має бути встановлений, а демон — запущений.

## Глобальні параметри {#global-options}

- `-o, --output <format>` — формат виводу: `text` (за замовчуванням), `json`, `yaml`, `csv`
- `-c, --config <path>` — шлях до файлу конфігурації
- `--dry-run` — попередній перегляд операцій без їх виконання

## Підкоманди {#subcommands}

### Контейнери {#containers}

```bash
xec docker container <cmd>      # alias: c
```

- `run [options] <image>` — запустити новий контейнер
  - `-n, --name <name>`, `-p, --ports <ports...>`, `-v, --volumes <volumes...>`, `-e, --env <env...>`
  - `--network <network>`, `--workdir <dir>`, `--user <user>`, `--entrypoint <cmd>`
  - `-d, --detached`, `--rm`, `-i, --interactive`, `-t, --tty`
  - `--restart <policy>`, `--label <labels...>`, `--privileged`
- `exec [options] <container> <command...>` — виконати команду в запущеному контейнері
  - `-i, --interactive`, `-t, --tty`, `--user <user>`, `--workdir <dir>`
- `stop [options] <containers...>` — зупинити контейнери (`-t, --time <seconds>`, за замовчуванням 10)
- `remove [options] <containers...>` — видалити контейнери (`-f, --force`); псевдонім `rm`
- `logs [options] <container>` — переглянути журнали (`-f, --follow`, `--tail <lines>`, `--since <time>`, `--timestamps`)

### Образи {#images}

```bash
xec docker image <cmd>          # alias: i
```

- `build [options] <context>` — зібрати образ із Dockerfile
  - `-t, --tag <tag>`, `-f, --file <dockerfile>`, `--no-cache`, `--pull`
  - `--platform <platform>`, `--build-arg <args...>`, `--target <stage>`, `--quiet`
- `pull <image>` — завантажити образ із реєстру
- `remove [options] <images...>` — видалити образи (`-f, --force`); псевдонім `rmi`
- `list` — показати список образів; псевдонім `ls`

### Попередньо налаштовані сервіси {#pre-configured-services}

```bash
xec docker service <cmd>        # alias: s
```

Однорядкові сервіси для розробки. Кожен приймає `-p, --port`, `-n, --name`, `--version <tag>`, `--persistent` та `--data-path <path>`; прапорці для конкретних сервісів наведено нижче.

Одного `--persistent` достатньо: без `--data-path` дані зберігаються в іменованому томі Docker, похідному від імені контейнера, який переживає видалення контейнера. Під час видалення сервісу передані користувачем шляхи до даних і томи зберігаються. Кластер Redis видаляє лише мережу, створену цим екземпляром; наявна спільна мережа зберігається. Невдалі операції зупинки чи видалення повідомляються як помилки, включно з вузлами, що залишилися після неповного запуску.

Запуск кластера Redis перевіряє кожен вузол та очікуваний склад учасників перед поверненням керування. Перезапуск збережених вузлів зберігає конфігурацію їхнього кластера замість повторного виконання команди створення кластера.

Предустановка SSH використовує транспорт Core SSH/SFTP для команд і передачі файлів. Її програмні параметри `connection` використовують ту саму політику перевірки ключів хоста, що й звичайні цілі SSH, включно з `knownHostsPath` та `hostKeyChecking`; предустановка не вимикає перевірку та не викликає окремий допоміжний інструмент для паролів.


- `redis` — Redis (`--password`, `--config-path`)
- `postgres` — PostgreSQL (`--password`, `--user`, `--database`)
- `mysql` — MySQL (`--password`, `--database`)
- `mongodb` — MongoDB (`--root-user`, `--root-password`, `--database`, `--replica-set`)
- `redis-cluster` — кластер Redis (`-m, --masters`, `-r, --replicas`, `-p, --base-port`, `--password`, `--network`)
- `kafka` — Kafka із Zookeeper (`--zookeeper <connection>`, `--broker-id <id>`, `--network`)
- `rabbitmq` — RabbitMQ (`-m, --management-port`, `--user`, `--password`, `--vhost`)
- `elasticsearch` — Elasticsearch (`--single-node`). Один контейнер може працювати лише як один вузол, тому `--no-single-node` відхиляється, а не ігнорується мовчки; для справжнього кластера опишіть вузли у файлі compose або як окремі цілі.
- `ssh` — SSH-сервер у контейнері для тестування (`--user`, `--password`, `--pubkey <path>`, `--authorized-keys <path>`)
- `list` — показати доступні сервіси; псевдонім `ls`

### Compose {#compose}

```bash
xec docker compose <cmd>        # alias: dc
```

- `up [options]` — створити та запустити сервіси (`-f, --file`, `-p, --project`, `-d, --detached`, `--build`, `--profile <profiles...>`)
- `down [options]` — зупинити та видалити сервіси (`-f, --file`, `-p, --project`, `-v, --volumes`, `--rmi`)

### Мережі {#networks}

```bash
xec docker network <cmd>        # alias: n
```

- `create [options] <name>` — створити мережу (`-d, --driver`, `--subnet`, `--gateway`, `--ip-range`, `--attachable`, `--internal`, `--label <labels...>`)
- `remove <name>` — видалити мережу; псевдонім `rm`

### Томи {#volumes}

```bash
xec docker volume <cmd>         # alias: v
```

- `create [options] <name>` — створити том (`-d, --driver`, `--label <labels...>`, `--opt <options...>`)
- `remove [options] <name>` — видалити том (`-f, --force`); псевдонім `rm`

### Swarm {#swarm}

- `swarm init [options]` — ініціалізувати swarm (`--advertise-addr`, `--listen-addr`, `--data-path-addr`)
- `swarm leave [options]` — вийти зі swarm (`-f, --force`)

### Скорочені команди {#shortcuts}

- `ps [options]` — показати список контейнерів (`-a, --all`)
- `images` — показати список образів
- `prune [options]` — видалити невикористовувані дані (`-a, --all` також образи, `-v, --volumes`)
- `quick-start` — інтерактивний запуск сервісів

## Приклади {#examples}

### Контейнери та образи {#containers-and-images}

```bash
# Run a container with ports and a mounted volume
xec docker container run nginx:alpine -n web -p 8080:80 -v ./html:/usr/share/nginx/html -d

# Execute a command inside it
xec docker container exec web "nginx -t"

# Follow its logs
xec docker container logs web -f

# Build and tag an image
xec docker image build . -t my-app:latest

# Clean up
xec docker container stop web
xec docker container rm web
```

### Сервіси для розробки {#development-services}

```bash
# Redis on the default port
xec docker service redis

# PostgreSQL with a persistent data directory
xec docker service postgres --password secret --persistent --data-path ./pgdata

# A three-master Redis cluster
xec docker service redis-cluster --masters 3 --replicas 1

# See what is available
xec docker service list
```

### Compose {#compose-1}

```bash
xec docker compose up --build
xec docker compose down -v
```

### Обслуговування {#housekeeping}

```bash
xec docker ps -a
xec docker prune --all --volumes
```

## Пов’язані команди {#related-commands}

- [in](./in.md) — виконання команд у контейнерах, оголошених як цілі
- [logs](./logs.md) — потокова передача журналів із будь-якої цілі
- [copy](./copy.md) — копіювання файлів до контейнерів і з них

## Див. також {#see-also}

- [Цілі Docker](../../configuration/targets/docker-targets.md) — оголошення контейнерів у `.xec/config.yaml`
- [Виконання в Docker](../../targets/docker/overview.md) — адаптер Docker і текучий API
