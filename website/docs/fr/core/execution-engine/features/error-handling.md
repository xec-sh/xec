---
title: "Gestion des erreurs"
description: "Types d'erreurs, explication des codes de sortie et classification des défaillances"
slug: "/fr/docs/core/execution-engine/features/error-handling"
locale: "fr"
canonicalId: "core/execution-engine/features/error-handling"
canonicalSha256: "b9c5769ed497b830"
---

# Gestion des erreurs {#error-handling}

Utilisez les résultats de commandes terminées pour les décisions basées sur le code de sortie, et les erreurs classifiées pour les défaillances ayant empêché d'obtenir un résultat fiable. Réessayer une opération est une décision distincte : une réponse perdue ne prouve pas que son effet distant a échoué.

## Aperçu {#overview}

La gestion des erreurs (`packages/core/src/core/error.ts`) fournit :

- **Modèle Result** pour une gestion explicite des erreurs
- **Classification stable des défaillances** (`kind`) pour le branchement programmatique, indépendante du libellé du message
- **Logique de réessai automatique** avec temporisation exponentielle (`exponential backoff`)
- **Préservation du contexte d'erreur** entre les adaptateurs
- **Stratégies de dégradation gracieuse**
- **Journalisation basée sur les événements** et récupération

## Modèle Result {#result-pattern}

### Utilisation de base {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow() to get a Result instead of throwing
const result = await $`command-that-might-fail`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.error('Exit code:', result.exitCode);
  console.error('Stderr:', result.stderr);
}
```

### Définition du type Result {#result-type-definition}

Importez `ExecutionResult` depuis `@xec-sh/core`. Ses propriétés `ok`, `exitCode`, `signal` et `cause` décrivent l'achèvement. `stdout`, `stderr`, `stdall` et `buffer()` exposent la sortie capturée. Les métadonnées incluent `command`, `duration`, `startedAt`, `finishedAt`, `adapter`, `host` et `container`. `throwIfFailed()` convertit un résultat terminé en échec en une `CommandError`.

Dans Xec 0.13.0, `.nothrow()` modifie uniquement le traitement d'un résultat terminé en échec. Les erreurs de résolution d'entrée, d'authentification, de création de processus (`spawn`), d'annulation et de résultat inconnu restent des rejets, y compris via `.text()` et `.cache()`. Les tentatives rejetées ou incertaines ne sont pas mises en cache comme résultats terminés ; les résultats terminés avec un code non nul peuvent être mis en cache lorsque `.nothrow()` est explicite. Un adaptateur peut signaler une terminaison confirmée après annulation sous la forme d'un résultat avec son signal ou une preuve `aborted`. Il doit établir cet état terminal plutôt que de le déduire d'une erreur interceptée.

La version publiée 0.12.0 comporte un défaut susceptible de convertir ces défaillances en un code de sortie synthétique 1 sous `.nothrow()`. Ne considérez pas cette valeur synthétique comme une preuve d'achèvement distant ni comme une autorisation de réessai ; utilisez le chemin qui lève des exceptions tant que vous n'utilisez pas la version corrigée.

## Classes d'erreurs {#error-classes}

`CommandError`, `ConnectionError`, `TimeoutError`, `AdapterError`, `DockerError`, `KubernetesError` et `MaxBufferExceededError` étendent `ExecutionError`. Sa propriété `code` identifie le type d'erreur, `kind` classifie la défaillance et `details` contient le contexte spécifique à l'adaptateur.

`RetryError` étend `Error` et enregistre les résultats des tentatives. Utilisez les classes publiques pour les vérifications `instanceof`.

### Gestion d'erreurs spécifiques {#handling-specific-errors}

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $.ssh({ host: 'web-1', username: 'deploy' })`systemctl is-active api`;
} catch (error) {
  if (error instanceof CommandError) console.error('Service check exited', error.exitCode);
  else if (error instanceof ExecutionError) console.error('Transport failure', error.kind);
  throw error;
}
```

### Pourquoi une opération a échoué {#why-a-failure-failed}

