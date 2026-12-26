---
sidebar_position: 3
title: "Работа в разных средах"
description: "Переиспользование типизированных шагов между локальными целями, SSH, Docker и Kubernetes"
slug: "/ru/docs/guides/infrastructure/multi-environment"
locale: "ru"
canonicalId: "guides/infrastructure/multi-environment"
canonicalSha256: "21625d0d71af98a5"
---

# Работа в разных средах {#working-across-environments}

Xec использует единый интерфейс выполнения команд для локальных процессов, SSH-хостов, контейнеров Docker и подов Kubernetes. Вынесите шаг команды в общую функцию, а затем выбирайте цель в месте вызова. В примерах предполагается, что указанные хосты, контейнеры и поды уже существуют и вызывающий код имеет к ним доступ.

## Шаг — это функция, принимающая движок {#a-step-is-a-function-that-takes-an-engine}

Общему шагу требуется лишь вызываемый интерфейс команд. Контексты целей предоставляют дополнительные операции, такие как передача файлов по SSH или просмотр журналов Kubernetes.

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

## Выполнение одного шага на множестве целей {#running-one-step-against-many-targets}

Функция `parallel` запускает отложенные команды с заданным ограничением параллелизма и дожидается их результатов. Проверка флота в режиме только для чтения может проинспектировать все цели за один проход.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2', 'web-3', 'web-4'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

console.log(`${outcome.succeeded.length} active, ${outcome.failed.length} failed`);
```

По умолчанию `stopOnError: false` собирает как отклонённые команды, так и возвращённые ненулевые результаты. Модификатор `.nothrow()` сохраняет результат завершившейся сбоем команды для последующего анализа.

### Определение цели, завершившейся сбоем {#naming-which-target-failed}

Массив `results` сохраняет порядок входных элементов. Сбой может содержать объект результата выполнения или ошибку, возникшую ещё до завершения команды.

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

### Остановка на первой неисправной цели {#stopping-at-the-first-bad-target}

Используйте `stopOnError` с параллелизмом, равным единице, для последовательного выката. Уже запущенные команды получают возможность завершиться. Передавайте команды как ленивые функции, чтобы ограничение управляло моментом их запуска.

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

## Повтор нестабильного шага {#retrying-a-flaky-step}

Функция `retry` классифицирует результаты команд с помощью `isRetryable`. В этом примере повторяется запрос проверки готовности в режиме только для чтения при выбранных сбоях `curl`. Потеря SSH-соединения с неизвестным результатом на удалённой стороне передаётся вызывающему коду для анализа.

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

Для операций, изменяющих состояние, сначала выясните исход предыдущей попытки и её контракт идемпотентности, прежде чем принимать решение о повторном запуске.

## Взаимозависимые этапы {#stages-that-depend-on-each-other}

В небольшом скрипте оператор `await` задаёт порядок явно. Публичные методы передачи файлов SSH разделяют конфигурацию цели и обработку соединений.

```typescript
import { $ } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
await $`npm ci`;
await $`npm run build`;
await web`mkdir -p /srv/app/candidate`;
await web.uploadDirectory('./dist', '/srv/app/candidate');
await web`test -f /srv/app/candidate/index.html`;
```

Для переиспользуемых графов сборки используйте задачи Xec с параметрами `dependsOn`, параллелизмом, матрицами и кэшированием. Для развёртывания приложений используйте общие операции развёртывания и определяйте процедуры проверки состояния и отката приложения. [Конфигурация задач](../../configuration/tasks/overview.md), [Операции развёртывания](../../ops/deploy.md)

## Обмен конфигурацией между целями {#sharing-configuration-between-targets}

Создайте настроенную цель один раз и передавайте её тем шагам, которым она нужна.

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

Функция `within()` ограничивает область действия конфигурации одной асинхронной операцией, включая её параллельные подзадачи.

```typescript
import { $, within } from '@xec-sh/core';

await within({ defaultEnv: { DEPLOY_ID: 'candidate-42' } }, async () => {
  await Promise.all([
    $`node -e 'console.log(process.env.DEPLOY_ID)'`,
    $`node --version`,
  ]);
});
```

## Чего это не даёт само по себе {#what-this-does-not-give-you}

Восстановление на уровне конкретного приложения по-прежнему требует объявленной процедуры и проверки состояния. Завершённая команда подтверждает только собственный код возврата. Проверяйте развёрнутую версию и состояние сервиса, прежде чем фиксировать выкат как принятый. Постоянные контроллеры могут строиться поверх этих API команд, задач и развёртывания, владея при этом собственным реестром приложений и политикой восстановления.
