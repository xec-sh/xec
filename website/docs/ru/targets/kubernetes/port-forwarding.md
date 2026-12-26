---
sidebar_position: 4
title: "Проброс портов"
description: "Проброс портов Kubernetes для локального доступа к сервисам в поде"
slug: "/ru/docs/targets/kubernetes/port-forwarding"
locale: "ru"
canonicalId: "targets/kubernetes/port-forwarding"
canonicalSha256: "b3c91ebf4007569c"
---

# Проброс портов {#port-forwarding}

Проброс портов запускает `kubectl port-forward` как дочерний процесс и привязывает локальный порт к порту пода. Он обращается к общему сетевому пространству имён пода, а не к отдельному контейнеру — см. [Многоконтейнерные поды](./multi-container.md).

## Фиксированный локальный порт {#fixed-local-port}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-app');

const forward = await pod.portForward(8080, 80); // already open when this resolves
console.log(`Access app at: http://localhost:${forward.localPort}`);

await $`curl http://localhost:8080/health`;

await forward.close();
```

## Динамический локальный порт {#dynamic-local-port}

Позвольте `kubectl` запросить локальный порт у ОС. Возвращённый `localPort` — это
фактический прослушиваемый порт, о котором сообщил `kubectl`, а не случайный кандидат, выбранный заранее:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForwardDynamic(3000); // remote port 3000, local port assigned
console.log(`API available at: http://localhost:${forward.localPort}`);

await forward.close();
```

## Состояние проброса {#forward-state}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForward(5432, 5432);

console.log(forward.localPort, forward.remotePort, forward.isOpen); // true

await forward.close();
console.log(forward.isOpen); // false
```

Всегда закрывайте открытые пробросы — каждый из них представляет собой работающий подпроцесс `kubectl`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const dbForward = await pod.portForward(5432, 5432);
try {
  await $`pg_dump -h localhost -p ${dbForward.localPort} mydb > backup.sql`;
} finally {
  await dbForward.close();
}
```

## Сроки ожидания, отмена и владение {#deadlines-cancellation-and-ownership}

Оба метода пода принимают `{ timeout, signal, maxBuffer }` в качестве последнего аргумента.
`timeout` ограничивает время ожидания готовности в миллисекундах (`0` отключает этот лимит). Сигнал
`signal` остаётся привязанным и после готовности, поэтому отмена также закрывает открытый
проброс. Контекст и `kubeconfig` из цели пода применяются к операции.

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

Промис отклоняется, если `kubectl` завершается до сообщения о готовности, даже с нулевым кодом
выхода. `close()` ожидает нативного завершения; освобождение адаптера (disposal) также ожидает
завершения его открытых или запускающихся пробросов. Готовый проброс может остановиться позже: `isOpen`
отражает это состояние, но связность на уровне приложения всё равно нужно проверять.

## Несколько пробросов {#multiple-forwards}

```typescript
const k8s = $.k8s({ namespace: 'production' });

const webForward = await k8s.pod('web-server').portForward(8080, 80);
const dbForward = await k8s.pod('database').portForward(5432, 5432);

await $`curl http://localhost:${webForward.localPort}/health`;
await $`pg_isready -h localhost -p ${dbForward.localPort}`;

await Promise.all([webForward.close(), dbForward.close()]);
```

## Низкоуровневая форма адаптера {#low-level-adapter-form}

Без дескриптора пода собственный метод адаптера `portForward` требует явного вызова `.open()` — в отличие от API пода, он не открывается автоматически:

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

## Обработка ошибок {#error-handling}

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

## Лучшие практики {#best-practices}

- Предпочитайте динамические порты (`portForwardDynamic`), чтобы избегать конфликтов локальных портов.
- Вызывайте `await close()` в блоке `finally` и передавайте `signal` владеющей операции. Скрипты CLI Xec используют собственную область отмены вместо конкурирующих обработчиков сигналов процесса.
- По умолчанию `kubectl port-forward` привязывается только к localhost; без дополнительной настройки пробросы недоступны с других машин.
- Проверяйте связность перед тем, как полагаться на проброс: `` await $`nc -z localhost ${forward.localPort}`.nothrow() ``.
