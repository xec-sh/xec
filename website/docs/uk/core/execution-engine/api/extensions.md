---
title: "Розширення Xec"
description: "Композиція та розширення рушія без системи плагінів"
slug: "/uk/docs/core/execution-engine/api/extensions"
locale: "uk"
canonicalId: "core/execution-engine/api/extensions"
canonicalSha256: "c6816b4bd65e1f94"
---

# Розширення Xec {#extending-xec}

Xec не має системи плагінів, і це зроблено навмисно. `$` є функцією, а `$.with()`
повертає інший `$`, тож способи композиції функцій та об'єктів, якими ви вже користуєтеся в
TypeScript, є способами розширення Xec. Нічого не потрібно реєструвати, і ніщо
з побудованого вами не зламається через зміну контракту плагінів.

На цій сторінці розглянуто чотири наявні точки розширення: налаштовані рушії,
обгортки, події та загальнопроцесна конфігурація.

## Налаштовані рушії {#configured-engines}

`$.with(config)` повертає новий рушій, який зберігає ваші налаштування. Оригінал залишається
незмінним, тому пресет — це просто значення, яке можна експортувати й використовувати спільно.

```typescript
import { $ } from '@xec-sh/core';

export const production = $.with({
  cwd: '/srv/app',
  env: { NODE_ENV: 'production' },
  timeout: 60_000,
});

await production`pnpm build`;
```

Пресети комбінуються, оскільки результат `.with()` також має метод `.with()`:

```typescript
import { $ } from '@xec-sh/core';

const production = $.cd('/srv/app').env({ NODE_ENV: 'production' });
const patient = production.with({ timeout: 300_000 });
await patient`pnpm build`;
```

Той самий виклик вибирає цільове середовище — так пресет стає прив'язаним до конкретного середовища:

```typescript
export const web1 = $.ssh('deploy@web-1').with({ defaultCwd: '/srv/app' });
```

## Обгортки {#wrappers}

Щоб додати поведінку, а не конфігурацію, обгорніть `$`. Це звичайна функція,
тож і обгортка є звичайною функцією.

```typescript
import { $ } from '@xec-sh/core';

/** Run a command, and log how long it took. */
export async function timed(strings: TemplateStringsArray, ...values: unknown[]) {
  const started = performance.now();
  const result = await $(strings, ...values);
  console.log(`${result.command} took ${Math.round(performance.now() - started)}ms`);
  return result;
}

await timed`npm run build`;
```

Для всього, що виходить за межі окремої команди — кроку розгортання, перевірки працездатності,
релізу — напишіть звичайну асинхронну функцію, яка приймає рушій. Тоді вона працюватиме
в будь-якому середовищі, не знаючи, яке саме отримала:

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

export async function restart(target: CommandTarget, service: string) {
  await target`systemctl restart ${service}`;
  return target`systemctl is-active ${service}`.text();
}

await restart($.ssh({ host: 'web-1', username: 'deploy' }), 'api');
```

Ця сигнатура — прийняти рушій, повернути результат — і є всією моделлю розширення.
Саме тому крок, написаний для одного середовища, без змін працює в іншому.

## Події {#events}

Рушій генерує події для команд, з'єднань, передач файлів і кешування. Використовуйте
їх для журналювання, метрик і журналів аудиту.

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(`→ ${event.command}`);
});

$.on('command:complete', event => {
  console.log(`✓ ${event.command} (${event.duration}ms)`);
});

$.on('command:error', event => {
  console.error(`✗ ${event.command}: ${event.error}`);
});
```

Чутливі значення маскуються до генерації події, тож слухач, який записує дані
в журнал, не може допустити витоку пароля, що трапився в команді.

### Назви подій {#event-names}

| Група | Події |
|---|---|
| Команди | `command:start`, `command:complete`, `command:error`, `command:retry` |
| SSH | `ssh:connect`, `ssh:disconnect`, `ssh:execute`, `ssh:reconnect`, `ssh:key-validated`, `ssh:pool-metrics`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed` |
| Docker | `docker:run`, `docker:exec` |
| Файли | `file:read`, `file:write`, `file:delete`, `transfer:start`, `transfer:complete`, `transfer:error` |
| З'єднання | `connection:open`, `connection:close` |
| Кеш | `cache:hit`, `cache:miss`, `cache:set`, `cache:evict` |
| Повтори | `retry:attempt`, `retry:success`, `retry:failed` |
| Тимчасові файли | `temp:create`, `temp:cleanup` |

### Шаблони та фільтри {#patterns-and-filters}

`onFiltered` приймає символ підстановки `*` та необов'язковий предикат, який визначає,
чи має запускатися слухач.

```typescript
import { $ } from '@xec-sh/core';

$.onFiltered('ssh:*', event => console.log(event.adapter, event.timestamp));
$.onFiltered('command:complete', event => console.log(event.command, event.duration), event => event.duration > 1000);
```

Слухачі строго типізовані для кожної події, тож `event.duration` у
`command:complete` та `event.host` у `ssh:connect` перевіряються на етапі
компіляції.

## Загальнопроцесна конфігурація {#process-wide-configuration}

`configure()` встановлює значення за замовчуванням для стандартного `$`. Викликайте її один раз, під час запуску.

```typescript
import { configure } from '@xec-sh/core';

configure({
  defaultTimeout: 30_000,
  throwOnNonZeroExit: true,
});
```

За можливості віддавайте перевагу `$.with()`. `configure()` змінює глобальний стан, тому вона доречна
для точки входу самої програми й не підходить для бібліотеки.

Щоб змінити конфігурацію лише для частини програми замість усієї, використовуйте
`within()`, яка обмежує зміну власною областю видимості навіть між конкурентними
завданнями:

```typescript
import { within, $ } from '@xec-sh/core';

await within(async () => {
  $.defaults({ env: { DEBUG: '1' } });
  await $`npm test`;      // sees DEBUG
});

await $`npm test`;        // does not
```

## Власні адаптери {#custom-adapters}

`$.registerAdapter(name, adapter)` існує, але `BaseAdapter` не є частиною
публічного API, тому наразі неможливо написати адаптер поза межами цього пакета. Якщо
вам потрібно, щоб Xec підтримував середовище, якого ще немає, відкрийте issue замість того,
щоб обходити це обмеження — нове середовище є зміною базового контракту,
і воно має проходити відповідний перегляд.

Щоб уже сьогодні запускати те, для чого Xec ще не має адаптера, обгорніть власний CLI інструмента у
функцію, яка приймає рушій, як показано в розділі [Обгортки](#wrappers). Це зберігає
єдиний вигляд точок виклику, не видаючи середовище за нативне.