```typescript
import { $, classifyFailure } from '@xec-sh/core';

try {
  await $.docker('api')`./migrate.sh`;
} catch (error) {
  const kind = classifyFailure(error);
  if (kind === 'outcome-unknown' || kind === 'connection-lost') {
    console.error('Inspect migration state before deciding whether to repeat it');
  }
  throw new Error(`Migration failed (${kind})`, { cause: error });
}
```

Les classifications sont `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`, `connection-refused`, `authentication`, `not-found`, `permission-denied`, `invalid-usage`, `host-key-mismatch` et `unknown`. `recoverable` identifie les défaillances de connexion pour lesquelles un nouveau transport peut réussir. Les applications doivent établir séparément s'il est sûr de répéter une opération.

## Logique de réessai {#retry-logic}

### Réessais automatiques {#automatic-retries}

```typescript
import { $, retry } from '@xec-sh/core';

// retry() takes a function returning a command, not a chained call.
// It retries when the command throws a CommandError (the default for a
// command that isn't .nothrow()'d) — other failures propagate immediately.
const result = await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 5,
  initialDelay: 1000,      // ms before the first retry
  maxDelay: 10000,         // cap on the delay between retries
  backoffMultiplier: 2,    // exponential backoff
  onRetry: (attempt, result, nextDelay) => {
    console.log(`Retry ${attempt} after exit code ${result.exitCode}, waiting ${nextDelay}ms`);
  }
});
```

L'épuisement de toutes les tentatives lève une erreur `RetryError`, qui porte `attempts`, le `lastResult` et tous les `results` intermédiaires :

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

try {
  await retry(() => $`curl --fail --silent https://api.example.com/health`, { maxRetries: 3 });
} catch (error) {
  if (error instanceof RetryError) {
    console.log(`Failed after ${error.attempts} attempts`);
    console.log('Last exit code:', error.lastResult.exitCode);
  }
}
```

Les mêmes options sont disponibles sous forme de chaîne, appliquées à chaque commande exécutée via le moteur dérivé — pratique lorsque vous ne souhaitez pas envelopper chaque appel dans `retry(() => ...)` individuellement :

```typescript
await $.retry({ maxRetries: 3 })`unstable-service`;
```

### Réessais conditionnels {#conditional-retries}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent --show-error https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  jitter: true,
  isRetryable: result => [7, 28, 52, 56].includes(result.exitCode),
});
```

Cet exemple réessaie une sonde de santé en lecture seule pour des échecs de connexion `curl` sélectionnés. Une erreur de transport en dehors de `CommandError` se propage immédiatement.

### Temporisation (Backoff) {#backoff}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  maxDelay: 5000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => [7, 28].includes(result.exitCode),
});
```

`backoffMultiplier: 1` donne un délai constant. `maxRetries` exclut la tentative initiale. Les mêmes options de base sont disponibles via `$.retry(options)`.

## Contexte d'erreur {#error-context}

### Lecture du contexte depuis un résultat ou une erreur {#reading-context-from-a-result-or-error}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

const result = await remote`failing-command`.nothrow();
if (!result.ok) {
  console.log('Context:', {
    adapter: result.adapter,
    host: result.host,
    command: result.command,
    duration: result.duration,
  });
}
```

Tout ce qu'une `ExecutionError` sait sur la défaillance se trouve dans `.details` — sa structure dépend de la classe. `CommandError.details` contient `exitCode`, `signal`, `stdout`, `stderr`, `duration` et `callSite` ; `ConnectionError.details` contient `host` et `originalError`.

