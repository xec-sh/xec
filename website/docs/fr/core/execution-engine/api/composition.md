---
title: "Composition"
description: "Construire des workflows en composant des primitives d'exécution"
slug: "/fr/docs/core/execution-engine/api/composition"
locale: "fr"
canonicalId: "core/execution-engine/api/composition"
canonicalSha256: "938ff5fc2ee2c370"
---

# Composition {#composition}

La composition permet de construire des workflows d'exécution complexes en combinant des composants simples et réutilisables pour créer des schémas d'automatisation avancés.

## Vue d'ensemble {#overview}

Composez des contextes de cible typés, des commandes paresseuses (lazy), des pipes et des lots parallèles bornés. Réutilisez les tâches Xec pour les workflows comportant des dépendances. Chaque exemple ci-dessous définit ses propres entrées requises.

## Composition de fonctions {#function-composition}

### Composition de base {#basic-composition}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function production(engine: CallableExecutionEngine) {
  return engine.env({ NODE_ENV: 'production' }).timeout('2m');
}
await production($)`pnpm build`;
```

### Fabriques de commandes {#command-factories}

```typescript
// Create reusable command factories
function createBuildCommand(env: string) {
  return $`npm run build`
    .env({ NODE_ENV: env })
    .timeout(60000)
    .cwd('/app');
}

// Use factories
await createBuildCommand('production');
await createBuildCommand('staging');

// Parameterized factories
function createDeployCommand(options: {
  environment: string;
  region: string;
  version: string;
}) {
  return $`deploy.sh`
    .env({
      ENVIRONMENT: options.environment,
      AWS_REGION: options.region,
      VERSION: options.version
    })
    .timeout(300000);
}
```

## Composition de pipelines {#pipeline-composition}

### Pipelines linéaires {#linear-pipelines}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(input: string) {
  let pipeline: ProcessPromise = $.with({ stdin: input })`jq '.items[] | select(.active)'`;
  pipeline = pipeline.pipe($`jq -s length`);
  return pipeline.json<number>();
}

console.log(await runPipeline(JSON.stringify({ items: [{ active: true }] })));
```

### Pipelines avec embranchement {#branching-pipelines}

```typescript
import { $ } from '@xec-sh/core';

const input = JSON.stringify({ items: [1, 2, 3] });
const [formatted, count] = await Promise.all([
  $.with({ stdin: input })`jq .`.text(),
  $.with({ stdin: input })`jq '.items | length'`.json<number>(),
]);
console.log(formatted, count);
```

## Composition parallèle {#parallel-composition}

### Exécution concurrente {#concurrent-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const servers = ['web-1.example.com', 'web-2.example.com'];
const probes = servers.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow());
const outcomes = await parallel(probes, { maxConcurrent: 3 });
outcomes.results.forEach((result, index) => console.log(servers[index], result));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Service checks failed');
```

### Fan-out / Fan-in {#fan-outfan-in}

```typescript
import { $, parallel, type ProcessPromise } from '@xec-sh/core';

async function sumBatches(values: number[]) {
  const batches: ProcessPromise[] = [];
  for (let offset = 0; offset < values.length; offset += 10) {
    batches.push($.with({ stdin: JSON.stringify(values.slice(offset, offset + 10)) })`jq add`);
  }
  const outcomes = await parallel(batches, { maxConcurrent: 4 });
  if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Batch failed');
  return outcomes.succeeded.reduce((total, result) => total + result.json<number>(), 0);
}

console.log(await sumBatches([1, 2, 3]));
```

## Composition séquentielle {#sequential-composition}

### Opérations ordonnées {#ordered-operations}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

### Opérations dépendantes {#dependent-operations}

```typescript
import { $ } from '@xec-sh/core';

const revision = (await $`git rev-parse HEAD`.text()).trim();
await $`pnpm build`.env({ SOURCE_REVISION: revision });
await $`pnpm test`;
```

## Composition conditionnelle {#conditional-composition}

### Embranchement à l'exécution {#runtime-branching}

```typescript
import { $ } from '@xec-sh/core';

async function check(options: { build: boolean; integration: boolean }) {
  if (options.build) await $`pnpm build`;
  await $`pnpm test:unit`;
  if (options.integration) await $`pnpm test:integration`;
}
await check({ build: true, integration: process.env.CI === 'true' });
```

### Patron Stratégie {#strategy-pattern}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type Target = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;
const inspect = (target: Target) => target`node --version`.text();

console.log(await inspect($.local()));
console.log(await inspect($.ssh({ host: 'worker.example.com', username: 'deploy' })));
console.log(await inspect($.docker('worker')));
```

## Compositions d'ordre supérieur {#higher-order-compositions}

### Décorateurs de commandes {#command-decorators}

```typescript
import { $ } from '@xec-sh/core';

async function measure<T>(name: string, command: PromiseLike<T>): Promise<T> {
  const started = performance.now();
  try {
    return await command;
  } finally {
    console.log(name, performance.now() - started);
  }
}
await measure('build', $`pnpm build`);
```

### Composition monadique {#monadic-composition}

```typescript
import { $ } from '@xec-sh/core';

const config = await $`cat config.json`.json<{ database: { host: string } }>();
console.log(config.database.host);
```

La méthode de sortie renvoie une promesse qui se compose avec `then`, `catch` et `finally`. Un type JSON générique décrit la structure attendue. Validez les données provenant de sources non fiables avant de les utiliser.

## Composition de workflows {#workflow-composition}

### Workflows complexes {#complex-workflows}

```yaml
tasks:
  install:
    command: pnpm install --frozen-lockfile
  build:
    dependsOn: [install]
    command: pnpm build
  test:
    dependsOn: [build]
    command: pnpm test
  check:
    dependsOn: [test]
    command: pnpm lint
```

## Bonnes pratiques {#best-practices}

### À faire ✅ {#dos-}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configureBuild(engine: CallableExecutionEngine, cwd: string) {
  return engine.cd(cwd).env({ NODE_ENV: 'production' }).timeout('2m');
}

await configureBuild($, '/srv/app')`pnpm build`;
```

### À éviter ❌ {#donts-}

Conservez l'ordonnancement des dépendances dans les tâches Xec et les transformations de données dans de petites fonctions typées. Préservez les échecs de commande et identifiez l'opération en erreur. Répéter un déploiement après un résultat de transport inconnu impose de vérifier son état réel.

## Détails d'implémentation {#implementation-details}

La configuration des commandes, l'exécution des pipelines et la gestion des résultats sont implémentées par le moteur principal. L'ordonnancement des dépendances relève des tâches Xec. Exécutez le graphe de tâches ci-dessus avec `xec run check`.

## Voir aussi {#see-also}

- [API d'exécution](/fr/docs/core/execution-engine/api/execution-api)
- [Chaînage](/fr/docs/core/execution-engine/api/chaining)
- [Exécution parallèle](/fr/docs/core/execution-engine/performance/parallel-execution)
- [Gestion des erreurs](/fr/docs/core/execution-engine/features/error-handling)
