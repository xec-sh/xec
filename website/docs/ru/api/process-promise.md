---
title: "API ProcessPromise"
description: "Цепочечный интерфейс промисов для выполнения команд"
slug: "/ru/docs/api/process-promise"
locale: "ru"
canonicalId: "api/process-promise"
canonicalSha256: "01d047582c9d279c"
source_files:
  - packages/core/src/core/process-context.ts
  - packages/core/src/core/result.ts
  - packages/core/src/types/process.ts
---

# API ProcessPromise {#processpromise-api}

## Справочник по реализации {#implementation-reference}

**Исходные файлы:**
- `packages/core/src/core/process-context.ts` — создаёт и прикрепляет все методы `ProcessPromise`
- `packages/core/src/core/result.ts` — тип `ExecutionResult`, которым разрешается `ProcessPromise`
- `packages/core/src/types/process.ts` — типы `ProcessPromise` и `ProcessHandle`

## Класс ProcessPromise {#class-processpromise}

Цепочечный ленивый промис, представляющий команду. Ничего не запускается,
пока вы не примените `await`, не проитерируете его через `for await` или не
обратитесь к `.start()` / `.spawned` / `.child` / `.pid`. Он реализует
интерфейс `Promise<ExecutionResult>`. Создавайте команды с помощью `` $`cmd` ``
или `$.exec()` и ожидайте результат через `await`.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

const command: ProcessPromise = $`node --version`;
const result = await command;
console.log(result.text());
```

### Свойства {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
```

`stdout` и `stderr` **не** являются потоковыми свойствами объекта `ProcessPromise` —
эти имена заняты методами настройки ниже. Чтобы читать вывод по мере его
поступления, используйте `.child.stdout` / `.child.stderr` (доступны после
разрешения `.spawned`) или итерируйте сам промис через `for await`.

## Методы цепочки вызовов {#chaining-methods}

### pipe() {#pipe}

Перенаправляет вывод команды в другой приёмник.

`pipe(target: PipeTarget, ...values: unknown[]): ProcessPromise`

**Параметры:**
- `target` — строка команды, другой `ProcessPromise`, объект `Command`, поток `Transform`/`Writable`, функция построчной обработки `(line: string) => void`, условная функция `(result: ExecutionResult) => Command | string | null` или шаблонный литерал (при вызове `.pipe` как теговой функции)

**Возвращает:** новый `ProcessPromise` для команды в конвейере

**Пример:**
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

Интерполируемые значения экранируются для целевой оболочки точно так же, как
в основном теге: `pattern` в примере выше попадёт в `grep` как один аргумент,
что бы в нём ни содержалось. Передавайте обычную строку, если нужно, чтобы
оболочка интерпретировала её синтаксис.

:::caution Изменено в 0.11.0
До версии 0.11.0 теговая форма **не** экранировала интерполяции — она
просто объединяла их в строку, поэтому значение с `;` или `|` воспринималось
как синтаксис оболочки. Если вы полагались на такое поведение для построения
конвейера, передавайте команду обычной строкой.
:::

### nothrow() {#nothrow}

Отключает выбрасывание исключения при ненулевом коде возврата.

`nothrow(): ProcessPromise`

**Возвращает:** `ProcessPromise`, который не выбрасывает ошибку при сбое команды

**Пример:**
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

Подавляет вывод stdout/stderr в терминал (при этом вывод всё равно
сохраняется в результате).

`quiet(): ProcessPromise`

**Возвращает:** `ProcessPromise` с подавленным выводом

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

Метода цепочки `.verbose()` не существует. Вместо него используйте
`$.verbose = true` — сеттер на объекте верхнего уровня `$` (выводит каждую
команду с замаскированными секретами в stderr перед запуском) — или
`.config.set({ verbose: true })` на любом экземпляре движка.

### timeout() {#timeout}

Принудительно завершает команду с ошибкой по истечении указанного времени.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Параметры:**
- `duration` — время в миллисекундах или строка длительности, например `'30s'`, `'5m'`
- `timeoutSignal` — сигнал, отправляемый при таймауте (по умолчанию `'SIGTERM'`)

**Возвращает:** `ProcessPromise` с настроенным таймаутом

Таймаут отклоняет промис команды. Для обработки конкретной причины сбоя во
всех адаптерах проверяйте `ExecutionError.kind`. Локальный адаптер Node
сохраняет `TimeoutError`. Ошибка подтверждения завершения процесса имеет
собственный тип ошибки.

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

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

// Timeout after 5 seconds
await $`slow-command`.timeout('5s');

