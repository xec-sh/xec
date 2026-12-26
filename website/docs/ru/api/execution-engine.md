---
title: "API движка выполнения"
description: "Справочник по API основного движка выполнения (ExecutionEngine)"
slug: "/ru/docs/api/execution-engine"
locale: "ru"
canonicalId: "api/execution-engine"
canonicalSha256: "582ba6f24a78bca2"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/core/process-context.ts
  - packages/core/src/adapters/base-adapter.ts
---

# API движка выполнения {#execution-engine-api}

## Справочник по реализации {#implementation-reference}

**Исходные файлы:**
- `packages/core/src/core/execution-engine.ts` — основная реализация движка
- `packages/core/src/core/process-context.ts` — создание и состояние `ProcessPromise`
- `packages/core/src/adapters/base-adapter.ts` — базовый интерфейс адаптера (внутренний — не экспортируется)

## Класс: ExecutionEngine {#class-executionengine}

Движок выполнения запускает команды через локальный адаптер, адаптеры SSH, Docker и Kubernetes. `$` представляет собой вызываемый экземпляр движка. `new ExecutionEngine(config)` предоставляет `.run` как теговую функцию шаблона и `.execute()` для объектов команд. `createCallableEngine()` открывает тот же экземпляр как вызываемый тег.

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

Второй аргумент конструктора позволяет производному движку повторно использовать существующую карту адаптеров (и их активные пулы соединений) вместо создания новых — именно так `.with()`, `.cd()`, `.env()` и родственные методы остаются лёгкими и сохраняют SSH-соединения открытыми на протяжении всей цепочки вызовов.

### Обновление конфигурации {#configuration-updates}

Конструктор и `engine.config.set()` принимают одни и те же псевдонимы: `env` / `defaultEnv`, `cwd` / `defaultCwd`, `shell` / `defaultShell` и `timeout` / `defaultTimeout`. Длительности нормализуются в миллисекунды. Если указаны оба варианта написания, приоритет имеет значение `default*`; карты переменных окружения объединяются с приоритетом ключей из `defaultEnv`.

`config.set()` проверяет всё обновление целиком до изменения состояния, объединяет ключи окружения и оставляет исходный объект вызывающей стороны без изменений. `config.get()` возвращает снимок обычных данных конфигурации. Последующие команды получают собственные разрешённые значения по умолчанию, включая `encoding`, `maxBuffer` и политику ненулевого кода завершения. Уже выполняющаяся команда сохраняет свой исходный снимок, а производные движки сохраняют собственные значения по умолчанию, разделяя общие соединения.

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

Конфигурация адаптеров фиксируется в момент создания движка. `config.set({ adapters: ... })` отклоняется до применения какой-либо части обновления. Чтобы изменить пулы соединений, идентификатор кластера или политику транспорта, создайте новый движок с нужными настройками адаптеров; `config.set()` не перенастраивает общие соединения неявно. Настройки на уровне отдельной команды по-прежнему доступны через `.with()` и `execute()`.

### Точные данные API {#exact-api-payloads}

Перехваченный вывод по умолчанию маскируется (редактируется). Для структурированных данных API используйте снимок с `redactOutput: false` для конкретной команды. Это сохраняет точные `stdout`, `stderr`, `stdall` и декодированный JSON. Объекты ошибок, диагностические события и сообщения о прогрессе сохраняют маскирование учётных данных. Родительский движок сохраняет свои текущие настройки по умолчанию. Нативные потоки процесса и переданные вызывающей стороной записываемые потоки назначения передают исходные байты.

```typescript
import { $ } from '@xec-sh/core';

const response = await $.with({ redactOutput: false })`docker inspect my-app`;
const containers = response.json<unknown[]>();
console.log(containers.length);
```

