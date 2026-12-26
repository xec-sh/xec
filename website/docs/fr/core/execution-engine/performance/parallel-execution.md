---
title: "Exécution parallèle"
description: "Exécution simultanée de commandes sur plusieurs environnements"
slug: "/fr/docs/core/execution-engine/performance/parallel-execution"
locale: "fr"
canonicalId: "core/execution-engine/performance/parallel-execution"
canonicalSha256: "a07d151fad8238d0"
---

# Exécution parallèle {#parallel-execution}

Exécutez des commandes simultanément sur plusieurs environnements, en maximisant le débit et en réduisant le temps d'exécution total.

## Aperçu {#overview}

L'exécution parallèle (`packages/core/src/utils/parallel.ts`) offre :

- **Exécution simultanée de commandes** sur différents environnements
- **Limitation de la concurrence** pour éviter l'épuisement des ressources
- **Agrégation des résultats** avec gestion des erreurs
- **Suivi de progression** pour les opérations de longue durée

## L'API réelle {#the-real-api}

`parallel(commands, options)` exécute des commandes paresseuses avec une limite de concurrence et retourne les tableaux ordonnés `results`, `succeeded`, `failed` ainsi que la durée écoulée `duration`. Un résultat terminé par signal ou avec un code de sortie non nul entre dans `failed`, y compris lorsque `.nothrow()` est activé. Une commande rejetée entre dans `failed` en tant qu'erreur.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
console.log(outcomes.results);
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Tool checks failed');
```

`$.parallel` propose `all`, `settled`, `race`, `map`, `filter`, `some` et `every`. Les fonctions de rappel de `map` et `filter` retournent une commande. `$.batch` accepte `concurrency` et `onProgress`.

## Exécution parallèle de base {#basic-parallel-execution}

### Modèle Promise.all {#promiseall-pattern}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.all([$`node --version`, $`git --version`]);
console.log(results.map(result => result.stdout.trim()));
```

`ProcessPromise` est un thenable paresseux accepté par les combinateurs de promesses natifs. `Promise.all` rejette dès qu'une entrée échoue tandis que les autres commandes peuvent continuer à s'exécuter.

### Promise.allSettled pour la résilience {#promiseallsettled-for-resilience}

```typescript
// Continue even if some fail
const results = await Promise.allSettled([
  $`risky-command1`,
  $`risky-command2`,
  $`risky-command3`
]);

// Separate successes and failures
const successes = results
  .filter(r => r.status === 'fulfilled')
  .map(r => r.value);

const failures = results
  .filter(r => r.status === 'rejected')
  .map(r => r.reason);

console.log(`${successes.length} succeeded, ${failures.length} failed`);
```

`parallel()` et `$.parallel.settled()` ci-dessus fournissent cette même séparation `succeeded`/`failed` sans l'étape de déballage de `Promise.allSettled`.

## Contrôle de la concurrence {#concurrency-control}

### Limiter le parallélisme {#limiting-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json', 'pnpm-lock.yaml'];
const outcomes = await parallel(files.map(file => $`wc -c ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
```

`maxConcurrent` doit être un entier sûr positif ou `Infinity` ; une limite invalide rejette avant l'exécution. `maxConcurrency` en est un alias. Le même ordonnanceur et la même limite s'appliquent à `filter` et `some` ; tous deux attendent la fin des tâches démarrées avant de retourner.

`timeout` est une échéance par commande en millisecondes (`0` la désactive). Elle se combine avec le signal d'annulation existant de la commande et la portée `within()` englobante. Gardez les entrées `ProcessPromise` paresseuses afin que l'ordonnanceur puisse appliquer sa limite et son échéance avant l'exécution. Une commande démarrée explicitement ailleurs possède déjà sa propre durée de vie d'exécution.

## Modèle Map-Reduce {#map-reduce-pattern}

### Map parallèle {#parallel-map}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await $.parallel.map(files, file => $`wc -c ${file}`, { maxConcurrent: 2 });
console.log(outcomes);
```

### Reduce avec parallélisme {#reduce-with-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await parallel(files.map(file => $`wc -c < ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
const total = outcomes.succeeded.reduce((bytes, result) => bytes + Number(result.stdout.trim()), 0);
console.log(total);
```

## Suivi de progression {#progress-tracking}

```typescript
import { $ } from '@xec-sh/core';

const checks = ['node --version', 'git --version'];
const outcomes = await $.batch(checks, {
  concurrency: 2,
  onProgress: (completed, total, succeeded, failed) => {
    console.log(`${completed}/${total}, ${succeeded} succeeded, ${failed} failed`);
  },
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Checks failed');
```

## Gestion des erreurs en parallèle {#error-handling-in-parallel}

### Gestion des échecs partiels {#partial-failure-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1.example.com', 'web-2.example.com'];
const outcomes = await parallel(
  hosts.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 },
);
outcomes.results.forEach((outcome, index) => console.log(hosts[index], outcome));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Some services are unavailable');
```

### Arrêt rapide vs tolérance aux pannes {#fast-fail-vs-fail-safe}

Avec une concurrence finie, `stopOnError: true` arrête de planifier de nouvelles tâches après un échec observé. Les commandes déjà démarrées se terminent. `stopOnError: false` est le comportement par défaut et collecte tous les résultats. Une concurrence illimitée soumet toutes les commandes avant d'observer les résultats ; utilisez donc une limite finie lorsque l'arrêt des tâches suivantes importe.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`pnpm test:unit`, $`pnpm test:integration`], {
  maxConcurrent: 1,
  stopOnError: true,
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test sequence stopped');
```

## Bonnes pratiques {#best-practices}

### À faire ✅ {#dos-}

Gardez les commandes paresseuses jusqu'à ce que le limiteur les planifie. Choisissez une limite adaptée aux ressources cibles, conservez la correspondance entrée-résultat et signalez tous les échecs observés. Utilisez les dépendances de tâches pour les opérations qui exigent un ordre précis.

### À éviter ❌ {#donts-}

Évitez de démarrer toutes les commandes avant de les passer au limiteur. Une promesse en échec n'annule pas les opérations sœurs. Inspectez l'état des mutations déjà démarrées avant de relancer un lot.

## Détails d'implémentation {#implementation-details}

L'exécution parallèle est implémentée dans :
- `packages/core/src/utils/parallel.ts` - `parallel()`, `ParallelEngine` (`$.parallel`)
- `packages/core/src/utils/parallel-default.ts` - l'export autonome `parallel()` lié au `$` par défaut
- `packages/core/src/utils/retry-adapter.ts` - l'export autonome `retry()` et `RetryError`

## Voir aussi {#see-also}

- [Optimisation des performances](/fr/docs/core/execution-engine/performance/optimization)
- [Réutilisation des connexions](/fr/docs/core/execution-engine/performance/connection-reuse)
- [Gestion des erreurs](/fr/docs/core/execution-engine/features/error-handling)
- [Composition](/fr/docs/core/execution-engine/api/composition)
