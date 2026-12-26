---
sidebar_label: "Обзор"
title: "Универсальный движок выполнения"
description: "Архитектура и принципы работы универсального движка выполнения команд Xec"
slug: "/ru/docs/core/execution-engine/overview"
locale: "ru"
canonicalId: "core/execution-engine/overview"
canonicalSha256: "838ffb2270b8891d"
---

# Универсальный движок выполнения {#universal-execution-engine}

Движок выполнения (`ExecutionEngine`) — это ядро системы Xec, обеспечивающее унифицированное выполнение команд в различных средах. Он предоставляет единый API для работы с локальными процессами, SSH-подключениями, контейнерами Docker и подами Kubernetes.

## Основные концепции {#core-concepts}

### Универсальное выполнение {#universal-execution}

Движок абстрагирует детали конкретной среды, позволяя одному и тому же коду работать с разными целевыми системами:

```typescript
import { $ } from '@xec-sh/core';

// Local execution
await $`ls -la`;

// SSH execution — string shorthand or options object
const remote = $.ssh('user@server.com');           // [user@]host[:port]
// const remote = $.ssh({ host: 'server.com', username: 'user' });
await remote`ls -la`;

// Docker execution
const container = $.docker({ container: 'my-app' });
await container`ls -la`;

// Kubernetes execution — string shorthand or options object
const pod = $.k8s('my-pod');                       // [namespace/]pod[:container]
// const pod = $.k8s({ pod: 'my-pod', namespace: 'default' });
await pod`ls -la`;

// The pod object API: $.k8s().pod(name) returns a K8sPod whose
// commands run via .exec (the pod object itself is not callable)
await $.k8s().pod('my-pod').exec`ls -la`;
```

### Архитектура движка {#engine-architecture}

Движок разбирает шаблонный литерал, формирует и экранирует команду, а затем направляет её адаптеру целевой среды:

```mermaid
flowchart TD
    Engine["ExecutionEngine<br/>template literal API · escaping ·<br/>configuration · events"]

    subgraph Adapters["Adapters"]
        Local["Local"]
        SSH["SSH"]
        Docker["Docker"]
        K8s["Kubernetes"]
    end

    Engine --> Local
    Engine --> SSH
    Engine --> Docker
    Engine --> K8s
```

## Жизненный цикл команды {#command-lifecycle}

### 1. Построение команды {#1-command-building}

Команды формируются с помощью шаблонных литералов с автоматическим экранированием:

```typescript
const file = "file with spaces.txt";
const dangerous = "'; rm -rf /";

// Safe escaping — each value becomes one POSIX-quoted argument
await $`cat ${file}`;        // cat 'file with spaces.txt'
await $`echo ${dangerous}`;  // echo ''\''; rm -rf /'
```

### 2. Настройка контекста {#2-context-configuration}

Команды дополняются контекстом выполнения:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  defaultTimeout: 30_000,
  defaultCwd: '/app',
  defaultEnv: { NODE_ENV: 'production' },
}));
await run`pnpm build`.cwd('/projects/app').env({ DEBUG: 'true' }).timeout(60_000);
```

### 3. Выбор адаптера {#3-adapter-selection}

Движок автоматически выбирает подходящий адаптер:

```typescript
// Explicit selection via method
const ssh = $.ssh({ host: 'server', username: 'deploy' });

// Automatic selection via options — adapterOptions.type must match adapter
await $.execute({
  command: 'ls',
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' }
});
```

### 4. Выполнение и обработка результата {#4-execution-and-result-processing}

```typescript
const result = await $`ls -la`;

// Result contains:
result.stdout;      // Standard output
result.stderr;      // Error output
result.exitCode;    // Exit code
result.ok;          // true when exitCode === 0
result.duration;    // Execution time (ms)
result.startedAt;   // Start time
result.finishedAt;  // Finish time
```

## API ProcessPromise {#processpromise-api}

`ProcessPromise` — это расширенный `Promise` с дополнительными методами управления выполнением:

### Управление потоками {#stream-management}

```typescript
// Output redirection
await $`ls -la`
  .stdout(process.stdout)
  .stderr(process.stderr);

