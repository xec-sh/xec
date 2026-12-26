---
sidebar_position: 3
title: "Робота в різних середовищах"
description: "Спільне використання типізованих кроків між локальними, SSH, Docker і Kubernetes цілями"
slug: "/uk/docs/guides/infrastructure/multi-environment"
locale: "uk"
canonicalId: "guides/infrastructure/multi-environment"
canonicalSha256: "21625d0d71af98a5"
---

# Робота в різних середовищах {#working-across-environments}

Xec використовує єдиний інтерфейс команд для локальних процесів, SSH-хостів, контейнерів Docker і подів Kubernetes. Опишіть спільний крок команди, а потім оберіть його ціль у місці виклику. Приклади припускають, що вказані хости, контейнери та поди вже існують, а сторона виклику має до них доступ.

## Крок — це функція, яка приймає рушій {#a-step-is-a-function-that-takes-an-engine}

Спільному кроку потрібен лише інтерфейс команд, який можна викликати. Контексти цілей надають додаткові операції, як-от передача файлів через SSH або журнали Kubernetes.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

async function diskFree(target: CommandTarget): Promise<string> {
  return target`df -Pk /`.text();
}

await diskFree($);
await diskFree($.ssh('deploy@web-1'));
await diskFree($.docker('api'));
await diskFree($.k8s({ pod: 'api-pod', namespace: 'prod', context: 'production' }));
```

## Виконання одного кроку на багатьох цілях {#running-one-step-against-many-targets}

`parallel` запускає відкладені (lazy) команди із заданим обмеженням конкурентності та чекає на їхні результати. Зонд парку серверів у режимі лише для читання може перевірити кожну ціль за один запуск.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2', 'web-3', 'web-4'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

console.log(`${outcome.succeeded.length} active, ${outcome.failed.length} failed`);
```

Параметр за замовчуванням `stopOnError: false` збирає як відхилені команди, так і повернуті ненульові результати. `.nothrow()` зберігає результат проваленої команди для подальшого аналізу.

### Визначення того, яка ціль зазнала збою {#naming-which-target-failed}

`results` зберігає порядок вхідних даних. Збій може містити результат виконання або помилку, що виникла ще до завершення команди.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, result] of outcome.results.entries()) {
  if (result instanceof Error) {
    console.error(hosts[index], result.message);
  } else if (!result.ok) {
    console.error(hosts[index], result.exitCode, result.stderr);
  }
}
```

### Зупинка на першій несправній цілі {#stopping-at-the-first-bad-target}

Використовуйте `stopOnError` із конкурентністю 1 для послідовного впровадження. Командам, які вже стартували, дозволяється завершитися. Залишайте вхідні команди відкладеними, щоб саме обмеження керувало моментом їхнього запуску.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const rollout = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`).cd('/srv/app')`./deploy.sh`.nothrow()),
  { maxConcurrent: 1, stopOnError: true }
);

if (rollout.failed.length > 0) {
  throw new Error(`Stopped after ${rollout.succeeded.length} successful deployments`);
}
```

## Повторна спроба нестабільного кроку {#retrying-a-flaky-step}

`retry` класифікує результати команд за допомогою `isRetryable`. Цей приклад повторює запит готовності в режимі лише для читання для вибраних збоїв curl. Втрата SSH-з'єднання з невідомим віддаленим результатом передається далі стороні виклику для перевірки.

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
try {
  await retry(
    () => web`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`,
    {
      maxRetries: 5,
      initialDelay: 500,
      maxDelay: 4000,
      isRetryable: result => [7, 22, 28].includes(result.exitCode),
    }
  );
} catch (error) {
  if (error instanceof RetryError) {
    console.error(`Readiness failed after ${error.attempts} attempts`);
    console.error(error.lastResult.stderr);
  }
  throw error;
}
```

Для операцій, що змінюють стан, визначте результат попередньої спроби та її контракт ідемпотентності, перш ніж вирішувати, чи виконувати її знову.

## Залежні один від одного етапи {#stages-that-depend-on-each-other}

Для короткого скрипту `await` робить порядок явним. Публічні методи передачі файлів SSH поділяють ту саму конфігурацію цілі та обробку з'єднань.

```typescript
import { $ } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
await $`npm ci`;
await $`npm run build`;
await web`mkdir -p /srv/app/candidate`;
await web.uploadDirectory('./dist', '/srv/app/candidate');
await web`test -f /srv/app/candidate/index.html`;
```

Для багаторазових графів збірки використовуйте завдання Xec із `dependsOn`, налаштуванням конкурентності, матриці та кешу. Для розгортання застосунків використовуйте спільні операції розгортання та визначайте процедури перевірки справності й відкату застосунку. [Конфігурація завдань](../../configuration/tasks/overview.md), [Операції розгортання](../../ops/deploy.md)

## Спільне використання конфігурації між цілями {#sharing-configuration-between-targets}

Створіть налаштовану ціль один раз і передавайте її до кроків, яким вона потрібна.

```typescript
import { $ } from '@xec-sh/core';

export const web = (host: string) =>
  $.ssh(`deploy@${host}`).with({
    defaultCwd: '/srv/app',
    defaultEnv: { NODE_ENV: 'production' },
    timeout: '5m',
  });

console.log(await web('web-1')`node --version`.text());
```

`within()` обмежує дію конфігурації асинхронною операцією, включно з її конкурентними завданнями.

```typescript
import { $, within } from '@xec-sh/core';

await within({ defaultEnv: { DEPLOY_ID: 'candidate-42' } }, async () => {
  await Promise.all([
    $`node -e 'console.log(process.env.DEPLOY_ID)'`,
    $`node --version`,
  ]);
});
```

## Чого це не надає {#what-this-does-not-give-you}

Відновлення, специфічне для застосунку, все ще потребує оголошеної процедури та перевірки справності. Завершена команда підтверджує лише власний код виходу. Перевіряйте розгорнуту версію та стан сервісу, перш ніж фіксувати впровадження як прийняте. Постійні контролери можуть будуватися поверх цих API команд, завдань і розгортань, володіючи власним реєстром застосунків і політикою відновлення.
