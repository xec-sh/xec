---
sidebar_position: 2
title: "Gestion des erreurs"
description: "Classifier les échecs de commande, préserver les résultats et vérifier la reprise"
slug: "/fr/docs/guides/advanced/error-handling"
locale: "fr"
canonicalId: "guides/advanced/error-handling"
canonicalSha256: "fda8736b6c025667"
---

# Gestion des erreurs {#error-handling}

## Problème {#problem}

Une commande peut échouer avant de démarrer, se terminer avec une erreur,
expirer ou perdre sa connexion après avoir modifié un état distant. Enregistrez
le résultat observé et laissez l'application décider quelles opérations peuvent
être répétées en toute sécurité.

Les diagnostics CLI conservent les explications imbriquées `Error.cause` ainsi
que les échecs parallèles issus d'`AggregateError`. La sortie texte les affiche
sans nécessiter le mode verbeux ; JSON et YAML incluent un tableau `causes`. Les
deux utilisent le même masquage des identifiants. Les références cycliques sont
dédupliquées ; une limite de 32 causes est signalée explicitement lorsque
d'autres entrées sont omises.

## Prérequis {#prerequisites}

- Xec CLI et ses paquets publics
- Promesses JavaScript et `async`/`await`
- Une vérification d'état de santé et une procédure de reprise propres à l'application pour les déploiements

## Solution {#solution}

### Étape 1 : Gestion de base des erreurs {#step-1-basic-error-handling}

Xec rejette les codes de sortie non nuls par défaut. `CommandError` expose le
résultat de la commande ayant échoué. `ExecutionError.kind` classe également
les défaillances de transport et de cycle de vie.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) {
    console.error(error.exitCode, error.stderr);
  } else if (error instanceof ExecutionError) {
    console.error(error.kind, error.message);
  }
  throw error;
}
```

Pour une sortie non nulle attendue, inspectez explicitement le résultat.
`.nothrow()` laisse néanmoins les défaillances de transport rejeter.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) {
  console.log('Working tree contains changes');
} else if (!result.ok) {
  throw new Error(`Git inspection failed with exit ${result.exitCode}`);
}
```

### Étape 2 : Contexte d'erreur et enrichissement {#step-2-error-context-and-enrichment}

Attachez l'erreur d'origine en tant que `cause`. Limitez le contexte structuré
aux champs dont l'opérateur a besoin, comme un identifiant d'opération et de
cible.

```typescript
import { $ } from '@xec-sh/core';

async function buildApplication(projectDirectory: string): Promise<void> {
  try {
    await $.cd(projectDirectory)`npm run build`;
  } catch (cause) {
    throw new Error(`Build failed in ${projectDirectory}`, { cause });
  }
}

await buildApplication(process.cwd());
```

La cause conserve le type d'erreur Xec et le résultat classifié. Évitez de
sérialiser une configuration ou un environnement entier, qui peut contenir des
identifiants.

### Étape 3 : Gestion des erreurs d'exécution à distance {#step-3-remote-execution-error-handling}

Utilisez le délai d'expiration propre à la commande et l'assistant partagé
`parallel`. Les résultats préservent l'ordre d'entrée, y compris les erreurs
renvoyées avant qu'une commande n'ait pu se terminer.

```typescript
import { $, parallel, ExecutionError } from '@xec-sh/core';

const hosts = ['deploy@web-1', 'deploy@web-2'];
const result = await parallel(
  hosts.map(host => $.ssh(host)`systemctl is-active app`.timeout('10s').nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, observation] of result.results.entries()) {
  if (observation instanceof ExecutionError) {
    console.error(hosts[index], observation.kind, observation.message);
  } else if (observation instanceof Error) {
    console.error(hosts[index], observation.message);
  } else {
    console.log(hosts[index], observation.exitCode, observation.stdout.trim());
  }
}
if (result.failed.length > 0) process.exitCode = 1;
```

Un échec `outcome-unknown` impose de lire l'état durable de l'application
distante avant de retenter une mutation. Une erreur de connexion seule ne peut
pas établir si l'opération distante a pris effet.

### Étape 4 : Reprise sur erreur de type transactionnel {#step-4-transaction-style-error-recovery}

Utilisez le mécanisme de transaction de la base de données pour les opérations
qui le prennent en charge. Les fichiers de migration PostgreSQL suivants
doivent contenir du SQL compatible avec les transactions. `ON_ERROR_STOP` fait
échouer la commande en cas d'erreur SQL et `--single-transaction` regroupe les
deux fichiers dans une seule transaction.