// Interactive mode
await $`npm init`.interactive();

// Quiet mode (no output)
await $`npm install`.quiet();
```

### Обработка ошибок {#error-handling}

```typescript
// Don't throw on error
const result = await $`may-fail`.nothrow();
if (result.exitCode !== 0) {
  console.log('Command failed:', result.stderr);
}

// Retry on failure (engine-level: $.retry() returns a derived engine)
await $.retry({
  maxRetries: 3,
  initialDelay: 1000
})`flaky-command`;
```

### Управление выполнением {#execution-control}

```typescript
// Timeout
await $`long-running`.timeout(5000);

// Cancellation via AbortSignal
const controller = new AbortController();
const promise = $`sleep 100`.signal(controller.signal);
setTimeout(() => controller.abort(), 1000);

// Force termination
const proc = $`server`;
setTimeout(() => proc.kill(), 5000);
```

### Преобразование результата {#result-transformation}

```typescript
// Get trimmed text
const text = await $`cat file.txt`.text();

// Parse JSON
const data = await $`cat config.json`.json();

// Array of lines
const lines = await $`ls`.lines();

// Buffer
const buffer = await $`cat binary.dat`.buffer();
```

## Конвейеры (piping) {#piping}

Движок поддерживает конвейеры в стиле Unix:

```typescript
import { $ } from '@xec-sh/core';

await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`ls -la`.pipe((line: string) => {
  if (line.includes('.txt')) console.log(line);
});
```

## Параллельное выполнение {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const commands = ['pnpm test:unit', 'pnpm test:integration', 'pnpm test:e2e'];
const outcomes = await $.batch(commands, {
  concurrency: 2,
  onProgress: (completed, total) => console.log(`${completed}/${total}`),
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test batch failed');
```

## События и мониторинг {#events-and-monitoring}

Движок предоставляет систему событий для мониторинга:

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

