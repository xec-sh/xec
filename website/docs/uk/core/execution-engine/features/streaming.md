---
title: "Потокове передавання"
description: "Потокове передавання виводу команд у міру його надходження"
slug: "/uk/docs/core/execution-engine/features/streaming"
locale: "uk"
canonicalId: "core/execution-engine/features/streaming"
canonicalSha256: "3c12b7b63fc80b2c"
---

# Потокове передавання {#streaming}

Рушій виконання Xec передає вивід команд у потоковому режимі в міру його надходження, а не буферизує його до завершення, і може скеровувати цей вивід до іншої команди, функції посторінкового оброблення або потоку Node.js.

## Огляд {#overview}

Підтримка потокового передавання (`packages/core/src/core/process-context.ts`,
`packages/core/src/core/pipe-implementation.ts`) забезпечує:

- **Построкову ітерацію в реальному часі** через `for await`
- **Операції перенаправлення (pipe)** до іншої команди, построкової функції, потоку `Transform` або `Writable`
- **Об'єднаний вивід** (`stdall`) зі збереженням порядку надходження stdout та stderr
- **Доступ до активного процесу** (`.spawned`/`.child`) для побудови власного потокового конвеєра

## Базове потокове передавання {#basic-streaming}

### Построкова ітерація {#line-by-line-iteration}

```typescript
import { $ } from '@xec-sh/core';

// Stream output in real time, as lines arrive — not buffered until the
// command finishes, which is what makes this useful for a follow like
// `tail -f`
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('LOG:', line);
}
```

Цей цикл ітерує лише stdout.

### Построкові зворотні виклики {#line-callbacks}

```typescript
import { $ } from '@xec-sh/core';

await $`long-running-process`.pipe((line: string) => {
  process.stdout.write(`[OUT] ${line}\n`);
});
```

Методи `.stdout((line) => ...)` та `.stderr((line) => ...)` так **не** працюють —
`.stdout()` і `.stderr()` приймають цільовий потік, режим потоку або зворотний виклик для окремих фрагментів (chunks). Натомість `.pipe(fn)` групує stdout у рядки.

### Потоковий запис у файл {#stream-to-file}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const output = createWriteStream('build.log', { flags: 'a' });
try {
  await $`pnpm build`.stdout(output).stderr(process.stderr);
} finally {
  output.end();
  await finished(output);
}
```

## Операції перенаправлення (Pipe) {#pipe-operations}

### Перенаправлення між командами {#command-piping}

```typescript
import { $ } from '@xec-sh/core';

const filtered = $`cat data.json`.pipe($`jq '.items[]'`);
const result = await filtered.pipe($`sort -n`);
console.log(result.stdout);
```

Ціллю конвеєра може бути лінивий об'єкт `ProcessPromise`, рядок команди, об'єкт команди або тегований шаблонний літерал. Налаштуйте кожну команду перед виконанням конвеєра. Завершені результати містять вивід та метадані.

### Перенаправлення між середовищами {#cross-environment-piping}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'web-1.example.com', username: 'deploy' });
await $`printf %s ${'configuration'}`.pipe(remote`cat > /srv/app/config.txt`);
```

Ціль зберігає свій адаптер та параметри. Для великих або двійкових файлів використовуйте API передавання файлів. Конвеєри команд можуть буферизувати вивід відповідно до реалізації адаптера й конвеєра.

## Потоки трансформації {#transform-streams}

### Перетворення даних {#data-transformation}

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

// Wire the transform's own output first — .stdout() hands it the raw
// output, it does not also arrange where the transformed output goes
uppercase.pipe(process.stdout);
await $`echo "hello world"`.stdout(uppercase);  // Outputs: HELLO WORLD
```

Об'єкт `pipeUtils`, який також експортується з `@xec-sh/core`, містить кілька готових
перетворювачів для цього: `pipeUtils.toUpperCase()`, `pipeUtils.grep(pattern)`,
`pipeUtils.replace(search, replacement)` і `pipeUtils.tee(...destinations)`
(записує кожен фрагмент у всі вказані приймачі, а потім передає його далі).

```typescript
import { pipeUtils } from '@xec-sh/core';

const grep = pipeUtils.grep(/ERROR/);
grep.pipe(process.stdout);
await $`cat app.log`.stdout(grep);
```

### Оброблення рядків {#line-processing}

Для построкового оброблення `.pipe(fn)` (показаний вище) простіший за самописний
`Transform` і вже має коректну построкову буферизацію — зворотний виклик `transform()` у
звичайного `Transform` отримує довільні фрагменти даних, тому розбиття за `\n` усередині
нього може розірвати один рядок між двома викликами. У `.pipe(fn)` такої проблеми немає:

```typescript
await $`tail -f app.log`.pipe((line: string) => {
  if (line.includes('ERROR')) {
    console.log(`[${new Date().toISOString()}] ${line}`);
  }
});
```

## Керування кількома потоками {#multi-stream-management}

### Окреме оброблення потоків {#separate-stream-handling}

```typescript
// Handle stdout and stderr with separate callbacks
await $`npm test`
  .pipe((line: string) => console.log(`✓ ${line}`));
  // .pipe() only attaches to stdout — see stdall below for a
  // stderr-inclusive view
