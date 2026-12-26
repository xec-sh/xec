---
sidebar_position: 5
title: "Потоковое чтение логов"
description: "Получение и отслеживание логов Kubernetes с ограниченной буферизацией и явным завершением"
slug: "/ru/docs/targets/kubernetes/log-streaming"
locale: "ru"
canonicalId: "targets/kubernetes/log-streaming"
canonicalSha256: "fea44fe0cdf39fbd"
---

# Потоковое чтение логов {#log-streaming}

Дескрипторы подов запускают `kubectl logs` с пространством имён, контекстом и файлом kubeconfig, выбранными в `$.k8s(...)`. Разовое чтение возвращает текст целиком; потоковое чтение предоставляет дескриптор с наблюдаемым завершением и ожидаемой остановкой.

## Статическое получение логов {#static-retrieval}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const logs = await pod.logs({ tail: 100, timestamps: true });
console.log(logs);

// Requires an actual previous container instance.
const previous = await pod.logs({ previous: true, tail: 200 });
```

Метод `pod.logs()` не отслеживает новые записи. Ненулевой код выхода `kubectl` отклоняет промис ошибкой `ExecutionError` с `code: 'KUBERNETES_ERROR'`.

## Потоковое чтение в реальном времени {#real-time-streaming}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.streamLogs(
  line => process.stdout.write(line),
  { follow: true, tail: 10, maxBuffer: 1024 * 1024 }
);

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

Функция обратного вызова получает завершённые строки вместе с их исходным символом перевода строки. Пустые строки, пробелы и многобайтовые символы UTF-8, разбитые между нативными фрагментами вывода, сохраняются без искажений. Незавершённая последняя строка передаётся один раз без добавления перевода строки. Обрезка пробелов или форматирование остаются на усмотрение вызывающего кода.

Промис `stream.completion` завершается после окончания работы дочернего процесса и чтения всего его вывода. Он отклоняется при аварийном завершении процесса, ошибке в колбэке, отмене, истечении срока ожидания или превышении размера буфера. Вызов `await stream.stop()` запрашивает завершение и ожидает того же самого `completion`; повторные вызовы разделяют общий результат. Намеренная остановка не порождает ошибку `kubectl`, однако уже зафиксированный сбой остаётся ошибкой.

Метод `follow()` включает `follow: true`; в его параметрах исключены поля `follow` и `previous`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.follow(line => process.stdout.write(line), {
  tail: 20, timestamps: true,
});

// When the owning operation is finished:
await stream.stop();
```

## Сроки ожидания и отмена {#deadlines-and-cancellation}

По умолчанию потоки с отслеживанием не имеют срока ожидания. Параметр `timeout` задаётся в миллисекундах; значение `0` отключает ограничение. Для потоков без отслеживания применяется настроенный срок ожидания адаптера. Параметр `maxBuffer` ограничивает размер каждой отдельной строки лога и перехваченного stderr, а не всего потока целиком. Превышение лимита или истечение срока ожидания останавливает принадлежащий операции процесс `kubectl` до того, как `completion` перейдёт в состояние отклонения.

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const cancellation = new AbortController();
const stream = await pod.follow(line => process.stdout.write(line), {
  signal: cancellation.signal,
  timeout: 60_000,
  maxBuffer: 1024 * 1024,
});

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

При встраивании этого API передавайте `AbortSignal` от родительской операции. В CLI-скрипте Xec функция `getExecutionSignal()` предоставляет область кооперативной отмены команды; не устанавливайте конкурирующие обработчики сигналов процесса.

## Потоковое чтение из конкретного контейнера {#container-specific-streaming}

```typescript
const multiPod = $.k8s({ namespace: 'production' }).pod('multi-container-pod');
const stream = await multiPod.follow(line => process.stdout.write(line), {
  container: 'nginx', tail: 50,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## Низкоуровневая форма через адаптер {#low-level-adapter-form}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;
const stream = await k8s.streamLogs('web-server-pod', line => process.stdout.write(line), {
  namespace: 'production', context: 'production-cluster',
  follow: true, timestamps: true,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## Несколько подов {#multiple-pods}

Встроенной агрегации нет. Управляйте каждым потоком отдельно, подписывайте обработчики `completion` и дожидайтесь остановки всех потоков. Блок `finally` также страхует ситуацию, когда не удалось запустить один из следующих потоков после открытия предыдущего.

```typescript
import type { K8sLogStream } from '@xec-sh/core';

async function streamAll(pods: string[], namespace: string, signal: AbortSignal) {
  const streams: K8sLogStream[] = [];
  try {
    for (const name of pods) {
      streams.push(await $.k8s({ namespace }).pod(name).follow(
        line => process.stdout.write(`[${name}] ${line}`), { signal, tail: 50 },
      ));
    }
    await Promise.all(streams.map(stream => stream.completion));
  } finally {
    await Promise.allSettled(streams.map(stream => stream.stop()));
  }
}
```

## Рекомендации {#best-practices}

- Ограничивайте `tail`, чтобы сократить объём начальной истории, передаваемой перед переходом в режим отслеживания.
- Отслеживайте `completion`: получение дескриптора ещё не гарантирует, что поток останется работоспособным.
- Вызывайте `stop()` перед освобождением ресурсов, принадлежащих вашей операции.
- Параметр `previous: true` требует наличия реального предыдущего экземпляра контейнера; автоматического отката к текущему контейнеру нет.