$.on('command:start', ({ command, cwd }) => {
  console.log(`Starting: ${command} in ${cwd}`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed: ${command} (${exitCode}) in ${duration}ms`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

## Кэширование результатов {#result-caching}

```typescript
// Cache command results
const data = await $`expensive-operation`.cache({
  ttl: 60000,  // 1 minute
  key: 'operation-result'
});

// Subsequent calls return cached result
const cached = await $`expensive-operation`.cache({
  key: 'operation-result'
});
```

## Контекстное выполнение {#contextual-execution}

```typescript
// Create context with settings
const context = $.with({
  cwd: '/app',
  env: { NODE_ENV: 'production' },
  timeout: 30000
});

// All commands in context inherit settings
await context`npm install`;
await context`npm build`;
await context`npm test`;

// Nested contexts — within() is a standalone import, not a $ method
import { within } from '@xec-sh/core';

await within(async () => {
  // $.defaults() inside a within() scope writes to the scope instead of
  // the process-wide engine, so this cwd change doesn't leak outside the
  // callback. $.cd('/project') would not do this — it returns a new
  // engine rather than mutating $, so a bare $.cd(...) statement with a
  // discarded return value has no effect.
  $.defaults({ cwd: '/project' });
  await $`npm install`;
  await $`npm test`;
});
```

## Шаблоны команд {#command-templates}

```typescript
// Create a template
const gitClone = $.template('git clone {{repo}} {{dir}}', {
  defaults: { dir: '.' },
  validate: (params) => {
    if (!params.repo?.startsWith('http')) {
      throw new Error('Invalid repo URL');
    }
  }
});

// Use the template
await gitClone.execute($, {
  repo: 'https://github.com/user/repo.git',
  dir: '/projects/repo'
});
```

## Утилиты и вспомогательные функции {#utilities-and-helpers}

### Временные файлы {#temporary-files}

`$.withTempDir` создаёт новый приватный каталог (с правами `0700` в POSIX) и удаляет его после завершения колбэка, даже если в нём выброшено исключение. Используйте опцию `dir` для выбора родительского каталога и `prefix` для задания имени каталога.

```typescript
import { $ } from '@xec-sh/core';

await $.withTempFile(async path => {
  await $.writeFile(path, 'temporary data');
  console.log(await $`wc -c ${path}`.text());
});

const repository = 'https://github.com/xec-sh/xec.git';
await $.withTempDir(async directory => {
  await $`git clone --depth 1 ${repository} ${directory}`;
});
```

### Вспомогательные функции {#helper-functions}

Автономные вспомогательные функции, экспортируемые из пакета:

```typescript
import { echo, glob, sleep, parseDuration } from '@xec-sh/core';

const files = await glob('src/**/*.ts');
echo`Found ${files.length} TypeScript sources`;
await sleep('100ms');
console.log(parseDuration('30s'));
```

### Передача файлов {#file-transfer}

```typescript
// Between environments: ssh://user@host/path, docker://container:/path
await $.transfer.copy(
  '/local/file.txt',
  'ssh://deploy@server/app/file.txt'
);

// With progress
await $.transfer.sync('/source', 'docker://app:/dest', {
  onProgress: (progress) => {
    console.log(`${progress.transferredBytes}/${progress.totalBytes} bytes`);
  }
});
```

### Интерактивные запросы {#interactive-prompts}

Интерактивные запросы не входят в `@xec-sh/core` — они находятся в `@xec-sh/kit`, отдельном пакете с компонентами TUI/CLI:

```typescript
import { text, confirm, select, password } from '@xec-sh/kit';

const name = await text({ message: 'Enter name:' });
const proceed = await confirm({ message: 'Continue?' });
const option = await select({
  message: 'Choose:',
  options: [{ value: 'dev' }, { value: 'staging' }, { value: 'prod' }],
});
const secret = await password({ message: 'Password:' });
```

## Обработка ошибок {#error-handling-1}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error({ exitCode: error.exitCode, stderr: error.stderr });
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.log('Configuration check failed', result.exitCode);
```

## Поддержка сред выполнения {#runtime-support}

`@xec-sh/core` работает в Node.js 20+, Bun и Deno с одинаковым API. Локальный адаптер использует общий для этих сред API `node:child_process` с единой реализацией отмены, потоковой передачи и очистки. Импорт пакета подтягивает только встроенные модули Node — адаптеры SSH, Docker и Kubernetes загружаются лениво при первом обращении.

```typescript
import { RuntimeDetector } from '@xec-sh/core';

RuntimeDetector.detect(); // 'node' | 'bun' | 'deno'
```

## Производительность и оптимизации {#performance-and-optimizations}

### Пул соединений {#connection-pooling}

SSH и другие адаптеры автоматически управляют пулами соединений:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'server.example.com', username: 'deploy' });
for (const file of ['/srv/app/config.json', '/srv/app/package.json']) {
  await remote`test -r ${file}`;
}
```

### Ленивая инициализация {#lazy-initialization}

Адаптеры создаются только при первом использовании:

```typescript
// Docker adapter created only here
await $.docker({ container: 'app' })`ls`;
```

### Потоковая обработка {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

await $`generate-report`.stdout(process.stdout);
```

## Безопасность {#security}

### Автоматическое экранирование {#automatic-escaping}

Все значения в шаблонном литерале автоматически экранируются — каждое интерполированное значение становится ровно одним аргументом оболочки:

```typescript
const userInput = "'; DROP TABLE users; --";
const sql = `SELECT * FROM data WHERE name = ${userInput}`; // plain JS string
await $`mysql -e ${sql}`;
// Safe: the whole -e argument is one escaped token
```

Не оборачивайте интерполяцию в собственные кавычки внутри шаблона (`` $`mysql -e "... ${userInput} ..."` ``). Xec экранирует каждое значение для позиции без окружающих кавычек; подстановка уже экранированного значения внутрь написанных вами кавычек нарушает контекст экранирования, и значение, содержащее `"`, может досрочно закрыть ваши кавычки и попасть в оболочку — вместо этого формируйте весь аргумент как одно интерполированное значение, как показано выше.

### Маскирование конфиденциальных данных {#sensitive-data-masking}

Маскирование включено по умолчанию в каждом адаптере: пароли, токены и ключи, соответствующие встроенным шаблонам, заменяются на `[REDACTED]` в событиях и сообщениях об ошибках. Оно настраивается отдельно для каждого адаптера:

Каждое встроенное правило описывает, что должно оставаться вокруг скрытого фрагмента, чтобы структура учётных данных сохранялась — `PGPASSWORD=[REDACTED]` и `postgres://user:[REDACTED]@host/db`, а не просто `[REDACTED]` или, как было раньше, `postgres://user[REDACTED]host` с поглощёнными `:` и `@`. Для пользовательских шаблонов, передаваемых здесь, формат не задан, поэтому сохраняемый контекст определяется на основе совпадения.

То, считается ли имя секретом, определяется его регистром. Идентификатор в **верхнем регистре**, содержащий `PASSWORD`, `TOKEN`, `KEY`, `SECRET`, `PWD` или `APIKEY` в любом месте, маскируется — `PGPASSWORD`, `APIKEY`, `DB_PASSWORD`, `GOOGLE_API_KEY`, — так как идентификатор в верхнем регистре является переменной окружения. Имя в **нижнем регистре** должно быть составным: `db_password` и `stripe_api_key` маскируются, а `monkey=banana` и `whiskey=irish` — нет, поскольку обычное слово в нижнем регистре, содержащее «key», как правило, является просто словом.

Побочный эффект правила для верхнего регистра — `MONKEY=`, которое никто не пишет. Но цена ошибки в любую сторону для обоих правил вполне реальна: слишком широкое правило искажает обычный вывод в каждой команде, которая его печатает, а слишком узкое пропускает самые распространённые имена секретов.

Конфигурация считывается при каждом использовании, поэтому изменение `sensitiveDataMasking` через `updateConfig` вступает в силу со следующей маскируемой строки.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine({
  adapters: {
    local: {
      sensitiveDataMasking: {
        enabled: true,
        patterns: [/password=\w+/gi],
        replacement: '[REDACTED]'
      }
    }
  }
});
```

#### Значения, которые вы уже знаете {#values-you-already-know}

Шаблон распознаёт учётные данные по их форме. Это лучшее возможное приближение, когда о тексте ничего не известно, и, как любое приближение, оно может промахнуться: пароль на отдельной строке без имени ключа рядом выглядит в точности как обычный вывод.

Когда у вас уже есть само значение — прочитанное из хранилища секретов, введённое пользователем или расшифрованное — `registerSecret` регистрирует его, и с этого момента каждый механизм маскирования в процессе скрывает его по точному совпадению:

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops/secrets/index';

const secrets = new SecretManager();
const password = await secrets.getRequired('pg');
if (!registerSecret(password)) throw new Error('Database credential cannot be safely redacted');
await $`psql -c '\dt'`.env({ PGPASSWORD: password });
```

Реестр действует на весь процесс и работает только на добавление. Это гарантирует, что строка не появится ни в чём, что выводит этот процесс — включая сообщение об ошибке из глубины адаптера, который ничего не знает о хранилищах секретов, — и ничего из реестра не удаляется, потому что момент, когда значение перестаёт маскироваться, становится моментом его утечки.

Значения длиной менее четырёх символов отклоняются, и `registerSecret` возвращает `false`, чтобы вы могли это отследить: маскирование выполняет буквальную замену, и регистрация `"ok"` привела бы к замене каждого `ok` во всех потоках вывода. Если ни один секрет не зарегистрирован, проверка обходится в чтение одного свойства.

## Интеграция с async/await {#integration-with-asyncawait}

Движок полностью совместим с `async/await` и API `Promise`:

```typescript
// Promise chaining
$`npm test`
  .then(result => console.log('Tests passed'))
  .catch(error => console.error('Tests failed'));

// Promise.all
const [test, lint, build] = await Promise.all([
  $`npm test`,
  $`npm run lint`,
  $`npm run build`
]);

// Promise.race
const fastest = await Promise.race([
  $`fetch-from-cache`,
  $`fetch-from-api`
]);
```

## Расширяемость {#extensibility}

### Регистрация адаптеров {#registering-adapters}

Метод `$.registerAdapter(name, adapter)` действительно существует, однако написать сам адаптер на данный момент нельзя: каждый адаптер наследует абстрактный класс `BaseAdapter`, который не экспортируется из `@xec-sh/core` и зависит от нескольких других внутренних классов (`StreamHandler`, `ProgressReporter`, потоковый фильтр маскирования). На сегодня поддерживаемого способа реализовать собственный адаптер вне пакета нет — `registerAdapter` нужен для саморегистрации четырёх встроенных адаптеров, а не как публичная точка расширения.

### Слушатели событий {#event-listeners}

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => console.log({ command: event.command }));
$.on('command:complete', event => console.log({ duration: event.duration, exitCode: event.exitCode }));
await $`node --version`;
```

## Примеры использования {#usage-examples}

### Конвейер CI/CD {#cicd-pipeline}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function build(projectDirectory: string) {
  const run = createCallableEngine(new ExecutionEngine({ defaultCwd: projectDirectory }));
  try {
    await run`pnpm install --frozen-lockfile`;
    await run`pnpm build`;
    await run`pnpm test`;
  } finally {
    await run.dispose();
  }
}
```

