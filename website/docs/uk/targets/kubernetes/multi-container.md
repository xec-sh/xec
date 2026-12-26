---
sidebar_position: 3
title: "Багатоконтейнерні поди"
description: "Вибір конкретних контейнерів у багатоконтейнерних подах Kubernetes"
slug: "/uk/docs/targets/kubernetes/multi-container"
locale: "uk"
canonicalId: "targets/kubernetes/multi-container"
canonicalSha256: "8446113f56cce4d9"
---

# Багатоконтейнерні поди {#multi-container-pods}

У поді може працювати кілька контейнерів — основний процес разом із сайдкар-контейнерами для логування, проксіювання або збору метрик. Команда `kubectl exec` виконується рівно в одному контейнері за виклик, тому параметр `container` у Xec визначає, у якому саме.

## Вибір контейнера {#targeting-a-container}

Параметр `container` задається під час створення цілі — через об'єктну форму або суфікс `:container` у скороченому записі — а не через ланцюжковий виклик:

```typescript
import { $ } from '@xec-sh/core';

await $.k8s({ pod: 'web-app-pod', container: 'app', namespace: 'production' })`curl -s http://localhost:8080/health`;

await $.k8s({ pod: 'web-app-pod', container: 'log-collector', namespace: 'production' })`tail -n 50 /var/log/app.log`;

// Shorthand form
await $.k8s('production/web-app-pod:log-collector')`tail -n 50 /var/log/app.log`;
```

Без параметра `container` команда `kubectl exec` використовує типовий контейнер пода (перший за списком).

## Виявлення контейнерів {#discovering-containers}

На рівні Xec немає окремого списку контейнерів — запитуйте `kubectl` безпосередньо через адаптер:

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

## Виконання команди в кожному контейнері {#running-a-command-in-every-container}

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

Кожен контейнер отримує власний процес `kubectl exec` — групування немає, тож це один підпроцес на кожен контейнер для кожної команди.

## Контейнери мають спільну мережу пода {#containers-share-the-pods-network}

Усі контейнери в поді ділять один мережевий простір імен, а отже й одну IP-адресу. Контейнер, який слухає порт 8080, доступний за адресою `localhost:8080` з будь-якого іншого контейнера в тому самому поді, а [переадресація портів](./port-forwarding.md) спрямовується на под, а не на конкретний контейнер — у `portForward` немає параметра `container`. Обирайте потрібний контейнер, вказуючи відповідний віддалений порт, а не назву контейнера.

## Пов'язані матеріали {#related}

- [Виконання в подах](./pod-execution.md) — робота з TTY, stdin, режимом shell/raw та обробкою помилок (усе це однаково працює для кожного контейнера).
- [Переадресація портів](./port-forwarding.md)
- [Файлові операції](./file-operations.md)
