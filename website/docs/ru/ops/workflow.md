---
sidebar_position: 4
sidebar_label: "Рабочие процессы"
title: "Движок DAG-рабочих процессов"
description: "Асинхронные задачи с проверенными зависимостями, передачей данных и отменой"
slug: "/ru/docs/ops/workflow"
locale: "ru"
canonicalId: "ops/workflow"
canonicalSha256: "af01201b244c79c0"
---

# Движок рабочих процессов {#workflow-engine}

`Workflow` выполняет асинхронные задачи, передаёт их возвращаемые значения зависимым задачам и отчитывается о результате каждой задачи. Перед запуском любой задачи он проверяет отсутствие дублирующихся имён, неизвестных зависимостей, циклов, а также корректность тайм-аутов и политик повтора.

## Базовый рабочий процесс {#basic-workflow}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => {
    await ctx.exec`pnpm build`;
    return { artifact: 'dist/' };
  })
  .task('test', async ctx => {
    await ctx.exec('pnpm test');
  }, { dependsOn: ['build'] })
  .task('deliver', async ctx => {
    const { artifact } = ctx.taskOutput('build') as { artifact: string };
    await ctx.exec`rsync -az -- ${artifact} deploy@example.com:/srv/app/`;
  }, { dependsOn: ['test'] })
  .run({ env: { NODE_ENV: 'production' } });

console.log(result.success, result.tasks);
```

`ctx.exec` использует основной движок выполнения. Шаблонный литерал экранирует подставляемые значения; строка является доверенным исходным кодом оболочки. Оба варианта асинхронны. Ненулевой код возврата приводит к сбою задачи. В 0.12.0 замените синхронные чтения вроде `ctx.exec(command).stdout` на `(await ctx.exec(command)).stdout`.

Чтобы проверить ожидаемый ненулевой код возврата, передайте обычный объект `Command` из ядра со свойством `throwOnNonZeroExit: false`:

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('check')
  .task('revision', async ctx => {
    const answer = await ctx.exec({
      command: 'git', args: ['rev-parse', '--verify', 'HEAD'], shell: false,
      throwOnNonZeroExit: false,
    });
    return { initialized: answer.exitCode === 0 };
  }).run();
console.log(result.tasks);
```

Все команды, запущенные через `ctx.exec`, относятся к текущей попытке задачи. Завершение задачи ожидает их окончания, включая команду, чей промис случайно не был передан в await. Неожиданный сбой команды делает попытку недействительной; используйте явную команду без исключений, когда сбой является ожидаемым результатом.

## Передача данных {#data-passing}

`ctx.taskOutput(name)` возвращает значение успешной задачи с типом `unknown`. Сузьте его до контракта, общего для этих задач. `ctx.vars` — это общее состояние приложения для текущего запуска; `ctx.env` предоставляет доступ к окружению и объявленным переопределениям. Они не заменяют объявление зависимостей.

Провалившаяся задача блокирует своих потомков. Независимая ветвь при этом может завершиться. Ложное условие `when` помечает задачу как пропущенную, не считая это сбоем.

## Параллельное выполнение {#parallel-execution}

Готовые к запуску задачи с `parallel: true` выполняются конкурентно; остальные готовые задачи выполняются последовательно. Объявление зависимости не даёт задаче запуститься до того, как её входные данные стабилизируются.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('checks')
  .task('install', async ctx => { await ctx.exec`pnpm install --frozen-lockfile`; })
  .task('tests', async ctx => { await ctx.exec`pnpm test`; }, { dependsOn: ['install'], parallel: true })
  .task('types', async ctx => { await ctx.exec`pnpm typecheck`; }, { dependsOn: ['install'], parallel: true })
  .task('build', async ctx => { await ctx.exec`pnpm build`; }, { dependsOn: ['tests', 'types'] })
  .run();
console.log(result.summary);
```

## Условное выполнение {#conditional-execution}

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('preview')
  .task('inspect', async ctx => { await ctx.exec`git status --short`; }, {
    when: ctx => ctx.env['INSPECT'] === 'true',
  }).run({ env: { INSPECT: 'true' } });
```

## Обработка ошибок {#error-handling}

### Глобальный обработчик сбоев {#global-failure-handler}

Настроенный обработчик `onFailure` запускается один раз после завершения работы всех задач. Он имеет свежую ограниченную область очистки, поэтому отмена исходного запуска не препятствует запрошенной очистке. Сбой самого обработчика фиксируется как `failureHandlerError` и не подменяет исходную ошибку задачи.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => { await ctx.exec`pnpm build`; })
  .onFailure(async (ctx, error) => {
    ctx.log(`Build failed: ${error.message}`);
  }).run();
console.log(result.failureHandlerError);
```

### Продолжение при ошибке {#continue-on-error}

`continueOnError: true` позволяет зависимым задачам продолжить работу после сбоя задачи. Её результат остаётся `status: 'failed'` с `continued: true`; итоговая сводка по-прежнему учитывает этот сбой. Запуск может завершиться успешно с такими явно допущенными сбоями. Отмена никогда не рассматривается как допустимый сбой.

### Повторные попытки {#retry}

`retry` — это максимальное количество попыток, включая первую. Повторная попытка начинается только после завершения предыдущего коллбэка и его команд. Задавайте этот параметр только для операций, которые безопасно повторять.

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('network-check')
  .task('probe', async ctx => {
    const response = await fetch('https://example.com/health', { signal: ctx.signal });
    await response.body?.cancel();
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  }, { timeout: 5000, retry: 3 })
  .run();
```

## Отмена {#cancellation}

Передайте `signal` в `run`. Команды ядра наследуют его и крайний срок попытки. Задачи-функции должны передавать `ctx.signal` в собственную асинхронную работу и завершать очистку до возврата. Тайм-аут не заставляет незавершённый JavaScript исчезнуть: исполнитель ждёт завершения коллбэка и не запускает повторную попытку, пока он ещё выполняется.
