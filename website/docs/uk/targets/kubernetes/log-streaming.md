---
sidebar_position: 5
title: "Потокове читання логів"
description: "Отримання та відстеження логів Kubernetes з обмеженою буферизацією та явним завершенням"
slug: "/uk/docs/targets/kubernetes/log-streaming"
locale: "uk"
canonicalId: "targets/kubernetes/log-streaming"
canonicalSha256: "fea44fe0cdf39fbd"
---

# Потокове читання логів {#log-streaming}

Дескриптори подів запускають `kubectl logs` із простором імен, контекстом і kubeconfig, вибраними в `$.k8s(...)`. Одноразове отримання повертає текст; потокове читання надає дескриптор зі спостережуваним завершенням та очікуваною зупинкою.

## Статичне отримання {#static-retrieval}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const logs = await pod.logs({ tail: 100, timestamps: true });
console.log(logs);

// Requires an actual previous container instance.
const previous = await pod.logs({ previous: true, tail: 200 });
```

`pod.logs()` не відстежує подальші логи. Ненульовий код завершення `kubectl` відхиляє проміс з `ExecutionError` та `code: 'KUBERNETES_ERROR'`.

## Потокове читання в реальному часі {#real-time-streaming}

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

Зворотний виклик отримує завершені рядки разом з їхнім оригінальним символом нового рядка. Порожні рядки, пробільні символи та UTF-8, розбиті між нативними фрагментами, зберігаються. Незавершений останній рядок передається один раз без додавання символу нового рядка. Обрізання пробілів або форматування залишається на розсуд викликача.

`stream.completion` завершується після закінчення роботи дочірнього процесу та його виводу. Він відхиляється у разі аварійного виходу, помилки зворотного виклику, скасування, спливу крайнього строку або перевищення ліміту буфера. `await stream.stop()` надсилає запит на припинення й очікує того самого завершення; повторні виклики поділяють той самий результат. Навмисна зупинка не створює штучної помилки `kubectl`, але вже зафіксований збій залишається збоєм.

`follow()` вмикає `follow: true`; його параметри не містять `follow` і `previous`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.follow(line => process.stdout.write(line), {
  tail: 20, timestamps: true,
});

// When the owning operation is finished:
await stream.stop();
```

## Крайні строки та скасування {#deadlines-and-cancellation}

Потоки відстеження (`follow`) за замовчуванням не мають крайнього строку. `timeout` задається в мілісекундах; `0` вимикає його. Потоки без відстеження використовують крайній строк, налаштований в адаптері. `maxBuffer` обмежує кожен рядок логу та захоплений stderr, замість того щоб утримувати в пам'яті весь потік. Перевищення ліміту або крайнього строку зупиняє власний процес `kubectl` до того, як `completion` відхилиться.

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

Передавайте `AbortSignal` відповідної операції під час вбудовування цього API. У сценарії Xec CLI функція `getExecutionSignal()` надає область кооперативного скасування команди; не встановлюйте конкуруючі обробники сигналів процесу.

## Потокове читання для конкретного контейнера {#container-specific-streaming}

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

## Низькорівнева форма адаптера {#low-level-adapter-form}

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

## Кілька подів {#multiple-pods}

Вбудованої агрегації немає. Керуйте кожним потоком окремо, підключайте обробники завершення й очікуйте зупинки всіх потоків. Блок `finally` також охоплює ситуацію, коли наступний потік не вдалося запустити після того, як попередній уже було відкрито.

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

## Найкращі практики {#best-practices}

- Обмежуйте `tail`, щоб зменшити обсяг початкової історії, яка передається перед переходом у режим відстеження.
- Спостерігайте за `completion`; саме отримання дескриптора не гарантує, що потік залишатиметься справним.
- Викликайте `await stream.stop()` перед звільненням ресурсів, якими володіє ваша операція.
- `previous: true` вимагає наявності реального попереднього екземпляра контейнера; резервного механізму немає.
