---
sidebar_position: 1
title: "Огляд цілей виконання"
description: "Єдиний API виконання для локальних оболонок, SSH-хостів, контейнерів Docker і подів Kubernetes"
slug: "/uk/docs/targets/overview"
locale: "uk"
canonicalId: "targets/overview"
canonicalSha256: "9d21a91d024815f6"
---

# Огляд цілей виконання {#targets-overview}

Ціль — це середовище, у якому виконується команда. Xec постачає чотири типи цілей: локальна машина, SSH-хости, контейнери Docker і поди Kubernetes. Усі чотири працюють за єдиним API шаблонних літералів, тому код, який запускає команду, не змінюється при зміні місця її виконання.

```typescript
import { $ } from '@xec-sh/core';

await $`uptime`;                          // local machine
await $.ssh('deploy@web-1')`uptime`;      // SSH host
await $.docker('my-app')`uptime`;         // Docker container
await $.k8s('prod/api-7d9f')`uptime`;     // Kubernetes pod
```

Кожна ціль реалізована як адаптер у `@xec-sh/core`. Адаптери завантажуються ліниво — скрипт, який ніколи не звертається до Kubernetes, не витрачає ресурси на завантаження адаптера Kubernetes.

## Чотири типи цілей {#the-four-targets}

### [Локальна машина](./local/overview.md) {#local}

Варіант за замовчуванням. Команди запускаються на машині, що виконує скрипт, через спільний API `node:child_process` у Node, Bun і Deno — без додаткового налаштування. У розділі описано [вибір оболонки](./local/shell-config.md) та [усунення несправностей](./local/troubleshooting.md) локального виконання.

### [SSH](./ssh/overview.md) {#ssh}

Команди виконуються на віддалених хостах через пули з'єднань, якими керує `@xec-sh/ssh`. У розділі описано [налаштування з'єднань](./ssh/connection-config.md), [автентифікацію](./ssh/authentication.md), [sudo та безпеку](./ssh/sudo-security.md), [тунелювання](./ssh/tunneling.md) і [пакетні операції](./ssh/batch-operations.md) на багатьох хостах.

### [Docker](./docker/overview.md) {#docker}

Команди виконуються всередині контейнерів шляхом виклику вашого локального клієнта `docker` — або через `exec` у запущений контейнер, або через тимчасовий `run` з образу. У розділі розглядаються [API життєвого циклу контейнера](./docker/container-lifecycle.md), [інтеграція з Compose](./docker/compose-integration.md), [томи](./docker/volume-management.md) та [мережа](./docker/networking.md).

### [Kubernetes](./kubernetes/overview.md) {#kubernetes}

Команди виконуються всередині подів через `kubectl exec` з адресацією простору імен, контейнера та контексту `kubeconfig`. У розділі описано [виконання в подах](./kubernetes/pod-execution.md), [багатоконтейнерні поди](./kubernetes/multi-container.md), [перенаправлення портів](./kubernetes/port-forwarding.md), [потокове читання журналів](./kubernetes/log-streaming.md) та [операції з файлами](./kubernetes/file-operations.md).

## Що залишається незмінним між цілями {#what-stays-the-same-across-targets}

Кожна ціль повертає однаковий об'єкт `ExecutionResult` — `stdout`, `stderr`, `exitCode` та `ok` — і однаково викидає виняток у разі помилки, якщо ви явно не відмовилися від цього:

```typescript
const result = await $.ssh('deploy@web-1')`systemctl is-active nginx`.nothrow();
if (!result.ok) {
  console.error(`nginx is not active: ${result.stderr.trim()}`);
}
```

Кожен контекст цілі підтримує однакове ланцюгове налаштування перед запуском команди:

```typescript
const app = $.docker('my-app')
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000);

await app`npm run build`;
```

Значення, інтерпольовані в шаблон, екрануються під оболонку цілі в кожному адаптері. `$.transfer.copy` переміщує файли між локальними, SSH- та Docker-цілями (Kubernetes має власні [операції з файлами](./kubernetes/file-operations.md), побудовані на `kubectl cp`). Завдяки уніфікованому інтерфейсу функція, яка приймає рушій виконання, працює без змін із будь-якою з чотирьох цілей — посібник [Робота в різних середовищах](../guides/infrastructure/multi-environment.md) спирається саме на це, розглядаючи розгортання на кількох хостах, повторні спроби та міжцільові конвеєри.

## Цілі в CLI {#targets-in-the-cli}

Скрипти обирають ціль у коді, як показано вище. CLI бере її з `.xec/config.yaml`, де іменовані цілі містять параметри підключення:

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
  containers:
    app:
      container: my-app
```

```bash
xec on hosts.production "systemctl status nginx"   # SSH host
xec in containers.app "npm test"                   # Docker container
```

У розділі [Конфігурація цілей](../configuration/targets/overview.md) наведено повну YAML-схему для кожного типу цілей.
