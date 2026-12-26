---
title: "API виконання"
description: "Базовий інтерфейс для виконання команд"
slug: "/uk/docs/core/execution-engine/api/execution-api"
locale: "uk"
canonicalId: "core/execution-engine/api/execution-api"
canonicalSha256: "b173ab6b3b32d512"
---

# API виконання {#execution-api}

Базовий API виконання надає фундаментальний інтерфейс для запуску команд у всіх середовищах із послідовним та потужним синтаксисом.

## Огляд {#overview}

API виконання (`packages/core/src/core/execution-engine.ts`) забезпечує:

- **Синтаксис шаблонних літералів** для природного виконання команд
- **Ланцюжки методів** для компонування операцій
- **Перемикання середовищ** між адаптерами
- **Злиття конфігурацій** із типовими значеннями
- **Генерацію подій** для моніторингу
- **Обробку результатів** із безпекою типів

## Основний API {#core-api}

### Виконання через шаблонні літерали {#template-literal-execution}

```typescript
import { $ } from '@xec-sh/core';

// Basic execution
const listing = await $`ls -la`.text();
console.log(listing);

// With variables
const file = 'document.txt';
await $`cat ${file}`;

// Multi-line commands
await $`
  cd /app
  npm install
  npm run build
`;
```

### Клас ExecutionEngine {#executionengine-class}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Create custom instance
const engine = new ExecutionEngine({
  shell: '/bin/zsh',
  cwd: '/home/user',
  env: {
    NODE_ENV: 'production'
  }
});

// A raw ExecutionEngine instance isn't callable as a template tag itself —
// only $ and the contexts it returns (from .local(), .ssh(), ...) are.
// Use .run() directly:
await engine.run`command`;
```

Параметр `shell` тут визначає одразу дві речі: яка оболонка виконує команду, і за правилами якого діалекту екрануються інтерпольовані значення. Якщо вказати `cmd.exe` із Linux або `bash` із Windows, екранування відповідатиме тій оболонці, яка розбиратиме команду — розбіжності між ними не допускаються.

:::caution Змінено у 0.11.0
Раніше параметр `shell`, переданий у конструктор, нічого не налаштовував: діяли лише `$.defaults({ shell })` та поодинокий виклик `.shell(...)` для команди. Якщо ви передавали його під час створення екземпляра й обходили це обмеження в іншому місці, видаліть обхідний код.
:::

### Вибір адаптера {#adapter-selection}

```typescript
// Local execution (default)
await $`local-command`;
await $.local()`explicit-local`;

// SSH execution
await $.ssh({ host: 'server', username: 'user' })`remote-command`;

// Docker execution
await $.docker({ container: 'app' })`container-command`;

// Kubernetes execution
await $.k8s({ pod: 'worker', namespace: 'default' })`pod-command`;
```

## Побудова команд {#command-building}

### Інтерполяція рядків {#string-interpolation}

```typescript
// Safe interpolation
const userInput = "'; rm -rf /";
await $`echo ${userInput}`;  // Automatically escaped

// Array expansion
const files = ['file1.txt', 'file2.txt', 'file3.txt'];
await $`cat ${files}`;  // Expands to: cat file1.txt file2.txt file3.txt
```

Автоматичного перетворення об'єктів у прапорці немає — інтерполяція об'єкта серіалізує його як JSON, що рідко відповідає очікуванням. Формуйте список прапорців самостійно:

```typescript
const options = { verbose: true, recursive: true };
const flags = [
  options.verbose && '--verbose',
  options.recursive && '--recursive',
].filter(Boolean);
await $`rsync ${flags} source/ dest/`;
```

### Параметри команди {#command-options}

Окремого методу `.options()` немає — кожен параметр є власним ланцюжковим методом на `ProcessPromise`, або, для параметрів без окремого методу (як-от `maxBuffer`), полем, що передається через `.with()` у рушії перед запуском тегованого шаблону:

```typescript
// Chainable per-command options
const result = await $`command`
  .timeout(5000)
  .shell('/bin/bash')
  .env({ CUSTOM_VAR: 'value' });

