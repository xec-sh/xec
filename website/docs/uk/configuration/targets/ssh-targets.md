---
title: "SSH-цілі"
description: "Налаштування SSH-хостів як цілей для віддаленого виконання команд"
slug: "/uk/docs/configuration/targets/ssh-targets"
locale: "uk"
canonicalId: "configuration/targets/ssh-targets"
canonicalSha256: "8dbacf6f5a8c0e7a"
---

# SSH-цілі {#ssh-targets}

SSH-цілі виконують команди на віддалених хостах. Оголошуйте їх у секції `targets.hosts` файлу `.xec/config.yaml` та звертайтеся до них як до `hosts.<name>`.

## Базова конфігурація {#basic-configuration}

```yaml
targets:
  hosts:
    web-server:
      host: web.example.com
      user: deploy
      privateKey: ~/.ssh/id_rsa
```

```bash
xec on hosts.web-server "uptime"
```

## Довідник {#reference}

Поля, які CLI передає SSH-з'єднанню:

```yaml
targets:
  hosts:
    server:
      # Required
      host: server.example.com       # Hostname or IP address

      # Authentication (key or password)
      user: deploy                   # SSH username
      privateKey: ~/.ssh/id_rsa      # Path to private key
      password: ${secrets.password}  # Password (store as a secret)
      passphrase: ${secrets.phrase}  # Key passphrase

      # Connection
      port: 22                       # SSH port (default: 22)
      hostKeyChecking: accept-new    # accept-new | strict | off
      knownHostsPath: ~/.ssh/known_hosts

      # Environment for every command on this target
      env:
        NODE_ENV: production
```

Інші ключі в записі хоста приймаються парсером, але не впливають на з'єднання. Пулінг з'єднань, sudo, паралельність SFTP та keep-alive є налаштуваннями адаптера на рівні всього процесу в `@xec-sh/core`, а не параметрами окремої цілі в YAML — див. [Конфігурація з'єднання](../../targets/ssh/connection-config.md) та [Sudo і безпека](../../targets/ssh/sudo-security.md).

## Автентифікація {#authentication}

### Приватний ключ {#private-key}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      passphrase: ${secrets.key_passphrase}  # only if the key is encrypted
```

`privateKey` — це шлях до одного файлу. Інтеграція з SSH-агентом відсутня: для цілі потрібно вказати або ключ, або пароль.

### Пароль {#password}

```yaml
targets:
  hosts:
    legacy:
      host: old-server.example.com
      user: admin
      password: ${secrets.legacy_password}  # never hardcode
```

## Перевірка ключа хоста {#host-key-checking}

Для `hostKeyChecking` за замовчуванням використовується `accept-new`: ключ хоста зберігається під час першого підключення, а в разі подальшої невідповідності з'єднання відхиляється.

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      hostKeyChecking: strict        # refuse hosts not already in known_hosts

    test-fixture:
      host: localhost
      port: 2222
      user: test
      hostKeyChecking: off           # disposable hosts whose keys change on rebuild
      knownHostsPath: ./test/known_hosts
```

Використовуйте `off` лише для одноразових хостів, таких як тестові контейнери.

## Змінні середовища {#environment-variables}

`env` застосовується до кожної команди, що виконується на цілі:

```yaml
targets:
  hosts:
    app-server:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
        API_URL: https://api.example.com
```

## Організація хостів {#organizing-hosts}

Пов'язані хости описуються як окремі записи; узгоджена система іменування спрощує звертання до них:

```yaml
targets:
  hosts:
    web-1:
      host: web1.example.com
      user: deploy
    web-2:
      host: web2.example.com
      user: deploy
    db-primary:
      host: db1.example.com
      user: dba
```

Завдання можуть виконувати один крок одразу на кількох хостах — див. [Багатокрокові завдання](../tasks/multi-step-tasks.md).

## Приклади {#examples}

### Продакшн вебсервер {#production-web-server}

```yaml
targets:
  hosts:
    production-web:
      host: prod-web.example.com
      user: deploy
      privateKey: ~/.ssh/prod_deploy_key
      hostKeyChecking: strict
      env:
        NODE_ENV: production
        PORT: "3000"
```

### Сервер розробки {#development-server}

```yaml
targets:
  hosts:
    dev-server:
      host: dev.example.com
      user: developer
      privateKey: ~/.ssh/id_rsa
      env:
        NODE_ENV: development
        DEBUG: "*"
```

## Усунення несправностей {#troubleshooting}

```bash
# Test the connection
xec on hosts.production-web "echo ok"

# Verbose output
xec --verbose on hosts.production-web "echo ok"

# Show the resolved target configuration
xec config get targets.hosts.production-web
```

Типові помилки:

- **Permission denied** — неправильний `user`, хибний шлях до ключа або неправильні права доступу до ключа. Ключі повинні мати права `chmod 600`.
- **Host key verification failed** — ключ хоста змінився з моменту останнього збереження. Видаліть застарілий запис із `known_hosts` або вкажіть у `knownHostsPath` правильний файл.
- **Connection refused** — неправильний `port` або на цілі не запущено sshd.

## Практики безпеки {#security-practices}

- Віддавайте перевагу автентифікації за ключем замість паролів.
- Зберігайте паролі та парольні фрази у [секретах](../../commands/built-in/secrets.md) (`${secrets.name}`), а не у YAML.
- Використовуйте `hostKeyChecking: strict` для продакшн-цілей.
- Додавайте до `env` лише необхідні змінні; секретам там не місце.

## Наступні кроки {#next-steps}

- [Docker-цілі](./docker-targets.md) — конфігурація контейнерів
- [Kubernetes-цілі](./kubernetes-targets.md) — конфігурація подів

## Див. також {#see-also}

- [Виконання через SSH](../../targets/ssh/overview.md) — сам SSH-адаптер: sudo, SFTP, тунелі
- [Команда on](../../commands/built-in/on.md) — виконання команд на SSH-хостах
- [Команда copy](../../commands/built-in/copy.md) — копіювання файлів через SSH
- [Команда forward](../../commands/built-in/forward.md) — SSH-тунелювання
