---
title: "Оптимизация производительности"
description: "Кэширование, использование ресурсов и производительность выполнения"
slug: "/ru/docs/core/execution-engine/performance/optimization"
locale: "ru"
canonicalId: "core/execution-engine/performance/optimization"
canonicalSha256: "54ce636373ddb949"
---

# Оптимизация производительности {#performance-optimization}

Оптимизация производительности выполнения в Xec за счёт кэширования, эффективного использования ресурсов и продуманных паттернов запуска команд.

## Обзор {#overview}

Измеряйте длительность выполнения команд и потребление ресурсов перед настройкой. Xec предоставляет ленивое выполнение, ограниченные параллельные пакеты, пулинг целевых соединений, кэширование результатов отдельных команд и планирование зависимостей на уровне задач. Используйте эти механизмы, чтобы рабочие процессы оставались компактными и наблюдаемыми.

## Кэширование команд {#command-caching}

### Кэширование результатов {#result-caching}

Кэширования на уровне движка или `$` не существует. Кэширование выполняется для каждой команды в отдельности — оно добавляется в цепочку `ProcessPromise` до `await`:

```typescript
import { $ } from '@xec-sh/core';

// First call executes and caches; the default TTL is 60000ms
await $`git rev-parse HEAD`.cache({ ttl: 60000 });

// A second call with the same command, cwd, env and target returns the
// cached result instead of running again
await $`git rev-parse HEAD`.cache({ ttl: 60000 });

// Cache with an explicit key, so unrelated commands can share an entry
await $`cat package.json | jq .version`.cache({
  key: 'app-version',
  ttl: 300000,  // 5 minutes
});
```

Ключ кэша обычно охватывает текст команды, `cwd`, `env` и цель (хост, контейнер, под и т. д.), поэтому два разных хоста никогда не делят кэшированный результат; параметр `key` полностью переопределяет этот ключ. Параметр `invalidateOn: string[]` задаёт шаблоны в стиле glob, сопоставляемые с другими ключами кэша для их сброса при успешном запуске.

### Условное кэширование {#conditional-caching}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let query: ProcessPromise = $`git show HEAD:package.json`;
if (process.env.CACHE_IMMUTABLE_INPUTS === '1') {
  const revision = (await $`git rev-parse HEAD`.text()).trim();
  query = $`git show ${`${revision}:package.json`}`.cache({ ttl: 60_000 });
}
console.log(await query.json());
```

## Пулинг ресурсов {#resource-pooling}

### Пулинг процессов {#process-pooling}

Ограничивайте число независимых процессов с помощью `parallel`. Процесс оболочки имеет состояние и границы завершения команд, поэтому поддерживайте явный жизненный цикл каждой команды.

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
if (results.failed.length) throw new AggregateError(results.failed, 'Tool checks failed');
```

### Пулинг соединений {#connection-pooling}

SSH-соединения объединяются в пул автоматически — создавать или опустошать объект пула вручную не требуется. Повторное использование достигается многократным вызовом `$.ssh(...)` с одной и той же целью; размер пула и тайм-аут простоя настраиваются на уровне адаптера. Подробную структуру конфигурации смотрите в разделе [Повторное использование соединений](/ru/docs/core/execution-engine/performance/connection-reuse):

```typescript
const server1 = $.ssh({ host: 'server1', username: 'deploy' });
const server2 = $.ssh({ host: 'server2', username: 'deploy' });

await server1`command`;
await server2`command`;
```

## Пакетные операции {#batch-operations}

### Пакетирование команд {#command-batching}

```typescript
import { $ } from '@xec-sh/core';

const script = 'set -eu\npnpm install --frozen-lockfile\npnpm build\npnpm test\n';
const remote = $.ssh({ host: 'build.example.com', username: 'build' }).cd('/srv/project');
await remote.with({ stdin: script })`sh -s`;
```

### Пакетирование файловых операций {#file-operation-batching}

```typescript
// Batch file operations
async function batchFileOps(operations: Array<{
  action: 'copy' | 'move' | 'delete';
  source: string;
  dest?: string;
}>) {
  const script = operations.map(op => {
    switch (op.action) {
      case 'copy': return `cp ${op.source} ${op.dest}`;
      case 'move': return `mv ${op.source} ${op.dest}`;
      case 'delete': return `rm ${op.source}`;
    }
  }).join('\n');

  const proc = $`bash`;
  proc.stdin.write(script);
  proc.stdin.end();
  return await proc;
}

// Batch remote operations
const remote = $.ssh('server');
await remote`
  cp file1.txt backup/
  mv file2.txt archive/
  rm temp.txt
  chmod 755 script.sh
`;  // Single SSH session
```

## Ленивые вычисления {#lazy-evaluation}

### Отложенное выполнение {#deferred-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const checks = [$`node --version`, $`git --version`];
// Constructing a command leaves it pending until it is awaited or started.
const outcomes = await parallel(checks, { maxConcurrent: 2 });
console.log(outcomes.duration);
```

### Условные вычисления {#conditional-evaluation}

```typescript
import { $ } from '@xec-sh/core';

