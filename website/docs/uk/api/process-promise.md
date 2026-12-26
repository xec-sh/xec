---
title: "API ProcessPromise"
description: "Ланцюжковий інтерфейс промісу для виконання команд"
slug: "/uk/docs/api/process-promise"
locale: "uk"
canonicalId: "api/process-promise"
canonicalSha256: "01d047582c9d279c"
source_files:
  - packages/core/src/core/process-context.ts
  - packages/core/src/core/result.ts
  - packages/core/src/types/process.ts
---

# API ProcessPromise {#processpromise-api}

## Довідка щодо реалізації {#implementation-reference}

**Вихідні файли:**
- `packages/core/src/core/process-context.ts` — створює та прикріплює кожен метод `ProcessPromise`
- `packages/core/src/core/result.ts` — об'єкт `ExecutionResult`, до якого розв'язується `ProcessPromise`
- `packages/core/src/types/process.ts` — типи `ProcessPromise` та `ProcessHandle`

## Клас: ProcessPromise {#class-processpromise}

Ланцюжковий лінивий (lazy) проміс, що представляє команду. Нічого не запускається, доки його не очікують (`await`), не ітерують через `for await` або не звертаються до одного з `.start()` / `.spawned` / `.child` / `.pid`. Він реалізує інтерфейс `Promise<ExecutionResult>`. Створюйте команди за допомогою `` $`cmd` `` або `$.exec()` і очікуйте результат.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

const command: ProcessPromise = $`node --version`;
const result = await command;
console.log(result.text());
```

### Властивості {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
```

