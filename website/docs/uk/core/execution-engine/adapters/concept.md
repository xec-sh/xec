---
sidebar_label: "Концепція"
title: "Концепція адаптерів"
description: "Спільне виконання, життєвий цикл і результати у середовищах Xec"
slug: "/uk/docs/core/execution-engine/adapters/concept"
locale: "uk"
canonicalId: "core/execution-engine/adapters/concept"
canonicalSha256: "087d05bf81a3238c"
---

# Концепція адаптерів {#adapter-concept}

Адаптер з'єднує рушій виконання із середовищем. Команди зберігають спільний контракт результатів, скасування й діагностики, тоді як кожен адаптер відповідає за транспорт і життєвий цикл процесу, необхідні для його цілі.

## Архітектура системи адаптерів {#adapter-system-architecture}

```mermaid
flowchart TD
    Engine["ExecutionEngine"] --> Base["Shared adapter contract"]
    Base --> Local["Local processes"]
    Base --> SSH["SSH sessions"]
    Base --> Docker["Docker workloads"]
    Base --> Kubernetes["Kubernetes workloads"]
```

## Клас BaseAdapter {#base-adapter-class}

`BaseAdapter` — це внутрішня реалізація, спільна для конкретних адаптерів. Вона об'єднує типові параметри команд, створює результати, маскує чутливі дані в діагностиці та забезпечує роботу з потоками. Публічний пакет експортує рушій і класи конкретних адаптерів. Для звичайного виконання команд налаштовуйте рушій.

### Конфігурація адаптера {#adapter-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  defaultTimeout: '30s',
  defaultCwd: process.cwd(),
  maxBuffer: 4 * 1024 * 1024,
});
const run = createCallableEngine(engine);
try {
  console.log(await run`node --version`.text());
} finally {
  await engine.dispose();
}
```

## Життєвий цикл виконання {#execution-lifecycle}

### 1. Вибір адаптера {#1-adapter-selection}

Виберіть середовище через його API цілі або типізовані параметри адаптера в команді. Звичайна команда `$` використовує локальний адаптер.

```typescript
import { $ } from '@xec-sh/core';

await $.ssh({ host: 'server', username: 'deploy' })`uname -s`;
await $.with({
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' },
})`uname -s`;
await $`node --version`;
```

### 2. Підготовка команди {#2-command-preparation}

Значення на рівні окремої команди перевизначають типові. Методи конфігурації повертають ціль із запитаними налаштуваннями та зберігають спільні ресурси адаптера.

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd(process.cwd()).env({ NODE_ENV: 'production' }).timeout('5m');
await build`npm run build`;
```

### 3. Виконання {#3-execution}

Рушій викликає вибраний адаптер із командою, аргументами та параметрами виконання. Для локального виконуваного файлу `shell: false` зберігає аргументи як окремі значення.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec(process.execPath, {
  args: ['--version'],
  shell: false,
  timeout: '5s',
});
console.log(result.text());
```

### 4. Обробка результату {#4-result-processing}

Кожна завершена команда повертає `ExecutionResult`. Її властивість `ok` враховує як код завершення, так і сигнал переривання.

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return { ok: result.ok, exitCode: result.exitCode, signal: result.signal, duration: result.duration };
}
console.log(summarize(await $`node --version`));
```

## Типи адаптерів {#adapter-types}

### LocalAdapter {#localadapter}

Локальний адаптер керує процесом операційної системи та його стандартними потоками.

```typescript
import { $ } from '@xec-sh/core';
await $.local()`node --version`;
```

### SSHAdapter {#sshadapter}

