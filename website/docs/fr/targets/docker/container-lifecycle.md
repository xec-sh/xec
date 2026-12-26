---
sidebar_position: 2
title: "Cycle de vie des conteneurs Docker"
description: "Gérer le cycle de vie des conteneurs Docker avec Xec"
slug: "/fr/docs/targets/docker/container-lifecycle"
locale: "fr"
canonicalId: "targets/docker/container-lifecycle"
canonicalSha256: "7e49876a89e9b021"
---

# Cycle de vie des conteneurs Docker {#docker-container-lifecycle}

Deux constructeurs fluides couvrent le cycle de vie des conteneurs : `$.docker().container(name)` pour un conteneur qui existe déjà (ou existera), et `$.docker().ephemeral(image)` pour un conteneur créé à neuf à partir d'une image. Tous deux proviennent de `$.docker()` sans arguments et implémentent la même interface `start`/`stop`/`restart`/`remove`/`status`/`exec`/`info`/`isRunning`/`logs`/`waitForReady` — mais les options que chacun prend réellement en compte diffèrent, comme détaillé ci-dessous.

```typescript
import { $ } from '@xec-sh/core';

const app = $.docker().container('my-app');
await app.start();
await app.exec`npm run migrate`;
await app.stop();
```

## Conteneurs persistants {#persistent-containers}

`.container(name)` cible un conteneur par son nom. Les modificateurs qui affectent réellement ses appels `exec`/`run` sont `.workdir()`, `.user()`, `.env()`/`.addEnv()` et `.lifecycle()` :

```typescript
const app = $.docker()
  .container('my-app')
  .workdir('/app')
  .user('node')
  .env({ NODE_ENV: 'production' })
  .lifecycle({
    beforeStart: () => console.log('starting...'),
    afterStart: () => console.log('started'),
    beforeStop: () => console.log('stopping...'),
  });

await app.start();          // docker start (no-ops if already running)
await app.exec`npm test`;   // workdir/user/env above are applied here
await app.restart();
await app.stop();
await app.remove();         // stops first unless already stopped
```

