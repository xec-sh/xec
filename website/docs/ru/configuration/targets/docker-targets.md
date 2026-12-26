---
title: "Цели Docker"
description: "Настройка целей контейнеров Docker для выполнения команд в контейнерах"
slug: "/ru/docs/configuration/targets/docker-targets"
locale: "ru"
canonicalId: "configuration/targets/docker-targets"
canonicalSha256: "4a2f834f61fc9851"
---

# Цели Docker {#docker-targets}

Цели Docker запускают команды внутри контейнеров. Объявляйте их в разделе
`targets.containers` в `.xec/config.yaml` и ссылайтесь на них как
`containers.<name>`.

Цель указывает либо существующий контейнер (`container:`), либо образ
(`image:`). Эти два варианта работают по-разному.

## Существующий контейнер {#existing-container}

При использовании `container:` каждая команда выполняется через `docker exec` в
этом запущенном контейнере:

```yaml
targets:
  containers:
    app:
      container: my-app-container
      user: node
      workdir: /app
      env:
        NODE_ENV: production
```

```bash
xec in containers.app "ps aux"
```

Контейнер уже должен быть запущен; Xec не запускает его автоматически.

## Эфемерный контейнер {#ephemeral-container}

При использовании `image:` каждая команда запускается в новом контейнере из
этого образа, который удаляется после завершения команды:

```yaml
targets:
  containers:
    build:
      image: node:22-alpine
      workdir: /src
      volumes:
        - ./src:/src
      env:
        CI: "true"
```

```bash
xec in containers.build "npm test"
```

Две последовательные команды выполняются в двух разных контейнерах — состояние
между ними не сохраняется. Используйте `container:`, когда состояние должно
сохраняться.

## Справочник {#reference}

Поля, которые CLI передаёт адаптеру Docker:

```yaml
targets:
  containers:
    example:
      # Identification (exactly one)
      container: existing-container  # exec in a running container
      image: ubuntu:24.04            # or: fresh container per command

      # Both modes
      user: "1000:1000"              # user ID or name
      workdir: /workspace            # working directory inside the container
      env:                           # environment for every command
        DEBUG: "1"

      # Ephemeral mode only
      volumes:
        - ./src:/app                 # host:container
        - ./config:/config:ro        # read-only mount
```

Если указаны и `container`, и `image`, приоритет имеет `image`, и команды
запускаются в новых контейнерах.

Другие ключи внутри записи контейнера (`ports`, `network`, `restart`,
`privileged`, `labels`, `healthcheck`, `tty`, `runMode`, ограничения ресурсов)
принимаются парсером, но не передаются в соединение. Жизненный цикл контейнера —
создание, запуск, настройка сети, проброс портов — относится к
[текучему API Docker](../../targets/docker/overview.md) в скриптах или к
[команде docker](../../commands/built-in/docker.md), а не к YAML-конфигурации цели.

## Переменные окружения {#environment-variables}

Поле `env` применяется к каждой команде, выполняемой на цели:

```yaml
targets:
  containers:
    ci:
      image: node:22
      env:
        CI: "true"
        NODE_ENV: test
```

## Примеры {#examples}

### Тесты с использованием контейнера базы данных {#tests-against-a-database-container}

```yaml
targets:
  containers:
    postgres:
      container: dev-postgres
      user: postgres
```

```bash
xec in containers.postgres "psql -c 'select 1'"
```

### Воспроизводимая среда сборки {#reproducible-build-environment}

```yaml
targets:
  containers:
    builder:
      image: golang:1.23
      workdir: /build
      volumes:
        - .:/build
```

```bash
xec in containers.builder "go build ./..."
```

## Устранение неполадок {#troubleshooting}

```bash
# Test the target
xec in containers.app "echo ok"

# Verbose output
xec --verbose in containers.app "echo ok"

# Show the resolved target configuration
xec config get targets.containers.app
```

Частые сбои:

- **Нет такого контейнера** — имя в `container:` не соответствует запущенному контейнеру. Проверьте `docker ps`.
- **Ошибки загрузки образа** — образ в `image:` отсутствует локально и не может быть загружен. Загрузите его предварительно.
- **Отказано в доступе к примонтированным файлам** — пользователь контейнера не владеет примонтированным путём. Укажите `user:` в соответствии с UID на хосте.

## Следующие шаги {#next-steps}

- [Цели Kubernetes](./kubernetes-targets.md) — Конфигурация подов
- [Цели SSH](./ssh-targets.md) — Конфигурация удалённых хостов

## См. также {#see-also}

- [Выполнение в Docker](../../targets/docker/overview.md) — Адаптер Docker и текучий API
- [Команда in](../../commands/built-in/in.md) — Выполнение команд в контейнерах
- [Команда docker](../../commands/built-in/docker.md) — Управление контейнерами, образами и сетями