// maxBuffer is set on the engine, not on the ProcessPromise
const result2 = await $.with({ maxBuffer: 10 * 1024 * 1024 })`command`;  // 10MB
```

## Конфігурація середовища {#environment-configuration}

### Робочий каталог {#working-directory}

```typescript
// Change working directory
await $`pwd`.cwd('/tmp');  // Outputs: /tmp

// Chain with cd()
const project = $.cd('/project');
await project`npm install`;
await project`npm test`;

// Temporary directory change
import { within } from '@xec-sh/core';

await within('/tmp', async () => {
  await $`create-temp-files`;
});  // Returns to original directory
```

`within` — це окрема функція, а не метод рушія: `$.within` не існує. Вона також приймає повний об'єкт конфігурації замість голого рядка `cwd` (`within({ cwd: '/tmp', defaultEnv: {...} }, fn)`) і має синхронний аналог `withinSync` для неасинхронних зворотних викликів.

### Змінні середовища {#environment-variables}

```typescript
// Set environment variables
await $`node script.js`.env({
  NODE_ENV: 'production',
  API_KEY: 'secret'
});

// Merge with existing
const production = $.env({ NODE_ENV: 'production' });
await production`npm start`;
```

`.env()` лише зливає передані значення з успадкованим середовищем — він приймає один аргумент `Record<string, string>`, без другого аргументу параметрів і без можливості повністю замінити чи очистити середовище.

### Конфігурація оболонки {#shell-configuration}

```typescript
// Use specific shell
await $`echo $0`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`ls`.shell(false);
```

`.shell()` приймає лише рядок (шлях або назву оболонки) або булеве значення — об'єктної форми для передавання додаткових прапорців оболонки немає. Натомість додайте їх безпосередньо в саму команду: `` await $`set -eo pipefail; complex-script` ``.

## Керування процесом {#process-control}

### Сигнали та завершення {#signals-and-termination}

```typescript
// Handle signals
const longRunning = $`sleep 100`;

// Send signal
setTimeout(() => longRunning.kill('SIGTERM'), 5000);

// Graceful shutdown
const server = $`node server.js`;
process.on('SIGINT', async () => {
  await server.kill('SIGTERM');
  await new Promise(resolve => setTimeout(resolve, 5000));
  await server.kill('SIGKILL');
});
```

### AbortController {#abort-controller}

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 10_000);
try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof Error && controller.signal.aborted) {
    console.log('Task cancelled');
  } else {
    throw error;
  }
} finally {
  clearTimeout(timer);
}
```

## Керування введенням/виведенням {#inputoutput-control}

### Стандартне введення {#standard-input}

`stdin` — це властивість (живий потік для запису), а не метод. Передати команді вхідні дані можна двома способами — залежно від того, чи дані вже готові, чи їх потрібно передавати потоком.

Передайте їх як частину конфігурації команди перед запуском тегованого шаблону, якщо дані вже наявні:

```typescript
// String input
await $.with({ stdin: 'Hello, World!' })`cat`;

// Buffer input
const data = Buffer.from([0x00, 0x01, 0x02]);
await $.with({ stdin: data })`process-binary`;

// Readable stream input
import { createReadStream } from 'fs';
await $.with({ stdin: createReadStream('input.txt') })`sort`;
```

Або записуйте безпосередньо в `.stdin` — запис буферизується та передається після запуску команди, тому окремий крок запуску не потрібен:

```typescript
const proc = $`cat`;
proc.stdin.write('Hello, ');
proc.stdin.write('World!');
proc.stdin.end();
await proc;

// Pipe from another command
await $`generate-data`.pipe($`process-data`);
```

### Стандартне виведення {#standard-output}

```typescript
// Capture output
const result = await $`echo "test"`;
console.log(result.stdout);  // "test\n"

// Stream to file
import { createWriteStream } from 'fs';
const output = createWriteStream('output.txt');
await $`ls -la`.stdout(output);

// Inherit parent process streams — .interactive() sets stdout, stderr and
// stdin to 'inherit' together; stdin specifically isn't settable through
// .stdout()/.stderr()-style chaining since it's a property, not a method
await $`interactive-command`.interactive();

// The same as an engine: $.interactive() returns a configured engine, so a
// command that owns the terminal — npm login, vim, an ssh session — runs
// attached to it. Output goes to the user, not into result.stdout, and a
// human flow deserves no deadline:
await $.interactive()`npm login`.timeout(0);

// Ignore output
await $`noisy-command`
  .stdout('ignore')
  .stderr('ignore');
```

