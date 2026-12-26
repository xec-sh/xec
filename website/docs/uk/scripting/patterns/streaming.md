---
title: "Шаблони потокової обробки"
description: "Виведення в реальному часі, протитиск, скасування та обмежена обробка через Xec"
slug: "/uk/docs/scripting/patterns/streaming"
locale: "uk"
canonicalId: "scripting/patterns/streaming"
canonicalSha256: "3ff4e95adc5648bd"
---

# Шаблони потокової обробки {#stream-processing-patterns}

Xec керує виконанням команд і їхнім скасуванням. Його виведення підключається до потоків Node та асинхронних ітераторів для інкрементальної обробки.

## Як насправді працює `.pipe()` {#how-pipe-actually-behaves}

`ProcessPromise.pipe()` очікує завершення команди й передає далі зібране нею виведення. Налаштовуйте команду перед її викликом.

```typescript
import { $ } from '@xec-sh/core';

await $`git status --short`.timeout('10s').pipe(process.stdout);
```

Для виведення в реальному часі налаштуйте `.stdout()` і `.stderr()`, споживайте асинхронний ітератор команди або зверніться до читабельних потоків через `await command.spawned`. Використовуйте обмеження часу або `AbortSignal` для команд, які безперервно стежать за журналом.

## Базове потокове виведення {#basic-output-streaming}

### Потокове виведення в консоль {#streaming-to-console}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(process.stdout)
  .stderr(process.stderr)
  .timeout('5m');
```

Команда завершується після закінчення процесу та доставки виведення. Ненульовий код виходу відхиляє її. Глобальні потоки виведення залишаються відкритими.

### Потоковий запис у файли {#streaming-to-files}

```typescript
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(createWriteStream('build.log', { flags: 'a' }))
  .stderr(process.stderr)
  .timeout('5m');
```

Локальний адаптер закриває переданий файловий потік призначення й очікує його завершення. Надавайте конкурентним командам окремі призначення або використовуйте одного явного власника для послідовної черговості їхнього запису.

## Обробка журналів у реальному часі {#real-time-log-processing}

### Розбір і фільтрація журналів {#log-parsing-and-filtering}

```typescript
import { $ } from '@xec-sh/core';

const command = $`journalctl --user -u worker -o json -f`
  .signal(AbortSignal.timeout(60_000));
for await (const line of command) {
  const event: unknown = JSON.parse(line);
  if (typeof event === 'object' && event !== null && 'MESSAGE' in event) {
    console.log(event.MESSAGE);
  }
}
```

Ітератор зберігає символи UTF-8 та повні межі рядків між чанками. Помилки розбору JSON поширюються далі. Вихід із циклу скасовує команду та очікує її завершення.

### Агрегація журналів із багатьох джерел {#multi-source-log-aggregation}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const signal = AbortSignal.timeout(30_000);
const readers = hosts.map(async host => {
  for await (const line of $.ssh(`deploy@${host}`)`journalctl --user -n 100`.signal(signal)) {
    console.log(JSON.stringify({ host, receivedAt: new Date().toISOString(), line }));
  }
});
const outcomes = await Promise.allSettled(readers);
const failures = outcomes.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
if (failures.length) throw new AggregateError(failures, 'Log collection failed');
```

Кожне джерело зберігає власний порядок. Записуйте мітки часу джерела разом із мітками часу отримання під час реконструкції подій на різних машинах.

## Трансформація потоків {#stream-transformation}

### Конвеєр трансформації даних {#data-transformation-pipeline}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

const command = $`git log --format=%s -100`.timeout('10s');
await pipeline(
  Readable.from(command),
  async function* (lines) {
    for await (const line of lines) yield `[commit] ${String(line)}\n`;
  },
  createWriteStream('commits.log'),
);
```

Конвеєр Node поширює помилки призначення та закриває свої вхідні потоки. Ітератор Xec зберігає час життя пов'язаного процесу прив'язаним до цього конвеєра.

### Потокова обробка JSON {#json-stream-processing}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await pipeline(
  Readable.from($`journalctl --user -o json -n 100`.timeout('10s')),
  async function* (lines) {
    for await (const line of lines) {
      const event: unknown = JSON.parse(String(line));
      yield JSON.stringify({ receivedAt: new Date().toISOString(), event }) + '\n';
    }
  },
  createWriteStream('events.ndjson'),
);
```

