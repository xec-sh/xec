---
title: "Optimisation des performances"
description: "Mise en cache, utilisation des ressources et performances d'exécution"
slug: "/fr/docs/core/execution-engine/performance/optimization"
locale: "fr"
canonicalId: "core/execution-engine/performance/optimization"
canonicalSha256: "54ce636373ddb949"
---

# Optimisation des performances {#performance-optimization}

Optimiser les performances d'exécution de Xec grâce à la mise en cache, à une utilisation efficace des ressources et à des schémas d'exécution de commandes stratégiques.

## Vue d'ensemble {#overview}

Mesurez la durée des commandes et l'utilisation des ressources avant d'optimiser. Xec fournit une exécution paresseuse (lazy), des lots parallèles bornés, un pooling de connexions par cible, une mise en cache des résultats par commande et une planification des dépendances au niveau des tâches. Utilisez ces mécanismes pour garder des workflows compacts et observables.

## Mise en cache des commandes {#command-caching}

### Mise en cache des résultats {#result-caching}

Il n'existe pas de méthode de cache au niveau du moteur ni de `$`. La mise en cache s'applique par commande, chaînée sur la `ProcessPromise` avant d'en attendre la résolution :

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

La clé de cache couvre normalement le texte de la commande, le répertoire courant (cwd), l'environnement (env) et la cible (hôte, conteneur, pod, etc.) afin que deux hôtes différents ne partagent jamais un résultat mis en cache ; `key` la remplace complètement. `invalidateOn: string[]` indique des motifs de type glob comparés aux autres clés de cache à évincer en cas d'exécution réussie.

### Mise en cache conditionnelle {#conditional-caching}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let query: ProcessPromise = $`git show HEAD:package.json`;
if (process.env.CACHE_IMMUTABLE_INPUTS === '1') {
  const revision = (await $`git rev-parse HEAD`.text()).trim();
  query = $`git show ${`${revision}:package.json`}`.cache({ ttl: 60_000 });
}
console.log(await query.json());
```

## Pooling de ressources {#resource-pooling}

### Pooling de processus {#process-pooling}

Bornez le nombre de processus indépendants avec `parallel`. Un processus shell possède un état et des frontières de fin de commande ; gardez donc le cycle de vie de chaque commande explicite.

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
if (results.failed.length) throw new AggregateError(results.failed, 'Tool checks failed');
```

### Pooling de connexions {#connection-pooling}

Les connexions SSH sont mises en pool automatiquement — il n'y a aucun objet de pool à créer ni à vider. La réutilisation provient d'appels répétés à `$.ssh(...)` vers la même cible ; la taille du pool et le délai d'inactivité sont des paramètres au niveau de l'adaptateur. Consultez [Réutilisation des connexions](/fr/docs/core/execution-engine/performance/connection-reuse) pour la structure complète de configuration :

```typescript
const server1 = $.ssh({ host: 'server1', username: 'deploy' });
const server2 = $.ssh({ host: 'server2', username: 'deploy' });

await server1`command`;
await server2`command`;
```

## Opérations par lots {#batch-operations}

### Regroupement de commandes {#command-batching}

```typescript
import { $ } from '@xec-sh/core';

const script = 'set -eu\npnpm install --frozen-lockfile\npnpm build\npnpm test\n';
const remote = $.ssh({ host: 'build.example.com', username: 'build' }).cd('/srv/project');
await remote.with({ stdin: script })`sh -s`;
```

### Regroupement d'opérations sur fichiers {#file-operation-batching}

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

## Évaluation paresseuse {#lazy-evaluation}

### Exécution différée {#deferred-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const checks = [$`node --version`, $`git --version`];
// Constructing a command leaves it pending until it is awaited or started.
const outcomes = await parallel(checks, { maxConcurrent: 2 });
console.log(outcomes.duration);
```

### Évaluation conditionnelle {#conditional-evaluation}

```typescript
import { $ } from '@xec-sh/core';

if (process.env.RUN_TESTS === 'true') await $`pnpm test`;
await $`pnpm build`;
```

## Gestion de la mémoire {#memory-management}

### Diffusion en streaming de données volumineuses {#streaming-large-data}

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

### Nettoyage des ressources {#resource-cleanup}

```typescript
import { $ } from '@xec-sh/core';

await $.withTempDir(async directory => {
  await $.writeFile(`${directory}/input.txt`, 'temporary input');
  await $`wc -c ${`${directory}/input.txt`}`;
});
```

## Profilage et surveillance {#profiling-and-monitoring}

### Profilage des performances {#performance-profiling}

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

### Surveillance des ressources {#resource-monitoring}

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

## Stratégies d'optimisation {#optimization-strategies}

### Parallèle vs Séquentiel {#parallel-vs-sequential}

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

## Bonnes pratiques {#best-practices}

### À faire ✅ {#dos-}

Mesurez via les événements de commande, bornez la concurrence avec `parallel`, réutilisez les contextes de cible et diffusez les sorties volumineuses vers des destinations dont vous maîtrisez la propriété. Utilisez des clés de cache de tâche Xec qui incluent toutes les entrées déclarées. Limitez la mise en cache des résultats aux requêtes immuables.

### À éviter ❌ {#donts-}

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

## Détails d'implémentation {#implementation-details}

`ProcessPromise.cache()` est implémenté dans :
- `packages/core/src/utils/cache.ts` - le cache de résultats et la génération des clés
- `packages/core/src/core/process-context.ts` - où `.cache()` est branché sur `ProcessPromise`

Il n'existe pas de module dédié au pooling de ressources ou au profilage — le pooling de connexions réside dans l'adaptateur SSH (voir [Réutilisation des connexions](/fr/docs/core/execution-engine/performance/connection-reuse)), et le profilage est laissé à la charge de l'application hôte, comme illustré ci-dessus.

## Voir aussi {#see-also}

- [Réutilisation des connexions](/fr/docs/core/execution-engine/performance/connection-reuse)
- [Exécution parallèle](/fr/docs/core/execution-engine/performance/parallel-execution)
- [Pooling de connexions](/fr/docs/core/execution-engine/features/connection-pooling)
- [Streaming](/fr/docs/core/execution-engine/features/streaming)