### Стандартний потік помилок {#standard-error}

```typescript
// Capture stderr
const result = await $`command 2>&1`;
console.log('Errors:', result.stderr);

// Redirect stderr to stdout
await $`command 2>&1`.stdout(process.stdout);
```

`.stdout()`/`.stderr()` приймають `'pipe' | 'ignore' | 'inherit'` або `Writable` — але не функцію зворотного виклику для кожного рядка. Щоб обробляти `stdout` і `stderr` окремо в міру надходження рядків, читайте живі потоки з дескриптора запущеного процесу:

```typescript
const proc = $`test-command`;
const handle = await proc.spawned;
handle.stdout?.on('data', (chunk) => console.log('OUT:', chunk.toString()));
handle.stderr?.on('data', (chunk) => console.error('ERR:', chunk.toString()));
await proc;
```

Для самого лише `stdout` простішим варіантом є асинхронний ітератор: `for await (const line of $\`test-command\`)` — він передає рядки потоком у міру їх надходження, хоча охоплює лише `stdout`.

## Обробка результатів {#result-handling}

### Об'єкт результату {#result-object}

```typescript
// Result structure
interface ExecutionResult {
  stdout: string;
  stderr: string;
  stdall: string;       // stdout and stderr merged in arrival order
  exitCode: number;
  signal?: string;
  ok: boolean;          // exitCode === 0 && !signal
  cause?: string;        // set when !ok: 'signal: SIGTERM' or 'exitCode: 1'
  command: string;
  duration: number;
  startedAt: Date;
  finishedAt: Date;
  adapter: string;
  host?: string;         // set for SSH
  container?: string;    // set for Docker/Kubernetes
  text(): string;
  json<T = any>(): T;
  lines(): string[];
  buffer(): Buffer;      // exact bytes, binary-safe
  toMetadata(): object;
  throwIfFailed(): void;
}

const result = await $`echo "test"`;
console.log({
  output: result.stdout,
  errors: result.stderr,
  success: result.ok,
  time: result.duration
});
```

Поля `killed` немає — процес, завершений сигналом, розпізнається через `signal` та `ok` (`ok` дорівнює `false` щоразу, коли спрацював сигнал, навіть якщо `exitCode` випадково дорівнює `0`).

### Обробка помилок {#error-handling}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error('Command failed:', error.exitCode);
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.error('Configuration file is unavailable');

const checked = await $`test -s config.json`.nothrow();
switch (checked.exitCode) {
  case 0: console.log('Configuration contains data'); break;
  case 1: console.log('Configuration is missing or empty'); break;
  default: throw new Error(`Unexpected check status ${checked.exitCode}`);
}
```

## Система подій {#event-system}

### Події команд {#command-events}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

// Listen for execution events
$.on('command:start', ({ command, adapter }) => {
  console.log(`Starting: ${command} (${adapter})`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed in ${duration}ms with code ${exitCode}`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

Події `command:output` немає, а `command:start` не містить `id` — лише `command`, `args`, `cwd`, `shell`, `envKeys` (лише *імена* змінних середовища, ніколи не їхні значення) разом із `timestamp`/`adapter`, які містить кожна подія.

### Користувацькі події {#custom-events}

```typescript
import { EventEmitter } from 'node:events';
import { $ } from '@xec-sh/core';

const workflow = new EventEmitter<{ progress: [event: { phase: string }] }>();
const report = (event: { phase: string }) => console.log(event.phase);
workflow.on('progress', report);
try {
  workflow.emit('progress', { phase: 'build' });
  await $`pnpm build`;
  workflow.emit('progress', { phase: 'complete' });
} finally {
  workflow.off('progress', report);
}
```

## Допоміжні методи {#utility-methods}

### Обробка тексту {#text-processing}