```typescript
import { $, CommandError } from '@xec-sh/core';
const remote = $.ssh({ host: 'web-1', username: 'deploy' });
try {
  await remote`failing-command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Failed at:', error.callSite);
    console.log('Stderr:', error.stderr);
  }
}
```

### Ajout de contexte personnalisé {#adding-custom-context}

Il n'existe pas de mécanisme intégré pour attacher un contexte personnalisé arbitraire (un nom de déploiement, une version de service) à une erreur levée. Utilisez plutôt la chaîne standard `cause` :

```typescript
try {
  await $`command`;
} catch (error) {
  throw new Error('deployment failed for web-api@1.2.3', { cause: error });
}
```

## Reprise sur erreur {#error-recovery}

### Chaînes de repli {#fallback-chains}

Ne définissez des cibles de repli que pour les lectures dont la cohérence des données permet la substitution. Un déploiement ou une migration en échec nécessite l'inspection de la cible d'origine. Préservez l'erreur d'origine lors du signalement de l'opération indisponible. Xec expose la classification de la défaillance afin que l'application puisse prendre cette décision.

### Modèle Circuit Breaker {#circuit-breaker-pattern}

Un disjoncteur (`circuit breaker`) relève de la politique de service de l'appelant. Définissez explicitement le seuil de défaillance, la période de refroidissement, la sonde de récupération en lecture seule et l'état partagé lorsqu'un flux en a besoin. Xec expose les défaillances classifiées et les événements d'exécution pour cette politique. Son pool de connexions SSH gère indépendamment la réutilisation du transport.

## Gestion des délais d'expiration {#timeout-handling}

### Délais d'expiration des commandes {#command-timeouts}

```typescript
import { ExecutionError } from '@xec-sh/core';

// Simple timeout
try {
  await $`long-running-command`.timeout(5000);  // 5 seconds
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out:', error.message);
  }
}

// Timeout with a custom signal
await $`server-process`.timeout(10000, 'SIGTERM');

// A duration string reads better than a bare number of milliseconds
await $`graceful-shutdown`.timeout('10s', 'SIGTERM');
```

`.timeout()` prend une durée et un signal optionnel — il n'existe pas d'option de délai de grâce distincte pour forcer l'arrêt si ce signal ne parvient pas à stopper le processus.

Un délai d'expiration local confirmé peut produire `TimeoutError`. Après une transmission distante, une échéance peut plutôt produire `ExecutionOutcomeUnknownError` car aucun achèvement n'a été acquitté. Gérez à la fois `timeout` et `outcome-unknown` selon leurs preuves ; inspecter uniquement `timeout` fait manquer les opérations distantes incertaines. Un délai d'expiration ou une fermeture de canal ne prouve pas à lui seul l'arrêt distant.

### Délais d'expiration en cascade {#cascading-timeouts}

```typescript
// Different timeouts for different stages
async function deployWithTimeouts() {
  const remote = $.ssh({ host: 'server.com', username: 'deploy' });
  
  // Quick commands with short timeout
  await remote`git pull`.timeout(10000);
  
  // Build with longer timeout
  await remote`npm run build`.timeout(60000);
  
  // Deployment with very long timeout
  await remote`npm run deploy`.timeout(300000);
}
```

## Validation et assertions {#validation-and-assertions}

### Validation des entrées {#input-validation}

```typescript
import { $ } from '@xec-sh/core';

async function checkService(service: string) {
  const allowed = new Set(['api', 'worker']);
  if (!allowed.has(service)) throw new Error('Unknown managed service');
  return $`systemctl is-active ${service}`;
}

console.log(await checkService('api'));
```

Validez l'opération et ses arguments avant l'exécution. L'interpolation de gabarit échappe les valeurs d'arguments. Vérifier quelques sous-chaînes interdites dans une chaîne de commande ne permet pas d'établir que l'ensemble du programme shell est sûr.

### Assertions de sortie {#output-assertions}

Il n'existe pas de méthode `.assert()` intégrée sur `ProcessPromise` — vérifiez directement le résultat :

```typescript
const result = await $`echo "test"`;
if (result.exitCode !== 0 || !/test/.test(result.stdout)) {
  throw new Error(`Unexpected output: ${result.stdout}`);
}

// Or against a health check's parsed output
const status = await $`health-check`.json();
if (status.status !== 'healthy') {
  throw new Error('Health check failed');
}
```

## Agrégation des erreurs {#error-aggregation}

### Gestion des erreurs en parallèle {#parallel-error-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

// parallel() sorts commands into succeeded/failed by exit code, so a
// .nothrow()'d failure lands in `failed` as an ExecutionResult rather than
// rejecting the whole batch
async function deployToAllServers(servers: string[]) {
  const { failed } = await parallel(
    servers.map(server => $.ssh(server)`deploy.sh`.nothrow())
  );
  
  if (failed.length > 0) {
    console.error('Deployment failures:', failed);
    throw new Error(`${failed.length} of ${servers.length} servers failed`);
  }
}
```

