---
title: "SSH-цели"
description: "Настройка SSH-целей (хостов) для удалённого выполнения команд"
slug: "/ru/docs/configuration/targets/ssh-targets"
locale: "ru"
canonicalId: "configuration/targets/ssh-targets"
canonicalSha256: "8dbacf6f5a8c0e7a"
---

# SSH-цели {#ssh-targets}

SSH-цели выполняют команды на удалённых хостах. Объявляйте их в разделе `targets.hosts` файла `.xec/config.yaml` и обращайтесь к ним по имени `hosts.<name>`.

## Базовая настройка {#basic-configuration}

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

## Справочник {#reference}

Поля, которые CLI передаёт в SSH-подключение:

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

Остальные ключи внутри записи хоста принимаются парсером, но не влияют на подключение. Пулинг соединений, `sudo`, параллелизм SFTP и keep-alive настраиваются на уровне всего адаптера процесса в `@xec-sh/core`, а не в YAML конкретной цели — см. [Настройка подключения](../../targets/ssh/connection-config.md) и [Sudo и безопасность](../../targets/ssh/sudo-security.md).

## Аутентификация {#authentication}

### Приватный ключ {#private-key}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      passphrase: ${secrets.key_passphrase}  # only if the key is encrypted
```

`privateKey` принимает путь к одному файлу. Интеграция с SSH-агентом отсутствует: цели необходим либо ключ, либо пароль.

### Пароль {#password}

```yaml
targets:
  hosts:
    legacy:
      host: old-server.example.com
      user: admin
      password: ${secrets.legacy_password}  # never hardcode
```

## Проверка ключа хоста {#host-key-checking}

По умолчанию `hostKeyChecking` имеет значение `accept-new`: ключ хоста сохраняется при первом подключении, а при последующем несовпадении соединение отклоняется.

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

Используйте `off` только для одноразовых хостов, например тестовых контейнеров.

## Переменные окружения {#environment-variables}

Поле `env` применяется к каждой команде, выполняемой на цели:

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

## Организация хостов {#organizing-hosts}

Связанные хосты описываются как отдельные записи; соглашение об именовании позволяет удобно обращаться к ним:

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

Задачи могут выполнять один шаг сразу на нескольких хостах — см. [Многошаговые задачи](../tasks/multi-step-tasks.md).

## Примеры {#examples}

### Продакшен-веб-сервер {#production-web-server}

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

### Сервер разработки {#development-server}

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

## Устранение неполадок {#troubleshooting}

```bash
# Test the connection
xec on hosts.production-web "echo ok"

# Verbose output
xec --verbose on hosts.production-web "echo ok"

# Show the resolved target configuration
xec config get targets.hosts.production-web
```

Типичные сбои:

- **Permission denied** — неверный `user`, неверный путь к ключу или права доступа к нему. Для ключей должны быть установлены права `chmod 600`.
- **Host key verification failed** — ключ хоста изменился с момента его сохранения. Удалите устаревшую запись из `known_hosts` или укажите в `knownHostsPath` актуальный файл.
- **Connection refused** — неверный `port` или на целевом хосте не запущен `sshd`.

## Рекомендации по безопасности {#security-practices}

- Предпочитайте аутентификацию по ключу вместо пароля.
- Храните пароли и парольные фразы в [секретах](../../commands/built-in/secrets.md) (`${secrets.name}`), а не в YAML-файле.
- Для продакшен-целей используйте `hostKeyChecking: strict`.
- Помещайте в `env` только действительно нужные переменные; секретам там не место.

## Следующие шаги {#next-steps}

- [Цели Docker](./docker-targets.md) — настройка контейнеров
- [Цели Kubernetes](./kubernetes-targets.md) — настройка подов

## См. также {#see-also}

- [Выполнение по SSH](../../targets/ssh/overview.md) — сам SSH-адаптер: sudo, SFTP, туннели
- [Команда on](../../commands/built-in/on.md) — запуск команд на SSH-хостах
- [Команда copy](../../commands/built-in/copy.md) — копирование файлов по SSH
- [Команда forward](../../commands/built-in/forward.md) — SSH-туннелирование