```typescript
// Get output as text (trimmed)
const text = await $`echo "  text  "`.text();
console.log(text);  // "text" (no whitespace)

// Get output lines
const lines = await $`ls -1`.lines();
lines.forEach(line => console.log(`File: ${line}`));

// Get as JSON
const json = await $`echo '{"key": "value"}'`.json();
console.log(json.key);  // "value"
```

### Логічні перевірки {#boolean-checks}

Методів `.succeeds()`/`.fails()` немає — використовуйте `.nothrow()` та перевіряйте `.ok`:

```typescript
// Check if command succeeds
if ((await $`test -f file.txt`.nothrow()).ok) {
  console.log('File exists');
}

// Check if command fails
if (!(await $`test -f missing.txt`.nothrow()).ok) {
  console.log('File does not exist');
}

// Silent check (no output)
const exists = (await $`which node`.quiet().nothrow()).ok;
```

## Параметри продуктивності {#performance-options}

### Керування тайм-аутами {#timeout-management}

```typescript
// Simple timeout
await $`slow-command`.timeout(5000);  // 5 seconds

// Duration strings work too
await $`slow-command`.timeout('5s');

// Timeout with custom signal
await $`server`.timeout(10000, 'SIGTERM');
```

`.timeout()` приймає тривалість (у мілісекундах або рядком на кшталт `'30s'`) і необов'язковий сигнал — об'єктної форми немає. Такі самі рядки тривалості працюють як звичайний параметр `timeout` скрізь, де приймається конфігурація `Command`, а не лише через `.timeout()`: `` $.with({ timeout: '30s' })`server` ``.

### Обмеження буфера {#buffer-limits}

`maxBuffer` — це поле конфігурації `Command`, а не метод `ProcessPromise`; встановлюйте його через `.with()` перед запуском тегованого шаблону. Перевищення ліміту викидає `MaxBufferExceededError`, а не обрізає вивід мовчки.

```typescript
// Set max buffer size
await $.with({ maxBuffer: 100 * 1024 * 1024 })`generate-output`;  // 100MB

// Streaming avoids buffering altogether
await $`infinite-output`.stdout(process.stdout);
```

### Паралельне виконання {#parallel-execution}

```typescript
// Execute commands in parallel
const results = await Promise.all([
  $`command1`,
  $`command2`,
  $`command3`
]);

// With a concurrency limit — parallel() is exported by @xec-sh/core, no
// extra dependency needed
import { parallel } from '@xec-sh/core';

const commands = ['cmd1', 'cmd2', 'cmd3', 'cmd4'];
const { succeeded, failed } = await parallel(commands, { maxConcurrent: 2 });
```

## Найкращі практики {#best-practices}

### Рекомендовано ✅ {#dos-}

```typescript
// ✅ Use template literals for safety
const userInput = "dangerous';rm -rf /";
await $`echo ${userInput}`;  // Safe

// ✅ Handle errors appropriately
const result = await $`risky-command`.nothrow();
if (!result.ok) {
  // Handle failure
}

// ✅ Set timeouts for network operations
await $`curl https://api.example.com`.timeout(10000);

// ✅ Use events for monitoring
$.on('command:error', (e) => console.error(e));
```

### Не рекомендовано ❌ {#donts-}

Інтерполюйте значення через тегований шаблон, зберігайте проміси команд до їхнього завершення та обмежуйте буферизований вивід через `maxBuffer`. Закривайте ресурси у блоці `finally` і зберігайте `cause`, повідомляючи про невдалу операцію.

## Деталі реалізації {#implementation-details}

API виконання реалізовано в:
- `packages/core/src/core/execution-engine.ts` — основний рушій, вибір адаптера, методи ланцюжків
- `packages/core/src/core/process-context.ts` — створення `ProcessPromise` та його ланцюжкові методи
- `packages/core/src/core/result.ts` — `ExecutionResult`
- `packages/core/src/utils/shell-escape.ts` — інтерполяція та екранування шаблонних літералів

## Дивіться також {#see-also}

- [Шаблонні літерали](/uk/docs/core/execution-engine/template-literals)
- [Ланцюжки викликів](/uk/docs/core/execution-engine/api/chaining)
- [Композиція](/uk/docs/core/execution-engine/api/composition)
- [Обробка помилок](/uk/docs/core/execution-engine/features/error-handling)