// Custom signal on timeout
await $`server`.timeout('10s', 'SIGKILL');
```

## Методы окружения {#environment-methods}

### cwd() {#cwd}

Задаёт рабочий каталог.

`cwd(path: string): ProcessPromise`

**Параметры:**
- `path` — путь к рабочему каталогу

**Возвращает:** `ProcessPromise` с указанным рабочим каталогом

**Пример:**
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

Задаёт переменные окружения.

`env(variables: Record<string, string>): ProcessPromise`

**Параметры:**
- `variables` — объект с переменными окружения

**Возвращает:** `ProcessPromise` с настроенным окружением

**Пример:**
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

Задаёт оболочку (shell) для выполнения.

`shell(shell: string | boolean): ProcessPromise`

**Параметры:**
- `shell` — путь к оболочке или `false` для выполнения без оболочки

**Возвращает:** `ProcessPromise` с настроенной оболочкой

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

// Use specific shell
await $`echo $SHELL`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`node script.js`.shell(false);
```

## Методы ввода-вывода {#inputoutput-methods}

### stdin {#stdin}

Это не метод, а свойство с потоком записи, доступное сразу. Записанные данные
буферизуются и передаются после фактического запуска процесса, поэтому
вызывать `.start()` заранее не нужно.

`readonly stdin: NodeJS.WritableStream`

**Пример:**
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

Чтобы передать весь ввод сразу, укажите его в составе `Command` через
`.exec()` / `execute()` или запишите данные и закройте поток, как показано
выше; метода цепочки `.stdin(input)`, принимающего значение аргументом, не
существует.

### kill() {#kill}

Завершает процесс — и всё, что он породил. Для локального адаптера, Docker
и Kubernetes сигнал отправляется всему дереву процессов, а не только
непосредственному дочернему процессу, поэтому `sh -c 'node server.js'` не
оставит сервер сиротой.

`kill(signal?: NodeJS.Signals): void`

**Параметры:**
- `signal` — отправляемый сигнал (по умолчанию `'SIGTERM'`)

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

const proc = $`node -e 'setInterval(() => {}, 1000)'`.nothrow().start();
await proc.spawned;
proc.kill('SIGTERM');
const result = await proc;
console.log(result.signal, result.exitCode);
```

### start() / spawned / child / pid {#start--spawned--child--pid}

Команды ленивы — ничего не запускается до вызова `await`, итерации или
обращения к одному из этих членов.

`start(): ProcessPromise`

`readonly spawned: Promise<ProcessHandle>`

`readonly child?: ProcessHandle`

`readonly pid?: number`

`start()` начинает выполнение без ожидания результата. `.spawned` разрешается,
когда команда действительно запущена (запуск асинхронен — например, «процессу»
SSH сначала нужно установить соединение). Обращение к `.child` и `.pid`
происходит синхронно и неявно вызывает `.start()`, поэтому чтение любого из
этих свойств запускает выполнение как побочный эффект.

`ProcessHandle` (тип `.child` и значение, которым разрешается `.spawned`)
единообразен для всех сред:

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessHandle = Awaited<ProcessPromise['spawned']>;

function reportHandle(handle: ProcessHandle) {
  console.log(handle.pid);
  handle.stdout?.on('data', chunk => console.log(chunk.toString()));
}
```

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
handle.stdout?.on('data', chunk => console.log(chunk.toString()));
```

## Методы вывода {#output-methods}

### lines() {#lines}

Возвращает вывод в виде массива строк после завершения команды. Это обычный
промис, а не асинхронный итерируемый объект — `for await` напрямую к его
возвращаемому значению не применим.

`lines(): Promise<string[]>`

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

Строка заканчивается на `\n` или `\r\n`, и разделитель никогда не включается
в элемент массива: команда, запущенная в Windows, или инструмент Windows,
вызванный откуда угодно, вернёт такой же массив, как и POSIX-эквивалент.
Одиночный символ `\r` не удаляется — его используют индикаторы прогресса
для возврата к началу строки, а не как перенос строки.

Чтобы обрабатывать строки по мере их поступления, а не после завершения
команды, итерируйте сам `ProcessPromise` — см. раздел [Асинхронная итерация](#async-iteration) ниже.

### json() {#json}

Разбирает обрезанный от пробелов вывод как JSON.

`json<T = any>(): Promise<T>`

**Параметры типа:**
- `T` — ожидаемый тип JSON

**Возвращает:** промис, разрешающийся разобранным JSON

**Пример:**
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

Возвращает обрезанный от краевых пробелов вывод в виде строки.

`text(): Promise<string>`

**Возвращает:** промис, разрешающийся текстом вывода

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
console.log(content);
```

### buffer() {#buffer}

Возвращает вывод в виде `Buffer`. При вызове напрямую на `ProcessPromise`
до ожидания выполнения этот метод повторно кодирует уже декодированную строку
`stdout`, поэтому он **не** безопасен для бинарных данных.

`buffer(): Promise<Buffer>`

**Пример:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

