---
title: "API рушія виконання"
description: "Довідник API основного рушія виконання"
slug: "/uk/docs/api/execution-engine"
locale: "uk"
canonicalId: "api/execution-engine"
canonicalSha256: "582ba6f24a78bca2"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/core/process-context.ts
  - packages/core/src/adapters/base-adapter.ts
---

# API рушія виконання {#execution-engine-api}

## Довідка про реалізацію {#implementation-reference}

**Вихідні файли:**
- `packages/core/src/core/execution-engine.ts` — основна реалізація рушія
- `packages/core/src/core/process-context.ts` — побудова та стан `ProcessPromise`
- `packages/core/src/adapters/base-adapter.ts` — базовий інтерфейс адаптера (внутрішній, не експортується)

## Клас: ExecutionEngine {#class-executionengine}

Рушій виконання запускає команди через локальний адаптер, адаптери SSH, Docker та Kubernetes. `$` є викликуваним рушієм. `new ExecutionEngine(config)` надає `.run` як тегований шаблон і `.execute()` для об'єктів команд. `createCallableEngine()` надає той самий екземпляр як викликуваний тег.

### Конструктор {#constructor}

```typescript
import { createCallableEngine, ExecutionEngine, type ExecutionEngineConfig } from '@xec-sh/core';

const config = {
  defaultCwd: process.cwd(),
  defaultTimeout: '30s',
  defaultEnv: { NODE_ENV: 'development' },
  captureCallSite: true,
  maxBuffer: 4 * 1024 * 1024,
} satisfies ExecutionEngineConfig;

const engine = createCallableEngine(new ExecutionEngine(config));
try {
  console.log(await engine`node --version`.text());
} finally {
  await engine.dispose();
}
```

