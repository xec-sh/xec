---
title: "Modèles de gestion des erreurs"
description: "Modèles de gestion des erreurs pour les scripts de production"
slug: "/fr/docs/scripting/patterns/error-handling"
locale: "fr"
canonicalId: "scripting/patterns/error-handling"
canonicalSha256: "65b366f49e274c7a"
---

# Modèles de gestion des erreurs {#error-handling-patterns}

Une gestion robuste des erreurs est essentielle pour les scripts de production. Ce guide couvre les principaux modèles de gestion des erreurs pour les scripts Xec, du simple try-catch aux stratégies de récupération avancées.

## Gestion de base des erreurs {#basic-error-handling}

### Modèle Try-Catch {#try-catch-pattern}

```typescript
import { $, CommandError, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`.timeout('2m');
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(diagnostic.message);
  if (error instanceof CommandError) console.error('Exit code', error.exitCode);
  process.exitCode = 1;
}
```

### Commandes sans levée d'exception {#non-throwing-commands}

Utilisez `.nothrow()` pour éviter les exceptions et gérer les erreurs manuellement :

```javascript
const result = await $`test -f /nonexistent`.nothrow();

if (result.exitCode !== 0) {
  console.log('File does not exist');
} else {
  console.log('File exists');
}

// Using the ok property
if (!result.ok) {
  console.error('Command failed:', result.cause);
}
```

`result.ok` vaut `true` uniquement lorsque la commande s'est terminée avec le code zéro et n'a pas été tuée par un signal ; lorsqu'il vaut `false`, `result.cause` fournit la raison abrégée (`exitCode: 1` ou `signal: SIGTERM`).

## Modèles de récupération d'erreur {#error-recovery-patterns}

### Nouvelles tentatives avec backoff exponentiel {#retry-with-exponential-backoff}

Créez une nouvelle commande à l'intérieur de chaque tentative. Ne réessayez que les opérations dont les effets peuvent être répétés en toute sécurité.

```typescript
import { $ } from '@xec-sh/core';
import { RetryPolicy } from '@xec-sh/ops';

const signal = AbortSignal.timeout(30_000);
const policy = RetryPolicy.create()
  .maxAttempts(3)
  .backoff('exponential', { initial: 250, max: 2_000 })
  .signal(signal)
  .build();
await policy.execute(() => $`pg_isready -h localhost -p 5432`.signal(signal).timeout('5s'));
```

Une panne de transport après une mutation peut laisser un résultat inconnu. Vérifiez l'état résultant avant de répéter cette mutation.

### Modèle du disjoncteur (Circuit Breaker) {#circuit-breaker-pattern}

Un appelant de longue durée peut cesser d'admettre du travail après des échecs répétés et sonder la récupération après un délai de refroidissement. Conservez cet état dans le service propriétaire et enregistrez la cible affectée. Xec fournit l'exécution et l'annulation pour les commandes admises. Un script de courte durée peut s'arrêter dès son premier prérequis en échec.

### Stratégie de repli {#fallback-strategy}

Le point de terminaison alternatif doit satisfaire le même contrat de lecture. Préservez les deux causes si aucune des deux sources ne réussit.

```typescript
import { $ } from '@xec-sh/core';

async function readData() {
  try {
    return await $`curl --fail https://primary-api.example.com/data`.timeout('5s').text();
  } catch (primaryError) {
    try {
      return await $`curl --fail https://backup-api.example.com/data`.timeout('5s').text();
    } catch (fallbackError) {
      throw new AggregateError([primaryError, fallbackError], 'Both data sources failed');
    }
  }
}
const data = await readData();
console.log(data);
```

## Types d'erreurs structurés {#structured-error-types}

### Classes d'erreurs personnalisées {#custom-error-classes}

Ajoutez du contexte métier tout en préservant la cause d'origine.

```typescript
class VerificationError extends Error {
  constructor(readonly target: string, cause: unknown) {
    super(`Verification failed for ${target}`, { cause });
    this.name = 'VerificationError';
  }
}
```

## Contexte d'erreur et journalisation {#error-context-and-logging}

### Encapsulation contextuelle des erreurs {#contextual-error-wrapping}

```typescript
import { $ } from '@xec-sh/core';

async function checkHost(host: string) {
  try {
    return await $.ssh(`deploy@${host}`)`uptime`.timeout('30s');
  } catch (cause) {
    throw new Error(`Health check failed for ${host}`, { cause });
  }
}
```

### Journalisation structurée {#structured-logging}

Utilisez l'assainisseur partagé lorsque vous écrivez des erreurs dans les diagnostics.

```typescript
import { $, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`;
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(JSON.stringify({ event: 'test-failed', message: diagnostic.message }));
  process.exitCode = 1;
}
```

## Dégradation gracieuse {#graceful-degradation}

### Indicateurs de fonctionnalités {#feature-flags}

Vérifiez les prérequis facultatifs avant l'envoi. Enregistrez les capacités intentionnellement ignorées dans le résultat. Un prérequis obligatoire doit faire échouer l'opération.

### Gestion des réussites partielles {#partial-success-handling}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm typecheck', 'pnpm lint'], { maxConcurrent: 2 });
console.log({ succeeded: result.succeeded.length, failed: result.failed.length });
if (result.failed.length) throw new AggregateError(result.failed, 'Verification incomplete');
```

## Nettoyage et gestion des ressources {#cleanup-and-resource-management}

### Blocs Finally {#finally-blocks}

```typescript
import { $ } from '@xec-sh/core';

const tunnel = await $.ssh('deploy@bastion.example.com').tunnel({
  localPort: 0, remoteHost: '127.0.0.1', remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
}
```

### Pool de ressources avec récupération d'erreur {#resource-pool-with-error-recovery}

L'adaptateur SSH possède son pool de connexions. Réutilisez un moteur et des options de cible stables, puis attendez la libération lorsque l'application propriétaire se termine. Un résultat de commande est une donnée d'exécution et ne comporte aucune méthode de libération de ressources.

## Agrégation d'erreurs {#error-aggregation}

### Collecte de plusieurs erreurs {#collecting-multiple-errors}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.allSettled([$`pnpm lint`, $`pnpm typecheck`]);
const failures: unknown[] = [];
for (const result of results) {
  if (result.status === 'rejected') failures.push(result.reason);
}
if (failures.length) throw new AggregateError(failures, 'Project checks failed');
```

## Exemple complet de gestion des erreurs {#complete-error-handling-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify-and-build')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('tests', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'tests'], timeout: 180_000 })
  .run({}, { concurrency: 2 });
for (const step of result.steps) console.log(step.name, step.success, step.skipped, step.error);
if (!result.success) process.exitCode = 1;
```
