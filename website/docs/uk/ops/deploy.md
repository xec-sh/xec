---
sidebar_position: 2
sidebar_label: "Розгортання"
title: "Рушій розгортання"
description: "Явні хуки розгортання, паралельність цілей, перевірка та відновлення"
slug: "/uk/docs/ops/deploy"
locale: "uk"
canonicalId: "ops/deploy"
canonicalSha256: "e05bd0ee7d6358a1"
---

# Рушій розгортання {#deployment-engine}

`Deployer` координує хуки для списку ідентифікаторів цілей. Хуки виконують розгортання та будь-яке перемикання трафіку. Саме по собі ім'я цілі не вибирає SSH-з'єднання: `ctx.exec` виконується локально, якщо його `Command` явно не вказує адаптер.

## Базове використання {#basic-usage}

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com', 'web-2.example.com'],
  strategy: 'rolling', maxConcurrent: 1, abortOnFirstFailure: true,
  timeout: 120_000,
  hooks: {
    deploy: async ctx => {
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.version],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
    rollback: async ctx => {
      if (!ctx.previousVersion) throw new Error('No previous version recorded');
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.previousVersion],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
  },
});

const result = await deployer.deploy('v1.2.3');
console.log(result.success, result.targets);
```

`deployctl` у цьому прикладі є власною командою розгортання застосунку. Xec володіє транспортом, скасуванням та результатами виконання; застосунок визначає, як випуск стає активним.

## Стратегії {#strategies}

| Стратегія | Планування |
| --- | --- |
| `rolling` | Щонайбільше `maxConcurrent` цілей; обмеження за замовчуванням дорівнює одиниці. |
| `canary` | Спочатку перша ціль один раз, перевірка, потім послідовне розгортання на решті цілей. |
| `all-at-once` | Одночасний запуск усіх цілей. |
| `blue-green` | Те саме паралельне планування хуків; забезпечення ресурсів і перемикання трафіку залишаються явною відповідальністю хуків. |

`strategy` є обов'язковим. За наявності `abortOnFirstFailure` стратегія `rolling` припиняє приймати нові цілі після збою, але очікує завершення всіх поточних цілей у процесі виконання. Незапущені цілі записуються з `skipped: true` та `success: false`.

## Перевірки працездатності {#health-checks}

Налаштована перевірка працездатності запускається після хука `deploy`, якщо її не замінює користувацький хук `verify`. Якщо передано і URL, і команду, мають пройти обидві перевірки. `retries` рахує спроби; `interval` — затримка між невдалими спробами.

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com'], strategy: 'rolling',
  healthCheck: { url: 'https://{{target}}/health', timeout: 5000, retries: 3, interval: 1000 },
  hooks: {
    deploy: async ctx => {
      await ctx.exec`deployment-tool --target ${ctx.target} --version ${ctx.version}`;
    },
  },
});
console.log(await deployer.deploy('v1.2.3'));
```

`healthCheck.command` є довіреним вихідним кодом локальної оболонки. Заповнювач `{{target}}` без лапок замінюється аргументом, екранованим для оболонки. Не оточуйте цей заповнювач додатковими лапками оболонки. Для складніших перевірок надавайте перевагу `verify` та звичайному шаблону `ctx.exec` або літеральному вектору аргументів.

## Хуки {#hooks}

| Хук | Коли |
| --- | --- |
| `beforeDeploy` | Перед розгортанням на ціль. |
| `deploy` | Обов'язкова дія розгортання. |
| `verify` | Необов'язкова перевірка; повернення false призводить до збою цілі. |
| `afterDeploy` | Після успішної перевірки. |
| `rollback` | Явне відновлення після збою цілі. |
| `onError` | Обробка помилки після завершення відновлення. |

Контекст містить `target`, `version`, `previousVersion`, `attempt`, `signal`, `exec`, `healthCheck()` та `log()`. Шаблони екранують підставлені дані. Рядкові команди залишаються підтримуваними як довірений код оболонки. Обидві форми повертають проміс базового `ExecutionResult` та відхиляються за неочікуваних ненульових кодів виходу.

Усі запущені команди `ctx.exec` приєднуються до завершення операції хука. Використовуйте `Command` із `throwOnNonZeroExit: false` для очікуваного ненульового результату. `env` та `cwd` у конфігурації розгортання застосовуються до локальних команд хука.

## Відкот {#rollback}

Збій цілі викликає налаштований хук `rollback` лише після завершення початкової операції. Відновлення отримує свіжу обмежену область скасування. `rolledBack: true` означає, що цей хук завершився успішно; `rollbackError` та `handlerError` розкривають збої відновлення або обробника помилок.

Явний метод `deployer.rollback()` повторно розгортає останню відому справну версію через хуки розгортання. Після успішного розгортання це попередня успішна версія; після невдалого розгортання — остання успішна версія. Історія версій зберігається в пам'яті, і перше невдале розгортання не має відомої справної версії для відновлення.

## Результат {#result}

`success` вимагає успішних результатів для кожної цілі. `targets` зберігає налаштований порядок і містить поля помилки, тривалості та відновлення. `summary` підраховує загальну кількість цілей, успішні цілі, збої та успішні хуки відкоту.

## Скасування {#cancellation}

`deploy(version, { signal })` і `rollback({ signal })` приймають `AbortSignal`. Базові команди успадковують скасування та дедлайн на ціль (`timeout`, за замовчуванням п'ять хвилин). Користувацькі хуки повинні передавати `ctx.signal` у асинхронну роботу. Операція очікує очищення хуків і завершення нативних команд; вона не повертає успіх, доки вони все ще виконуються.