Другий аргумент конструктора дозволяє похідному рушію повторно використовувати наявну мапу
адаптерів (та їхні активні пули з'єднань) замість створення нових — саме так
`.with()`, `.cd()`, `.env()` та подібні методи залишаються легковагими і
підтримують SSH-з'єднання активними в межах ланцюжка викликів.

### Оновлення конфігурації {#configuration-updates}

Конструктор та `engine.config.set()` приймають однакові псевдоніми: `env` / `defaultEnv`, `cwd` / `defaultCwd`, `shell` / `defaultShell` і `timeout` / `defaultTimeout`. Тривалості нормалізуються до мілісекунд. Якщо вказано обидва варіанти написання, перевагу має значення `default*`; мапи змінних середовища об'єднуються з пріоритетом `defaultEnv` для дубльованих ключів.

`config.set()` перевіряє все оновлення перед зміною стану, об'єднує ключі середовища й залишає об'єкт викликача незмінним. `config.get()` повертає знімок звичайних даних конфігурації. Наступні команди отримують власні обчислені значення за замовчуванням, зокрема `encoding`, `maxBuffer` і політику ненульового коду виходу. Команда, що вже виконується, зберігає свій початковий знімок, а похідні рушії зберігають власні значення за замовчуванням, спільно використовуючи з'єднання.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ timeout: '30s', env: { APP_ENV: 'development' } });
try {
  engine.config.set({ timeout: '10s', encoding: 'utf8', maxBuffer: 1024 * 1024 });
  const result = await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

Конфігурація адаптерів фіксується під час створення рушія. `config.set({ adapters: ... })` відхиляється до застосування будь-якої частини оновлення. Щоб змінити пули з'єднань, ідентичність кластера або політику транспорту, створіть новий рушій із потрібними налаштуваннями адаптера; `config.set()` не переналаштовує спільні з'єднання непомітно. Налаштування на рівні окремої команди залишаються доступними через `.with()` та `execute()`.

### Точні корисні навантаження API {#exact-api-payloads}

Перехоплений вивід за замовчуванням редагується для приховування секретів. Для структурованих даних API використовуйте знімок на рівні команди з параметром `redactOutput: false`. Це зберігає точні `stdout`, `stderr`, `stdall` і декодований JSON. Об'єкти помилок, діагностичні події та повідомлення про перебіг виконання зберігають маскування облікових даних. Батьківський рушій зберігає свої наявні значення за замовчуванням. Нативні потоки процесу та надані викликачем потоки запису передають вихідні байти без змін.

```typescript
import { $ } from '@xec-sh/core';

const response = await $.with({ redactOutput: false })`docker inspect my-app`;
const containers = response.json<unknown[]>();
console.log(containers.length);
```

Редагування секретів — це діагностичне перетворення, а не валідатор схеми. Наприклад,
поле JSON з назвою `token` може бути обліковим даним або даними застосунку; Xec не може
визначити його значення автоматично. Використовуйте режим точних корисних навантажень для машинних рішень, перевіряйте
декодоване значення на межі вашого API та записуйте в журнал лише поля, потрібні для діагностики.
Не виводьте повний нередагований результат інспекції Docker: він може містити облікові дані зі змінних середовища.

### Методи {#methods}

#### execute() {#execute}

Безпосередній запуск повністю визначеного об'єкта `Command` — найнижчорівнева точка входу,
яку зрештою викликає кожен інший метод виконання.

`execute(command: Command): Promise<ExecutionResult>`

**Параметри:**
- `command` — об'єкт `Command` (див. [Типи](./types.md)). Щонайменше має містити `command: string`.

**Повертає:** `Promise<ExecutionResult>` — звичайний проміс, а не `ProcessPromise`. Тут немає ланцюжка `.nothrow()`/`.pipe()`/`.timeout()`; вони належать формам тегованих шаблонів і `.exec()`, описаним нижче.

**Приклад:**
```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
const result = await engine.execute({ command: 'ls -la' });
console.log(result.stdout);
```

Передавання звичайного рядка замість об'єкта `Command` не спрацює —
адаптер зчитує `command.command`, що дорівнює `undefined` для рядка, і виклик
завершується помилкою. Для команди, яку ви вже маєте як рядок, використовуйте `$.exec(command, options)`,
який повертає повноцінний `ProcessPromise`:

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec('ls -la').nothrow();
```

#### ssh() {#ssh}

Вибір цільового SSH-хоста. Повертає `SSHExecutionContext`, а не голий
`ExecutionEngine` — окрім повного інтерфейсу рушія, наведеного нижче, він містить
методи лише для SSH (`.tunnel()`, `.reverseTunnel()`, `.uploadFile()`,
`.downloadFile()`, `.uploadDirectory()`).

`ssh(target: string | Omit<SSHAdapterOptions, 'type'>): SSHExecutionContext`

**Параметри:**
- `target` — скорочений запис `[user@]host[:port]` або об'єкт параметрів (зверніть увагу, що поле називається `username`, а не `user`)

**Повертає:** `SSHExecutionContext`

**Приклад:**
```typescript
import { $ as engine } from '@xec-sh/core';

const sshEngine = engine.ssh('deploy@server.example.com');
await sshEngine`uptime`;

// With detailed target
const sshEngine2 = engine.ssh({
  host: 'server.example.com',
  username: 'deploy',
  port: 2222,
  privateKey: '/path/to/key'
});
```

#### docker() {#docker}

Вибір цільового контейнера Docker або побудова операції через плинний API.

`docker(container: string): ExecutionEngine;`

`docker(options: Omit<DockerAdapterOptions, 'type'>): ExecutionEngine;`

`docker(): DockerFluentAPI;`

**Параметри:**
- `container` — назва/ID контейнера або об'єкт параметрів. Не передавайте аргументів для доступу до плинного API (`.compose()`, `.network()`, `.volume()`, `.swarm()`, `.pull()`, `.ps()`, …).

**Повертає:** `ExecutionEngine`, якщо контейнер вказано; `DockerFluentAPI`, якщо викликано без аргументів.

**Приклад:**
```typescript
import { $ as engine } from '@xec-sh/core';

const dockerEngine = engine.docker('my-app');
await dockerEngine`npm test`;

// With detailed target (field is `workdir`, not `workingDir`)
const dockerEngine2 = engine.docker({
  container: 'my-app',
  user: 'node',
  workdir: '/app'
});
```

#### k8s() {#k8s}

Вибір цільового пода Kubernetes або побудова його через `.pod(name)`. Псевдоніма
`kubernetes()` не існує — `k8s()` є єдиним написанням.

`k8s(target?: string | Omit<KubernetesAdapterOptions, 'type'>): K8sExecutionContext`

**Параметри:**
- `target` — скорочений запис `[namespace/]pod[:container]`, об'єкт параметрів або пропуск аргументу для плинної побудови цілі через `.pod(name)`

**Повертає:** `K8sExecutionContext`

**Приклад:**
```typescript
import { $ as engine } from '@xec-sh/core';

const k8sEngine = engine.k8s('app-pod');
await k8sEngine`ls /app`;

// With detailed target
const k8sEngine2 = engine.k8s({
  pod: 'app-pod',
  container: 'main',
  namespace: 'production',
  context: 'prod-cluster'
});

// Or reach a pod's extras (portForward, logs, copyTo/copyFrom) explicitly:
const pod = engine.k8s({ pod: 'app-pod', namespace: 'production', context: 'prod-cluster' }).pod('app-pod');
```

#### local() {#local}

Створення локального контексту виконання.

`local(): ExecutionEngine`

**Повертає:** `ExecutionEngine` — новий рушій із локальним контекстом

**Приклад:**
```typescript
import { $ as engine } from '@xec-sh/core';

const localEngine = engine.local();
await localEngine`npm install`;
```

#### cd() {#cd}

Створення похідного рушія з новим робочим каталогом. Розв'язує `~` і відносні
шляхи відносно поточного каталогу; не змінює вихідний `engine`.

`cd(path: string): ExecutionEngine`

**Параметри:**
- `path` — шлях до каталогу: абсолютний, відносний або з префіксом `~`

**Повертає:** `ExecutionEngine` — новий рушій з обчисленим робочим каталогом

**Приклад:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine.cd('/project')`npm run build`;
```

#### env() {#env}

Встановлення змінних середовища.

`env(variables: Record<string, string>): ExecutionEngine`

**Параметри:**
- `variables` — об'єкт зі змінними середовища

**Повертає:** `ExecutionEngine` — рушій зі змінними середовища

**Приклад:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .env({ NODE_ENV: 'production' })`npm start`;
```

#### timeout() {#timeout}

Встановлення тайм-ауту виконання.

`timeout(duration: number | string): ExecutionEngine`

**Параметри:**
- `duration` — мілісекунди або рядок тривалості, наприклад `'30s'`, `'5m'`

**Повертає:** `ExecutionEngine` — рушій із тайм-аутом

**Приклад:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .timeout('60s')`long-running-task`;
```

#### parallel {#parallel}

Запуск кількох команд з обмеженням паралельності. Це **властивість**, а не
викликуваний метод — `engine.parallel(...)` викидає помилку; натомість викликайте один із його методів.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
type ParallelOptions = Parameters<typeof engine.parallel.settled>[1];
const options = { maxConcurrent: 2 } satisfies ParallelOptions;
const results = await engine.parallel.settled(['npm test', 'npm run lint'], options);
console.log(results.succeeded.length, results.failed.length);
```

| Метод | Результат |
| --- | --- |
| `all(commands, options?)` | Успішні результати, відхиляється при першій невдалій команді |
| `settled(commands, options?)` | Результати, згруповані в `succeeded` та `failed` |
| `race(commands)` | Перша завершена команда |
| `map(items, fn, options?)` | Згруповані результати зіставлених команд |
| `filter(items, fn, options?)` | Елементи, команда яких завершилась успішно |
| `some(commands, options?)` | Чи завершилась успішно принаймні одна команда |
| `every(commands, options?)` | Чи кожна команда завершилась успішно |

`ParallelOptions.maxConcurrent` обмежує кількість одночасних запусків (якщо не задано —
без обмежень). `ParallelResult` розподіляє команди на `succeeded` та `failed` за
кодом виходу — команда з `.nothrow()`, що завершилася з ненульовим кодом, потрапляє в `failed`
з об'єктом `ExecutionResult`, а не викидається як виняток.

**Приклад:**
```typescript
import { $ as engine } from '@xec-sh/core';

const { succeeded, failed } = await engine.parallel.settled(
  ['npm test', 'npm run lint', 'npm run type-check'],
  { maxConcurrent: 2 }
);
```

Для поширеного випадку запуску пакета команд на стандартному рушії `$`
окремий експорт `parallel()` є коротшим:

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel(['npm test', 'npm run lint'], { maxConcurrent: 2 });
```

### Пошук виконуваних файлів {#executable-lookup}

`await $.which(name)` повертає перший шлях до виконуваного файлу на вибраній цілі
або `null`, якщо пошук підтверджує його відсутність. `await $.isCommandAvailable(name)`
використовує те саме спостереження та повертає логічне значення. Обидва методи передають далі скасування,
тайм-аути, помилки автентифікації та недоступність транспорту; недоступна
ціль не є доказом того, що команда відсутня. Локально у Windows використовується
`where.exe`; цілі POSIX підтверджують результат `which` через свою оболонку.
В обох випадках назва передається як буквальний аргумент; збій віддаленого транспорту
не може перетворитися на повідомлення про відсутність виконуваного файлу.

## API ProcessPromise {#processpromise-api}

Ланцюжковий лінивий проміс, який повертається з `` $`cmd` `` та `.exec()`. Нічого
не запускається, доки його не буде очікувано, перебрано в ітерації або не буде зчитано один із членів `.start()`/`.spawned`/`.child`/`.pid`.

### Властивості {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
type ProcessHandle = Awaited<ProcessPromise['spawned']>;
```

`stdout`/`stderr` тут **не** є властивостями — це методи конфігурації
(`.stdout(stream)`, див. нижче), які задають, куди спрямовується вивід. Щоб читати живі
потоки запущеної команди, використовуйте `.child.stdout` / `.child.stderr` або
спочатку дочекайтеся `.spawned`.

### Точні корисні навантаження API {#exact-api-payloads-1}

Використовуйте ту саму [політику корисних навантажень на рівні команди](#exact-api-payloads) під час очікування
`ProcessPromise`. Його вирішений результат володіє перехопленими байтами; лінивий проміс
налаштовує виконання та призначення потоків.

### Методи {#methods-1}

#### pipe() {#pipe}

Переспрямування виводу команди в інше місце — іншу команду, потік або
функцію.

`pipe(target: PipeTarget, ...args: unknown[]): ProcessPromise`

`PipeTarget` приймає шаблонний літерал, рядок команди, об'єкт `Command`,
інший `ProcessPromise`, потік `Transform` або `Writable`,
функцію обробки рядків `(line: string) => void` або умовну функцію
`(result: ExecutionResult) => Command | string | null`.

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

await $`cat file.txt`.pipe($`grep pattern`);
await $`cat file.txt`.pipe(fs.createWriteStream('out.txt'));
```

#### nothrow() {#nothrow}

Не викидати виняток при ненульовому коді виходу.

`nothrow(): ProcessPromise`

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.log('File does not exist');
}
```

#### quiet() {#quiet}

Приглушити вивід.

`quiet(): ProcessPromise`

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

#### timeout() {#timeout-1}

Завершити команду з помилкою після заданої тривалості.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

await $`slow-command`.timeout('5s');
```

#### signal() {#signal}

Прикріпити `AbortSignal`. Переривання завершує процес; очікуваний виклик
відхиляється з `CommandError` (вихід за сигналом), а не зі звичайною `AbortError`.

`signal(signal: AbortSignal): ProcessPromise`

**Приклад:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

#### cwd() {#cwd}

Встановити робочий каталог для цього виконання.

`cwd(path: string): ProcessPromise`

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm build`.cwd('/project');
```

#### env() {#env-1}

Встановити змінні середовища для цього виконання.

`env(variables: Record<string, string>): ProcessPromise`

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm start`.env({ PORT: '3000' });
```

#### start() {#start}

Розпочати виконання без очікування завершення. Корисно, коли вам потрібні `.child`/`.spawned`/`.pid`
до завершення команди.

`start(): ProcessPromise`

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
```

#### cache() {#cache}

Кешувати результат цієї окремої команди. Ключ формується з команди + cwd + env +
цілі, тож однакова команда на різних хостах чи контейнерах ніколи не конфліктує.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

#### kill() {#kill}

Завершити процес і все, що він породив (усе дерево процесів,
а не лише безпосередній дочірній процес).

`kill(signal?: NodeJS.Signals): void`

#### stdin {#stdin}

Не метод, а властивість потоку запису. Записи буферизуються і
передаються після запуску процесу, тож немає потреби викликати `.start()` заздалегідь.

`readonly stdin: NodeJS.WritableStream`

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
const result = await p;
```

#### lines() {#lines}

Отримати вивід у вигляді масиву рядків.

`lines(): Promise<string[]>`

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

#### json() {#json}

Розібрати обрізаний від пробілів вивід як JSON.

`json<T = any>(): Promise<T>`

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

const data = await $`cat package.json`.json();
console.log(data.name, data.version);
```

#### text() {#text}

Отримати обрізаний від пробілів вивід як рядок.

`text(): Promise<string>`

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
```

#### buffer() {#buffer}

Отримати вивід у вигляді `Buffer`. Якщо викликати таким чином — безпосередньо на неочікуваному
`ProcessPromise` — він повторно кодує вже декодований рядок `stdout`, тож це
**не** безпечно для бінарного виводу. Щоб отримати точні байти, записані командою, натомість
викличте `.buffer()` на очікуваному `ExecutionResult`:

`buffer(): Promise<Buffer>`

**Приклад:**
```typescript
import { $ } from '@xec-sh/core';

const lossyBuffer = await $`cat image.png`.buffer();       // not binary-safe
const exactBuffer = (await $`cat image.png`).buffer();     // binary-safe
```

### Асинхронна ітерація {#async-iteration}

Ітерація застосовує зворотний тиск (backpressure), поки споживач обробляє рядок. Перехоплений
вивід команди все одно обмежується параметром `maxBuffer`. Звичайний ненульовий вихід повідомляється
після доставки всіх рядків виводу, якщо не було вказано `.nothrow()`.
Переривання циклу зупиняє цю команду та очікує її завершення; неможливість
підтвердити очищення все одно відхиляє операцію замість того, щоб повідомляти про успішну зупинку.
Локальне скасування фіксується як `aborted: true` у результаті та `CommandError`
після підтвердження завершення процесу й очищення виводу. Це залишається відмінним від
звичайного збою у Windows, де зупинка дерева процесів може дати код виходу 1 без POSIX-сигналу. Нативні коди виходу й сигнали залишаються без змін;
`ok` має значення false для скасованої команди, навіть якщо її обробник завершення повертає нуль.

`ProcessPromise` підтримує асинхронну ітерацію, потоково видаючи рядки в міру їх надходження,
а не чекаючи завершення команди — саме те, що потрібно для команд у режимі стеження:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Line:', line);
}
```

## Результат виконання {#execution-result}

Об'єкт результату, до якого розв'язується очікуваний `ProcessPromise` (або `execute()`).

```typescript
import type { ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return {
    succeeded: result.ok,
    exitCode: result.exitCode,
    signal: result.signal,
    output: result.stdall,
    durationMs: result.duration,
    metadata: result.toMetadata(),
  };
}
```

## Обробка помилок {#error-handling}

### ExecutionError і CommandError {#executionerror-and-commanderror}

`ExecutionError` — базовий клас для помилок виконання та адаптерів. Він
містить стабільне поле `kind: FailureKind` і геттер `recoverable`, щоб
розгалужувати логіку за *причиною* збою, а не за текстом повідомлення.

```typescript
import type { ExecutionError } from '@xec-sh/core';

