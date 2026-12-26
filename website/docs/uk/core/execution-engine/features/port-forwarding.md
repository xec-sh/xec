---
title: "Перенаправлення портів"
description: "Доступ до віддалених сервісів через кероване перенаправлення портів SSH та Kubernetes"
slug: "/uk/docs/core/execution-engine/features/port-forwarding"
locale: "uk"
canonicalId: "core/execution-engine/features/port-forwarding"
canonicalSha256: "1cd23a91a5313b68"
---

# Перенаправлення портів {#port-forwarding}

Пряме перенаправлення відкриває доступ до одного віддаленого сервісу через локальний слухач. Зворотне перенаправлення SSH відкриває доступ до локального сервісу через слухач на SSH-сервері. Зберігайте дескриптор протягом усієї операції та закривайте його у блоці `finally`.

## Огляд {#overview}

- Локальні тунелі SSH перенаправляють трафік на віддалений хост і порт.
- Зворотні тунелі SSH перенаправляють трафік із віддаленого слухача на локальний хост і порт.
- Перенаправлення Kubernetes відкриває доступ до конкретного порту пода через kubectl.

Використовуйте порти, призначені ОС, коли сторона виклику може прийняти повернену адресу. Застосунок, що використовує перенаправлення, усе одно відповідає за автентифікацію та перевірку готовності сервісу.

## Перенаправлення портів SSH {#ssh-port-forwarding}

### Локальне перенаправлення портів {#local-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({
  localHost: '127.0.0.1',
  remoteHost: 'api.internal',
  remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
  await dispose();
}
```

Повернутий дескриптор надає `localPort`, `localHost`, `remoteHost`, `remotePort`, `isOpen` та `closed`. Метод `open()` повторно відкриває закритий локальний тунель.

### Зворотне перенаправлення портів {#reverse-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.reverseTunnel({
  remoteHost: '127.0.0.1', remotePort: 8080,
  localHost: '127.0.0.1', localPort: 3000,
});
try {
  await remote`curl --fail --silent --show-error --max-time 5 http://127.0.0.1:${tunnel.remotePort}/health`;
} finally {
  await tunnel.close();
  await dispose();
}
```

Локальний сервіс уже має бути запущеним. Віддалений слухач за замовчуванням прив'язується до loopback-адреси. Прив'язуйте іншу адресу лише тоді, коли політика доступу розгортання передбачає таке відкриття.

## Перенаправлення портів Kubernetes {#kubernetes-port-forwarding}

API пода очікує, доки kubectl повідомить про готовність, перш ніж повернути дескриптор. Використовуйте повернутий порт, зокрема при виборі динамічного порту.

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const forward = await pod.portForwardDynamic(3000, { timeout: 10_000 });
try {
  const response = await fetch(`http://127.0.0.1:${forward.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await forward.close();
}
```

Для фіксованого локального порту використовуйте `pod.portForward(8080, 3000, options)`. Дескриптор перенаправлення надає `localPort`, `remotePort`, `isOpen`, `open()` та `close()`.

## Кілька тунелів перенаправлення {#multiple-forwards}

При відкритті пакета тунелів зберігайте успішно відкриті дескриптори, навіть якщо відкриття іншого зазнало невдачі. Дочекайтеся всіх результатів відкриття перед очищенням, щоб пізній успішний тунель також було закрито.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const opened = await Promise.allSettled([
  remote.tunnel({ remoteHost: 'api.internal', remotePort: 8080 }),
  remote.tunnel({ remoteHost: 'metrics.internal', remotePort: 9090 }),
]);
const handles = opened.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
try {
  const failures = opened.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward setup failed');
  console.log(handles.map(handle => handle.localPort));
} finally {
  const closed = await Promise.allSettled(handles.map(handle => handle.close()));
  await dispose();
  const failures = closed.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward cleanup failed');
}
```

Те саме правило володіння застосовується до кількох перенаправлень для подів.

## Міркування щодо безпеки {#security-considerations}

