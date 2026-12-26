---
title: "Otimização de Desempenho"
description: "Cache, uso de recursos e desempenho de execução"
slug: "/pt-br/docs/core/execution-engine/performance/optimization"
locale: "pt-br"
canonicalId: "core/execution-engine/performance/optimization"
canonicalSha256: "54ce636373ddb949"
---

# Otimização de Desempenho {#performance-optimization}

Otimização do desempenho de execução no Xec por meio de cache, uso eficiente de recursos e padrões estratégicos de execução de comandos.

## Visão geral {#overview}

Meça a duração dos comandos e o uso de recursos antes de ajustar configurações. O Xec oferece execução preguiçosa (*lazy*), lotes paralelos limitados, pool de conexões de destino, cache de resultados por comando e agendamento de dependências no nível de tarefas. Use esses mecanismos para manter fluxos de trabalho enxutos e observáveis.

## Cache de comandos {#command-caching}

### Cache de resultados {#result-caching}

Não há um método de cache no nível do motor nem no nível de `$`. O cache é feito por comando, encadeado na `ProcessPromise` antes de aguardá-la:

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

A chave de cache normalmente cobre o texto do comando, `cwd`, `env` e destino (host, contêiner, pod, etc.) para que dois hosts diferentes nunca compartilhem um resultado em cache; `key` substitui essa chave diretamente. `invalidateOn: string[]` define padrões no estilo glob comparados com outras chaves de cache para removê-las em uma execução bem-sucedida.

### Cache condicional {#conditional-caching}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let query: ProcessPromise = $`git show HEAD:package.json`;
if (process.env.CACHE_IMMUTABLE_INPUTS === '1') {
  const revision = (await $`git rev-parse HEAD`.text()).trim();
  query = $`git show ${`${revision}:package.json`}`.cache({ ttl: 60_000 });
}
console.log(await query.json());
```

## Pool de recursos {#resource-pooling}

### Pool de processos {#process-pooling}

Limite o número de processos independentes com `parallel`. Um processo de shell possui estado e limites de conclusão de comandos, portanto mantenha o ciclo de vida de cada comando explícito.

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
if (results.failed.length) throw new AggregateError(results.failed, 'Tool checks failed');
```

### Pool de conexões {#connection-pooling}

Conexões SSH são agrupadas em pool automaticamente — não há um objeto de pool para criar ou drenar. O reuso ocorre ao chamar `$.ssh(...)` repetidamente com o mesmo destino; o tamanho do pool e o tempo limite de inatividade são configurações globais do adaptador. Consulte [Reuso de Conexões](/pt-br/docs/core/execution-engine/performance/connection-reuse) para ver o formato completo da configuração:

```typescript
const server1 = $.ssh({ host: 'server1', username: 'deploy' });
const server2 = $.ssh({ host: 'server2', username: 'deploy' });

await server1`command`;
await server2`command`;
```

## Operações em lote {#batch-operations}

### Agrupamento de comandos em lote {#command-batching}

```typescript
import { $ } from '@xec-sh/core';

const script = 'set -eu\npnpm install --frozen-lockfile\npnpm build\npnpm test\n';
const remote = $.ssh({ host: 'build.example.com', username: 'build' }).cd('/srv/project');
await remote.with({ stdin: script })`sh -s`;
```

### Agrupamento de operações de arquivo em lote {#file-operation-batching}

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

## Avaliação preguiçosa {#lazy-evaluation}

### Execução adiada {#deferred-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const checks = [$`node --version`, $`git --version`];
// Constructing a command leaves it pending until it is awaited or started.
const outcomes = await parallel(checks, { maxConcurrent: 2 });
console.log(outcomes.duration);
```

### Avaliação condicional {#conditional-evaluation}

```typescript
import { $ } from '@xec-sh/core';

if (process.env.RUN_TESTS === 'true') await $`pnpm test`;
await $`pnpm build`;
```

## Gerenciamento de memória {#memory-management}

### Streaming de grandes volumes de dados {#streaming-large-data}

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

### Limpeza de recursos {#resource-cleanup}

```typescript
import { $ } from '@xec-sh/core';

await $.withTempDir(async directory => {
  await $.writeFile(`${directory}/input.txt`, 'temporary input');
  await $`wc -c ${`${directory}/input.txt`}`;
});
```

## Criação de perfis e monitoramento {#profiling-and-monitoring}

### Criação de perfis de desempenho {#performance-profiling}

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

### Monitoramento de recursos {#resource-monitoring}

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

## Estratégias de otimização {#optimization-strategies}

### Paralelo vs. sequencial {#parallel-vs-sequential}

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

## Boas práticas {#best-practices}

### O que fazer ✅ {#dos-}

Meça por meio de eventos de comando, limite a concorrência com `parallel`, reutilize contextos de destino e faça streaming de saídas grandes para destinos próprios. Use chaves de cache de tarefas do Xec que incluam todas as entradas declaradas. Restrinja o cache de resultados a consultas imutáveis.

### O que evitar ❌ {#donts-}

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

## Detalhes de implementação {#implementation-details}

`ProcessPromise.cache()` é implementado em:
- `packages/core/src/utils/cache.ts` - o cache de resultados e a geração de chaves
- `packages/core/src/core/process-context.ts` - onde `.cache()` é conectado à `ProcessPromise`

Não há um módulo dedicado para pool de recursos ou criação de perfis — o pool de conexões reside no adaptador SSH (consulte [Reuso de Conexões](/pt-br/docs/core/execution-engine/performance/connection-reuse)), e a criação de perfis fica a cargo da aplicação hospedeira, conforme mostrado acima.

## Veja também {#see-also}

- [Reuso de Conexões](/pt-br/docs/core/execution-engine/performance/connection-reuse)
- [Execução Paralela](/pt-br/docs/core/execution-engine/performance/parallel-execution)
- [Pool de Conexões](/pt-br/docs/core/execution-engine/features/connection-pooling)
- [Streaming](/pt-br/docs/core/execution-engine/features/streaming)