type FailureDetails = Pick<ExecutionError, 'kind' | 'code' | 'details' | 'recoverable'>;
```

`CommandError` — це саме та помилка, яка викидається, коли команда завершується з ненульовим кодом: вона
розширює `ExecutionError` і додає поля, до яких найчастіше звертаються викликачі:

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
    console.log('Stderr:', error.stderr);
  }
}
```

Перегляньте [Типи](./types.md), щоб побачити повний перелік `FailureKind` та інші класи
помилок (`TimeoutError`, `MaxBufferExceededError`, `RetryError`,
`AdapterError`, `ConnectionError`, `DockerError`, `KubernetesError`).

## Розширені можливості {#advanced-features}

### Пулінг з'єднань {#connection-pooling}

SSH-з'єднання об'єднуються в пул на рівні адаптера та автоматично використовуються повторно. Щоб налаштувати
пул, конфігуруйте SSH-адаптер безпосередньо:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300000,     // 5 minutes
        keepAlive: true,
        autoReconnect: true
      }
    }
  }
});

// Connections are reused automatically
for (let i = 0; i < 100; i++) {
  await engine.ssh('server')`echo test`;
}
```

### Потокова обробка {#stream-processing}

Обробляйте вивід у міру його надходження через асинхронний ітератор — а не `.lines()`,
який чекає завершення команди й повертає масив:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

Для нижчорівневого доступу до живих потоків використовуйте `.child` після запуску
команди:

```typescript
import { $ } from '@xec-sh/core';

