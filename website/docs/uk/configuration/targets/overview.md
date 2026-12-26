---
title: "Огляд цілей"
description: "Розуміння цілей виконання в Xec"
slug: "/uk/docs/configuration/targets/overview"
locale: "uk"
canonicalId: "configuration/targets/overview"
canonicalSha256: "2f7c6b6aac6d1180"
---

# Огляд цілей {#targets-overview}

Цілі визначають, де виконуються команди. Ціль оголошується один раз у `.xec/config.yaml`, а потім на неї можна посилатися за іменем із командного рядка, завдань і скриптів.

## Типи цілей {#target-types}

Xec підтримує чотири типи цілей:

### 1. Локальна {#1-local}

Машина, на якій запущено Xec. Завжди доступна як `local` без жодної конфігурації:

```bash
xec in local "make build"
```

### 2. SSH-хости {#2-ssh-hosts}

Віддалені сервери, оголошені в розділі `targets.hosts`:

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/prod_key
```

### 3. Контейнери Docker {#3-docker-containers}

Контейнери, оголошені в розділі `targets.containers` — наявний контейнер або новий для кожної команди:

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

### 4. Поди Kubernetes {#4-kubernetes-pods}

Поди, оголошені в розділі `targets.pods`:

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: "-l app=api"
      container: app
```

## Розв'язання цілей {#target-resolution}

На цілі посилаються через крапкову нотацію:

```bash
xec in hosts.production "ls -la"
xec in containers.app "ps aux"
xec in pods.api "env"
```

Шаблони вибирають одразу кілька цілей — працюють як символи підстановки (wildcards), так і фігурні дужки (brace expansion):

```bash
# All hosts matching a wildcard, in parallel
xec on "hosts.web-*" "uptime" --parallel

# Brace expansion
xec on "hosts.web-{1,2,3}" "systemctl status nginx"
```

## Значення за замовчуванням {#defaults}

`targets.defaults` задає значення, що успадковуються кожною ціллю; типові блоки застосовуються окремо для кожного типу. Індивідуальна ціль перевизначає обидва рівні:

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

## Змінні оточення {#environment-variables}

Кожен тип цілі приймає `env`, що застосовується до кожної виконаної на ній команди:

```yaml
targets:
  hosts:
    app:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
```

## Кілька цілей у завданнях {#multiple-targets-in-tasks}

Крок завдання може виконуватися одночасно на кількох цілях:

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

Дивіться [Багатокрокові завдання](../tasks/multi-step-tasks.md).

## Поведінка з'єднань {#connection-behaviour}

SSH-з'єднання автоматично об'єднуються в пули та використовуються повторно; команди Docker і Kubernetes виконуються через `docker` та `kubectl`. Розміри пулів, налаштування sudo та обмеження SFTP задаються на рівні адаптера для всього процесу в `@xec-sh/core`, а не для кожної цілі в YAML — дивіться [Налаштування з'єднань](../../targets/ssh/connection-config.md).

## Найкращі практики {#best-practices}

### Використовуйте змістовні імена {#use-meaningful-names}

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

### Зберігайте облікові дані в секретах {#keep-credentials-in-secrets}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      passphrase: ${secrets.ssh_passphrase}
```

### Змінюйте середовища через профілі {#vary-environments-with-profiles}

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

Дивіться [Профілі](../profiles/overview.md).

## Усунення несправностей {#troubleshooting}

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

## Наступні кроки {#next-steps}

- [Цілі SSH](./ssh-targets.md) - Налаштування віддалених серверів
- [Цілі Docker](./docker-targets.md) - Налаштування контейнерів
- [Цілі Kubernetes](./kubernetes-targets.md) - Налаштування подів

## Дивіться також {#see-also}

- [Команда in](../../commands/built-in/in.md) - Запуск команд на цілях
- [Команда on](../../commands/built-in/on.md) - Запуск команд на SSH-хостах
