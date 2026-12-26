---
sidebar_position: 3
title: "Многоконтейнерные поды"
description: "Обращение к конкретным контейнерам в многоконтейнерных подах Kubernetes"
slug: "/ru/docs/targets/kubernetes/multi-container"
locale: "ru"
canonicalId: "targets/kubernetes/multi-container"
canonicalSha256: "8446113f56cce4d9"
---

# Многоконтейнерные поды {#multi-container-pods}

Под может запускать несколько контейнеров — основной процесс вместе со
служебными контейнерами (sidecars) для логирования, проксирования или сбора
метрик. Команда `kubectl exec` выполняется ровно в одном контейнере за вызов,
поэтому параметр `container` в Xec выбирает, в каком именно.

## Выбор контейнера {#targeting-a-container}

Параметр `container` задаётся там, где создаётся цель — через объектную форму
или суффикс `:container` в сокращённой записи, — а не через цепочку вызовов:

```typescript
import { $ } from '@xec-sh/core';

await $.k8s({ pod: 'web-app-pod', container: 'app', namespace: 'production' })`curl -s http://localhost:8080/health`;

await $.k8s({ pod: 'web-app-pod', container: 'log-collector', namespace: 'production' })`tail -n 50 /var/log/app.log`;

// Shorthand form
await $.k8s('production/web-app-pod:log-collector')`tail -n 50 /var/log/app.log`;
```

Без `container` команда `kubectl exec` использует контейнер пода по умолчанию
(его первый контейнер).

## Обнаружение контейнеров {#discovering-containers}

На уровне Xec нет функции получения списка контейнеров — запросите `kubectl`
напрямую через адаптер:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

async function getContainers(pod: string, namespace: string): Promise<string[]> {
  const { stdout } = await k8s.executeKubectl([
    'get', 'pod', pod,
    '-n', namespace,
    '-o', 'jsonpath={.spec.containers[*].name}',
  ], { throwOnNonZeroExit: true });
  return stdout.trim().split(' ').filter(Boolean);
}
```

## Выполнение команды в каждом контейнере {#running-a-command-in-every-container}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('kubernetes') as KubernetesAdapter;
const { stdout } = await adapter.executeKubectl([
  'get', 'pod', 'multi-container-pod', '-n', 'production',
  '-o', 'jsonpath={.spec.containers[*].name}',
], { throwOnNonZeroExit: true });
const containers = stdout.trim().split(/\s+/).filter(Boolean);

const results = await Promise.all(
  containers.map((container) =>
    $.k8s({ pod: 'multi-container-pod', container, namespace: 'production' })`hostname`.nothrow()
  )
);

containers.forEach((container, i) => {
  console.log(container, results[i]!.ok ? 'ok' : results[i]!.stderr);
});
```

Каждый контейнер получает собственный процесс `kubectl exec` — пакетного
выполнения нет, поэтому на каждый контейнер и каждую команду приходится один
подпроцесс.

## Контейнеры разделяют сеть пода {#containers-share-the-pods-network}

Все контейнеры в поде разделяют одно сетевое пространство имён и, следовательно,
один IP-адрес. Контейнер, слушающий порт 8080, доступен по адресу
`localhost:8080` из любого другого контейнера в том же поде, а
[проброс портов](./port-forwarding.md) нацелен на под, а не на конкретный
контейнер — у `portForward` нет параметра `container`. Выбирайте контейнер,
указывая нужный удалённый порт, а не имя контейнера.

## Связанные разделы {#related}

- [Выполнение команд в подах](./pod-execution.md) — про TTY, stdin, режим shell/raw и обработку ошибок; всё это работает одинаково для каждого контейнера.
- [Проброс портов](./port-forwarding.md)
- [Операции с файлами](./file-operations.md)
