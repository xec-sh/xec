---
title: "Обзор целей"
description: "Понимание целей выполнения в Xec"
slug: "/ru/docs/configuration/targets/overview"
locale: "ru"
canonicalId: "configuration/targets/overview"
canonicalSha256: "2f7c6b6aac6d1180"
---

# Обзор целей {#targets-overview}

Цели определяют, где выполняются команды. Цель объявляется один раз в `.xec/config.yaml`, а затем используется по имени в командной строке, задачах и скриптах.

## Типы целей {#target-types}

Xec поддерживает четыре типа целей:

### 1. Локальная машина {#1-local}

Машина, на которой запущен Xec. Всегда доступна под именем `local` без какой-либо настройки:

```bash
xec in local "make build"
```

### 2. SSH-хосты {#2-ssh-hosts}

Удалённые серверы, объявленные в разделе `targets.hosts`:

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/prod_key
```

### 3. Docker-контейнеры {#3-docker-containers}

Контейнеры, объявленные в разделе `targets.containers` — существующий контейнер или новый для каждой команды:

```yaml
targets:
  containers:
    app:
      container: my-app-container   # exec in a running container
    build:
      image: node:22                # fresh container per command
      volumes:
        - .:/src
```

### 4. Kubernetes-поды {#4-kubernetes-pods}

Поды, объявленные в разделе `targets.pods`:

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: "-l app=api"
      container: app
```

## Разрешение целей {#target-resolution}

На цели ссылаются через точечную нотацию:

```bash
xec in hosts.production "ls -la"
xec in containers.app "ps aux"
xec in pods.api "env"
```

Шаблоны позволяют выбрать сразу несколько целей — поддерживаются как подстановочные знаки (wildcards), так и раскрытие фигурных скобок:

```bash
# All hosts matching a wildcard, in parallel
xec on "hosts.web-*" "uptime" --parallel

# Brace expansion
xec on "hosts.web-{1,2,3}" "systemctl status nginx"
```

## Значения по умолчанию {#defaults}

`targets.defaults` задаёт значения, наследуемые каждой целью; блоки конкретных типов применяются к соответствующему типу. Отдельная цель переопределяет оба уровня:

```yaml
targets:
  defaults:
    ssh:
      user: deploy        # every SSH host logs in as deploy
      port: 22

  hosts:
    web:
      host: web.example.com          # inherits user and port
    special:
      host: special.example.com
      port: 2222                     # overrides only the port
```

## Переменные окружения {#environment-variables}

Любой тип цели принимает поле `env`, которое применяется к каждой выполняемой на ней команде:

```yaml
targets:
  hosts:
    app:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
```

## Несколько целей в задачах {#multiple-targets-in-tasks}

Шаг задачи может выполняться сразу на нескольких целях:

```yaml
targets:
  hosts:
    web-1:
      host: web1.example.com
      user: deploy
    web-2:
      host: web2.example.com
      user: deploy

tasks:
  restart-web:
    targets:
      - hosts.web-1
      - hosts.web-2
    command: systemctl restart nginx
```

Смотрите [Многошаговые задачи](../tasks/multi-step-tasks.md).

## Поведение соединений {#connection-behaviour}

SSH-соединения объединяются в пул и переиспользуются автоматически; команды Docker и Kubernetes выполняются через `docker` и `kubectl`. Размеры пулов, настройки sudo и лимиты SFTP задаются на уровне конфигурации адаптера процесса в `@xec-sh/core`, а не в YAML конкретной цели — смотрите [Настройка соединений](../../targets/ssh/connection-config.md).

## Лучшие практики {#best-practices}

### Используйте осмысленные имена {#use-meaningful-names}

```yaml
# Good - the name says what it is
targets:
  hosts:
    web-production:
      host: web1.prod.example.com
      user: deploy

# Bad - unclear
targets:
  hosts:
    srv2:
      host: 10.0.0.2
      user: root
```

### Храните учётные данные в секретах {#keep-credentials-in-secrets}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      passphrase: ${secrets.ssh_passphrase}
```

### Разделяйте среды с помощью профилей {#vary-environments-with-profiles}

```yaml
profiles:
  dev:
    targets:
      hosts:
        app:
          host: localhost
          port: 2222
  prod:
    targets:
      hosts:
        app:
          host: app.example.com
```

Смотрите [Профили](../profiles/overview.md).

## Устранение неполадок {#troubleshooting}

```bash
# Test a target
xec in hosts.production "echo ok"

# Verbose output
xec --verbose in hosts.production "echo ok"

# Show the resolved configuration
xec config get targets.hosts.production

# Validate the whole config file
xec config validate
```

## Следующие шаги {#next-steps}

- [SSH-цели](./ssh-targets.md) — настройка удалённых серверов
- [Docker-цели](./docker-targets.md) — настройка контейнеров
- [Kubernetes-цели](./kubernetes-targets.md) — настройка подов

## Смотрите также {#see-also}

- [Команда in](../../commands/built-in/in.md) — запуск команд на целях
- [Команда on](../../commands/built-in/on.md) — запуск команд на SSH-хостах