Редактирование — это диагностическое преобразование, а не валидатор схемы. Например, поле JSON с именем `token` может быть как учётными данными, так и прикладными данными; Xec не может определить его смысл. Используйте режим точных данных для принятия решений в коде, валидируйте декодированное значение на границе вашего API и логируйте только те поля, которые нужны для диагностики. Не выводите полный нередактированный вывод инспекции Docker: он может содержать учётные данные из переменных окружения.

### Методы {#methods}

#### execute() {#execute}

Выполняет полностью заданный объект `Command` напрямую — это самая низкоуровневая точка входа, к которой в конечном счёте обращается каждый другой метод выполнения.

`execute(command: Command): Promise<ExecutionResult>`

**Параметры:**
- `command` — объект `Command` (см. [Типы](./types.md)). Как минимум должен содержать `command: string`.

**Возвращает:** `Promise<ExecutionResult>` — обычный промис, а не `ProcessPromise`. Здесь нет цепочки `.nothrow()`/`.pipe()`/`.timeout()`; они относятся к шаблонным литералам и формам `.exec()`, описанным ниже.

**Пример:**
```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
const result = await engine.execute({ command: 'ls -la' });
console.log(result.stdout);
```

Передача обычной строки вместо объекта `Command` не сработает — адаптер читает `command.command`, что для строки равно `undefined`, и вызов завершится ошибкой. Если команда уже представлена в виде строки, используйте `$.exec(command, options)`, который возвращает полноценный `ProcessPromise`:

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec('ls -la').nothrow();
```

#### ssh() {#ssh}

Выбирает целевой SSH-хост. Возвращает `SSHExecutionContext`, а не голый `ExecutionEngine` — помимо полного API движка, описанного ниже, он содержит методы, специфичные только для SSH (`.tunnel()`, `.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()`).

`ssh(target: string | Omit<SSHAdapterOptions, 'type'>): SSHExecutionContext`

**Параметры:**
- `target` — сокращённая строка `[user@]host[:port]` или объект опций (обратите внимание, что поле называется `username`, а не `user`)

**Возвращает:** `SSHExecutionContext`

**Пример:**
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

Выбирает целевой контейнер Docker или создаёт его через текучий (fluent) API.

`docker(container: string): ExecutionEngine;`

`docker(options: Omit<DockerAdapterOptions, 'type'>): ExecutionEngine;`

`docker(): DockerFluentAPI;`

**Параметры:**
- `container` — имя/ID контейнера или объект опций. Опустите аргумент полностью, чтобы получить текучий API (`.compose()`, `.network()`, `.volume()`, `.swarm()`, `.pull()`, `.ps()`, …).

**Возвращает:** `ExecutionEngine`, если указан контейнер; `DockerFluentAPI` при вызове без аргументов.

**Пример:**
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

Выбирает целевой под Kubernetes или задаёт его через `.pod(name)`. Псевдонима `kubernetes()` не существует — `k8s()` является единственным вариантом написания.

`k8s(target?: string | Omit<KubernetesAdapterOptions, 'type'>): K8sExecutionContext`

**Параметры:**
- `target` — сокращённая запись `[namespace/]pod[:container]`, объект опций или отсутствие аргумента для поэтапного выбора цели через `.pod(name)`

**Возвращает:** `K8sExecutionContext`

**Пример:**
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

Создаёт контекст локального выполнения.

`local(): ExecutionEngine`

**Возвращает:** `ExecutionEngine` — новый движок с локальным контекстом

**Пример:**
```typescript
import { $ as engine } from '@xec-sh/core';

const localEngine = engine.local();
await localEngine`npm install`;
```

#### cd() {#cd}

Создаёт производный движок с новым рабочим каталогом. Разрешает `~` и относительные пути относительно текущего рабочего каталога; не изменяет исходный `engine`.

`cd(path: string): ExecutionEngine`

**Параметры:**
- `path` — путь к каталогу: абсолютный, относительный или с префиксом `~`

**Возвращает:** `ExecutionEngine` — новый движок с разрешённым рабочим каталогом

**Пример:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine.cd('/project')`npm run build`;
```

#### env() {#env}