`stdout` і `stderr` **не** є властивостями потоків на `ProcessPromise` — ці імена зайняті методами конфігурації нижче. Щоб читати вивід у міру його надходження, використовуйте `.child.stdout` / `.child.stderr` (доступні після розв'язання `.spawned`) або ітеруйтесь безпосередньо по самому промісу через `for await`.

## Методи ланцюжкового виклику {#chaining-methods}

### pipe() {#pipe}

Перенаправляє вивід команди в інше місце.

`pipe(target: PipeTarget, ...values: unknown[]): ProcessPromise`

**Параметри:**
- `target` — рядок команди, інший `ProcessPromise`, об'єкт `Command`, потік `Transform`/`Writable`, функція обробки рядків `(line: string) => void`, умовна функція `(result: ExecutionResult) => Command | string | null` або шаблонний літерал (виклик самого `.pipe` як тегової функції)

**Повертає:** новий `ProcessPromise` для команди в конвеєрі

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

// Simple pipe
await $`cat file.txt`.pipe('grep pattern');

// Multiple pipes
await $`printf 'b\na\nb\n'`
  .pipe('sort')
  .pipe('uniq');

// With template literals — .pipe itself is a tag
const pattern = 'error';
await $`journalctl -u app`.pipe`grep ${pattern}`;
```

Інтерпольовані значення екрануються для цільової оболонки так само, як і в основному тегу: `pattern` вище потрапляє до `grep` як один аргумент незалежно від свого вмісту. Використовуйте звичайний рядок, коли хочете передати синтаксис оболонки, який вона має інтерпретувати.

:::caution Змінено у 0.11.0
До версії 0.11.0 тегова форма **не** екранувала свої інтерполяції — вона просто конкатенувала їх — тому значення, що містило `;` або `|`, сприймалося як синтаксис оболонки. Якщо ви покладалися на це для побудови конвеєра, передавайте команду як рядок.
:::

### nothrow() {#nothrow}

Запобігає викиданню винятку при ненульових кодах завершення.

`nothrow(): ProcessPromise`

**Повертає:** `ProcessPromise`, який не викидає виняток при помилці

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

// Check if file exists without throwing
const result = await $`test -f file.txt`.nothrow();
if (result.ok) {
  console.log('File exists');
} else {
  console.log('File does not exist');
}
```

### quiet() {#quiet}

Приглушує вивід `stdout`/`stderr` у термінал (вивід усе одно зберігається в результаті).

`quiet(): ProcessPromise`

**Повертає:** `ProcessPromise` із приглушеним виводом

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

Ланцюжкового методу `.verbose()` немає. Його еквівалентом є `$.verbose = true` — сеттер на верхньорівневому `$` (виводить кожну команду із замаскованими секретами в `stderr` перед запуском) — або `.config.set({ verbose: true })` на будь-якому екземплярі рушія.

### timeout() {#timeout}

Завершує команду з помилкою після закінчення заданого часу.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Параметри:**
- `duration` — мілісекунди або рядок тривалості на зразок `'30s'`, `'5m'`
- `timeoutSignal` — сигнал, який надсилається при перевищенні часу очікування (типово: `'SIGTERM'`)

**Повертає:** `ProcessPromise` із тайм-аутом

Перевищення тайм-ауту відхиляє проміс команди. Використовуйте розгалуження за `ExecutionError.kind`, щоб обробляти класифіковану причину однаково в усіх адаптерах. Локальний адаптер Node зберігає `TimeoutError`. Невдача підтвердження завершення процесу має власну помилку.


```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`slow-command`.timeout('5s');
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out');
  }
}
```

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

// Timeout after 5 seconds
await $`slow-command`.timeout('5s');

// Custom signal on timeout
await $`server`.timeout('10s', 'SIGKILL');
```

## Методи середовища {#environment-methods}

### cwd() {#cwd}

Встановлює робочий каталог.

`cwd(path: string): ProcessPromise`

**Параметри:**
- `path` — шлях до робочого каталогу

**Повертає:** `ProcessPromise` із заданим робочим каталогом

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

// Run in specific directory
await $`npm run build`.cwd('/project');

// Chain with other methods
await $`git pull`
  .cwd('/repo')
  .quiet()
  .timeout('30s');
```

### env() {#env}

Встановлює змінні середовища.

`env(variables: Record<string, string>): ProcessPromise`

**Параметри:**
- `variables` — об'єкт зі змінними середовища

**Повертає:** `ProcessPromise` із заданим середовищем

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

// Set environment variables
await $`npm start`.env({
  NODE_ENV: 'production',
  PORT: '3000'
});

// Add a required value to the inherited process environment
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
await $`deploy`.env({ API_KEY: apiKey });
```

### shell() {#shell}

Встановлює оболонку для виконання.

`shell(shell: string | boolean): ProcessPromise`

**Параметри:**
- `shell` — шлях до оболонки або `false` для виконання без оболонки

**Повертає:** `ProcessPromise` із налаштуванням оболонки

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

// Use specific shell
await $`echo $SHELL`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`node script.js`.shell(false);
```

## Методи введення/виведення {#inputoutput-methods}

### stdin {#stdin}

Це не метод, а властивість записуваного потоку, доступна одразу. Записи буферизуються і передаються після фактичного запуску процесу, тому попередній виклик `.start()` не потрібен.

`readonly stdin: NodeJS.WritableStream`

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// String input
const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
await p;

// Stream input
const sorted = $`sort`;
fs.createReadStream('input.txt').pipe(sorted.stdin);
console.log((await sorted).stdout);
```

Щоб натомість передати весь ввід одразу заздалегідь, задайте його як частину об'єкта `Command` через `.exec()` / `execute()` або запишіть і закрийте потік, як показано вище; ланцюжкового методу `.stdin(input)`, що приймає значення як аргумент, немає.

### kill() {#kill}

Завершує процес — і все, що він породив. Для локального середовища, Docker і Kubernetes це надсилає сигнал усьому дереву процесів, а не лише безпосередньому дочірньому процесу, тому `sh -c 'node server.js'` не залишить сервер «сиротою».

`kill(signal?: NodeJS.Signals): void`

**Параметри:**
- `signal` — сигнал для надсилання (типово: `'SIGTERM'`)

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

const proc = $`node -e 'setInterval(() => {}, 1000)'`.nothrow().start();
await proc.spawned;
proc.kill('SIGTERM');
const result = await proc;
console.log(result.signal, result.exitCode);
```

### start() / spawned / child / pid {#start--spawned--child--pid}

Команди є лінивими — нічого не виконується, доки проміс не очікують через `await`, не ітерують або не торкаються однієї з цих властивостей чи методів.

`start(): ProcessPromise`

`readonly spawned: Promise<ProcessHandle>`

`readonly child?: ProcessHandle`

`readonly pid?: number`

`start()` розпочинає виконання без очікування результату. `.spawned` розв'язується, щойно команда фактично запущена (створення процесу асинхронне — для «процесу» через SSH спершу потрібне з'єднання). `.child` і `.pid` є синхронними читаннями, які неявно викликають `.start()`, тому звернення до будь-якого з них запускає виконання як побічний ефект.