const p = $`tail -f /var/log/app.log`.start();
const handle = await p.spawned;
handle.stdout?.on('data', chunk => console.log('Log:', chunk.toString()));
```

### Сигнал переривання {#abort-signal}

Скасовуйте тривалі операції. Команда завершується від отриманого сигналу,
тож відхилення відбувається з `CommandError`, а не зі звичайною `AbortError`:

```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after 5 seconds
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

## Характеристики продуктивності {#performance-characteristics}

Побудова команди є лінивою. Похідні рушії спільно використовують екземпляри адаптерів і пули SSH-з'єднань. `maxBuffer` обмежує перехоплений вивід, а `parallel` задає ліміт паралельності. Вимірюйте накладні витрати на виконання за допомогою зібраного пакета, цільової оболонки та транспорту, які використовує ваш застосунок. Затримка з'єднання й споживання пам'яті дочірнього процесу залежать від цього середовища.

## Пов'язана документація {#related-documentation}

- [Process Promise](./process-promise.md) — докладний API `ProcessPromise`
- [Типи](./types.md) — визначення типів TypeScript
- [Конфігурація](../configuration/overview.md) — система конфігурації
- [Команди](../commands/overview.md) — довідник команд
- [Приклади](../scripting/basics/command-execution.md) — приклади використання