### Résumés d'erreurs {#error-summaries}

```typescript
import { ExecutionError } from '@xec-sh/core';
// Summarize multiple errors
class ErrorSummary {
  private errors: ExecutionError[] = [];
  
  add(error: ExecutionError) {
    this.errors.push(error);
  }
  
  getSummary() {
    const byCode = this.errors.reduce((acc, err) => {
      acc[err.code] = (acc[err.code] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    return {
      total: this.errors.length,
      byCode,
      mostCommon: Object.entries(byCode)
        .sort(([,a], [,b]) => b - a)[0],
      samples: this.errors.slice(0, 3)
    };
  }
}
```

## Journalisation et débogage {#logging-and-debugging}

### Journalisation des erreurs {#error-logging}

`command:complete` signale les résultats renvoyés par l'adaptateur. Une sortie terminée avec un code non nul sous `.nothrow()` atteint donc cet événement. Avec la politique par défaut qui lève des exceptions, la même sortie devient une `CommandError` et atteint `command:error`, aux côtés des erreurs de transport et d'exécution. Veillez à ce que les observateurs de résultats et de rejets restent cohérents avec la politique utilisée par la commande :

```typescript
$.on('command:complete', ({ command, exitCode, duration }) => {
  if (exitCode !== 0) {
    console.error({ level: 'ERROR', command, exitCode, duration });
  }
});

$.on('command:error', ({ command, error, duration, timestamp }) => {
  console.error({
    timestamp: timestamp.toISOString(),
    level: 'ERROR',
    command,
    error,      // the error message, as a string
    duration,
  });
});

// $.verbose echoes every command (with secrets masked) to stderr before it
// runs — the closest built-in equivalent to a debug mode. It only exists on
// the top-level global $; a derived engine needs .config.set({ verbose: true }).
$.verbose = true;
await $`failing-command`;
```

### Télémétrie des erreurs {#error-telemetry}

```typescript
// Event listeners do not turn background I/O into awaited execution work.
// Handle delivery failure locally; do not let telemetry hide command failure.
$.on('command:error', ({ command, error, duration }) => {
  void fetch('https://telemetry.example.com/errors', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(5_000),
    body: JSON.stringify({
      service: 'xec-automation',
      command,
      error,
      duration,
      timestamp: Date.now()
    })
  }).then(response => {
    if (!response.ok) console.error('Error telemetry was rejected', response.status);
  }).catch(() => console.error('Error telemetry could not be delivered'));
});
```

## Bonnes pratiques {#best-practices}

### À faire ✅ {#dos-}

Classifiez la défaillance réelle, préservez la cause, bornez les réessais et les échéances, et vérifiez l'état après un résultat distant inconnu. Gardez les erreurs d'authentification, les échecs d'autorisation et les codes de sortie non nuls terminés clairement distincts dans les diagnostics.

### À éviter ❌ {#donts-}

Évitez de réessayer des effets de bord uniquement parce qu'une connexion est récupérable, d'ignorer silencieusement des résultats en échec ou de changer de cible après une mutation incertaine. Signalez l'opération et la cible avec l'erreur d'origine.

## Détails d'implémentation {#implementation-details}

La gestion des erreurs est implémentée dans :
- `packages/core/src/types/result.ts` - Définition du type `ExecutionResult`
- `packages/core/src/core/result.ts` - Implémentation de `ExecutionResult`
- `packages/core/src/core/error.ts` - Classes d'erreurs et `explainExitCode`
- `packages/core/src/core/failure-kind.ts` - Classification `FailureKind`
- `packages/core/src/utils/retry-adapter.ts` - Implémentation de la logique de réessai

## Voir aussi {#see-also}

- [API d'exécution](/fr/docs/core/execution-engine/api/execution-api)
- [Mise en pool des connexions](/fr/docs/core/execution-engine/features/connection-pooling)
- [Optimisation des performances](/fr/docs/core/execution-engine/performance/optimization)
- [Guide de débogage](/fr/docs/guides/development/debugging)
