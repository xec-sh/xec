---
title: "API выполнения"
description: "Базовый программный интерфейс для выполнения команд"
slug: "/ru/docs/core/execution-engine/api/execution-api"
locale: "ru"
canonicalId: "core/execution-engine/api/execution-api"
canonicalSha256: "b173ab6b3b32d512"
---

# API выполнения {#execution-api}

Базовый API выполнения (Execution API) предоставляет фундаментальный интерфейс для запуска команд во всех окружениях с единым и выразительным синтаксисом.

## Обзор {#overview}

API выполнения (`packages/core/src/core/execution-engine.ts`) обеспечивает:

- **Синтаксис шаблонных литералов** для естественного выполнения команд
- **Цепочки вызовов методов** для композиции операций
- **Переключение окружений** между адаптерами
- **Слияние конфигурации** со значениями по умолчанию
- **Генерацию событий** для мониторинга
- **Типобезопасную обработку результатов**

## Основной API {#core-api}

### Выполнение через шаблонные литералы {#template-literal-execution}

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

### Класс ExecutionEngine {#executionengine-class}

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

Параметр `shell` определяет здесь сразу две вещи: какая оболочка запускает команду и по правилам какого диалекта экранируются интерполированные значения. Если указать `cmd.exe` в Linux или `bash` в Windows, экранирование будет соответствовать именно той оболочке, которая разберёт команду — расхождение между ними исключено.

:::caution Изменено в 0.11.0
Ранее передача `shell` в конструктор не имела эффекта: действовали только `$.defaults({ shell })` и вызов `.shell(...)` для конкретной команды. Если вы задавали оболочку при создании экземпляра и обходили это ограничение в другом месте, удалите обходное решение.
:::

### Выбор адаптера {#adapter-selection}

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

## Построение команд {#command-building}

### Интерполяция строк {#string-interpolation}

```typescript
// Safe interpolation
const userInput = "'; rm -rf /";
await $`echo ${userInput}`;  // Automatically escaped

// Array expansion
const files = ['file1.txt', 'file2.txt', 'file3.txt'];
await $`cat ${files}`;  // Expands to: cat file1.txt file2.txt file3.txt
```

Автоматического преобразования объекта во флаги нет — интерполяция объекта сериализует его в JSON, что редко бывает нужно. Формируйте список флагов самостоятельно:

```typescript
const options = { verbose: true, recursive: true };
const flags = [
  options.verbose && '--verbose',
  options.recursive && '--recursive',
].filter(Boolean);
await $`rsync ${flags} source/ dest/`;
```

### Параметры команды {#command-options}

Единого метода `.options()` нет — каждый параметр представлен собственным цепочечным методом на `ProcessPromise`, либо, для параметров без отдельного метода (таких как `maxBuffer`), полем, передаваемым в `.with()` у движка перед вызовом тега шаблона:

```typescript
// Chainable per-command options
const result = await $`command`
  .timeout(5000)
  .shell('/bin/bash')
  .env({ CUSTOM_VAR: 'value' });

// maxBuffer is set on the engine, not on the ProcessPromise
const result2 = await $.with({ maxBuffer: 10 * 1024 * 1024 })`command`;  // 10MB
```

## Настройка окружения {#environment-configuration}

### Рабочая директория {#working-directory}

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

`within` — это отдельная функция, а не метод движка (метода `$.within` не существует). Она также принимает полный объект конфигурации вместо голой строки `cwd` (`within({ cwd: '/tmp', defaultEnv: {...} }, fn)`) и имеет синхронный аналог `withinSync` для неасинхронных коллбэков.

### Переменные окружения {#environment-variables}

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

`.env()` только объединяет переданные значения с унаследованным окружением — метод принимает один аргумент `Record<string, string>` без второго аргумента настроек и без возможности полностью заменить или очистить окружение.

### Настройка оболочки {#shell-configuration}

```typescript
// Use specific shell
await $`echo $0`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`ls`.shell(false);
```

`.shell()` принимает только строку (путь к оболочке или её имя) или булево значение — объектной формы для передачи дополнительных флагов оболочки нет. Указывайте их непосредственно в самой команде: `` await $`set -eo pipefail; complex-script` ``.

## Управление процессами {#process-control}

### Сигналы и завершение работы {#signals-and-termination}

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

### Контроллер прерывания (AbortController) {#abort-controller}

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

## Управление вводом и выводом {#inputoutput-control}

### Стандартный ввод {#standard-input}

`stdin` — это свойство (живой поток для записи), а не метод. Передать данные на вход команды можно двумя способами в зависимости от того, есть ли у вас уже готовые данные или вы хотите передавать их потоково.

Передайте данные как часть конфигурации команды до вызова тега шаблона, если они уже готовы:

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

