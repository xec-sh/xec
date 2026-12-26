---
title: "Паттерны потоковой обработки"
description: "Потоковый вывод, обратное давление, отмена и ограниченная обработка через Xec"
slug: "/ru/docs/scripting/patterns/streaming"
locale: "ru"
canonicalId: "scripting/patterns/streaming"
canonicalSha256: "3ff4e95adc5648bd"
---

# Паттерны потоковой обработки {#stream-processing-patterns}

Xec отвечает за выполнение команд и их отмену. Его вывод подключается к
потокам Node и асинхронным итераторам для инкрементальной обработки.

## Как на самом деле работает `.pipe()` {#how-pipe-actually-behaves}

`ProcessPromise.pipe()` ожидает завершения команды и передаёт собранный вывод
дальше. Настраивайте команду до вызова этого метода.

```typescript
import { $ } from '@xec-sh/core';

await $`git status --short`.timeout('10s').pipe(process.stdout);
```

Для вывода в реальном времени настройте `.stdout()` и `.stderr()`,
перебирайте асинхронный итератор команды или обращайтесь к потокам чтения
через `await command.spawned`. Для команд, бесконечно отслеживающих лог,
используйте ограничение времени или `AbortSignal`.

## Базовая потоковая передача вывода {#basic-output-streaming}

### Вывод в консоль {#streaming-to-console}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(process.stdout)
  .stderr(process.stderr)
  .timeout('5m');
```

Команда разрешается после завершения процесса и доставки вывода. Ненулевой код
выхода приводит к отклонению промиса. Глобальные потоки вывода остаются
открытыми.

### Запись в файлы {#streaming-to-files}

```typescript
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(createWriteStream('build.log', { flags: 'a' }))
  .stderr(process.stderr)
  .timeout('5m');
```

Локальный адаптер закрывает переданный файловый поток назначения и ожидает его
завершения. Выделяйте конкурентным командам отдельные потоки назначения или
используйте одного явного владельца для сериализации их записи.

## Обработка логов в реальном времени {#real-time-log-processing}

### Разбор и фильтрация логов {#log-parsing-and-filtering}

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

Итератор сохраняет символы UTF-8 и целостность границ строк между чанками.
Ошибки разбора JSON распространяются дальше. Выход из цикла отменяет команду
и ожидает её завершения.

### Агрегация логов из нескольких источников {#multi-source-log-aggregation}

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

Каждый источник сохраняет свой собственный порядок. При реконструкции
событий с разных машин записывайте временные метки источника вместе со
временными метками получения.

## Преобразование потоков {#stream-transformation}

### Конвейер преобразования данных {#data-transformation-pipeline}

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

Конвейер `pipeline` в Node пробрасывает ошибки потока назначения и закрывает
входные потоки. Итератор Xec оставляет время жизни связанного процесса
привязанным к этому конвейеру.

### Обработка потоков JSON {#json-stream-processing}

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

Проверяйте каждую декодированную запись по схеме приложения перед
использованием её полей. Сообщайте о некорректных входных данных вместе с их
источником и позицией.

## Отслеживание прогресса {#progress-monitoring}

### Поток прогресса {#progress-stream}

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

Используйте проценты только тогда, когда производитель данных предоставляет
осмысленный общий объём. Счётчики переданных байтов отражают наблюдаемую
активность.

## Параллельная обработка потоков {#parallel-stream-processing}

### Обработчик нескольких потоков {#multi-stream-processor}

Для независимых команд `$.parallel.settled()` обеспечивает ограничение
параллелизма, отмену и результат для каждой принятой команды. При
преобразовании одного потока ожидайте завершения каждой ограниченной группы
до чтения следующей. Явно сохраняйте порядок, если преобразования могут
завершаться не в порядке поступления входных данных.

## Буферизация и пакетная обработка {#buffering-and-batching}

### Пакетный обработчик потоков {#batch-stream-processor}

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

Потребитель хранит в памяти не более 100 строк. Для неограниченных источников
также ограничивайте длину строки и объём удерживаемого вывода. Параметр
`maxBuffer` движка выполнения ограничивает буферизуемый вывод команды и
сообщает о переполнении. Для потоков байтов, превышающих этот лимит захвата,
подходят прямые потоки записи.

## Обработка ошибок в потоках {#error-handling-in-streams}

### Отказоустойчивый потоковый конвейер {#resilient-stream-pipeline}

Сохраняйте как результат процесса, так и любую ошибку преобразования.
Повторяйте чтение с новой командой и новым потоком назначения. Публикуйте
готовый файл атомарным переименованием только после успешного завершения и
производителя, и писателя. Частично записанный выходной файл должен
сохранять статус незавершённого.

## Полный пример потоковой обработки {#complete-streaming-example}

Этот конечный экспорт проверяет каждую запись лога и публикует итоговый файл
только после успешного завершения всего потока.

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