const lossy = await $`cat image.png`.buffer();          // corrupts binary output
const exact = (await $`cat image.png`).buffer();        // the awaited result's buffer() — binary-safe
fs.writeFileSync('copy.png', exact);
```

### cache() {#cache}

Кэширует результат данной конкретной команды. Ключ строится из команды,
рабочего каталога, окружения и цели (хост/контейнер/под), поэтому одинаковые
команды на разных машинах никогда не пересекутся.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Параметры:**
- `options.key` — переопределяет вычисленный ключ кэша
- `options.ttl` — время жизни в миллисекундах (по умолчанию 60000)
- `options.invalidateOn` — glob-шаблоны, сопоставляемые с другими ключами кэша для сброса при успешном запуске

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

## Продвинутые методы {#advanced-methods}

### retry {#retry}

На `ProcessPromise` нет метода `.retry()`. Вместо него есть два реальных
способа, оба принимают одинаковый объект `RetryOptions`:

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

Отдельная экспортируемая функция `retry()` оборачивает один вызов и повторяет
его, пока он выбрасывает `CommandError` (любое исключение, отличное от
`CommandError`, считается ошибкой в коде и пробрасывается сразу). При
исчерпании попыток выбрасывается `RetryError`, содержащий результат каждой
попытки:

```typescript
import { $ } from '@xec-sh/core';

import { retry } from '@xec-sh/core';

const result = await retry(() => $`flaky-command`, { maxRetries: 5, initialDelay: 1000 });
```

`$.retry(options)` — это метод цепочки **движка**, который возвращает новый
движок, применяющий повторы ко всем запускаемым через него командам, а не
метод `ProcessPromise`:

```typescript
import { $ } from '@xec-sh/core';

await $.retry({ maxRetries: 5 })`network-request`;
```

### signal() {#signal}

Передаёт сигнал отмены.

`signal(signal: AbortSignal): ProcessPromise`

**Параметры:**
- `signal` — `AbortSignal` для отмены

**Пример:**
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

## Асинхронная итерация {#async-iteration}

Сам `ProcessPromise` является асинхронно итерируемым объектом и отдаёт строки
по мере их поступления, не дожидаясь завершения команды — именно это позволяет
использовать его для потоковых команд вроде `tail -f`:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f log.txt`) {
  console.log('Log:', line);
}
```

`.stdout(customWritable)` направляет вывод в указанный поток записи. Используйте
колбэк при чтении текстовых чанков или `.pipe(writable)` для соединения
процесса с приёмником записи. Задавайте параметры потоков до запуска
команды. Результат команды отражает политику захвата этого приёмника.

## Свойства результата {#result-properties}

### ExecutionResult {#executionresult}

Объект, которым разрешается ожидаемый через `await` экземпляр `ProcessPromise`:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const result: ExecutionResult = await $`node --version`;
console.log(result.text(), result.duration, result.startedAt, result.finishedAt);
const bytes: Buffer = result.buffer();
```

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`echo hello`.nothrow();

console.log(result.stdout);    // "hello\n"
console.log(result.stderr);    // ""
console.log(result.exitCode);  // 0
console.log(result.ok);        // true
console.log(result.duration);  // e.g. 15
```

`ExecutionResult` — это публичный контракт завершённого вывода. Его метод
`.buffer()` возвращает исходные захваченные байты, тогда как `.text()`,
`.json()` и `.lines()` предоставляют декодированные представления.

## Обработка ошибок {#error-handling}

### CommandError {#commanderror}

Выбрасывается, когда команда завершается с ненулевым кодом возврата (если не
используется `nothrow()`). Класса `ProcessError` не существует — настоящее имя
класса `CommandError`, и он наследуется от базового `ExecutionError`:

```typescript
import type { CommandError } from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
```

**Пример:**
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

## Характеристики производительности {#performance-characteristics}

Ленивое конструирование позволяет полностью настроить команду до её запуска.
Измеряйте пропускную способность и потребление памяти с теми адаптерами и
политикой захвата вывода, которые использует ваша нагрузка. По умолчанию
ограничение `maxBuffer` на уровне `Command` не задано (усечения нет), если
только вы не настроили его явно; при превышении заданного лимита выбрасывается
`MaxBufferExceededError`, а не происходит тихое усечение вывода.

## Шаблоны использования {#usage-patterns}

### Последовательное выполнение {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

// Chain commands sequentially
await $`npm install`;
await $`npm test`;
await $`npm run build`;
```

### Параллельное выполнение {#parallel-execution}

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

### Восстановление после ошибок {#error-recovery}

```typescript
import { $ } from '@xec-sh/core';

// Try primary, fallback to secondary
const result = await $`primary-command`.nothrow();
if (!result.ok) {
  await $`fallback-command`;
}
```

### Потоковая обработка {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// Process a live stream of filenames as they're found
for await (const file of $`find . -name "*.log"`) {
  const { size } = await fs.promises.stat(file);
  console.log(`${file}: ${size} bytes`);
}
```

## Связанная документация {#related-documentation}

- [Движок выполнения](./execution-engine.md) — движок, создающий `ProcessPromise`
- [Типы](./types.md) — определения типов TypeScript
- [Обработка ошибок](../guides/advanced/error-handling.md) — шаблоны обработки ошибок
- [Потоковая обработка](../scripting/patterns/streaming.md) — шаблоны работы с потоками
