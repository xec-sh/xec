---
sidebar_label: "Огляд"
title: "Універсальний рушій виконання"
description: "Архітектура та принципи роботи універсального рушія виконання команд Xec"
slug: "/uk/docs/core/execution-engine/overview"
locale: "uk"
canonicalId: "core/execution-engine/overview"
canonicalSha256: "838ffb2270b8891d"
---

# Універсальний рушій виконання {#universal-execution-engine}

Рушій виконання (`ExecutionEngine`) є ядром системи Xec, що забезпечує уніфіковане виконання команд у різноманітних середовищах. Він надає єдиний API для роботи з локальними процесами, SSH-з'єднаннями, контейнерами Docker і подами Kubernetes.

## Основні концепції {#core-concepts}

### Універсальне виконання {#universal-execution}

Рушій абстрагує деталі конкретного середовища, даючи змогу тому самому коду працювати в різних цільових системах:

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

### Архітектура рушія {#engine-architecture}

Рушій розбирає шаблонний літерал, формує та екранує команду, а потім спрямовує її до адаптера для цільового середовища:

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

## Життєвий цикл команди {#command-lifecycle}

### 1. Побудова команди {#1-command-building}

Команди формуються за допомогою шаблонних літералів з автоматичним екрануванням:

```typescript
const file = "file with spaces.txt";
const dangerous = "'; rm -rf /";

// Safe escaping — each value becomes one POSIX-quoted argument
await $`cat ${file}`;        // cat 'file with spaces.txt'
await $`echo ${dangerous}`;  // echo ''\''; rm -rf /'
```

### 2. Налаштування контексту {#2-context-configuration}

Команди доповнюються контекстом виконання:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  defaultTimeout: 30_000,
  defaultCwd: '/app',
  defaultEnv: { NODE_ENV: 'production' },
}));
await run`pnpm build`.cwd('/projects/app').env({ DEBUG: 'true' }).timeout(60_000);
```

### 3. Вибір адаптера {#3-adapter-selection}

Рушій автоматично обирає відповідний адаптер:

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

### 4. Виконання та обробка результату {#4-execution-and-result-processing}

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

## API `ProcessPromise` {#processpromise-api}

`ProcessPromise` — це розширений `Promise` із додатковими методами для керування виконанням:

### Керування потоками {#stream-management}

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

### Обробка помилок {#error-handling}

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

### Керування виконанням {#execution-control}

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

### Перетворення результату {#result-transformation}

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

## Конвеєризація {#piping}

Рушій підтримує конвеєри (pipes) у стилі Unix:

```typescript
import { $ } from '@xec-sh/core';

await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`ls -la`.pipe((line: string) => {
  if (line.includes('.txt')) console.log(line);
});
```

## Паралельне виконання {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const commands = ['pnpm test:unit', 'pnpm test:integration', 'pnpm test:e2e'];
const outcomes = await $.batch(commands, {
  concurrency: 2,
  onProgress: (completed, total) => console.log(`${completed}/${total}`),
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test batch failed');
```

## Події та моніторинг {#events-and-monitoring}

Рушій надає систему подій для моніторингу:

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

## Кешування результатів {#result-caching}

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

## Контекстуальне виконання {#contextual-execution}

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

## Шаблони команд {#command-templates}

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

## Утиліти та допоміжні засоби {#utilities-and-helpers}

### Тимчасові файли {#temporary-files}

`$.withTempDir` створює новий приватний каталог (із правами `0700` у POSIX) та видаляє його після завершення функції зворотного виклику, навіть якщо вона викидає виняток. Використовуйте параметр `dir`, щоб обрати батьківський каталог, і `prefix`, щоб задати назву каталогу.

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

### Допоміжні функції {#helper-functions}

Окремі допоміжні функції, що експортуються з пакета:

```typescript
import { echo, glob, sleep, parseDuration } from '@xec-sh/core';

const files = await glob('src/**/*.ts');
echo`Found ${files.length} TypeScript sources`;
await sleep('100ms');
console.log(parseDuration('30s'));
```