Либо пишите напрямую в `.stdin` — данные буферизуются и передаются сразу после запуска команды, поэтому отдельный шаг запуска не требуется:

```typescript
const proc = $`cat`;
proc.stdin.write('Hello, ');
proc.stdin.write('World!');
proc.stdin.end();
await proc;

// Pipe from another command
await $`generate-data`.pipe($`process-data`);
```

### Стандартный вывод {#standard-output}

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

### Стандартный вывод ошибок {#standard-error}

```typescript
// Capture stderr
const result = await $`command 2>&1`;
console.log('Errors:', result.stderr);

// Redirect stderr to stdout
await $`command 2>&1`.stdout(process.stdout);
```

`.stdout()` и `.stderr()` принимают `'pipe' | 'ignore' | 'inherit'` или `Writable`, а не построчный коллбэк. Чтобы обрабатывать stdout и stderr раздельно по мере поступления строк, читайте живые потоки с запущенного дескриптора процесса:

```typescript
const proc = $`test-command`;
const handle = await proc.spawned;
handle.stdout?.on('data', (chunk) => console.log('OUT:', chunk.toString()));
handle.stderr?.on('data', (chunk) => console.error('ERR:', chunk.toString()));
await proc;
```

Только для stdout есть более простой вариант — асинхронный итератор:
`for await (const line of $\`test-command\`)` — он выдаёт строки по мере их поступления, но охватывает только stdout.

## Обработка результатов {#result-handling}

### Объект результата {#result-object}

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

Поля `killed` нет — процесс, завершённый сигналом, определяется через `signal` и `ok` (`ok` равно `false` при любом сработавшем сигнале, даже если `exitCode` равен `0`).

### Обработка ошибок {#error-handling}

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

## Система событий {#event-system}

### События команд {#command-events}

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

События `command:output` нет, а `command:start` не содержит `id` — только `command`, `args`, `cwd`, `shell`, `envKeys` (только *имена* переменных окружения, без значений), а также `timestamp` и `adapter`, присутствующие в каждом событии.

### Пользовательские события {#custom-events}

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

## Вспомогательные методы {#utility-methods}

### Обработка текста {#text-processing}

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

### Логические проверки {#boolean-checks}

Методов `.succeeds()` и `.fails()` нет — используйте `.nothrow()` и проверяйте `.ok`:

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

## Параметры производительности {#performance-options}

### Управление таймаутами {#timeout-management}

```typescript
// Simple timeout
await $`slow-command`.timeout(5000);  // 5 seconds

// Duration strings work too
await $`slow-command`.timeout('5s');

// Timeout with custom signal
await $`server`.timeout(10000, 'SIGTERM');
```

`.timeout()` принимает длительность (в миллисекундах или строкой вроде `'30s'`) и необязательный сигнал — объектной формы нет. Такие же строки длительности работают и в обычном параметре `timeout` везде, где принимается конфигурация `Command`, а не только через `.timeout()`: `` $.with({ timeout: '30s' })`server` ``.

### Ограничения буфера {#buffer-limits}

`maxBuffer` — это поле конфигурации `Command`, а не метод `ProcessPromise`: задавайте его через `.with()` до вызова тега шаблона. При превышении лимита выбрасывается ошибка `MaxBufferExceededError`, а не происходит тихое усечение вывода.

```typescript
// Set max buffer size
await $.with({ maxBuffer: 100 * 1024 * 1024 })`generate-output`;  // 100MB

// Streaming avoids buffering altogether
await $`infinite-output`.stdout(process.stdout);
```

### Параллельное выполнение {#parallel-execution}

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

## Лучшие практики {#best-practices}

### Рекомендуется ✅ {#dos-}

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

### Не рекомендуется ❌ {#donts-}

Интерполируйте значения через тег шаблона, сохраняйте промисы команд до их завершения и ограничивайте буферизованный вывод с помощью `maxBuffer`. Закрывайте ресурсы в блоке `finally` и сохраняйте исходную причину (`cause`) при передаче информации о сбое операции.

## Детали реализации {#implementation-details}

API выполнения реализован в следующих файлах:
- `packages/core/src/core/execution-engine.ts` — основной движок, выбор адаптера, методы цепочки
- `packages/core/src/core/process-context.ts` — создание `ProcessPromise` и его цепочечные методы
- `packages/core/src/core/result.ts` — `ExecutionResult`
- `packages/core/src/utils/shell-escape.ts` — интерполяция и экранирование шаблонных литералов

## Смотрите также {#see-also}

- [Шаблонные литералы](/ru/docs/core/execution-engine/template-literals)
- [Цепочки вызовов](/ru/docs/core/execution-engine/api/chaining)
- [Композиция](/ru/docs/core/execution-engine/api/composition)
- [Обработка ошибок](/ru/docs/core/execution-engine/features/error-handling)
