---
title: "Цілі Docker"
description: "Налаштування контейнерних цілей Docker для виконання команд у контейнерах"
slug: "/uk/docs/configuration/targets/docker-targets"
locale: "uk"
canonicalId: "configuration/targets/docker-targets"
canonicalSha256: "4a2f834f61fc9851"
---

# Цілі Docker {#docker-targets}

Цілі Docker запускають команди всередині контейнерів. Оголошуйте їх у секції `targets.containers` файлу `.xec/config.yaml` та звертайтеся до них як `containers.<name>`.

Ціль указує або на наявний контейнер (`container:`), або на образ (`image:`). Обидва варіанти працюють по-різному.

## Наявний контейнер {#existing-container}

Із параметром `container:` кожна команда виконується через `docker exec` у цьому запущеному контейнері:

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

Контейнер уже має бути запущеним; Xec не запускає його самостійно.

## Ефемерний контейнер {#ephemeral-container}

Із параметром `image:` кожна команда виконується у новому контейнері з цього образу, який видаляється після завершення команди:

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

Дві послідовні команди запускаються у двох різних контейнерах — стан між ними не зберігається. Використовуйте `container:`, якщо стан має зберігатися.

## Довідник {#reference}

Поля, які CLI передає адаптеру Docker:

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

Якщо задано одночасно `container` і `image`, перевагу має `image`, і команди запускаються в нових контейнерах.

Інші ключі в записі контейнера (`ports`, `network`, `restart`, `privileged`, `labels`, `healthcheck`, `tty`, `runMode`, обмеження ресурсів) приймаються парсером, але не передаються до підключення. Життєвий цикл контейнера — створення, запуск, налаштування мережі, публікація портів — належить до [плинного API Docker](../../targets/docker/overview.md) у скриптах або до [команди docker](../../commands/built-in/docker.md), а не до YAML-конфігурації цілі.

## Змінні середовища {#environment-variables}

Поле `env` застосовується до кожної команди, що виконується на цій цілі:

```yaml
targets:
  containers:
    ci:
      image: node:22
      env:
        CI: "true"
        NODE_ENV: test
```

## Приклади {#examples}

### Тести проти контейнера бази даних {#tests-against-a-database-container}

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

### Відтворюване середовище збірки {#reproducible-build-environment}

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

## Усунення несправностей {#troubleshooting}

```bash
# Test the target
xec in containers.app "echo ok"

# Verbose output
xec --verbose in containers.app "echo ok"

# Show the resolved target configuration
xec config get targets.containers.app
```

Поширені збої:

- **Немає такого контейнера** — назва в `container:` не відповідає жодному запущеному контейнеру. Перевірте `docker ps`.
- **Помилка завантаження образу** — образ з `image:` відсутній локально та не може бути завантажений. Завантажте його завчасно.
- **Відмовлено в доступі до змонтованих файлів** — користувач у контейнері не є власником змонтованого шляху. Задайте `user:`, щоб він відповідав UID на хості.

## Наступні кроки {#next-steps}

- [Цілі Kubernetes](./kubernetes-targets.md) — налаштування подів
- [Цілі SSH](./ssh-targets.md) — налаштування віддалених хостів

## Див. також {#see-also}

- [Виконання у Docker](../../targets/docker/overview.md) — адаптер Docker і плинний API
- [Команда in](../../commands/built-in/in.md) — запуск команд у контейнерах
- [Команда docker](../../commands/built-in/docker.md) — керування контейнерами, образами та мережами
