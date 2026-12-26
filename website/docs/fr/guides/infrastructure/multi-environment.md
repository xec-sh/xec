---
sidebar_position: 3
title: "Travailler sur plusieurs environnements"
description: "Partager des étapes typées entre des cibles locales, SSH, Docker et Kubernetes"
slug: "/fr/docs/guides/infrastructure/multi-environment"
locale: "fr"
canonicalId: "guides/infrastructure/multi-environment"
canonicalSha256: "21625d0d71af98a5"
---

# Travailler sur plusieurs environnements {#working-across-environments}

Xec utilise une seule interface de commande pour les processus locaux, les hôtes SSH, les conteneurs Docker et les pods Kubernetes. Partagez l'étape de commande, puis sélectionnez sa cible au point d'appel. Les exemples supposent que les hôtes, conteneurs et pods nommés existent déjà et que l'appelant y a accès.

## Une étape est une fonction qui prend un moteur {#a-step-is-a-function-that-takes-an-engine}

Une étape partagée n'a besoin que de l'interface de commande appelable. Les contextes de cibles exposent des opérations supplémentaires telles que les transferts SSH ou les journaux Kubernetes.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

async function diskFree(target: CommandTarget): Promise<string> {
  return target`df -Pk /`.text();
}

await diskFree($);
await diskFree($.ssh('deploy@web-1'));
await diskFree($.docker('api'));
await diskFree($.k8s({ pod: 'api-pod', namespace: 'prod', context: 'production' }));
```

## Exécuter une étape sur plusieurs cibles {#running-one-step-against-many-targets}

`parallel` démarre des commandes paresseuses avec la limite de concurrence déclarée et attend leurs résultats. Une sonde de flotte en lecture seule peut inspecter chaque cible en une seule exécution.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2', 'web-3', 'web-4'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

console.log(`${outcome.succeeded.length} active, ${outcome.failed.length} failed`);
```

Le comportement par défaut `stopOnError: false` collecte à la fois les commandes rejetées et les résultats non nuls renvoyés. `.nothrow()` préserve le résultat d'une commande en échec pour inspection.

### Identifier quelle cible a échoué {#naming-which-target-failed}

`results` préserve l'ordre d'entrée. Un échec peut contenir un résultat d'exécution ou une erreur levée avant que la commande ne puisse se terminer.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, result] of outcome.results.entries()) {
  if (result instanceof Error) {
    console.error(hosts[index], result.message);
  } else if (!result.ok) {
    console.error(hosts[index], result.exitCode, result.stderr);
  }
}
```

### S'arrêter à la première cible défaillante {#stopping-at-the-first-bad-target}

Utilisez `stopOnError` avec une concurrence de un pour un déploiement séquentiel. Les commandes déjà démarrées peuvent se terminer normalement. Gardez les commandes d'entrée paresseuses afin que la limite contrôle le moment où elles démarrent.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const rollout = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`).cd('/srv/app')`./deploy.sh`.nothrow()),
  { maxConcurrent: 1, stopOnError: true }
);

if (rollout.failed.length > 0) {
  throw new Error(`Stopped after ${rollout.succeeded.length} successful deployments`);
}
```

## Réessayer une étape instable {#retrying-a-flaky-step}

`retry` classe les résultats de commande à l'aide de `isRetryable`. Cet exemple répète une requête de disponibilité en lecture seule pour certains échecs curl sélectionnés. Une perte de connexion SSH avec un résultat distant inconnu se propage jusqu'à l'appelant pour inspection.

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
try {
  await retry(
    () => web`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`,
    {
      maxRetries: 5,
      initialDelay: 500,
      maxDelay: 4000,
      isRetryable: result => [7, 22, 28].includes(result.exitCode),
    }
  );
} catch (error) {
  if (error instanceof RetryError) {
    console.error(`Readiness failed after ${error.attempts} attempts`);
    console.error(error.lastResult.stderr);
  }
  throw error;
}
```

Pour les opérations qui modifient l'état, déterminez le résultat de la tentative précédente et son contrat d'idempotence avant de décider de réexécuter.

## Étapes dépendantes les unes des autres {#stages-that-depend-on-each-other}

Pour un script court, `await` rend l'ordre explicite. Les méthodes publiques de transfert SSH partagent sa configuration de cible et sa gestion de connexion.

```typescript
import { $ } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
await $`npm ci`;
await $`npm run build`;
await web`mkdir -p /srv/app/candidate`;
await web.uploadDirectory('./dist', '/srv/app/candidate');
await web`test -f /srv/app/candidate/index.html`;
```

Pour des graphes de build réutilisables, utilisez les tâches Xec avec `dependsOn`, la concurrence, les matrices et la configuration du cache. Pour le déploiement d'applications, utilisez les opérations de déploiement partagées et définissez les procédures de santé et de retour arrière de l'application. [Configuration des tâches](../../configuration/tasks/overview.md), [Opérations de déploiement](../../ops/deploy.md)

## Partager la configuration entre cibles {#sharing-configuration-between-targets}

Créez une cible configurée une seule fois et passez-la aux étapes qui en ont besoin.

```typescript
import { $ } from '@xec-sh/core';

export const web = (host: string) =>
  $.ssh(`deploy@${host}`).with({
    defaultCwd: '/srv/app',
    defaultEnv: { NODE_ENV: 'production' },
    timeout: '5m',
  });

console.log(await web('web-1')`node --version`.text());
```

`within()` restreint la portée de la configuration à une opération asynchrone, y compris ses tâches concurrentes.

```typescript
import { $, within } from '@xec-sh/core';

await within({ defaultEnv: { DEPLOY_ID: 'candidate-42' } }, async () => {
  await Promise.all([
    $`node -e 'console.log(process.env.DEPLOY_ID)'`,
    $`node --version`,
  ]);
});
```

## Ce que cela ne vous apporte pas {#what-this-does-not-give-you}

La récupération propre à l'application nécessite toujours une procédure déclarée et un contrôle d'intégrité. Une commande terminée prouve son propre code de sortie. Vérifiez la version déployée et l'état du service avant d'enregistrer un déploiement comme accepté. Les contrôleurs persistants peuvent s'appuyer sur ces API de commandes, de tâches et de déploiement tout en conservant la propriété de leur registre d'applications et de leur politique de récupération.