Задаёт переменные окружения.

`env(variables: Record<string, string>): ExecutionEngine`

**Параметры:**
- `variables` — объект с переменными окружения

**Возвращает:** `ExecutionEngine` — движок с заданными переменными окружения

**Пример:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .env({ NODE_ENV: 'production' })`npm start`;
```

#### timeout() {#timeout}

Задаёт тайм-аут выполнения.

`timeout(duration: number | string): ExecutionEngine`

**Параметры:**
- `duration` — количество миллисекунд или строка длительности, например `'30s'`, `'5m'`

**Возвращает:** `ExecutionEngine` — движок с установленным тайм-аутом

**Пример:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .timeout('60s')`long-running-task`;
```

#### parallel {#parallel}

Запускает несколько команд с ограничением параллелизма. Это **свойство**, а не вызываемый метод — вызов `engine.parallel(...)` выбросит ошибку; вместо этого вызывайте один из его методов.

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
| `all(commands, options?)` | Успешные результаты, отклоняется при сбое любой команды |
| `settled(commands, options?)` | Результаты, сгруппированные в `succeeded` и `failed` |
| `race(commands)` | Первая завершившаяся команда |
| `map(items, fn, options?)` | Сгруппированные результаты команд, сопоставленных элементам |
| `filter(items, fn, options?)` | Элементы, для которых команда завершилась успешно |
| `some(commands, options?)` | Завершилась ли успешно хотя бы одна команда |
| `every(commands, options?)` | Завершились ли успешно все команды |

`ParallelOptions.maxConcurrent` ограничивает число одновременно выполняемых команд (если не задано, ограничение отсутствует). `ParallelResult` распределяет команды в `succeeded` и `failed` по коду завершения — команда с `.nothrow()`, завершившаяся с ненулевым кодом, попадает в `failed` и содержит `ExecutionResult`, а не выбрасывает исключение.

**Пример:**
```typescript
import { $ as engine } from '@xec-sh/core';

const { succeeded, failed } = await engine.parallel.settled(
  ['npm test', 'npm run lint', 'npm run type-check'],
  { maxConcurrent: 2 }
);
```

Для типичного случая запуска пакета команд на движке `$` по умолчанию короче использовать экспортируемую функцию `parallel()`:

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel(['npm test', 'npm run lint'], { maxConcurrent: 2 });
```

### Поиск исполняемых файлов {#executable-lookup}

`await $.which(name)` возвращает первый путь к исполняемому файлу на выбранной цели или `null`, если проверка подтвердила его отсутствие. `await $.isCommandAvailable(name)` использует ту же проверку и возвращает булево значение. Оба метода пробрасывают отмену, тайм-ауты, ошибки аутентификации и недоступность транспорта; недоступная цель не считается доказательством отсутствия команды. На локальной Windows используется `where.exe`; POSIX-цели проверяют результат `which` через свою оболочку. В обоих случаях имя передаётся как литеральный аргумент; сбой удалённого транспорта не превращается в отсутствие исполняемого файла.

## API ProcessPromise {#processpromise-api}

Ленивый промис с поддержкой цепочек вызовов, возвращаемый конструкцией `` $`cmd` `` и `.exec()`. Ничего не запускается до тех пор, пока промис не будет передан в `await`, перебран в цикле или пока не будет выполнено обращение к `.start()`/`.spawned`/`.child`/`.pid`.

### Свойства {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
type ProcessHandle = Awaited<ProcessPromise['spawned']>;
```

`stdout`/`stderr` здесь **не** являются свойствами — это методы-конфигураторы (`.stdout(stream)`, см. ниже), которые задают, куда направлять вывод. Чтобы читать живые потоки работающей команды, используйте `.child.stdout` / `.child.stderr` или сначала дождитесь `.spawned`.

### Точные данные API {#exact-api-payloads-1}

