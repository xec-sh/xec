---
sidebar_position: 1
title: "Обзор целевых сред"
description: "Единый API выполнения для локальных оболочек, узлов SSH, контейнеров Docker и подов Kubernetes"
slug: "/ru/docs/targets/overview"
locale: "ru"
canonicalId: "targets/overview"
canonicalSha256: "9d21a91d024815f6"
---

# Обзор целевых сред {#targets-overview}

Целевая среда (target) — это место, где выполняется команда. В Xec их четыре: локальная машина, узлы SSH, контейнеры Docker и поды Kubernetes. Все четыре работают за единым API шаблонных литералов, поэтому код, выполняющий команду, не меняется при смене места выполнения.

```typescript
import { $ } from '@xec-sh/core';

await $`uptime`;                          // local machine
await $.ssh('deploy@web-1')`uptime`;      // SSH host
await $.docker('my-app')`uptime`;         // Docker container
await $.k8s('prod/api-7d9f')`uptime`;     // Kubernetes pod
```

Каждая целевая среда реализована в виде адаптера в `@xec-sh/core`. Адаптеры загружаются лениво — скрипт, который никогда не обращается к Kubernetes, не тратит ресурсы на загрузку адаптера Kubernetes.

## Четыре целевые среды {#the-four-targets}

### [Локальная среда](./local/overview.md) {#local}

Среда по умолчанию. Команды запускаются на машине, выполняющей скрипт, через общий для Node, Bun и Deno API `node:child_process` — никакой настройки не требуется. В этом разделе рассматриваются [выбор оболочки](./local/shell-config.md) и [устранение неполадок](./local/troubleshooting.md) локального выполнения.

### [SSH](./ssh/overview.md) {#ssh}

Команды выполняются на удалённых узлах поверх пула соединений, управляемого `@xec-sh/ssh`. В разделе описаны [настройка подключения](./ssh/connection-config.md), [аутентификация](./ssh/authentication.md), [sudo и безопасность](./ssh/sudo-security.md), [туннелирование](./ssh/tunneling.md) и [пакетные операции](./ssh/batch-operations.md) сразу на множестве хостов.

### [Docker](./docker/overview.md) {#docker}

Команды выполняются внутри контейнеров с помощью вызовов локального `docker` CLI — либо через `exec` в работающий контейнер, либо через эфемерный `run` из образа. Раздел охватывает [API жизненного цикла контейнеров](./docker/container-lifecycle.md), [интеграцию с Compose](./docker/compose-integration.md), [управление томами](./docker/volume-management.md) и [настройку сетей](./docker/networking.md).

### [Kubernetes](./kubernetes/overview.md) {#kubernetes}

Команды выполняются внутри подов через `kubectl exec` с выбором пространства имён, контейнера и контекста `kubeconfig`. Раздел охватывает [выполнение команд в подах](./kubernetes/pod-execution.md), [многоконтейнерные поды](./kubernetes/multi-container.md), [проброс портов](./kubernetes/port-forwarding.md), [потоковое чтение логов](./kubernetes/log-streaming.md) и [операции с файлами](./kubernetes/file-operations.md).

## Что остаётся неизменным между целями {#what-stays-the-same-across-targets}

Любая цель возвращает одинаковый объект `ExecutionResult` — `stdout`, `stderr`, `exitCode` и `ok` — и одинаково выбрасывает исключение при сбое, если вы явно не отключили это поведение:

```typescript
const result = await $.ssh('deploy@web-1')`systemctl is-active nginx`.nothrow();
if (!result.ok) {
  console.error(`nginx is not active: ${result.stderr.trim()}`);
}
```

Каждый контекст целевой среды принимает одинаковую цепочку методов настройки перед запуском команды:

```typescript
const app = $.docker('my-app')
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000);

await app`npm run build`;
```

Значения, интерполируемые в шаблон, экранируются для оболочки целевой среды в каждом адаптере. Метод `$.transfer.copy` переносит файлы между локальной средой, SSH и Docker (у Kubernetes есть собственные [операции с файлами](./kubernetes/file-operations.md) на базе `kubectl cp`). Благодаря единому интерфейсу функция, принимающая движок, без изменений работает с любой из четырёх сред — именно на этом строится руководство [Работа в разных средах](../guides/infrastructure/multi-environment.md), охватывающее развёртывание на множестве узлов, повторные попытки и кросс-средовые конвейеры.

## Целевые среды в CLI {#targets-in-the-cli}

Скрипты выбирают целевую среду в коде, как показано выше. CLI берёт её из `.xec/config.yaml`, где именованные цели хранят параметры подключения:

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

Полная схема YAML для каждого типа целевой среды приведена в разделе [Конфигурация целевых сред](../configuration/targets/overview.md).