```

Щоб по-різному реагувати на stdout і stderr у міру їх надходження, читайте їх
безпосередньо з дескриптора активного процесу:

```typescript
const p = $`npm test`;
const handle = await p.spawned;
handle.stdout?.on('data', (chunk) => console.log(`✓ ${chunk}`));
handle.stderr?.on('data', (chunk) => console.error(`✗ ${chunk}`));
await p;
```

### Об'єднаний вивід {#combined-output}

```typescript
// stdout and stderr merged in the order they actually arrived — the full
// picture of which step was running when something printed
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

## Потокове передавання журналів {#log-streaming}

### Журнали в реальному часі {#real-time-logs}

```typescript
// Stream Docker logs (the docker CLI, piped through a line processor)
await $`docker logs -f --tail 100 --timestamps my-container`
  .pipe((line: string) => {
    const [timestamp, ...message] = line.split(' ');
    console.log({ timestamp, message: message.join(' ') });
  });

// Stream Kubernetes logs — K8sPod.follow, reached through .pod()
const stream = await $.k8s({ namespace: 'production' }).pod('my-pod').follow(line => {
  process.stdout.write(`[K8S] ${line}`);
}, { container: 'app' });
try { await stream.completion; } finally { await stream.stop(); }
```

### Агрегація журналів із багатьох джерел {#multi-source-log-aggregation}

```typescript
// Aggregate logs from multiple SSH hosts
async function aggregateLogs(sources: string[]) {
  await Promise.all(sources.map(source =>
    $.ssh(source)`tail -f /var/log/app.log`
      .pipe((line: string) => {
        console.log(`[${source}] ${line}`);
      })
  ));
}

await aggregateLogs(['server1', 'server2', 'server3']);
```

## Побудова власного конвеєра {#building-a-custom-pipeline}

Властивість `.spawned` повертає проміс із живим `ProcessHandle`, щойно команда запускається,
зі справжніми потоками Node.js `stdout`/`stderr`/`stdin` — це спосіб отримати доступ до
власних потокових API Node.js (`pause()`/`resume()`, `pipeline()`, власний
`highWaterMark` тощо) для всього, що `.pipe()`/`.stdout()` не покривають напряму:

```typescript
import { pipeline } from 'stream/promises';
import { createWriteStream } from 'fs';

const p = $`gunzip -c archive.tar.gz`;
const handle = await p.spawned;

await pipeline(
  handle.stdout!,
  createWriteStream('archive.tar')
);

await p;
```

```typescript
// Pause and resume a live stream
const p = $`tail -f /var/log/syslog`;
const handle = await p.spawned;

setTimeout(() => { handle.stdout?.pause(); console.log('paused'); }, 5000);
setTimeout(() => { handle.stdout?.resume(); console.log('resumed'); }, 10000);
```

## Оброблення помилок у потоках {#error-handling-in-streams}

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`journalctl --since '5 minutes ago'`.stdout(process.stdout);
} catch (error) {
  throw new Error('Journal stream failed', { cause: error });
}
```

## Найкращі практики {#best-practices}

### Що варто робити ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const destination = createWriteStream('output.txt');
try {
  await $`generate-data`.stdout(destination);
} finally {
  destination.end();
  await finished(destination);
}
```

### Чого слід уникати ❌ {#donts-}

Обирайте приймач даних до очікування завершення виконання. Відстежуйте завершення та помилки приймача, звільняйте власні потоки в блоці `finally` і дотримуйтеся обмежень на обсяг виводу відповідно до поведінки буферизації адаптера. Повернутий `ExecutionResult` представляє завершену команду.

## Деталі реалізації {#implementation-details}

Потокове передавання реалізовано в таких модулях:
- `packages/core/src/core/process-context.ts` — построкова ітерація (`for await`), `.spawned`/`.child`
- `packages/core/src/core/pipe-implementation.ts` — `.pipe()` і `pipeUtils`
- `packages/core/src/types/process-handle.ts` — уніфікований дескриптор активного процесу

## Дивіться також {#see-also}

- [API виконання](/uk/docs/core/execution-engine/api/execution-api)
- [Операції перенаправлення](/uk/docs/core/execution-engine/api/chaining)
- [Операції з файлами](/uk/docs/core/execution-engine/features/file-operations)
- [Оптимізація продуктивності](/uk/docs/core/execution-engine/performance/optimization)
