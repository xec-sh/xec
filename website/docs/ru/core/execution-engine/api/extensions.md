---
title: "Расширение Xec"
description: "Композиция и расширение движка без системы плагинов"
slug: "/ru/docs/core/execution-engine/api/extensions"
locale: "ru"
canonicalId: "core/execution-engine/api/extensions"
canonicalSha256: "c6816b4bd65e1f94"
---

# Расширение Xec {#extending-xec}

В Xec нет системы плагинов, и это осознанное решение. `$` — это функция, а `$.with()`
возвращает другой экземпляр `$`, поэтому привычные способы композиции функций и объектов в
TypeScript и есть способы расширения Xec. Ничего не нужно регистрировать, и ничто
из созданного вами не сломается из-за изменения контракта плагинов.

На этой странице описаны четыре существующие точки расширения: настроенные движки,
обёртки, события и общепроцессная конфигурация.

## Настроенные движки {#configured-engines}

`$.with(config)` возвращает новый движок с вашими настройками. Исходный движок при этом не
затрагивается, поэтому пресет — это просто значение, которое можно экспортировать и переиспользовать.

```typescript
import { $ } from '@xec-sh/core';

export const production = $.with({
  cwd: '/srv/app',
  env: { NODE_ENV: 'production' },
  timeout: 60_000,
});

await production`pnpm build`;
```

Пресеты можно комбинировать, поскольку результат `.with()` тоже имеет метод `.with()`:

```typescript
import { $ } from '@xec-sh/core';

const production = $.cd('/srv/app').env({ NODE_ENV: 'production' });
const patient = production.with({ timeout: 300_000 });
await patient`pnpm build`;
```

Этот же вызов выбирает цель — так пресет становится привязанным к конкретному окружению:

```typescript
export const web1 = $.ssh('deploy@web-1').with({ defaultCwd: '/srv/app' });
```

## Обёртки {#wrappers}

Чтобы добавить поведение, а не конфигурацию, оберните `$`. Это обычная функция,
поэтому и обёртка — обычная функция.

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

Для всего, что выходит за рамки отдельной команды — шага деплоя, проверки работоспособности,
релиза — напишите обычную асинхронную функцию, принимающую движок. Тогда она будет работать
в любом окружении, не зная, какое именно ей передали:

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

export async function restart(target: CommandTarget, service: string) {
  await target`systemctl restart ${service}`;
  return target`systemctl is-active ${service}`.text();
}

await restart($.ssh({ host: 'web-1', username: 'deploy' }), 'api');
```

Эта сигнатура — принять движок, вернуть результат — и есть вся модель расширения.
Именно поэтому шаг, написанный для одного окружения, без изменений запускается в другом.

## События {#events}

Движок генерирует события для команд, соединений, передач файлов и кеширования. Используйте
их для логирования, метрик и аудита.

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

Конфиденциальные значения маскируются до генерации события, поэтому слушатель, записывающий данные
в лог, не сможет раскрыть пароль, появившийся в команде.

### Имена событий {#event-names}

| Группа | События |
|---|---|
| Команды | `command:start`, `command:complete`, `command:error`, `command:retry` |
| SSH | `ssh:connect`, `ssh:disconnect`, `ssh:execute`, `ssh:reconnect`, `ssh:key-validated`, `ssh:pool-metrics`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed` |
| Docker | `docker:run`, `docker:exec` |
| Файлы | `file:read`, `file:write`, `file:delete`, `transfer:start`, `transfer:complete`, `transfer:error` |
| Соединения | `connection:open`, `connection:close` |
| Кеш | `cache:hit`, `cache:miss`, `cache:set`, `cache:evict` |
| Повторы | `retry:attempt`, `retry:success`, `retry:failed` |
| Временные файлы | `temp:create`, `temp:cleanup` |

### Шаблоны и фильтры {#patterns-and-filters}

`onFiltered` принимает подстановочный знак `*` и необязательный предикат, который определяет,
должен ли запускаться слушатель.

```typescript
import { $ } from '@xec-sh/core';

$.onFiltered('ssh:*', event => console.log(event.adapter, event.timestamp));
$.onFiltered('command:complete', event => console.log(event.command, event.duration), event => event.duration > 1000);
```

Слушатели строго типизированы для каждого события, поэтому `event.duration` у
`command:complete` и `event.host` у `ssh:connect` проверяются на этапе
компиляции.

## Общепроцессная конфигурация {#process-wide-configuration}

`configure()` задаёт значения по умолчанию для глобального `$`. Вызывайте её один раз при запуске.

```typescript
import { configure } from '@xec-sh/core';

configure({
  defaultTimeout: 30_000,
  throwOnNonZeroExit: true,
});
```

По возможности отдавайте предпочтение `$.with()`. `configure()` изменяет глобальное состояние, поэтому она подходит
для точки входа самого приложения и не подходит для библиотеки.

Чтобы изменить конфигурацию для части программы, а не для всей целиком, используйте
`within()`, которая ограничивает изменение собственной областью видимости даже при конкурентном выполнении
задач:

```typescript
import { within, $ } from '@xec-sh/core';

await within(async () => {
  $.defaults({ env: { DEBUG: '1' } });
  await $`npm test`;      // sees DEBUG
});

await $`npm test`;        // does not
```

## Пользовательские адаптеры {#custom-adapters}

Метод `$.registerAdapter(name, adapter)` существует, однако `BaseAdapter` не входит в
публичный API, поэтому на данный момент адаптер нельзя написать за пределами этого пакета. Если
вам нужно, чтобы Xec работал с окружением, которое он не поддерживает, откройте issue,
а не обходите это ограничение — новое окружение меняет контракт ядра
и должно проходить соответствующее ревью.

Чтобы уже сейчас запускать то, для чего у Xec нет адаптера, оберните собственный CLI инструмента в
функцию, принимающую движок, как показано в разделе [Обёртки](#wrappers). Это сохраняет
единообразие точек вызова, не создавая иллюзии нативной поддержки окружения.