SSH-цілі підтримують повторне використання з'єднань, перевірену ідентичність хоста, передавання файлів і тунелі. Застосунок має прив'язувати облікові дані та політику перевірки хоста до налаштованої цілі.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh({ host: 'server.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote`uname -s`;
```

### DockerAdapter {#dockeradapter}

Контейнерна ціль виконує команди всередині наявного контейнера. Гнучкий (fluent) Docker API також надає операції життєвого циклу сервісів і збирання образів.

```typescript
import { $ } from '@xec-sh/core';
await $.docker('app')`node --version`;
console.log(await $.docker().container('app').status());
```

### KubernetesAdapter {#kubernetesadapter}

Фіксуйте контекст кластера та простір імен разом із подом. Операції з подом спільно використовують цю ціль для команд, журналів, копіювання файлів і прокидання портів.

```typescript
import { $ } from '@xec-sh/core';
const target = $.k8s({ pod: 'app-0', namespace: 'staging', context: 'staging' });
await target`node --version`;
console.log(await target.pod('app-0').logs({ tail: 20 }));
```

### Віддалений Docker (через композицію з SSH) {#remote-docker-via-ssh-composition}

Виконуйте команди Docker на віддаленому хості через його SSH-ціль.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh('deploy@server.example.com');
await remote`docker exec app node --version`;
```

## Спільні можливості адаптерів {#common-adapter-capabilities}

### Потокова обробка {#stream-processing}

Прикріплюйте колбеки виводу перед запуском команди. Проміс залишається очікуваним через `await` і зберігає фінальний результат виконання.

```typescript
import { $ } from '@xec-sh/core';
await $`npm run build`.stdout(chunk => { process.stdout.write(chunk); });
```

### Маскування чутливих даних {#sensitive-data-masking}

Реєструйте облікові дані, які можуть з'явитися в немаркованому виводі. Спільна межа використовує зареєстровані значення та розпізнані шаблони облікових даних у діагностиці.

```typescript
import { registerSecret } from '@xec-sh/core';
const secret = process.env.SERVICE_TOKEN;
if (!secret || !registerSecret(secret)) throw new Error('A valid SERVICE_TOKEN is required');
```

### Обробка тайм-аутів {#timeout-handling}

Адаптер відповідає за кінцевий термін виконання команди, скасування та звітування про завершення процесу.

```typescript
import { $, ExecutionError } from '@xec-sh/core';
try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Події адаптера {#adapter-events}

Підписуйтеся на типізовані події на рушії.

```typescript
import { $ } from '@xec-sh/core';
$.on('command:complete', event => {
  console.log(event.adapter, event.exitCode, event.duration);
});
$.on('ssh:disconnect', event => {
  console.error(event.host, event.reason);
});
await $`node --version`;
```

## Створення власного адаптера {#creating-your-own-adapter}

Публічний метод `registerAdapter` приймає контракт адаптера рушія. `BaseAdapter` наразі залишається внутрішнім, тому стороннім реалізаціям потрібен публічний контракт розширення, перш ніж вони зможуть успадковувати його захищену поведінку. Для цілі з клієнтом командного рядка використовуйте наявний локальний або SSH-шлях виконання. Нові вбудовані в пакет адаптери мають зберігати скасування, точні результати команд, маскування облікових даних і очищення власних ресурсів через спільну реалізацію.

## Керування ресурсами {#resource-management}

### Пули з'єднань {#connection-pools}

Один SSH-адаптер володіє своїм пулом. Команди, націлені на сумісні налаштування хоста, облікового запису й облікових даних, повторно використовують цей пул. Налаштовуйте його ліміти під час створення рушія.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const engine = new ExecutionEngine({
  adapters: { ssh: { connectionPool: {
    enabled: true, maxConnections: 10, idleTimeout: 60_000, keepAlive: true,
  } } },
});
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

### Лінива ініціалізація {#lazy-initialization}

Створення контексту цілі описує призначення операції. З'єднання для неї отримується тоді, коли запускається команда або операція цілі. Дочекайтеся завершення всієї роботи, а потім утилізуйте (dispose) рушій-власник, щоб його транспортні ресурси могли закритися.

## Обробка помилок {#error-handling}

### Типи помилок {#error-types}

Використовуйте експортовані класи помилок і `ExecutionError.kind` у рішеннях щодо відновлення. Віддалена операція може мати невідомий результат, коли з'єднання втрачається після початку виконання.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';
try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode, error.stderr);
  else if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Стратегії обробки {#handling-strategies}

Команди перевірки готовності лише для читання можуть використовувати спільний обмежений API повторних спроб. Перед рішенням про повторну спробу для операції, що змінює стан, перевірте її збережений результат.

```typescript
import { $, retry } from '@xec-sh/core';
await retry(() => $`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`, {
  maxRetries: 3,
  isRetryable: result => [7, 22, 28].includes(result.exitCode),
});
```

## Продуктивність {#performance}

### Метрики адаптерів {#adapter-metrics}

Збирайте вимірювання команд із подій рушія та вимірювання пулу з події метрик SSH.

```typescript
import { $ } from '@xec-sh/core';
let completed = 0;
let totalDuration = 0;
$.on('command:complete', event => {
  completed++;
  totalDuration += event.duration;
  console.log({ completed, meanDuration: totalDuration / completed });
});
$.on('ssh:pool-metrics', event => { console.log(event.metrics); });
await $`node --version`;
```

### Оптимізації {#optimizations}

Повторно використовуйте рушій, обмежуйте паралелізм відповідно до доступних ресурсів і тримайте вивід у межах оголошеного ліміту буфера. Кешуйте лише ті спостереження, повторне використання яких є коректним для стану вашого застосунку та вимог до актуальності даних.

## Висновок {#conclusion}

Спільний контракт виконання дає застосункам змогу вибирати середовище, зберігаючи типізовані результати, володіння життєвим циклом і діагностику. Компонуйте операції через цей контракт і тримайте специфічне для застосунку відновлення на межі самого застосунку.
