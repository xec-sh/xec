---
sidebar_position: 3
sidebar_label: "Пайплайни"
title: "Рушій CI/CD-пайплайнів"
description: "Послідовне та паралельне виконання кроків за допомогою класу Pipeline"
slug: "/uk/docs/ops/pipeline"
locale: "uk"
canonicalId: "ops/pipeline"
canonicalSha256: "5a4ca4271de47010"
---

# Рушій пайплайнів {#pipeline-engine}

Визначайте багатокрокові CI/CD-пайплайни з DAG залежностей, матричними збірками, умовним виконанням і повторними спробами.

## Базовий пайплайн {#basic-pipeline}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .env({ NODE_ENV: 'test' })
  .step('install', { run: 'pnpm install' })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['lint', 'test'] })
  .run();

console.log(result.summary); // { total: 4, passed: 4, failed: 0, skipped: 0 }
```

## Можливості {#features}

### Залежності {#dependencies}
Кроки виконуються лише після завершення їхніх залежностей:

```typescript
import { Pipeline } from '@xec-sh/ops';

await Pipeline.create('build')
  .step('a', { run: 'echo a' })
  .step('b', { run: 'echo b', dependsOn: ['a'] })
  .step('c', { run: 'echo c', dependsOn: ['a'] })  // b and c can run in parallel
  .step('d', { run: 'echo d', dependsOn: ['b', 'c'] }) // waits for both
  .run({}, { concurrency: 2 });
```

### Матричні збірки {#matrix-builds}
Запускайте один і той самий крок для кожної комбінації параметрів. Значення матриці стають змінними оточення. Явно обирайте відповідне середовище виконання або віддалене цільове середовище в команді, коли варіанту потрібна інша версія Node або операційна система.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('test', {
    run: 'pnpm test',
    matrix: {
      node: ['22', '24'],
      os: ['linux', 'macos'],
    },
  })
  // Creates four parameter combinations on the current executor.
  .run();
```

### Оточення команд {#command-environment}

Типово команди отримують змінні, оголошені на рівні пайплайна, запуску, варіанта
матриці, кроку та команди, саме в такому порядку. Використовуйте `env` кроку, щоб передати значення до
цільового середовища SSH. Локальні команди також успадковують оточення локального процесу.
Умови та функціональні кроки виконуються локально й можуть читати змінні хоста
через `ctx.env`.

**API версії 0.13.0** додає `envMode: 'replace'` до
локального об'єкта `Command`. Дочірньому процесу передається лише `env` цієї команди; пропущений
`env` означає порожню мапу. Змінні пайплайна/запуску/матриці/кроку, типові налаштування рушія,
зовнішні змінні оточення та доповнення `PATH` від `preferLocal` виключаються. Передавайте `PATH`
явно під час пошуку виконуваних файлів за іменем. Оболонка або запущений інструмент можуть
створювати власні змінні; це керує вхідними даними процесу, а не ізоляцією на рівні ОС.
Віддалені адаптери відхиляють заміну оточення, замість того щоб удавати очищення оточення сесії SSH,
контейнера чи пода. Це опція бібліотечної команди, а не поле YAML-задачі.
Типова поведінка об'єднання залишається незмінною.

### Умовне виконання {#conditional-execution}
Пропускайте кроки на основі умов під час виконання:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('deploy', {
    run: 'pnpm deploy',
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'feature' }); // skipped
```

### Повторні спроби {#retry}

У поточному коді всі кроки перевіряються до початку виконання. Кількість спроб має бути додатним цілим числом із безпечного діапазону JavaScript, тайм-аут кроку — додатним цілим числом мілісекунд, а затримка перед повтором — невід’ємною. Параметр команди `run.timeout` має пріоритет над тайм-аутом кроку й приймає тривалості у форматі Core, наприклад `'1.5s'`. Нуль вимикає обмеження часу для команди. Тайм-аут і затримка не можуть перевищувати 2 147 483 647 мс кожен.

Повторюйте лише ті кроки, ефекти яких безпечно виконувати знову. Ця політика повторює крок після збою; вона не узгоджує невизначений попередній віддалений ефект:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('e2e', {
    run: 'pnpm test:e2e',
    retry: { maxAttempts: 3, delay: 5000 },
  })
  .run();
```

### Продовження при помилці {#continue-on-error}
Використовуйте `continueOnError` лише тоді, коли збій є прийнятним. Крок із цією
опцією може виконуватися після залежності, що зазнала невдачі. Якщо його власні спроби завершуються помилкою,
пайплайн записує `continued: true` разом із помилкою і вважає крок
успішним для перевірок залежностей. Скасування все одно зупиняє виконання.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('lint', {
    run: 'pnpm lint',
    continueOnError: true,
  })
  .run();
```

### Функціональні кроки {#function-steps}
Використовуйте функції TypeScript замість команд оболонки:

```typescript
import * as fs from 'node:fs/promises';
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('validate', {
    run: async (ctx) => {
      const config = JSON.parse(await fs.readFile('config.json', { encoding: 'utf8', signal: ctx.signal }));
      if (!config.version) throw new Error('Missing version');
    },
  })
  .run();
```

## Контекст {#context}

Контекст пайплайна доступний в умовах і функціональних кроках:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('release')
  .env({ CI: 'true' })
  .step('deploy', {
    run: async (ctx) => {
      console.log(ctx.env['CI']);        // 'true'
      console.log(ctx.branch);        // from run() options
      console.log(ctx.outputs);       // step outputs
    },
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'main', commit: 'abc123' });
```

