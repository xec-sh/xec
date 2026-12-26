---
title: "docker"
description: "Управление контейнерами, образами, сетями и томами Docker из CLI Xec"
slug: "/ru/docs/commands/built-in/docker"
locale: "ru"
canonicalId: "commands/built-in/docker"
canonicalSha256: "d2af537bcfee58bf"
---

# docker {#docker}

Управление контейнерами, образами, сетями и томами Docker.

## Синтаксис {#synopsis}

```bash
xec docker [options] <subcommand>
xec d <subcommand>              # alias
```

## Описание {#description}

Команда `docker` объединяет основные операции Docker: жизненный цикл контейнеров, сборку образов, сети, тома, Compose, Swarm и набор преднастроенных сервисов для разработки (Redis, PostgreSQL, Kafka и другие), которые запускаются одной строкой.

Docker должен быть установлен, а его демон — запущен.

## Глобальные параметры {#global-options}

- `-o, --output <format>` — формат вывода: `text` (по умолчанию), `json`, `yaml`, `csv`
- `-c, --config <path>` — путь к файлу конфигурации
- `--dry-run` — предварительный просмотр операций без их выполнения

## Подкоманды {#subcommands}

### Контейнеры {#containers}

```bash
xec docker container <cmd>      # alias: c
```

- `run [options] <image>` — запуск нового контейнера
  - `-n, --name <name>`, `-p, --ports <ports...>`, `-v, --volumes <volumes...>`, `-e, --env <env...>`
  - `--network <network>`, `--workdir <dir>`, `--user <user>`, `--entrypoint <cmd>`
  - `-d, --detached`, `--rm`, `-i, --interactive`, `-t, --tty`
  - `--restart <policy>`, `--label <labels...>`, `--privileged`
- `exec [options] <container> <command...>` — выполнение команды в работающем контейнере
  - `-i, --interactive`, `-t, --tty`, `--user <user>`, `--workdir <dir>`
- `stop [options] <containers...>` — остановка контейнеров (`-t, --time <seconds>`, по умолчанию 10)
- `remove [options] <containers...>` — удаление контейнеров (`-f, --force`); псевдоним `rm`
- `logs [options] <container>` — просмотр журналов (`-f, --follow`, `--tail <lines>`, `--since <time>`, `--timestamps`)

### Образы {#images}

```bash
xec docker image <cmd>          # alias: i
```

- `build [options] <context>` — сборка из Dockerfile
  - `-t, --tag <tag>`, `-f, --file <dockerfile>`, `--no-cache`, `--pull`
  - `--platform <platform>`, `--build-arg <args...>`, `--target <stage>`, `--quiet`
- `pull <image>` — загрузка образа из реестра
- `remove [options] <images...>` — удаление образов (`-f, --force`); псевдоним `rmi`
- `list` — список образов; псевдоним `ls`

### Преднастроенные сервисы {#pre-configured-services}

```bash
xec docker service <cmd>        # alias: s
```

Сервисы для разработки, запускаемые одной строкой. Каждый принимает `-p, --port`,
`-n, --name`, `--version <tag>`, `--persistent` и `--data-path <path>`;
параметры конкретных сервисов перечислены ниже.

Одного `--persistent` достаточно: без `--data-path` данные помещаются в
именованный том Docker, производный от имени контейнера, который переживает
удаление контейнера. Удаление сервиса сохраняет пользовательские пути данных и
тома. Кластер Redis удаляет только сеть, созданную этим экземпляром;
существующая общая сеть сохраняется. Неудавшиеся операции остановки или
удаления сообщаются как ошибки, включая узлы, оставшиеся после неполного запуска.

Запуск кластера Redis проверяет каждый узел и ожидаемый состав участников до
возврата управления. Перезапуск сохранённых узлов сохраняет их конфигурацию
кластера вместо повторного выполнения команды создания кластера.

Пресет SSH использует транспорт Core SSH/SFTP для команд и передачи файлов. Его
программные параметры `connection` применяют ту же политику ключей хоста, что и
обычные SSH-цели, включая `knownHostsPath` и `hostKeyChecking`; пресет не
отключает проверку и не вызывает отдельный помощник для работы с паролями.


- `redis` — Redis (`--password`, `--config-path`)
- `postgres` — PostgreSQL (`--password`, `--user`, `--database`)
- `mysql` — MySQL (`--password`, `--database`)
- `mongodb` — MongoDB (`--root-user`, `--root-password`, `--database`, `--replica-set`)
- `redis-cluster` — кластер Redis (`-m, --masters`, `-r, --replicas`, `-p, --base-port`, `--password`, `--network`)
- `kafka` — Kafka с Zookeeper (`--zookeeper <connection>`, `--broker-id <id>`, `--network`)
- `rabbitmq` — RabbitMQ (`-m, --management-port`, `--user`, `--password`, `--vhost`)
- `elasticsearch` — Elasticsearch (`--single-node`). Один контейнер может
  работать только как одиночный узел, поэтому `--no-single-node` отклоняется, а не
  игнорируется молча; для полноценного кластера опишите узлы в compose-файле или
  как отдельные цели.
- `ssh` — контейнер с SSH-сервером для тестирования (`--user`, `--password`, `--pubkey <path>`, `--authorized-keys <path>`)
- `list` — список доступных сервисов; псевдоним `ls`

### Compose {#compose}

```bash
xec docker compose <cmd>        # alias: dc
```

- `up [options]` — создание и запуск сервисов (`-f, --file`, `-p, --project`, `-d, --detached`, `--build`, `--profile <profiles...>`)
- `down [options]` — остановка и удаление сервисов (`-f, --file`, `-p, --project`, `-v, --volumes`, `--rmi`)

### Сети {#networks}

```bash
xec docker network <cmd>        # alias: n
```

- `create [options] <name>` — создание сети (`-d, --driver`, `--subnet`, `--gateway`, `--ip-range`, `--attachable`, `--internal`, `--label <labels...>`)
- `remove <name>` — удаление сети; псевдоним `rm`

### Тома {#volumes}

```bash
xec docker volume <cmd>         # alias: v
```

- `create [options] <name>` — создание тома (`-d, --driver`, `--label <labels...>`, `--opt <options...>`)
- `remove [options] <name>` — удаление тома (`-f, --force`); псевдоним `rm`

### Swarm {#swarm}

- `swarm init [options]` — инициализация swarm (`--advertise-addr`, `--listen-addr`, `--data-path-addr`)
- `swarm leave [options]` — выход из swarm (`-f, --force`)

### Быстрые команды {#shortcuts}

- `ps [options]` — список контейнеров (`-a, --all`)
- `images` — список образов
- `prune [options]` — удаление неиспользуемых данных (`-a, --all` включая образы, `-v, --volumes`)
- `quick-start` — интерактивный запуск сервисов

## Примеры {#examples}

### Контейнеры и образы {#containers-and-images}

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

### Сервисы для разработки {#development-services}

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

### Обслуживание {#housekeeping}

```bash
xec docker ps -a
xec docker prune --all --volumes
```

## Связанные команды {#related-commands}

- [in](./in.md) — выполнение команд в контейнерах, объявленных как цели
- [logs](./logs.md) — потоковая передача журналов с любой цели
- [copy](./copy.md) — копирование файлов в контейнеры и из них

## См. также {#see-also}

- [Цели Docker](../../configuration/targets/docker-targets.md) — объявление контейнеров в `.xec/config.yaml`
- [Выполнение в Docker](../../targets/docker/overview.md) — адаптер Docker и fluent API
