---
title: "Цели Kubernetes"
description: "Настройка целевых подов Kubernetes для выполнения команд в кластере"
slug: "/ru/docs/configuration/targets/kubernetes-targets"
locale: "ru"
canonicalId: "configuration/targets/kubernetes-targets"
canonicalSha256: "8a82471be3031e4f"
---

# Цели Kubernetes {#kubernetes-targets}

Цели Kubernetes выполняют команды внутри подов через `kubectl exec`. Объявляйте их в разделе `targets.pods` файла `.xec/config.yaml` и обращайтесь к ним как `pods.<name>`.

## Базовая конфигурация {#basic-configuration}

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: api-server-7d9c5b4f8-x2n4l
      container: app
```

```bash
xec in pods.api "ps aux"
```

Утилита `kubectl` должна быть установлена и аутентифицирована в кластере.

## Справочник {#reference}

Поля, которые CLI передаёт адаптеру Kubernetes:

```yaml
targets:
  pods:
    example:
      # Pod identification
      pod: api-server-abc123        # pod name, or a label selector: "-l app=api"
      namespace: production          # default: "default"
      container: app                 # container within the pod (default: first)

      # Cluster selection
      context: prod-cluster          # kubectl context; default: current-context
      kubeconfig: ~/.kube/prod       # kubeconfig file; default: ambient

      # Exec behaviour
      tty: true                      # allocate a TTY
      stdin: true                    # keep stdin open
      execFlags: ["--request-timeout=30s"]  # extra flags passed to kubectl exec

      # Environment for every command on this target
      env:
        DEPLOY_ENV: production
```

Значение `pod`, начинающееся с `-l`, перед запуском `exec` разрешается в первый под, соответствующий селектору меток:

```yaml
targets:
  pods:
    frontend:
      namespace: production
      pod: "-l app=frontend"
```

Другие ключи в записи пода (`selector`, `timeout`, `shell`, индивидуальные ограничения буфера цели) принимаются парсером, но не передаются в соединение.

## Явное указание кластера {#naming-a-cluster-explicitly}

Без поля `context` цель относится к тому кластеру, который в данный момент указан в `kubectl config current-context` — цель с именем `production` может незаметно выполниться в staging-окружении. Для продакшен-целей следует явно указывать имя кластера:

```yaml
targets:
  pods:
    prod-api:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
```

## Переменные окружения {#environment-variables}

Поле `env` применяется к каждой команде, выполняемой на данной цели:

```yaml
targets:
  pods:
    worker:
      namespace: jobs
      pod: "-l app=worker"
      env:
        QUEUE: high-priority
```

## Примеры {#examples}

### Миграция базы данных {#database-migration}

```yaml
targets:
  pods:
    db-migrate:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
      container: app
```

```bash
xec in pods.db-migrate "npm run migrate"
```

### Отладка конкретного пода {#debugging-a-specific-pod}

```yaml
targets:
  pods:
    debug:
      namespace: staging
      pod: api-server-7d9c5b4f8-x2n4l
      tty: true
      stdin: true
```

## Устранение неполадок {#troubleshooting}

```bash
# Test the target
xec in pods.api "echo ok"

# Verbose output
xec --verbose in pods.api "echo ok"

# Show the resolved target configuration
xec config get targets.pods.api

# Check what kubectl itself sees
kubectl --context prod-cluster -n production get pods
```

Типичные сбои:

- **Под не найден** — имя пода устарело (поды пересоздаются при каждом развёртывании) либо селектору не соответствует ни один под. Предпочитайте селекторы `-l` буквальным именам подов.
- **Неверный кластер** — поле `context` не задано, и `current-context` указывает на другой кластер.
- **Контейнер не найден** — в поде несколько контейнеров, и указанный в `container:` отсутствует среди них. Выведите список контейнеров командой `kubectl get pod <name> -o jsonpath='{.spec.containers[*].name}'`.

## Следующие шаги {#next-steps}

- [Цели SSH](./ssh-targets.md) — конфигурация удалённых хостов
- [Цели Docker](./docker-targets.md) — конфигурация контейнеров

## Смотрите также {#see-also}

- [Выполнение в Kubernetes](../../targets/kubernetes/overview.md) — адаптер Kubernetes и API подов
- [Команда in](../../commands/built-in/in.md) — запуск команд в подах
- [Команда forward](../../commands/built-in/forward.md) — переадресация портов
- [Команда logs](../../commands/built-in/logs.md) — потоковый просмотр журналов
