---
sidebar_position: 4
title: "Перенаправлення портів"
description: "Перенаправлення портів Kubernetes для локального доступу до сервісів у подах"
slug: "/uk/docs/targets/kubernetes/port-forwarding"
locale: "uk"
canonicalId: "targets/kubernetes/port-forwarding"
canonicalSha256: "b3c91ebf4007569c"
---

# Перенаправлення портів {#port-forwarding}

Перенаправлення портів запускає `kubectl port-forward` як дочірній процес і прив'язує локальний порт до порту пода. Воно спрямоване на спільний мережевий простір імен пода, а не на окремий контейнер — див. [Багатоконтейнерні поди](./multi-container.md).

## Фіксований локальний порт {#fixed-local-port}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-app');

const forward = await pod.portForward(8080, 80); // already open when this resolves
console.log(`Access app at: http://localhost:${forward.localPort}`);

await $`curl http://localhost:8080/health`;

await forward.close();
```

## Динамічний локальний порт {#dynamic-local-port}

Дозвольте kubectl запросити в ОС вільний локальний порт. Повернутий `localPort` — це
фактичний порт прослуховування, повідомлений kubectl, а не випадковий кандидат, вгаданий наперед:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForwardDynamic(3000); // remote port 3000, local port assigned
console.log(`API available at: http://localhost:${forward.localPort}`);

await forward.close();
```

## Стан перенаправлення {#forward-state}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForward(5432, 5432);

console.log(forward.localPort, forward.remotePort, forward.isOpen); // true

await forward.close();
console.log(forward.isOpen); // false
```

Завжди закривайте відкриті перенаправлення — кожне з них є живим дочірнім процесом `kubectl`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const dbForward = await pod.portForward(5432, 5432);
try {
  await $`pg_dump -h localhost -p ${dbForward.localPort} mydb > backup.sql`;
} finally {
  await dbForward.close();
}
```

## Дедлайни, скасування та володіння {#deadlines-cancellation-and-ownership}

Обидва методи пода приймають `{ timeout, signal, maxBuffer }` як останній аргумент.
`timeout` обмежує час очікування готовності в мілісекундах (`0` вимикає цей дедлайн). Сигнал
залишається прикріпленим і після готовності, тож скасування також закриває відкрите
перенаправлення. Контекст і kubeconfig із цільового середовища пода застосовуються до операції.

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
import { getExecutionSignal } from '@xec-sh/core';

const forward = await pod.portForwardDynamic(3000, {
  timeout: 10_000,
  signal: getExecutionSignal(),
  maxBuffer: 1024 * 1024,
});
try {
  await $`curl http://localhost:${forward.localPort}/health`;
} finally {
  await forward.close();
}
```

Проміс відхиляється, якщо kubectl завершується до повідомлення про готовність, навіть із нульовим
кодом завершення. `close()` чекає на нативне завершення процесу; звільнення ресурсів адаптера також чекає
на його відкриті або ті, що запускаються, перенаправлення. Готове перенаправлення згодом може зупинитися: `isOpen`
відображає цей стан, а зв'язність на рівні застосунку все одно потребує перевірки.

## Кілька перенаправлень {#multiple-forwards}

```typescript
const k8s = $.k8s({ namespace: 'production' });

const webForward = await k8s.pod('web-server').portForward(8080, 80);
const dbForward = await k8s.pod('database').portForward(5432, 5432);

await $`curl http://localhost:${webForward.localPort}/health`;
await $`pg_isready -h localhost -p ${dbForward.localPort}`;

await Promise.all([webForward.close(), dbForward.close()]);
```

## Низькорівнева форма адаптера {#low-level-adapter-form}

Без дескриптора пода власний метод `portForward` адаптера потребує явного виклику `.open()` — на відміну від API пода, він не відкривається автоматично:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

const forward = await k8s.portForward('nginx-pod', 0, 80, {
  namespace: 'production',
  dynamicLocalPort: true,
});
await forward.open();

await forward.close();
```

## Обробка помилок {#error-handling}

```typescript
async function robustPortForward(podName: string, localPort: number, remotePort: number) {
  const pod = $.k8s({ namespace: 'default' }).pod(podName);

  try {
    return await pod.portForward(localPort, remotePort);
  } catch (error) {
    if (error instanceof Error && error.message.includes('address already in use')) {
      return await pod.portForwardDynamic(remotePort);
    }
    throw error;
  }
}
```

## Найкращі практики {#best-practices}

- Віддавайте перевагу динамічним портам (`portForwardDynamic`), щоб уникати конфліктів локальних портів.
- Викликайте `close()` із await у блоці `finally` і передавайте сигнал операції-власника. Скрипти Xec CLI використовують його область скасування замість конкуруючих обробників сигналів процесу.
- `kubectl port-forward` за замовчуванням прив'язується лише до localhost; перенаправлення недоступні з інших машин без додаткового налаштування.
- Перевіряйте з'єднання перед використанням перенаправлення: `` await $`nc -z localhost ${forward.localPort}`.nothrow() ``.