### Передавання файлів {#file-transfer}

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

### Інтерактивні запити {#interactive-prompts}

Інтерактивні запити не входять до `@xec-sh/core` — вони містяться в `@xec-sh/kit`, окремому пакеті TUI/CLI-компонентів:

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

## Обробка помилок {#error-handling-1}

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

## Підтримка середовищ виконання {#runtime-support}

`@xec-sh/core` працює на Node.js 20+, Bun і Deno з однаковим API. Локальний адаптер використовує спільний для цих середовищ API `node:child_process` з єдиною реалізацією скасування, потокового передавання та очищення ресурсів. Імпорт пакета підтягує лише вбудовані модулі Node — адаптери SSH, Docker і Kubernetes завантажуються ліниво під час першого використання.

```typescript
import { RuntimeDetector } from '@xec-sh/core';

RuntimeDetector.detect(); // 'node' | 'bun' | 'deno'
```

## Продуктивність та оптимізації {#performance-and-optimizations}

### Пул з'єднань {#connection-pooling}

SSH та інші адаптери автоматично керують пулами з'єднань:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'server.example.com', username: 'deploy' });
for (const file of ['/srv/app/config.json', '/srv/app/package.json']) {
  await remote`test -r ${file}`;
}
```

### Лінива ініціалізація {#lazy-initialization}

Адаптери створюються лише під час першого використання:

```typescript
// Docker adapter created only here
await $.docker({ container: 'app' })`ls`;
```

### Потокова обробка {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

await $`generate-report`.stdout(process.stdout);
```

## Безпека {#security}

### Автоматичне екранування {#automatic-escaping}

Усі значення в шаблонних літералах екрануються автоматично — кожне інтерпольоване значення стає рівно одним аргументом оболонки:

```typescript
const userInput = "'; DROP TABLE users; --";
const sql = `SELECT * FROM data WHERE name = ${userInput}`; // plain JS string
await $`mysql -e ${sql}`;
// Safe: the whole -e argument is one escaped token
```

Не обгортайте інтерполяцію у власні лапки всередині шаблону (`` $`mysql -e "... ${userInput} ..."` ``). Xec екранує кожне значення для позиції без навколишніх лапок; підстановка такого екранованого значення всередину написаних вами лапок порушує контекст екранування, і значення, яке містить `"`, може завчасно закрити ваші лапки й потрапити до оболонки — натомість сформуйте весь аргумент як одне інтерпольоване значення, як показано вище.

### Маскування конфіденційних даних {#sensitive-data-masking}

Маскування ввімкнено за замовчуванням у кожному адаптері: паролі, токени та ключі, що відповідають вбудованим шаблонам, замінюються на `[REDACTED]` у подіях і повідомленнях про помилки. Налаштування задається для кожного адаптера окремо:

Кожне вбудоване правило визначає, що саме має залишатися після маскування, тому структура навколо облікових даних зберігається — `PGPASSWORD=[REDACTED]` і `postgres://user:[REDACTED]@host/db`, а не просто `[REDACTED]` або, як було колись, `postgres://user[REDACTED]host` зі зниклими `:` і `@`. Шаблони, які передаєте ви самі, не мають оголошеної структури, тож збережені частини визначаються на основі збігу.

Чи вважається ім'я секретом, визначається за регістром літер. Ідентифікатор у **верхньому регістрі**, що містить `PASSWORD`, `TOKEN`, `KEY`, `SECRET`, `PWD` або `APIKEY` у будь-якому місці, маскується — `PGPASSWORD`, `APIKEY`, `DB_PASSWORD`, `GOOGLE_API_KEY` — адже ідентифікатор у верхньому регістрі є змінною середовища. Ім'я в **нижньому регістрі** має бути складеним: `db_password` і `stripe_api_key` маскуються, а `monkey=banana` і `whiskey=irish` — ні, тому що слово в нижньому регістрі з фрагментом "key" зазвичай є звичайним словом.

