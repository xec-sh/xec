---
sidebar_position: 4
sidebar_label: "Робочий процес (Workflow)"
title: "Рушій робочих процесів DAG"
description: "Асинхронні завдання з перевіреними залежностями, передачею даних і скасуванням"
slug: "/uk/docs/ops/workflow"
locale: "uk"
canonicalId: "ops/workflow"
canonicalSha256: "af01201b244c79c0"
---

# Рушій робочих процесів {#workflow-engine}

`Workflow` виконує асинхронні завдання, передає їхні повернені значення залежним завданням і звітує про результат кожного завдання. Перед викликом будь-якого завдання він перевіряє дублікати імен, невідомі залежності, цикли, тайм-аути та політики повторних спроб.

## Базовий робочий процес {#basic-workflow}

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

`ctx.exec` використовує базовий рушій виконання. Шаблон екранує підставлені значення; рядок є довіреним початковим кодом оболонки. Обидва варіанти є асинхронними. Ненульовий код виходу завершує завдання помилкою. У 0.12.0 замініть синхронні звернення, як-от `ctx.exec(command).stdout`, на `(await ctx.exec(command)).stdout`.

Щоб перевірити очікуваний ненульовий код виходу, передайте звичайну команду Core `Command` із `throwOnNonZeroExit: false`:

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

Усі команди, запущені через `ctx.exec`, належать поточній спробі виконання завдання. Завершення очікує на всі з них, включно з командою, чий promise випадково не був очікуваний (awaited). Неочікувана помилка команди робить цю спробу недійсною; використовуйте явну команду без викидання винятків, коли помилка є очікуваним результатом.

## Передача даних {#data-passing}

`ctx.taskOutput(name)` повертає значення успішно виконаного завдання як `unknown`. Звузьте його тип до контракту, спільного для цих завдань. `ctx.vars` — це спільний стан застосунку для поточного запуску; `ctx.env` надає доступ до середовища й оголошених перевизначень. Вони не замінюють оголошення залежностей.

Завдання, що завершилося помилкою, блокує своїх нащадків. Незалежна гілка при цьому може успішно завершитися. Хибна умова `when` позначає завдання як пропущене, не трактуючи це як помилку.

## Паралельне виконання {#parallel-execution}

Готові завдання з `parallel: true` виконуються конкурентно; інші готові завдання виконуються послідовно. Оголошення залежності запобігає запуску завдання до стабілізації його вхідних даних.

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

## Умовне виконання {#conditional-execution}

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('preview')
  .task('inspect', async ctx => { await ctx.exec`git status --short`; }, {
    when: ctx => ctx.env['INSPECT'] === 'true',
  }).run({ env: { INSPECT: 'true' } });
```

## Обробка помилок {#error-handling}

### Глобальний обробник збоїв {#global-failure-handler}

Налаштований обробник `onFailure` виконується один раз після завершення всіх завдань. Він має нову обмежену область очищення, тож скасування початкового запуску не перешкоджає запитаному очищенню. Помилка в цьому обробнику записується як `failureHandlerError`; вона не замінює початкову помилку завдання.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => { await ctx.exec`pnpm build`; })
  .onFailure(async (ctx, error) => {
    ctx.log(`Build failed: ${error.message}`);
  }).run();
console.log(result.failureHandlerError);
```

### Продовження при помилці {#continue-on-error}

`continueOnError: true` дозволяє залежним завданням продовжувати роботу після збою завдання. Його результат залишається `status: 'failed'` із `continued: true`; підсумковий звіт усе одно враховує цей збій. Запуск може завершитися успішно попри такі явно допущені збої. Скасування ніколи не трактується як допустимий збій.

### Повторні спроби {#retry}

`retry` задає максимальну кількість спроб, включно з першою. Повторна спроба починається лише після завершення попереднього зворотного виклику та всіх його команд. Встановлюйте її тільки для операцій, які безпечно повторювати.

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

## Скасування {#cancellation}

Передайте `signal` у `run`. Команди Core успадковують його та обмеження часу спроби. Завдання-функції повинні передавати `ctx.signal` у власну асинхронну роботу та завершувати очищення перед поверненням керування. Тайм-аут не змушує незавершений JavaScript зникнути: виконавець чекає завершення зворотного виклику й не починає повторну спробу, поки той усе ще працює.