## Спостережуване, скасовне виконання {#observable-cancellable-execution}

Команди використовують асинхронний рушій Xec. Встановіть `concurrency` явно, щоб запускати
незалежні групи кроків паралельно; типове значення — одиниця. Варіанти матриці поділяють
слот своєї групи й виконуються послідовно. Увесь граф перевіряється до початку
виконання: дублікати імен, невідомі залежності та цикли є помилками.

```typescript
import { Pipeline } from '@xec-sh/ops';

const controller = new AbortController();
const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck' })
  .step('tests', { run: 'pnpm test' })
  .run({}, {
    concurrency: 2,
    signal: controller.signal,
    outputLimit: 64 * 1024,
    onEvent: async (event) => {
      // step-start, step-output and step-complete, with timestamps and attempts.
      // Await your journal here: observer failures cancel and reject the run.
      console.log(event);
    },
  });
console.log(result.status); // success | failed | cancelled
```

Кожен крок зберігає обмежений за розміром UTF-8 хвіст виводу для кожного потоку; `outputTruncated` показує,
чи було опущено частину вмісту. Спостерігачі потоків отримують усі фрагменти даних із
зворотним тиском (backpressure). Надмірно балакуча команда не падає лише тому, що її збережений журнал
заповнений. Зберігайте або редагуйте вивід на хості згідно з його власною політикою.

**У поточних вихідних кодах** крок, що зазнав невдачі, поширює пропуск через залежні кроки, оголошені
до нього. Збережений хвіст містить лише завершені символи й може бути
порожнім, якщо останній символ перевищує байтове обмеження. Два потоки виводу
можуть сповіщати спостерігачів одночасно. Завершення кроку очікує обидва потоки
та їхні незавершені зворотні виклики, навіть якщо один із потоків закривається передчасно.
Перша помилка спостерігача відхиляє весь запуск.

Після завершення кроку спостерігач отримує знімок. Зміни в ньому не впливають на збережений вивід і перевірку залежностей. Якщо під час очікування на спостерігача `step-start` через контекст або параметри запуску надійде скасування, ця спроба не розпочнеться.

Рядкові команди використовують оболонку. Об'єкт `Command` типово використовує пряме виконання,
тому застосовуйте `{ command: process.execPath, args: ['script.mjs', userInput] }`, коли значення
мають залишатися даними. Опція `execute` може передавати наявний у хоста рушій Xec.

Якщо хост повертає повний результат Core, поточна реалізація перевіряє код виходу та поля `ok`, `signal` і `aborted`. Крок зберігає сигнал завершення, навіть якщо потік виводу закрився передчасно. Команда, яка повідомила про скасування, не повторюється й не зараховується як успішний крок. Власне поле `signal` об’єкта `Command` діє до запуску, під час виконання та в паузах між спробами. Скасування через цей сигнал зупиняє крок. Незалежні кроки й далі можуть виконуватися.

Скасування зупиняє допуск подальших кроків і очікує завершення активних виконавців.
Функціональні кроки мають кооперувати з `ctx.signal`; функцію JavaScript неможливо
примусово й безпечно завершити всередині її хоста. Для скриптів, написаних користувачем, використовуйте
API окремого процесу, наведений нижче. Віддалене скасування надсилає сигнал каналу SSH;
воно не може гарантувати, що віддалене завдання, яке перейшло в режим демона або проігнорувало сигнали, зупинилося.
Перевірте його стан перед повторенням ефектів. Повторні спроби вимагають ідемпотентних
кроків. `cache` залишається зарезервованим полем і не кешує виконання.

## TypeScript-скрипти в окремому процесі {#typescript-scripts-in-a-separate-process}

```typescript
import { Pipeline, prepareScript } from '@xec-sh/ops';

const script = await prepareScript(
  'const result = await $target`uname -s`; console.log(result.stdout);',
  { cwd: process.cwd(), params: { environment: 'staging' } },
);
try {
  const result = await Pipeline.create('inspect')
    .step('script', { run: script.command, timeout: 30_000 })
    .run();
  if (!result.success) throw new Error(result.steps[0]?.stderr);
} finally {
  await script.dispose();
}
```

`prepareScript` компілює TypeScript через наявний завантажувач і надає
команду для Xec без обчислення вихідного коду в процесі викликача. Скрипти отримують
`$`, `$target`, `params`, `args`, `argv`, `__filename` та `__dirname`.
`$` звертається до локального хоста. З `target: { type: 'ssh', host, username,
hostKeyChecking: 'strict' }` об'єкт `$target` звертається до цього SSH-хоста, тоді як оркестрація скрипту
та операції з файловою системою JavaScript залишаються локальними.

Вихідний код розміщується у приватному тимчасовому каталозі під `cwd`, що дозволяє звичайне
розв'язання модулів проєкту. Залежності мають бути вже встановлені. Завжди викликайте
`dispose()` після завершення команди, включно зі скасуванням; аварійне завершення хоста може
залишити його тимчасовий каталог для подальшого прибирання адміністратором. Параметри та облікові дані SSH
передаються через stdin, а не аргументи команд. Файл облікових даних не
створюється. Це ізоляція процесу, **а не пісочниця безпеки**: скрипт має
права користувача ОС, який його запускає. Код, написаний агентом або недовірений код, вимагає
зовнішньої пісочниці та окремо авторизованої межі виконання.