### Обработка данных {#data-processing}

```typescript
async function processLogs() {
  // Get logs from different sources
  const [app1, app2, db] = await $.parallel.all([
    $.docker({ container: 'app1' })`tail -n 1000 /logs/app.log`,
    $.docker({ container: 'app2' })`tail -n 1000 /logs/app.log`,
    $.ssh({ host: 'db-server', username: 'deploy' })`tail -n 1000 /var/log/mysql/error.log`
  ]);
  
  // Process and aggregate
  const errors = [app1.stdout, app2.stdout, db.stdout]
    .flatMap(output => output.split('\n'))
    .filter(line => line.includes('ERROR'));
  
  // Save results
  await $`echo ${errors.join('\n')} > errors-report.txt`;
}
```

### Мониторинг системы {#system-monitoring}

`$.parallel.map()` строит по одной команде на каждый элемент и запускает их с ограничением параллельности — его колбэк должен возвращать `string`, `Command` или `ProcessPromise`, а не произвольное вычисленное значение, и сам метод возвращает `ParallelResult`, а не массив возвращённых значений колбэка. Сбор нескольких отдельных метрик по каждому серверу с объединением в один объект на сервер — это задача для обычного параллельного `map`:

```typescript
async function monitorSystem() {
  const servers = ['web1', 'web2', 'db1'];

  while (true) {
    const metrics = await Promise.all(
      servers.map(async (server) => {
        const ssh = $.ssh({ host: `${server}.local`, username: 'monitor' });

        const cpu = await ssh`top -bn1 | grep "Cpu(s)"`.text();
        const memory = await ssh`free -m | grep "Mem:"`.text();
        const disk = await ssh`df -h | grep "/dev/sda1"`.text();

        return { server, cpu, memory, disk };
      })
    );

    console.table(metrics);
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
}
```

## Заключение {#conclusion}

`ExecutionEngine` предоставляет мощный и гибкий API для выполнения команд в различных средах. Его ключевые преимущества:

- **Универсальность**: единый API для всех сред
- **Безопасность**: автоматическое экранирование и маскирование данных
- **Производительность**: пулы соединений и кэширование
- **Удобство**: интуитивный API с поддержкой современного JavaScript
- **Расширяемость**: система адаптеров и событий

Движок служит основой для создания сложных систем автоматизации, конвейеров CI/CD и инструментов управления инфраструктурой.
