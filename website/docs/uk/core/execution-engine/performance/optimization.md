---
title: "Оптимізація продуктивності"
description: "Кешування, використання ресурсів і продуктивність виконання"
slug: "/uk/docs/core/execution-engine/performance/optimization"
locale: "uk"
canonicalId: "core/execution-engine/performance/optimization"
canonicalSha256: "54ce636373ddb949"
---

# Оптимізація продуктивності {#performance-optimization}

Оптимізація продуктивності виконання Xec за допомогою кешування, ефективного використання ресурсів і продуманих патернів виконання команд.

## Огляд {#overview}

Вимірюйте тривалість команд і використання ресурсів перед налаштуванням. Xec надає ліниве виконання, обмежені паралельні пакети, пулінг з'єднань із цілями, кешування результатів на рівні окремої команди та планування залежностей на рівні завдань. Використовуйте ці механізми, щоб робочі процеси залишалися компактними та спостережуваними.

## Кешування команд {#command-caching}

### Кешування результатів {#result-caching}

На рівні рушія чи `$` методу кешування немає. Кешування виконується для кожної окремої команди та додається в ланцюжок до `ProcessPromise` перед `await`:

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

Ключ кешу зазвичай охоплює текст команди, `cwd`, `env` і ціль (хост, контейнер, под тощо), щоб два різні хости ніколи не ділили кешований результат; параметр `key` повністю перевизначає його. `invalidateOn: string[]` задає шаблони в стилі glob, які зіставляються з іншими ключами кешу для витіснення в разі успішного виконання.

### Умовне кешування {#conditional-caching}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let query: ProcessPromise = $`git show HEAD:package.json`;
if (process.env.CACHE_IMMUTABLE_INPUTS === '1') {
  const revision = (await $`git rev-parse HEAD`.text()).trim();
  query = $`git show ${`${revision}:package.json`}`.cache({ ttl: 60_000 });
}
console.log(await query.json());
```

## Пулінг ресурсів {#resource-pooling}

### Пулінг процесів {#process-pooling}

Обмежуйте кількість незалежних процесів за допомогою `parallel`. Процес оболонки має стан і межі завершення команд, тому життєвий цикл кожної команди має залишатися явним.

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
if (results.failed.length) throw new AggregateError(results.failed, 'Tool checks failed');
```

### Пулінг з'єднань {#connection-pooling}

SSH-з'єднання об'єднуються в пул автоматично — створювати чи очищати об'єкт пулу не потрібно. Повторне використання відбувається завдяки неодноразовим викликам `$.ssh(...)` із тією самою ціллю; розмір пулу та час очікування простою задаються на рівні адаптера. Повну структуру конфігурації див. у розділі [Повторне використання з'єднань](/uk/docs/core/execution-engine/performance/connection-reuse):

```typescript
const server1 = $.ssh({ host: 'server1', username: 'deploy' });
const server2 = $.ssh({ host: 'server2', username: 'deploy' });

await server1`command`;
await server2`command`;
```

## Пакетні операції {#batch-operations}

### Пакетування команд {#command-batching}

```typescript
import { $ } from '@xec-sh/core';

const script = 'set -eu\npnpm install --frozen-lockfile\npnpm build\npnpm test\n';
const remote = $.ssh({ host: 'build.example.com', username: 'build' }).cd('/srv/project');
await remote.with({ stdin: script })`sh -s`;
```

### Пакетування файлових операцій {#file-operation-batching}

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

## Ліниве обчислення {#lazy-evaluation}

### Відкладене виконання {#deferred-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const checks = [$`node --version`, $`git --version`];
// Constructing a command leaves it pending until it is awaited or started.
const outcomes = await parallel(checks, { maxConcurrent: 2 });
console.log(outcomes.duration);
```

### Умовне обчислення {#conditional-evaluation}

```typescript
import { $ } from '@xec-sh/core';

if (process.env.RUN_TESTS === 'true') await $`pnpm test`;
await $`pnpm build`;
```

## Управління пам'яттю {#memory-management}

### Потокова передача великих даних {#streaming-large-data}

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

### Очищення ресурсів {#resource-cleanup}

```typescript
import { $ } from '@xec-sh/core';

await $.withTempDir(async directory => {
  await $.writeFile(`${directory}/input.txt`, 'temporary input');
  await $`wc -c ${`${directory}/input.txt`}`;
});
```

## Профілювання та моніторинг {#profiling-and-monitoring}

### Профілювання продуктивності {#performance-profiling}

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

### Моніторинг ресурсів {#resource-monitoring}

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

## Стратегії оптимізації {#optimization-strategies}

### Паралельне чи послідовне виконання {#parallel-vs-sequential}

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

## Найкращі практики {#best-practices}

### Що варто робити ✅ {#dos-}

Вимірюйте через події команд, обмежуйте конкурентність за допомогою `parallel`, повторно використовуйте контексти цілей і спрямовуйте потокове виведення великих обсягів даних до власних призначень. Використовуйте ключі кешу завдань Xec, що охоплюють усі оголошені вхідні дані. Застосовуйте кешування результатів лише для незмінних запитів.

### Чого варто уникати ❌ {#donts-}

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

## Деталі реалізації {#implementation-details}

`ProcessPromise.cache()` реалізовано в:
- `packages/core/src/utils/cache.ts` — кеш результатів і генерація ключів
- `packages/core/src/core/process-context.ts` — підключення `.cache()` до `ProcessPromise`

Окремого модуля пулінгу ресурсів чи профілювання немає — пулінг з'єднань реалізовано в SSH-адаптері (див. [Повторне використання з'єднань](/uk/docs/core/execution-engine/performance/connection-reuse)), а профілювання залишається за хост-застосунком, як показано вище.

## Дивіться також {#see-also}

- [Повторне використання з'єднань](/uk/docs/core/execution-engine/performance/connection-reuse)
- [Паралельне виконання](/uk/docs/core/execution-engine/performance/parallel-execution)
- [Пулінг з'єднань](/uk/docs/core/execution-engine/features/connection-pooling)
- [Потокова передача](/uk/docs/core/execution-engine/features/streaming)