Ціна правила для верхнього регістру — `MONKEY=`, чого ніхто не пише. Натомість помилка в будь-якому напрямку коштує дорого: надто широке правило спотворює звичайний вивід у кожній команді, що його друкує, а надто вузьке пропускає найпоширенішу назву секрету.

Конфігурація зчитується під час кожного використання, тому зміна `sensitiveDataMasking` через `updateConfig` набуває чинності вже з наступного маскованого рядка.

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

#### Значення, які ви вже знаєте {#values-you-already-know}

Шаблон розпізнає облікові дані за їхньою формою. Це найкраще доступне припущення, коли про сам текст нічого не відомо, і, як будь-яке припущення, воно інколи хибить: пароль в окремому рядку без ключа поруч виглядає точно так само, як звичайний вивід.

Коли у вас є саме значення — прочитане зі сховища секретів, введене користувачем або розшифроване — `registerSecret` записує його, і кожен маскувальник у процесі з цього моменту приховує його за точним збігом:

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops/secrets/index';

const secrets = new SecretManager();
const password = await secrets.getRequired('pg');
if (!registerSecret(password)) throw new Error('Database credential cannot be safely redacted');
await $`psql -c '\dt'`.env({ PGPASSWORD: password });
```

Реєстр діє на рівні всього процесу й працює лише на додавання. Це гарантує, що рядок не з'явиться в жодному повідомленні, яке випускає цей процес — включно з винятком, викинутим глибоко в адаптері, що нічого не знає про сховища секретів — і нічого звідти не видаляється, адже проміжок часу, коли значення перестає маскуватися, є вікном для витоку.

Значення коротші за чотири символи відхиляються, і `registerSecret` повертає `false`, щоб ви могли це обробити: маскування полягає в буквальній заміні, і реєстрація `"ok"` переписала б кожне `ok` у кожному потоці. Якщо жодного секрету не зареєстровано, перевірка коштує лише одне зчитування властивості.

## Інтеграція з async/await {#integration-with-asyncawait}

Рушій повністю сумісний з `async/await` і Promise API:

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

## Розширюваність {#extensibility}

### Реєстрація адаптерів {#registering-adapters}

Метод `$.registerAdapter(name, adapter)` існує, але написати власний адаптер наразі неможливо: кожен адаптер успадковує абстрактний клас `BaseAdapter`, який не експортується з `@xec-sh/core` і залежить від кількох інших внутрішніх класів (`StreamHandler`, `ProgressReporter`, фільтра маскування потоків). На сьогодні немає підтримуваного способу реалізувати сторонній адаптер поза пакетом — `registerAdapter` існує для реєстрації чотирьох вбудованих адаптерів, а не як публічна точка розширення.

### Слухачі подій {#event-listeners}

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => console.log({ command: event.command }));
$.on('command:complete', event => console.log({ duration: event.duration, exitCode: event.exitCode }));
await $`node --version`;
```

## Приклади використання {#usage-examples}

### Конвеєр CI/CD {#cicd-pipeline}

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

### Обробка даних {#data-processing}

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

### Моніторинг системи {#system-monitoring}

`$.parallel.map()` будує одну команду на кожен елемент і запускає їх з обмеженням паралелізму — його функція зворотного виклику повинна повертати `string`, `Command` або `ProcessPromise`, а не довільне обчислене значення, і сам метод повертає `ParallelResult`, а не масив значень, повернутих вашим колбеком. Збір кількох окремих метрик із кожного сервера та об'єднання їх в один об'єкт на сервер — це звичайне завдання паралельного відображення (`map`):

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

## Підсумок {#conclusion}

`ExecutionEngine` надає потужний і гнучкий API для виконання команд у різних середовищах. Його ключові переваги:

- **Універсальність**: єдиний API для всіх середовищ
- **Безпека**: автоматичне екранування та маскування даних
- **Продуктивність**: пули з'єднань і кешування
- **Зручність**: інтуїтивний API з підтримкою сучасного JavaScript
- **Розширюваність**: система адаптерів і подій

Рушій слугує фундаментом для побудови складних систем автоматизації, конвеєрів CI/CD та інструментів керування інфраструктурою.
