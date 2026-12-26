---
title: "Цілі Kubernetes"
description: "Налаштування цілей подів Kubernetes для виконання команд у кластері"
slug: "/uk/docs/configuration/targets/kubernetes-targets"
locale: "uk"
canonicalId: "configuration/targets/kubernetes-targets"
canonicalSha256: "8a82471be3031e4f"
---

# Цілі Kubernetes {#kubernetes-targets}

Цілі Kubernetes запускають команди всередині подів через `kubectl exec`. Оголошуйте їх у розділі `targets.pods` файлу `.xec/config.yaml`; звертайтеся до них як `pods.<name>`.

## Базова конфігурація {#basic-configuration}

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

`kubectl` має бути встановлений і автентифікований у кластері.

## Довідник {#reference}

Поля, які CLI передає до адаптера Kubernetes:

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

Значення `pod`, яке починається з `-l`, розпізнається до першого пода, що відповідає селектору міток, перед виконанням виклику exec:

```yaml
targets:
  pods:
    frontend:
      namespace: production
      pod: "-l app=frontend"
```

Інші ключі під записом пода (`selector`, `timeout`, `shell`, обмеження буфера для окремої цілі) приймаються парсером, але не передаються у з'єднання.

## Явне зазначення кластера {#naming-a-cluster-explicitly}

Без `context` ціль належить до того кластера, на який у поточний момент вказує `kubectl config current-context` — ціль з назвою `production` може непомітно виконатися проти staging. Для виробничих цілей слід явно вказувати їхній кластер:

```yaml
targets:
  pods:
    prod-api:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
```

## Змінні середовища {#environment-variables}

`env` застосовується до кожної команди, що виконується на цілі:

```yaml
targets:
  pods:
    worker:
      namespace: jobs
      pod: "-l app=worker"
      env:
        QUEUE: high-priority
```

## Приклади {#examples}

### Міграція бази даних {#database-migration}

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

### Налагодження конкретного пода {#debugging-a-specific-pod}

```yaml
targets:
  pods:
    debug:
      namespace: staging
      pod: api-server-7d9c5b4f8-x2n4l
      tty: true
      stdin: true
```

## Усунення несправностей {#troubleshooting}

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

Поширені збої:

- **Под не знайдено** — назва пода застаріла (поди перестворюються під час кожного розгортання) або селектор нічого не знаходить. Надавайте перевагу селекторам `-l` замість буквальних назв подів.
- **Неправильний кластер** — не задано `context`, і `current-context` вказує на інший кластер.
- **Контейнер не знайдено** — под містить кілька контейнерів, і `container:` не відповідає жодному з них. Перегляньте їх список за допомогою `kubectl get pod <name> -o jsonpath='{.spec.containers[*].name}'`.

## Наступні кроки {#next-steps}

- [Цілі SSH](./ssh-targets.md) — налаштування віддалених хостів
- [Цілі Docker](./docker-targets.md) — налаштування контейнерів

## Див. також {#see-also}

- [Виконання в Kubernetes](../../targets/kubernetes/overview.md) — адаптер Kubernetes та API подів
- [Команда in](../../commands/built-in/in.md) — запуск команд у подах
- [Команда forward](../../commands/built-in/forward.md) — перенаправлення портів
- [Команда logs](../../commands/built-in/logs.md) — потокове читання журналів