if (process.env.RUN_TESTS === 'true') await $`pnpm test`;
await $`pnpm build`;
```

## Управление памятью {#memory-management}

### Потоковая передача больших данных {#streaming-large-data}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const output = createWriteStream('report.json');
try {
  await $`generate-report`.stdout(output);
} finally {
  output.end();
  await finished(output);
}
```

### Освобождение ресурсов {#resource-cleanup}

```typescript
import { $ } from '@xec-sh/core';

await $.withTempDir(async directory => {
  await $.writeFile(`${directory}/input.txt`, 'temporary input');
  await $`wc -c ${`${directory}/input.txt`}`;
});
```

## Профилирование и мониторинг {#profiling-and-monitoring}

### Профилирование производительности {#performance-profiling}

```typescript
import { $ } from '@xec-sh/core';

const durations: number[] = [];
const record = ({ duration }: { duration: number }) => { durations.push(duration); };
$.on('command:complete', record);
try {
  await $`pnpm build`;
  console.log({ commands: durations.length, totalMs: durations.reduce((a, b) => a + b, 0) });
} finally {
  $.off('command:complete', record);
}
```

### Мониторинг ресурсов {#resource-monitoring}

```typescript
import { $ } from '@xec-sh/core';

const start = process.cpuUsage();
let peakHeap = process.memoryUsage().heapUsed;
const timer = setInterval(() => {
  peakHeap = Math.max(peakHeap, process.memoryUsage().heapUsed);
}, 100);
try {
  await $`pnpm build`;
} finally {
  clearInterval(timer);
  console.log({ peakHeap, parentCpu: process.cpuUsage(start) });
}
```

## Стратегии оптимизации {#optimization-strategies}

### Параллельное и последовательное выполнение {#parallel-vs-sequential}

```typescript
// Analyze dependencies for optimal execution
class DependencyOptimizer {
  private tasks = new Map<string, {
    command: any;
    dependencies: string[];
  }>();
  
  addTask(name: string, command: any, dependencies: string[] = []) {
    this.tasks.set(name, { command, dependencies });
  }
  
  async execute() {
    const completed = new Set<string>();
    const executing = new Map<string, Promise<any>>();
    
    const canExecute = (name: string) => {
      const task = this.tasks.get(name)!;
      return task.dependencies.every(dep => completed.has(dep));
    };
    
    while (completed.size < this.tasks.size) {
      // Find tasks that can execute
      const ready = Array.from(this.tasks.keys())
        .filter(name => !completed.has(name) && !executing.has(name) && canExecute(name));
      
      // Execute in parallel
      for (const name of ready) {
        const task = this.tasks.get(name)!;
        const promise = task.command.then((result: any) => {
          completed.add(name);
          executing.delete(name);
          return result;
        });
        executing.set(name, promise);
      }
      
      // Wait for at least one to complete
      if (executing.size > 0) {
        await Promise.race(executing.values());
      }
    }
  }
}

// Optimize execution order
const optimizer = new DependencyOptimizer();
optimizer.addTask('fetch', $`git fetch`);
optimizer.addTask('install', $`npm install`, ['fetch']);
optimizer.addTask('build', $`npm run build`, ['install']);
optimizer.addTask('test', $`npm test`, ['build']);
optimizer.addTask('lint', $`npm run lint`, ['install']);  // Can run parallel with build

await optimizer.execute();
```

## Рекомендации {#best-practices}

### Что делать ✅ {#dos-}

Измеряйте производительность через события команд, ограничивайте конкурентность с помощью `parallel`, переиспользуйте целевые контексты и передавайте большие потоки вывода в принадлежащие вам приёмники. Используйте ключи кэша задач Xec, включающие все объявленные входные данные. Ограничивайте кэширование результатов неизменяемыми запросами.

### Чего избегать ❌ {#donts-}

```typescript
// ❌ Don't create unnecessary processes
for (let i = 0; i < 1000; i++) {
  await $`echo ${i}`;  // 1000 processes!
}

// ❌ Don't buffer large outputs
const huge = await $`cat 10gb-file.txt`;  // OOM risk

// ❌ Don't ignore connection limits
const connections = [];
for (let i = 0; i < 100; i++) {
  connections.push($.ssh('server'));  // Too many connections
}

// ❌ Don't skip cleanup
const temp = await $`mktemp`;
// Missing cleanup
```

## Детали реализации {#implementation-details}

`ProcessPromise.cache()` реализован в следующих файлах:
- `packages/core/src/utils/cache.ts` — кэш результатов и генерация ключей
- `packages/core/src/core/process-context.ts` — подключение `.cache()` к `ProcessPromise`

Отдельного модуля пулинга ресурсов или профилирования нет — пулинг соединений находится в SSH-адаптере (смотрите [Повторное использование соединений](/ru/docs/core/execution-engine/performance/connection-reuse)), а профилирование остаётся на стороне вызывающего приложения, как показано выше.

## Смотрите также {#see-also}

- [Повторное использование соединений](/ru/docs/core/execution-engine/performance/connection-reuse)
- [Параллельное выполнение](/ru/docs/core/execution-engine/performance/parallel-execution)
- [Пулинг соединений](/ru/docs/core/execution-engine/features/connection-pooling)
- [Потоковая передача](/ru/docs/core/execution-engine/features/streaming)