Прив'язуйте слухачі до loopback, перевіряйте ідентифікатори SSH-хостів і фіксуйте контекст та простір імен Kubernetes. Перенаправлення надає доступ із повноваженнями облікового запису SSH або Kubernetes. Додатково застосовуйте власну політику автентифікації та авторизації цільового сервісу.

## Сценарії використання {#use-cases}

### Доступ до бази даних {#database-access}

Підключайтеся клієнтом бази даних через повернутий слухач. Цей приклад припускає, що автентифікація PostgreSQL для `psql` налаштована через схвалений файл паролів або змінні середовища з обліковими даними.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({ remoteHost: 'postgres.internal', remotePort: 5432 });
try {
  await $.exec('psql', {
    args: ['--host', '127.0.0.1', '--port', String(tunnel.localPort),
      '--dbname', 'app', '--set', 'ON_ERROR_STOP=1', '--command', 'SELECT 1'],
    shell: false,
    timeout: '10s',
  });
} finally {
  await tunnel.close();
  await dispose();
}
```

### Налагодження віддаленого пода {#debugging-a-remote-pod}

Відкрийте інспектор пода на динамічному локальному порту та тримайте тунель відкритим, доки оператор не завершить роботу. Застосунок має попередньо увімкнути свій інспектор.

```typescript
import { $ } from '@xec-sh/core';
import { confirm } from '@xec-sh/kit';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const inspector = await pod.portForwardDynamic(9229, { timeout: 10_000 });
try {
  console.log(`Inspector is available at 127.0.0.1:${inspector.localPort}`);
  await confirm({ message: 'Close the inspector forward?' });
} finally {
  await inspector.close();
}
```

## Що не підтримується {#what-isnt-supported}

Ці API описують окремі тунелі з фіксованим призначенням. SOCKS-проксіювання, вибір Kubernetes Service та автоматичне повторне підключення потребують додаткових контрактів. Повторне підключення змінює транспорт і може зробити активні сесії клієнта недійсними, тому застосунки мають перевіряти результат запитів у процесі виконання перед відновленням роботи.

## Обробка помилок {#error-handling}

Помилка налаштування відхиляє виклик відкриття. Після налаштування збої можуть проявлятися через запит клієнта або закритий транспорт. Тримайте операцію сервісу й очищення в одній області видимості `await` і зберігайте їхні помилки в діагностиці застосунку.

### Автоматичний вибір порту {#automatic-port-selection}

Не вказуйте SSH `localPort` або викличте `pod.portForwardDynamic(remotePort)`, щоб операційна система сама обрала порт слухача. Зчитайте фактично повернутий порт після завершення промісу відкриття. Запитаний фіксований порт може спричинити помилку, якщо він уже зайнятий.

## Найкращі практики {#best-practices}

### Що варто робити ✅ {#dos-}

- Зберігайте кожен дескриптор і викликайте `await` для `close()` у блоці `finally`.
- Перевіряйте цільовий сервіс після відкриття слухача.
- Використовуйте повернуті порти в конфігурації клієнта.
- Обмежуйте налаштування та запити клієнта явними дедлайнами.
- Відстежуйте успішні дескриптори при одночасному відкритті кількох тунелів.

### Чого не варто робити ❌ {#donts-}

- Готовий слухач не доводить справність бази даних або застосунку.
- Збій транспорту не доводить, що зміна даних у процесі виконання була відхилена.
- Невдале пакетне відкриття не закриває дескриптори, які вже встигли успішно відкритися.

## Деталі реалізації {#implementation-details}

Контекст SSH використовує спільний адаптер SSH. Kubernetes використовує стандартний життєвий цикл локального процесу для kubectl і підтверджує готовність перенаправлення за його виведенням. Кожен дескриптор володіє створеним ним слухачем або процесом.

## Див. також {#see-also}

- [Адаптер SSH](/uk/docs/core/execution-engine/adapters/ssh-adapter)
- [Адаптер Kubernetes](/uk/docs/core/execution-engine/adapters/k8s-adapter)
- [Пулінг з'єднань](/uk/docs/core/execution-engine/features/connection-pooling)