`ProcessHandle` (чим є `.child` і до чого розв'язується `.spawned`) є однаковим у всіх середовищах:

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessHandle = Awaited<ProcessPromise['spawned']>;

function reportHandle(handle: ProcessHandle) {
  console.log(handle.pid);
  handle.stdout?.on('data', chunk => console.log(chunk.toString()));
}
```

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
handle.stdout?.on('data', chunk => console.log(chunk.toString()));
```

## Методи отримання виводу {#output-methods}

### lines() {#lines}

Отримує вивід у вигляді масиву рядків після завершення команди. Це звичайний проміс, а не асинхронний ітератор — `for await` не працює безпосередньо на його значенні, що повертається.

`lines(): Promise<string[]>`

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

Рядок закінчується на `\n` або `\r\n`, і роздільник ніколи не включається до рядка: команда, запущена в Windows, або інструмент Windows, викликаний звідки завгодно, повертає той самий масив, що й її POSIX-еквівалент. Одиночний `\r` залишається недоторканим — саме його індикатор прогресу записує для повернення на початок рядка, а не для переведення рядка.

Щоб обробляти рядки в міру їх надходження, а не після завершення команди, ітеруйтесь по самому `ProcessPromise` — див. [Асинхронна ітерація](#async-iteration) нижче.

### json() {#json}

Розбирає обрізаний від пробілів по краях вивід як JSON.

`json<T = any>(): Promise<T>`

**Параметри типу:**
- `T` — очікуваний тип JSON

**Повертає:** проміс, що розв'язується розібраним JSON

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

// Parse JSON output
const data = await $`cat package.json`.json();
console.log(data.name, data.version);

// With type
interface Config {
  host: string;
  port: number;
}
const config = await $`cat config.json`.json<Config>();
```

### text() {#text}

Отримує вивід як рядок з обрізаними пробілами по краях.

`text(): Promise<string>`

**Повертає:** проміс, що розв'язується текстом виводу

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
console.log(content);
```

### buffer() {#buffer}

Отримує вивід як `Buffer`. При такому виклику — безпосередньо на `ProcessPromise` до `await` — він повторно кодує вже декодований рядок `stdout`, тому це **не** безпечно для двійкових даних.

`buffer(): Promise<Buffer>`

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

const lossy = await $`cat image.png`.buffer();          // corrupts binary output
const exact = (await $`cat image.png`).buffer();        // the awaited result's buffer() — binary-safe
fs.writeFileSync('copy.png', exact);
```

### cache() {#cache}

Кешує результат лише цієї команди. Ключ формується з команди + робочого каталогу + середовища + цілі (хост/контейнер/под), тому однакові команди на різних машинах ніколи не конфліктують.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Параметри:**
- `options.key` — перевизначає обчислений ключ кешу
- `options.ttl` — час життя в мілісекундах (типово: 60000)
- `options.invalidateOn` — шаблони у стилі glob для зіставлення з іншими ключами кешу, які очищуються після успішного запуску

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

## Розширені методи {#advanced-methods}

### retry {#retry}

На `ProcessPromise` немає методу `.retry()`. Натомість існують дві реальні альтернативи, обидві приймають однакові `RetryOptions`:

```typescript
import type { RetryOptions } from '@xec-sh/core';

const options = {
  maxRetries: 3,
  initialDelay: 100,
  maxDelay: 30_000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => result.exitCode === 75,
  onRetry: (attempt, result, nextDelay) => console.log(attempt, result.exitCode, nextDelay),
} satisfies RetryOptions;
```

Окремий експортований виклик `retry()` обгортає один виклик і повторює його, доки він викидає `CommandError` (викидання помилки не типу `CommandError` вважається багом і прокидається негайно). Вичерпання спроб викидає `RetryError`, що містить результат кожної спроби:

```typescript
import { $ } from '@xec-sh/core';

import { retry } from '@xec-sh/core';

const result = await retry(() => $`flaky-command`, { maxRetries: 5, initialDelay: 1000 });
```

`$.retry(options)` — це ланцюжковий метод **рушія**: він повертає новий рушій, який застосовує повторні спроби до кожної команди, запущеної через нього, а не метод `ProcessPromise`:

```typescript
import { $ } from '@xec-sh/core';

await $.retry({ maxRetries: 5 })`network-request`;
```

### signal() {#signal}

Передає сигнал скасування.

`signal(signal: AbortSignal): ProcessPromise`

**Параметри:**
- `signal` — `AbortSignal` для скасування

**Приклад:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after timeout
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  // Aborting kills the process, so this is a CommandError carrying the
  // signal it died from — not a generic AbortError.
  if (error instanceof CommandError && error.signal) {
    console.log('Cancelled:', error.signal);
  }
}
```

## Асинхронна ітерація {#async-iteration}

Сам `ProcessPromise` є асинхронно ітерованим і передає рядки в міру їх надходження, не чекаючи завершення команди — саме завдяки цьому він працює для команд спостереження в реальному часі:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f log.txt`) {
  console.log('Log:', line);
}
```

`.stdout(customWritable)` спрямовує вивід у зазначений записуваний потік. Використовуйте колбек при споживанні текстових фрагментів або `.pipe(writable)`, коли з'єднуєте процес із записуваним призначенням. Задавайте поведінку потоку до запуску команди. Результат команди відображає політику захоплення цього призначення.

## Властивості результату {#result-properties}

### ExecutionResult {#executionresult}

Об'єкт, до якого розв'язується очікуваний через `await` `ProcessPromise`:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const result: ExecutionResult = await $`node --version`;
console.log(result.text(), result.duration, result.startedAt, result.finishedAt);
const bytes: Buffer = result.buffer();
```

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`echo hello`.nothrow();

console.log(result.stdout);    // "hello\n"
console.log(result.stderr);    // ""
console.log(result.exitCode);  // 0
console.log(result.ok);        // true
console.log(result.duration);  // e.g. 15
```

`ExecutionResult` — це публічний контракт завершеного виводу. Його метод `.buffer()` надає вихідні захоплені байти, тоді як `.text()`, `.json()` та `.lines()` надають декодовані подання.

## Обробка помилок {#error-handling}

### CommandError {#commanderror}

Викидається, коли команда завершується з ненульовим кодом виходу (якщо не використано `nothrow()`). Класу `ProcessError` не існує — справжня назва `CommandError`, і він розширює базовий `ExecutionError`:

```typescript
import type { CommandError } from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
```

**Приклад:**
```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Error output:', error.stderr);
    console.log('Duration:', error.duration, 'ms');
  }
}
```

## Характеристики продуктивності {#performance-characteristics}

Ліниве конструювання дає змогу налаштувати команду перед виконанням. Вимірюйте пропускну здатність і пам'ять із тими адаптерами та політикою захоплення, які використовує ваше навантаження. Типове обмеження `maxBuffer` на рівні `Command` не задане (без обрізання), доки його не налаштують; якщо задано, його перевищення викидає `MaxBufferExceededError`, а не мовчки обрізає вивід.

## Шаблони використання {#usage-patterns}

### Послідовне виконання {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

// Chain commands sequentially
await $`npm install`;
await $`npm test`;
await $`npm run build`;
```

### Паралельне виконання {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

// Install before starting independent checks
await $`npm install`.quiet();
const [build, lint, test] = await Promise.all([
  $`npm run build`.quiet(),
  $`npm run lint`.nothrow(),
  $`npm test`.timeout('60s')
]);
```

### Відновлення після помилок {#error-recovery}

```typescript
import { $ } from '@xec-sh/core';

// Try primary, fallback to secondary
const result = await $`primary-command`.nothrow();
if (!result.ok) {
  await $`fallback-command`;
}
```

### Потокова обробка {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// Process a live stream of filenames as they're found
for await (const file of $`find . -name "*.log"`) {
  const { size } = await fs.promises.stat(file);
  console.log(`${file}: ${size} bytes`);
}
```

## Пов'язана документація {#related-documentation}

- [Рушій виконання](./execution-engine.md) — рушій, що створює `ProcessPromise`
- [Типи](./types.md) — визначення типів TypeScript
- [Обробка помилок](../guides/advanced/error-handling.md) — шаблони обробки помилок
- [Потокова обробка](../scripting/patterns/streaming.md) — шаблони роботи з потоками