Перевіряйте кожен декодований запис за схемою застосунку перед використанням його полів. Повідомляйте про некоректні вхідні дані разом із їхнім джерелом і позицією.

## Моніторинг прогресу {#progress-monitoring}

### Потік прогресу {#progress-stream}

```typescript
import { $ } from '@xec-sh/core';
import { spinner } from '@xec-sh/kit';

const activity = spinner();
let bytes = 0;
activity.start('Building');
try {
  await $`pnpm build`.timeout('5m').stdout(chunk => {
    bytes += Buffer.byteLength(chunk);
    activity.message(`Building · ${bytes} output bytes`);
  });
  activity.stop('Build complete');
} catch (error) {
  activity.error('Build failed');
  throw error;
}
```

Використовуйте відсотки лише тоді, коли виробник даних надає осмислене загальне значення. Кількість виведених байтів описує спостережену активність.

## Паралельна потокова обробка {#parallel-stream-processing}

### Багатопотоковий обробник {#multi-stream-processor}

Для незалежних команд `$.parallel.settled()` надає обмеження конкурентності, скасування та результат для кожної допущеної команди. Для трансформацій одного потоку очікуйте завершення кожної обмеженої групи перед споживанням наступної. Зберігайте порядок явно, якщо завершення трансформації може відрізнятися від порядку надходження даних.

## Буферизація та пакетна обробка {#buffering-and-batching}

### Пакетний обробник потоків {#batch-stream-processor}

```typescript
import { appendFile } from 'node:fs/promises';
import { $ } from '@xec-sh/core';

let batch: string[] = [];
for await (const line of $`git log --format=%H -1000`.timeout('30s')) {
  batch.push(line);
  if (batch.length === 100) {
    await appendFile('commits.txt', batch.join('\n') + '\n');
    batch = [];
  }
}
if (batch.length) await appendFile('commits.txt', batch.join('\n') + '\n');
```

Споживач утримує щонайбільше 100 рядків. Для необмежених виробників також обмежуйте довжину рядка та обсяг збереженого виведення. Параметр `maxBuffer` рушія виконання обмежує зібране виведення команди та повідомляє про переповнення. Прямі потоки призначення для запису підходять для байтових потоків, що перевищують цей ліміт буферизації.

## Обробка помилок у потоках {#error-handling-in-streams}

### Стійкий потоковий конвеєр {#resilient-stream-pipeline}

Зберігайте як результат процесу, так і будь-яку помилку трансформації. Повторюйте читання з новою командою та новим призначенням. Публікуйте завершений файл за допомогою атомарного перейменування лише після успішного завершення і виробника, і записувача. Частковий вихідний файл повинен зберігати свій незавершений статус.

## Повний приклад потокової обробки {#complete-streaming-example}

Цей скінченний експорт перевіряє кожен запис журналу та публікує вихідний файл лише після успішного завершення всього потоку.

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { $ } from '@xec-sh/core';

const directory = await mkdtemp(resolve('.log-export-'));
const temporary = join(directory, 'events.ndjson');
let lineNumber = 0;
try {
  await pipeline(
    Readable.from($`journalctl --user -o json -n 1000`.timeout('30s')),
    async function* (lines) {
      for await (const line of lines) {
        lineNumber++;
        const event: unknown = JSON.parse(String(line));
        if (typeof event !== 'object' || event === null || !('MESSAGE' in event)) {
          throw new Error(`Invalid journal event at line ${lineNumber}`);
        }
        yield JSON.stringify(event) + '\n';
      }
    },
    createWriteStream(temporary, { flags: 'wx', mode: 0o600 }),
  );
  await rename(temporary, resolve('events.ndjson'));
} finally {
  await rm(directory, { recursive: true, force: true });
}
```