При ожидании `ProcessPromise` действует та же [политика данных на уровне команды](#exact-api-payloads). Разрешённый результат владеет перехваченными байтами; ленивый промис настраивает параметры выполнения и потоки назначения.

### Методы {#methods-1}

#### pipe() {#pipe}

Перенаправляет вывод команды в другое место — в другую команду, поток или функцию.

`pipe(target: PipeTarget, ...args: unknown[]): ProcessPromise`

`PipeTarget` принимает шаблонный литерал, строку команды, объект `Command`, другой `ProcessPromise`, поток `Transform` или `Writable`, функцию построчной обработки `(line: string) => void` или условную функцию `(result: ExecutionResult) => Command | string | null`.

**Пример:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

await $`cat file.txt`.pipe($`grep pattern`);
await $`cat file.txt`.pipe(fs.createWriteStream('out.txt'));
```

#### nothrow() {#nothrow}

Не выбрасывает исключение при ненулевом коде завершения.

`nothrow(): ProcessPromise`

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.log('File does not exist');
}
```

#### quiet() {#quiet}

Подавляет вывод.

`quiet(): ProcessPromise`

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

#### timeout() {#timeout-1}

Завершает команду с ошибкой по истечении указанного времени.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

await $`slow-command`.timeout('5s');
```

#### signal() {#signal}

Привязывает `AbortSignal`. Прерывание завершает процесс; ожидаемый вызов отклоняется с `CommandError` (завершение по сигналу), а не с общим `AbortError`.

`signal(signal: AbortSignal): ProcessPromise`

**Пример:**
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

Задаёт рабочий каталог для данного запуска.

`cwd(path: string): ProcessPromise`

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm build`.cwd('/project');
```

#### env() {#env-1}

Задаёт переменные окружения для данного запуска.

`env(variables: Record<string, string>): ProcessPromise`

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm start`.env({ PORT: '3000' });
```

#### start() {#start}

Начинает выполнение без ожидания через `await`. Полезно, когда вам нужны `.child`/`.spawned`/`.pid` до завершения команды.

`start(): ProcessPromise`

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
```

#### cache() {#cache}

Кэширует результат этой отдельной команды. Ключ формируется из команды, `cwd`, `env` и цели, поэтому одинаковая команда на разных хостах или контейнерах никогда не конфликтует.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

#### kill() {#kill}

Завершает процесс и всё, что он породил (всё дерево процессов, а не только непосредственный дочерний процесс).

`kill(signal?: NodeJS.Signals): void`

#### stdin {#stdin}

Это не метод, а свойство с записываемым потоком. Записи буферизуются и передаются сразу после запуска процесса, поэтому вызывать `.start()` заранее не требуется.

`readonly stdin: NodeJS.WritableStream`

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
const result = await p;
```

#### lines() {#lines}

Возвращает вывод в виде массива строк.

`lines(): Promise<string[]>`

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

#### json() {#json}

Парсит обрезанный по краям вывод как JSON.

`json<T = any>(): Promise<T>`

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

const data = await $`cat package.json`.json();
console.log(data.name, data.version);
```

#### text() {#text}

Возвращает обрезанный по краям вывод в виде строки.

`text(): Promise<string>`

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
```

#### buffer() {#buffer}

Возвращает вывод в виде `Buffer`. При таком вызове — непосредственно на неожиданном `ProcessPromise` — метод повторно кодирует уже декодированную строку `stdout`, поэтому он **не** подходит для бинарных данных. Чтобы получить точные байты, записанные командой, вызывайте `.buffer()` на уже полученном с `await` объекте `ExecutionResult`:

`buffer(): Promise<Buffer>`

**Пример:**
```typescript
import { $ } from '@xec-sh/core';

const lossyBuffer = await $`cat image.png`.buffer();       // not binary-safe
const exactBuffer = (await $`cat image.png`).buffer();     // binary-safe
```

### Асинхронная итерация {#async-iteration}

Итерация применяет противодавление (backpressure), пока потребитель обрабатывает строку. Перехваченный вывод команды по-прежнему ограничен параметром `maxBuffer`. Обычный ненулевой код завершения сообщается после доставки всех строк вывода, если только не был вызван `.nothrow()`. Выход из цикла прерывает эту команду и дожидается её завершения; невозможность подтвердить очистку всё равно отклоняет промис вместо сообщения об успешной остановке. Локальная отмена фиксируется как `aborted: true` в результате и в `CommandError` после подтверждения завершения процесса и очистки потоков вывода. Это отличается от обычного сбоя в Windows, где остановка дерева процессов может привести к коду завершения 1 без POSIX-сигнала. Нативные коды завершения и сигналы сохраняются без изменений; для прерванной команды `ok` равно `false`, даже если её обработчик завершения вернул ноль.

`ProcessPromise` поддерживает асинхронную итерацию, выдавая строки по мере их поступления, не дожидаясь завершения команды — идеальный инструмент для команд в режиме слежения (follow):

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Line:', line);
}
```

## Результат выполнения {#execution-result}

Объект результата, с которым разрешается ожидаемый `ProcessPromise` (или `execute()`).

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

## Обработка ошибок {#error-handling}

### ExecutionError и CommandError {#executionerror-and-commanderror}

`ExecutionError` — базовый класс для ошибок выполнения и адаптеров. Он содержит стабильное свойство `kind: FailureKind` и геттер `recoverable`, позволяющие ветвить логику по *причине* сбоя, а не по тексту сообщения.

```typescript
import type { ExecutionError } from '@xec-sh/core';

type FailureDetails = Pick<ExecutionError, 'kind' | 'code' | 'details' | 'recoverable'>;
```

`CommandError` выбрасывается на практике при ненулевом коде завершения команды — он наследуется от `ExecutionError` и добавляет поля, к которым чаще всего обращаются вызывающие стороны:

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
    console.log('Stderr:', error.stderr);
  }
}
```

Полный список `FailureKind` и остальные классы ошибок (`TimeoutError`, `MaxBufferExceededError`, `RetryError`, `AdapterError`, `ConnectionError`, `DockerError`, `KubernetesError`) описаны на странице [Типы](./types.md).

## Расширенные возможности {#advanced-features}

### Пулинг соединений {#connection-pooling}

SSH-соединения объединяются в пул на уровне адаптера и переиспользуются автоматически. Чтобы настроить пул, сконфигурируйте SSH-адаптер напрямую:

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

### Потоковая обработка {#stream-processing}

Обрабатывайте вывод по мере его поступления через асинхронный итератор — а не через `.lines()`, который ждёт завершения команды и возвращает массив:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

Для более низкоуровневого доступа к живым потокам используйте `.child` после запуска команды:

```typescript
import { $ } from '@xec-sh/core';

const p = $`tail -f /var/log/app.log`.start();
const handle = await p.spawned;
handle.stdout?.on('data', chunk => console.log('Log:', chunk.toString()));
```

### Сигнал прерывания (AbortSignal) {#abort-signal}

Отменяйте длительные операции. Команда завершается от полученного сигнала, поэтому отклонение происходит с `CommandError`, а не с обычным `AbortError`:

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

## Характеристики производительности {#performance-characteristics}

Создание команды ленивое. Производные движки разделяют экземпляры адаптеров и пулы SSH-соединений. `maxBuffer` ограничивает перехваченный вывод, а `parallel` задаёт предел параллелизма. Измеряйте накладные расходы выполнения на собранном пакете, целевой оболочке и транспорте, используемых вашим приложением. Задержка соединения и потребление памяти дочерним процессом зависят от этой среды.

## Связанная документация {#related-documentation}

- [Process Promise](./process-promise.md) — подробный справочник по API `ProcessPromise`
- [Типы](./types.md) — определения типов TypeScript
- [Конфигурация](../configuration/overview.md) — система конфигурации
- [Команды](../commands/overview.md) — справочник по командам
- [Примеры](../scripting/basics/command-execution.md) — примеры использования
