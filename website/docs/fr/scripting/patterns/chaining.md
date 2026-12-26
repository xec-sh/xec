---
title: "Modèles de chaînage"
description: "Composez les paramètres d'exécution, les pipelines et les transformations de résultats avec les API publiques de Xec"
slug: "/fr/docs/scripting/patterns/chaining"
locale: "fr"
canonicalId: "scripting/patterns/chaining"
canonicalSha256: "6c9c56e2267498e4"
---

# Modèles de chaînage de méthodes {#method-chaining-patterns}

Configurez une commande avant de la démarrer, attendez son résultat, puis transformez-le. Les
moteurs partagés propagent des valeurs par défaut à travers les commandes. Pipeline et Workflow
décrivent les dépendances entre les étapes.

## Chaînage de méthodes de base {#basic-method-chaining}

### Méthodes de chaîne de ProcessPromise {#processpromise-chain-methods}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`pnpm test`
  .cwd('./app')
  .env({ CI: 'true' })
  .timeout('2m')
  .quiet();
console.log(result.exitCode);
```

Chaque commande ne s'exécute qu'une fois. Attendre plusieurs fois la même `ProcessPromise` observe la
même exécution. Appliquez les modificateurs avant d'attendre, de lire `.spawned` ou de diriger son
résultat dans un tube.

### Chaînage conditionnel {#conditional-chaining}

```typescript
import { $ } from '@xec-sh/core';

const command = $`pnpm test`.timeout(process.env.CI ? '5m' : '2m');
if (process.env.CI) command.env({ CI: 'true' });
await command;
```

## Chaînes du modèle Builder {#builder-pattern-chains}

### Constructeur de commande {#command-builder}

Un moteur configuré avec `.cd()`, `.env()` et `.timeout()` fournit des valeurs par défaut
réutilisables. Les modificateurs par commande peuvent les surcharger.

```typescript
import { $ } from '@xec-sh/core';

const app = $.cd('./app').env({ NODE_ENV: 'test' }).timeout('2m');
await app`pnpm lint`;
await app`pnpm test`.timeout('5m');
```

### Constructeur de pipeline {#pipeline-builder}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('test', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'] })
  .run({}, { concurrency: 2 });

if (!result.success) throw new Error('Verification failed');
```

Pipeline valide les dépendances avant l'exécution. Son résultat inclut les étapes échouées, ignorées
et annulées. L'appelant doit inspecter `success` pour décider de poursuivre ou non.

## Chaînage fonctionnel {#functional-chaining}

### Composition de fonction pipe {#pipe-function-composition}

Transformez la sortie terminée à l'aide de fonctions typées ordinaires.

```typescript
import { $ } from '@xec-sh/core';

const branches = (await $`git branch --format=${'%(refname:short)'}`.lines())
  .map(branch => branch.trim())
  .filter(Boolean)
  .sort();
console.log(branches);
```

### Wrapper chaînable {#chainable-wrapper}

Utilisez le moteur public pour lier une fois un répertoire applicatif. Une petite fonction métier
peut renvoyer sa `ProcessPromise`, préservant ainsi `.timeout()`, `.signal()` et `.nothrow()` pour
les appelants.

```typescript
import { $ } from '@xec-sh/core';

function checkProject(directory: string) {
  return $.cd(directory)`pnpm typecheck`;
}
await checkProject('./app').timeout('2m');
```

## Modèles de chaîne complexes {#complex-chain-patterns}

### Chaînes avec branchement {#branching-chains}

```typescript
import { $ } from '@xec-sh/core';

const branch = await $`git branch --show-current`.text();
if (branch.trim() === 'main') {
  await $`pnpm test`;
} else {
  await $`pnpm typecheck`;
}
```

### Routeur de chaîne {#chain-router}

Validez un choix externe par rapport aux commandes autorisées par votre application. Gardez le texte
des scripts sous le contrôle de l'application.

```typescript
import { $ } from '@xec-sh/core';

const commands = new Map([
  ['test', 'pnpm test'],
  ['build', 'pnpm build'],
]);
const command = commands.get(process.argv[2] ?? 'test');
if (!command) throw new Error('Choose test or build');
await $.exec(command).timeout('5m');
```

## Modèles de chaîne asynchrones {#async-chain-patterns}

### Chaîne séquentielle {#sequential-chain}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

Le comportement par défaut d'une commande lève une erreur en cas d'échec. Une installation qui échoue
empêche donc l'instruction suivante de s'exécuter.

### Chaîne parallèle {#parallel-chain}

Soumettez les descriptions de commandes au planificateur afin qu'il contrôle le démarrage de chaque
commande.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(
  ['pnpm typecheck', 'pnpm lint', 'pnpm test'],
  { maxConcurrent: 2, timeout: 300_000 },
);
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

Une promesse déjà démarrée consomme des ressources avant que le planificateur ne la reçoive. Passez
des chaînes ou des objets `Command` lorsque la limite de concurrence doit contrôler la répartition.

## Chaînes de transformation {#transformation-chains}

### Chaîne de transformation de résultats {#result-transformer-chain}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git status --porcelain`.quiet();
const paths = result.stdout.split(/\r?\n/).filter(Boolean).map(line => line.slice(3));
console.log({ changedFiles: paths.length, paths });
```

`ProcessPromise.pipe()` transforme la sortie tamponnée d'une commande après sa complétion. La sortie
en direct utilise `.stdout()`, `.stderr()` ou l'itérateur de lignes asynchrone. Consultez le
[traitement de flux](./streaming.md).

## Exemple complet de chaînage {#complete-chaining-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('package')
  .env({ CI: 'true' })
  .step('install', { run: 'pnpm install --frozen-lockfile', timeout: 180_000 })
  .step('types', { run: 'pnpm typecheck', dependsOn: ['install'], timeout: 120_000 })
  .step('test', { run: 'pnpm test', dependsOn: ['install'], timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'], timeout: 180_000 })
  .run({}, {
    concurrency: 2,
    onEvent(event) {
      if (event.type === 'step-complete') console.log(event.step, event.result.success);
    },
  });

if (!result.success) process.exitCode = 1;
```