```typescript
import { $ } from '@xec-sh/core';

await $`psql --dbname app --set ON_ERROR_STOP=1 --single-transaction \
  --file migrations/schema.sql --file migrations/data.sql`;
```

Les opérations inter-services nécessitent une reprise explicite. Définissez la
version précédente, sa procédure de restauration et une étape de vérification
dans le contrat de déploiement de l'application. Préservez les échecs provenant
à la fois de l'opération tentée et de la reprise. Ce wrapper accepte ces
procédures de la part de l'appelant.

```typescript
export async function withRecovery(
  apply: () => Promise<void>,
  restore: () => Promise<void>,
  verifyRestored: () => Promise<void>
): Promise<void> {
  try {
    await apply();
  } catch (failure) {
    try {
      await restore();
      await verifyRestored();
    } catch (recoveryFailure) {
      throw new AggregateError([failure, recoveryFailure], 'Operation and recovery failed');
    }
    throw new Error('Operation failed and the previous state was verified', { cause: failure });
  }
}
```

N'utilisez ce wrapper que lorsque l'application peut déterminer le résultat de
l'opération ayant échoué et prend en charge la reprise déclarée. Conservez
l'enregistrement de déploiement durable et toutes les sauvegardes requises par
cette procédure. Pour les stratégies multi-cibles, utilisez l'API de déploiement
partagée. [Opérations de déploiement](../../ops/deploy.md)

### Étape 5 : Agrégation et signalement des erreurs {#step-5-error-aggregation-and-reporting}

Le moteur émet déjà des événements de commande structurés. Abonnez-vous une
seule fois et ne transmettez que les champs requis par votre système de
journalisation.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '30s' });
engine.on('command:error', event => {
  console.error(JSON.stringify({
    type: 'command:error',
    at: event.timestamp,
    adapter: event.adapter,
    error: event.error,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    type: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

## Bonnes pratiques {#best-practices}

- Attendez chaque opération et son nettoyage avant de terminer le script.
- Utilisez les codes de sortie, les signaux et `FailureKind` pour décider de la reprise.
- Retentez les commandes en lecture seule ou idempotentes avec une politique bornée.
- Vérifiez l'état restauré avant d'enregistrer la reprise comme terminée.
- Gardez les secrets hors des champs de contexte et utilisez la frontière de masquage partagée.

## Pièges courants {#common-pitfalls}

Une chaîne de commande stockée dans une variable doit être passée à
`$.exec(command)`. Une interpolation étiquetée représente un argument.
Construisez les commandes dynamiques à partir d'un exécutable de confiance et
séparez les arguments chaque fois que possible.

```typescript
import { $ } from '@xec-sh/core';

const script = 'build';
await $.exec('npm', { args: ['run', script], shell: false });
```

## Dépannage {#troubleshooting}

### Problème : Répéter ce que l'erreur indique déjà {#issue-restating-what-the-error-already-says}

Le message d'erreur inclut l'échec de la commande et le site d'appel. Inspectez
les champs individuels pour prendre des décisions et affichez le message pour
le diagnostic.

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.message);
  throw error;
}
```

### Problème : Concurrence artisanale pour un simple parallélisme {#issue-hand-rolled-concurrency-for-simple-fan-out}

`parallel()` borne l'exécution et collecte les résultats en succès et en échec.

```typescript
import { parallel } from '@xec-sh/core';

const result = await parallel(['npm run lint', 'npm test'], { maxConcurrent: 2 });
if (result.failed.length > 0) throw new AggregateError(result.failed, 'Checks failed');
```

### Problème : Erreurs sans contexte {#issue-errors-without-context}

Capturez les erreurs au point d'entrée attendu. Une opération de premier niveau
rejetée doit laisser un statut de sortie en échec après le nettoyage attendu.

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### Problème : Détails d'erreur perdus {#issue-lost-error-details}

Utilisez le champ standard `cause` lors de l'ajout d'un message au niveau de
l'opération.

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`npm test`;
} catch (cause) {
  throw new Error('Release qualification failed', { cause });
}
```

### Problème : Gestion des délais d'expiration {#issue-timeout-handling}

Attachez l'échéance à la commande afin que l'adaptateur soit responsable de
l'arrêt et de sa confirmation. Un délai d'expiration dans une promesse sans lien
laisse le processus en cours d'exécution.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Problème : Fuites de ressources {#issue-resource-leaks}

Libérez le moteur détenu dans un bloc `finally`. Fermez les ressources obtenues
à partir de son API cible, telles que les tunnels, dans la portée où elles ont
été créées.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

## Guides associés {#related-guides}

- [Débogage](../development/debugging.md)
- [Tests](../automation/testing.md)
- [Sécurité](./security.md)