`.labels()`, `.addLabel()`, `.command()` et `.entrypoint()` sont également présents sur ce constructeur (hérités d'une classe de base partagée avec le constructeur éphémère), mais n'ont aucun effet sur un conteneur persistant — rien dans `.exec()`/`.start()`/`.stop()` ne les lit. Ils ne comptent que pour `.ephemeral()`.

## Conteneurs éphémères {#ephemeral-containers}

`.ephemeral(image)` construit une invocation `docker run`. Chaque modificateur ci-dessous parvient à la commande réelle :

```typescript
const worker = $.docker()
  .ephemeral('node:22-alpine')
  .name('build-worker')
  .env({ NODE_ENV: 'test' })
  .volume('./app', '/app')            // single bind mount, host, container, mode?
  .volumes(['npm-cache:/root/.npm'])  // more volumes, appended
  .ports(['3000:3000'])
  .network('app-network')
  .workdir('/app')
  .user('node')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost:3000/health'], {
    interval: '30s', timeout: '5s', retries: 3,
  })
  .pull();                            // pull the image before running

await worker.start();
```

`.name()` détermine le comportement de `.exec()`. S'il est nommé **et** démarré, `.exec()`/`.run` s'exécute dans ce même conteneur en cours d'exécution, comme pour le constructeur persistant :

```typescript
const cache = $.docker().ephemeral('redis:alpine').name('cache').autoRemove();
await cache.start();
await cache.exec`redis-cli ping`;   // execs into the running `cache` container
await cache.exec`redis-cli ping`;   // same container again
await cache.stop();                 // also removes it (autoRemove)
```

Avant que `.start()` n'attribue un nom, le `.exec()` d'un constructeur non nommé lance un `docker run --rm ... sh -c '<command>'` ponctuel et neuf — un nouveau conteneur par appel :

```typescript
const run = $.docker().ephemeral('node:22-alpine').volume('./app', '/app').workdir('/app');
await run.exec`npm test`;   // its own container, removed when it exits
await run.exec`npm test`;   // a *different* container, not the same one
```

Pour des commandes répétées, appelez `.start()` une fois. Un service non nommé reçoit un nom généré disponible via `.build().name`. Les exécutions et nettoyages ultérieurs s'adressent à ce service. Appeler `.start()` sur un service arrêté existant démarre son identité Docker enregistrée. Un constructeur nommé exige que sa cible existe avant que `.exec()` puisse s'exécuter.

`status()` rapporte l'état Docker observé. Le constructeur éphémère déduit `running`, `healthy` et les `endpoints` publiés à partir de la même inspection, y compris les vérifications de santé définies par l'image et les ports alloués dynamiquement. Un rappel optionnel `lifecycle({ healthCheck })` fournit l'état de disponibilité applicative. Les lectures d'inventaire en échec et les réponses malformées sont rejetées. Une absence confirmée produit `info() === null` et `isRunning() === false`.

## Exécution de commandes {#executing-commands}

Les deux constructeurs exposent les deux mêmes conventions d'appel :

```typescript
const app = $.docker().container('my-app');

// Tagged template — returns a ProcessPromise (streaming, .pipe(), .nothrow(), ...)
await app.exec`npm run build`;
await app.run`npm run build`;        // .run is an alias for .exec

// String or argv array — returns Promise<ExecutionResult> directly
const result = await app.exec('npm run build');
const result2 = await app.exec(['npm', 'run', 'build']);
```

## Attente de disponibilité {#waiting-for-readiness}

`.waitForReady(timeout?)` vaut 30000 ms par défaut. Le constructeur éphémère observe l'état d'exécution et la vérification de santé du conteneur, y compris les vérifications héritées de son image. Un rappel de cycle de vie `healthCheck` fourni assure la disponibilité applicative. Un conteneur sans vérification de santé est prêt dès qu'il est en cours d'exécution. Le constructeur persistant attend l'état d'exécution.

Le niveau inférieur `DockerAdapter.waitForHealthy(container, timeout?)` est plus strict — il interroge directement `State.Health.Status` de `docker inspect` et ne se résout que sur `"healthy"`. Si le conteneur ne possède aucun `HEALTHCHECK` (défini sur l'image ou transmis à `runContainer`), aucun état de santé n'est jamais rapporté et cet appel finit simplement par expirer et lever une erreur.

```typescript
const worker = $.docker().ephemeral('node:24-alpine').name('build-worker');
await worker.waitForReady(60000);

// Or, against the adapter directly, when you need the stricter check
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.waitForHealthy('my-app', 60000);
```

## L'adaptateur sous-jacent {#the-adapter-underneath}

Les appels `.exec()` nommés utilisent `DockerAdapter`, accessible directement via `$.getAdapter('docker')`. Les commandes de cycle de vie utilisent le moteur d'exécution hôte configuré et le même analyseur d'identité de conteneur que l'adaptateur. Il est de plus bas niveau — de simples noms de conteneurs et des objets d'options, sans chaînage — mais possède quelques fonctionnalités absentes des constructeurs : `getStats()`, ainsi que la création et le démarrage en deux étapes au lieu du seul `run` combiné.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createContainer({ name: 'db', image: 'postgres:16-alpine' });
await docker.startContainer('db');
// or in one call:
await docker.runContainer({ name: 'db', image: 'postgres:16-alpine', ports: ['5432:5432'] });

const names = await docker.listContainers(true);      // string[], true = include stopped
const info = await docker.inspectContainer('db');     // raw `docker inspect` JSON
await docker.stopContainer('db');
await docker.removeContainer('db', true);              // true = force
```

`getStats(container)` retourne le JSON analysé de `docker stats --no-stream --format json <container>` — la ligne plate par conteneur de la CLI (`CPUPerc`, `MemUsage`, `MemPerc`, `NetIO`, `BlockIO`, `PIDs`, plus `Container`/`ID`/`Name`), déjà formatée en chaînes lisibles par l'humain. Il ne s'agit pas de la structure imbriquée `cpu_stats`/`memory_stats`/`precpu_stats` de l'API HTTP du moteur Docker — il n'y a aucun calcul au niveau des octets à effectuer sur le résultat, il suffit de lire les champs.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
const stats = await docker.getStats('db');
console.log(stats.CPUPerc, stats.MemUsage);
```

## Création automatique et nettoyage {#auto-creation-and-cleanup}

Configuré une fois via `configure({ adapters: { docker: { autoCreate: {...} } } })` (voir [Configuration de l'adaptateur](./overview.md#adapter-configuration)) : le premier `exec` sur un nom de conteneur qui n'existe pas encore en crée et en démarre un de manière transparente à partir de `autoCreate.image`, et `dispose()` supprime chaque conteneur créé ainsi si `autoCreate.autoRemove` est activé.

```typescript
// Dispose the adapter when its work is complete. Engine disposal also releases its adapters.
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.dispose();
```

## Gestion des erreurs {#error-handling}

Un arrêt ou une suppression refusé rejette la promesse et conserve son erreur accessible à l'appelant. `afterStop` ne s'exécute qu'après un arrêt acquitté ou une absence confirmée. La suppression résout l'identifiant immuable du conteneur avant toute mutation et vérifie l'absence par la suite. Un remplacement portant le même nom est signalé explicitement.

```typescript
import { DockerError } from '@xec-sh/core';

try {
  await $.docker('missing-container')`echo hi`;
} catch (error) {
  if (error instanceof DockerError) {
    console.error(error.container, error.operation, error.message);
  }
}
```

En mode `exec` sans `autoCreate`, un conteneur absent rejette avant l'exécution de la commande. `.nothrow()` ne modifie que le traitement d'une commande terminée avec un code non nul ; il ne convertit pas les échecs de résolution de cible ou de transport en un résultat synthétique.

## Suppression confirmée {#confirmed-removal}

`DockerAdapter.removeContainer(nameOrId, force)` résout la référence à partir d'un inventaire Docker réussi, supprime cet identifiant immuable et confirme son absence avant de se résoudre. Un conteneur déjà absent constitue un succès idempotent. Un démon indisponible ou une erreur de permission ne peut pas être interprété comme une absence. Si un conteneur différent remplace le nom d'origine pendant la suppression, l'opération rejette et laisse le remplaçant intact. Les appelants doivent rafraîchir leur inventaire avant de retenter une opération conflictuelle.

Sur `main`, les vérifications d'identité ne lisent que les noms de conteneurs et les identifiants complets. Docker peut résoudre la cible pendant que la couche accessible en écriture d'un autre conteneur est en cours de suppression.

Pour un arrêt ordonné avant la suppression, utilisez `removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds: 30 })`. Les deux étapes ciblent le même identifiant immuable. Un échec de l'arrêt empêche la suppression. Le délai d'expiration configuré pour les commandes de gestion s'applique toujours ; le délai de grâce n'autorise pas une commande non bornée. Le comportement par défaut reste la suppression directe, la suppression forcée n'intervenant que lorsque le second argument vaut `true`.

## Propriété durable pendant l'annulation {#durable-ownership-during-cancellation}

Pour une exécution Docker ponctuelle, fournissez un UUID d'opération stable et persistez chaque rappel `onResource(resource, signal)` avant de retourner. Xec enregistre le démon Docker et l'identité de l'opération avant la création, puis l'identifiant immuable du conteneur avant l'exécution. La récupération utilise cette même identité via `inspectExecution` et `terminateExecution` ; elle ne répète pas la commande initiale.

**Modification non encore publiée dans les sources :** lorsque Docker crée un conteneur mais que sa réponse est perdue, Xec attend également l'enregistrement de l'identifiant récupéré avant de supprimer le conteneur non démarré. Les écritures d'identité après création utilisent un signal de récupération borné distinct, afin que l'annulation de la commande n'efface pas les preuves nécessaires pour vérifier le nettoyage. Respectez le signal du rappel plutôt que d'y substituer le signal interrompu de la commande.

Si l'écriture d'identité échoue ou dépasse son échéance, l'exécution reste un résultat inconnu et le conteneur non démarré est conservé pour réconciliation. Il n'est ni démarré ni supprimé silencieusement. Un inventaire vide sans identifiant précédemment enregistré ne peut toujours pas prouver qu'une requête de création retardée n'aboutira jamais. Ces modifications empêchent de nouveaux reçus à identité perdue ; elles ne peuvent pas reconstruire une preuve absente d'un reçu créé par une version antérieure.

## Sujets connexes {#related-topics}

- [Vue d'ensemble Docker](./overview.md) - Bases des cibles Docker
- [Intégration Compose](./compose-integration.md) - Prise en charge de Docker Compose
- [Gestion des volumes](./volume-management.md) - Gérer les volumes
- [Réseau](./networking.md) - Réseau des conteneurs
