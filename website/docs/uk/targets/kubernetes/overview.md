---
sidebar_position: 1
title: "Огляд цілей Kubernetes"
description: "Виконання команд у подах Kubernetes через kubectl exec із вибором пода, простору імен, контейнера та контексту кількох кластерів"
slug: "/uk/docs/targets/kubernetes/overview"
locale: "uk"
canonicalId: "targets/kubernetes/overview"
canonicalSha256: "7c3f7ed6c488b883"
---

# Огляд цілей Kubernetes {#kubernetes-target-overview}

## Огляд {#overview}

Цілі Kubernetes виконують команди всередині подів через виклик `kubectl exec`. Xec не звертається до Kubernetes API напряму — він керує бінарним файлом `kubectl` так само, як ви робили б це з термінала. Адаптер розташований у `packages/core/src/adapters/kubernetes/`.

## Передумови {#prerequisites}

```bash
kubectl version --client
kubectl cluster-info
kubectl config current-context
```

Адаптер шукає `kubectl` у типових місцях встановлення (Homebrew, Docker Desktop, стандартні шляхи Linux), а інакше використовує `kubectl` із `PATH`. Задайте `kubectlPath` явно, якщо ваш файл розташований в іншому місці.

## Базове виконання {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// Shorthand: [namespace/]pod[:container]
await $.k8s('api-pod')`ls -la /app`;
await $.k8s('prod/api-7d9f')`hostname`;
await $.k8s('prod/api-7d9f:sidecar')`ps aux`;

// Object form — the only form that accepts every option
await $.k8s({ pod: 'api-pod', namespace: 'production', container: 'app' })`npm test`;
```

`$.k8s(target)` приймає рівно один аргумент — або скорочений рядок, або об'єкт параметрів; поєднувати їх не можна. Метод `.container(...)` для подальшого виклику в ланцюжку відсутній; задавайте контейнер у початковому виклику або через суфікс `:container` у скороченому записі.

## Ланцюжкові виклики {#chaining}

`$.k8s(...)` повертає контекст, який можна уточнити перед виконанням команди:

```typescript
const app = $.k8s({ pod: 'api-pod' })
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000)                              // milliseconds; duration strings such as '30s' also work
  .retry({ maxRetries: 3, initialDelay: 1000 });

await app`npm test`;
```

Кожен виклик повертає новий контекст, а не змінює поточний, тому він комбінується так само, як інші адаптери. `.env(...)` об'єднує змінні з уже заданими; решта методів замінюють попередні значення.

## API пода {#the-pod-api}

`.pod(name)` повертає дескриптор, прив'язаний до одного пода в уже заданому на контексті просторі імен, із ширшими можливостями, ніж звичайний `exec`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');

await pod.exec`hostname`;                // through a shell, interpolated values quoted
await pod.raw`echo "no escaping here"`;  // values interpolated literally

await pod.logs({ tail: 100 });
await pod.portForward(8080, 80);
await pod.copyTo('./config.json', '/app/config.json');
```

`pod.exec` і `pod.raw` повертають той самий `ProcessPromise`, що й будь-яка команда Xec — працюють `.nothrow()`, `.timeout()`, ітерація рядків через `for await` і `.pipe()`. Детальніше див. у розділах [Виконання в подах](./pod-execution.md) та [Багатоконтейнерні поди](./multi-container.md) щодо вибору контейнера, а також [Потокове читання логів](./log-streaming.md), [Прокидання портів](./port-forwarding.md) і [Операції з файлами](./file-operations.md) для кожної можливості окремо.

## Кластер і контекст {#cluster-and-context}

Кожен виклик може вказувати власний кластер:

```typescript
await $.k8s({ pod: 'api', context: 'production-cluster', kubeconfig: '/etc/kubernetes/production.yaml' })`whoami`;
```

Без `context` ціль виконується проти того кластера, на який наразі вказує `kubectl config current-context` на машині запуску — задавайте його явно для всього, що має потрапити на конкретний кластер незалежно від локального стану `kubectl` оператора.

Щоб задати значення за замовчуванням для всіх викликів `$.k8s(...)` замість їх повторення, налаштуйте адаптер один раз заздалегідь:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    kubernetes: {
      context: 'production-cluster',
      kubeconfig: '/etc/kubernetes/production.yaml',
      namespace: 'production',
      kubectlPath: '/usr/local/bin/kubectl',
      kubectlTimeout: 30000,
    },
  },
});
```

Значення, передані в окремий виклик `$.k8s(...)`, перевизначають ці параметри за замовчуванням.

## Низькорівневий доступ до адаптера {#low-level-adapter-access}

Для операцій, які не покриває API пода — перевірки готовності пода, розв'язання селектора міток, запуску довільного `kubectl` — звертайтеся до адаптера напряму:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.isPodReady('api-pod', 'production');
const pod = await k8s.getPodFromSelector('app=web', 'production');
const { stdout } = await k8s.executeKubectl(['get', 'pods', '-o', 'name'], {
  context: 'production-cluster', throwOnNonZeroExit: true,
  timeout: 10_000, maxBuffer: 1024 * 1024,
});
```

`new KubernetesAdapter(config)` створює автономний екземпляр поза рушієм із тією самою структурою конфігурації, що й `configure()` вище. Ним не керує `$`, тому викликайте його власний `.dispose()`, коли завершите роботу.

## Обробка помилок {#error-handling}

`executeKubectl` за замовчуванням повертає `{ stdout, stderr, exitCode }` для звичайного ненульового коду завершення. Передайте `throwOnNonZeroExit: true`, щоб у такому разі викидався виняток. Помилка запуску процесу, ліміт виводу, тайм-аут або скасування однаково завершуються відхиленням і ніколи не перетворюються на успішний порожній результат. Тайм-аути та скасування очікують очищення власного процесу.

Відхилений виклик `kubectl` використовує `ExecutionError` із `code: 'KUBERNETES_ERROR'` — `stdout`/`stderr` містяться в `.details`, а не безпосередньо на об'єкті помилки:

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s('worker-pod')`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    console.error(error.code, error.details?.stderr);
  }
}

// Or without throwing
const result = await $.k8s('worker-pod')`risky-operation`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## Пов'язані сторінки {#related}

- [Виконання в подах](./pod-execution.md)
- [Багатоконтейнерні поди](./multi-container.md)
- [Прокидання портів](./port-forwarding.md)
- [Потокове читання логів](./log-streaming.md)
- [Операції з файлами](./file-operations.md)
- [Цілі Kubernetes у `.xec/config.yaml`](../../configuration/targets/kubernetes-targets.md)
- [`xec in` — виконання в подах через CLI](../../commands/built-in/in.md)
