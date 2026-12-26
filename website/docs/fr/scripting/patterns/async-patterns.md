---
title: "Modèles asynchrones"
description: "Concurrence, annulation et ordonnancement des dépendances avec Xec"
slug: "/fr/docs/scripting/patterns/async-patterns"
locale: "fr"
canonicalId: "scripting/patterns/async-patterns"
canonicalSha256: "2510fa2d4ac9b151"
---

# Modèles asynchrones pour l'exécution de commandes {#async-patterns-for-command-execution}

Les commandes Xec sont attendables avec `await`. Utilisez le moteur d'exécution pour la propriété des processus et les API de promesses standard pour coordonner leurs résultats.

## Exécution séquentielle vs parallèle {#sequential-vs-parallel-execution}

### Exécution séquentielle {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
```

### Exécution parallèle {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm lint', 'pnpm typecheck'], {
  maxConcurrent: 2,
  timeout: 120_000,
});
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

### Exécution mixte séquentielle et parallèle {#mixed-sequential-and-parallel}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .step('install', { run: 'pnpm install --frozen-lockfile' })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['test', 'lint'] })
  .run({}, { concurrency: 2 });
if (!result.success) process.exitCode = 1;
```

## Modèles de contrôle des promesses {#promise-control-patterns}

### Promise.allSettled pour une exécution résiliente {#promiseallsettled-for-resilient-execution}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const outcomes = await Promise.allSettled(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`));
for (const [index, outcome] of outcomes.entries()) {
  if (outcome.status === 'fulfilled') console.log(hosts[index], outcome.value.stdout);
  else console.error(hosts[index], outcome.reason);
}
if (outcomes.some(outcome => outcome.status === 'rejected')) process.exitCode = 1;
```

Cela attend la fin de chaque opération soumise. Avec `.nothrow()`, inspectez également `result.ok`, car une promesse tenue peut contenir un code de sortie en échec.

### Promise.race pour les délais d'expiration {#promiserace-for-timeouts}

Donnez à la commande son échéance via `.timeout()`. Un minuteur mis en course contre une commande ne résout que la promesse externe et laisse la commande s'exécuter.

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`.timeout('2m');
```

### Promise.any pour les serveurs de secours {#promiseany-for-fallback-servers}

Une lecture peut interroger des points de terminaison redondants. Annulez et attendez les tentatives restantes après le premier résultat réussi. N'utilisez ce modèle que lorsque les requêtes peuvent s'exécuter simultanément en toute sécurité.

```typescript
const endpoints = ['https://a.example.com/health', 'https://b.example.com/health'];
const controller = new AbortController();
const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
const requests = endpoints.map(async endpoint => {
  const response = await fetch(endpoint, { signal });
  if (!response.ok) throw new Error(`${endpoint} returned ${response.status}`);
  return response.text();
});
try {
  console.log(await Promise.any(requests));
} finally {
  controller.abort();
  await Promise.allSettled(requests);
}
```

## Contrôle de la concurrence {#concurrency-control}

### Parallélisme limité {#limited-parallelism}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const commands = hosts.map(host => ({
  command: 'uptime',
  adapter: 'ssh' as const,
  adapterOptions: { type: 'ssh' as const, host, username: 'deploy' },
}));
const result = await $.parallel.settled(commands, { maxConcurrent: 2, timeout: 30_000 });
if (result.failed.length) throw new AggregateError(result.failed, 'Host checks failed');
```

### Traitement par lots {#batch-processing}

Utilisez `maxConcurrent` pour une file de travail glissante. Une barrière de lot est utile lorsque le groupe suivant dépend du résultat complet du groupe courant. Attendez et inspectez ce résultat avant de soumettre un autre groupe.

## Itérateurs et générateurs asynchrones {#async-iterators-and-generators}

### Générateur asynchrone pour le streaming des résultats {#async-generator-for-streaming-results}

```typescript
import { $ } from '@xec-sh/core';

async function* inspectHosts(hosts: string[]) {
  for (const host of hosts) {
    const result = await $.ssh(`deploy@${host}`)`uptime`.timeout('30s').nothrow();
    yield { host, result };
  }
}
for await (const { host, result } of inspectHosts(['web1.example.com'])) {
  console.log(host, result.ok);
}
```

### Itérateur asynchrone pour les mises à jour de progression {#async-iterator-for-progress-updates}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`pnpm build`.timeout('5m')) {
  console.log(line);
}
```

L'itérateur émet des lignes de sortie complètes. Les exceptions provenant de la commande continuent de se propager au consommateur.

## Modèles asynchrones événementiels {#event-driven-async-patterns}

### Émetteur d'événements pour les opérations longues {#event-emitter-for-long-operations}

Pipeline fournit des événements typés de démarrage, de sortie et d'achèvement. Utilisez son observateur pour suivre l'avancement des tâches. Si un observateur échoue, Pipeline annule l'exécution et rejette la promesse.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('build')
  .step('build', { run: 'pnpm build', timeout: 300_000 })
  .run({}, {
    onEvent(event) {
      if (event.type === 'step-output') process.stdout.write(event.text);
    },
  });
if (!result.success) process.exitCode = 1;
```

## Gestion des files d'attente {#queue-management}

### File prioritaire {#priority-queue}

Pour une liste finie de tâches, triez les descriptions de commandes par priorité avant de les soumettre à `$.parallel`. L'ordonnanceur préserve l'ordre de distribution dans la limite de concurrence. Reprioriser des tâches déjà en cours d'exécution nécessite un ordonnancement spécifique à l'application.

## Modèles de coordination asynchrone {#async-coordination-patterns}

### Sémaphore pour la limitation de ressources {#semaphore-for-resource-limiting}

Partagez un ordonnanceur pour les tâches en concurrence sur une même ressource. Des appels distincts à `$.parallel` ont des limites indépendantes. Une section critique inter-processus peut utiliser l'utilitaire `withFileLock` appuyé sur le noyau dans [Ops](../../ops/index.md).

### Synchronisation par barrière {#barrier-synchronization}

Une étape Pipeline comportant plusieurs entrées `dependsOn` devient éligible une fois que toutes ces dépendances se sont terminées avec succès. Un échec ignore les tâches dépendantes et reste visible dans le résultat final.

## Pipelines asynchrones {#async-pipelines}

### Générateur de pipeline {#pipeline-builder}

Utilisez [Pipeline](../../ops/pipeline.md) pour les graphes de commandes et [Workflow](../../ops/workflow.md) pour les tâches échangeant des données applicatives typées. Tous deux valident les dépendances avant l'exécution. Les fonctions de rappel doivent observer leur signal d'annulation.

## Traitement asynchrone des flux {#async-stream-processing}

### Flux de transformation pour la sortie de commande {#transform-stream-for-command-output}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';

await $`pnpm build`
  .timeout('5m')
  .stdout(createWriteStream('build.log', { mode: 0o600 }))
  .stderr(process.stderr);
```

L'adaptateur local observe la contre-pression en écriture et l'achèvement. Voir [diffusion en flux](./streaming.md) pour les transformations par ligne et l'annulation.

## Exemple complet de workflow asynchrone {#complete-async-workflow-example}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('verify')
  .task('revision', async ctx => (await ctx.exec`git rev-parse HEAD`).stdout.trim())
  .task('test', async ctx => {
    ctx.log(`Testing ${String(ctx.taskOutput('revision'))}`);
    return ctx.exec`pnpm test`;
  }, { dependsOn: ['revision'], timeout: 300_000 })
  .run();
if (!result.success) process.exitCode = 1;
```
