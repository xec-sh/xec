---
title: "Adaptateur Docker"
description: "Exécution de commandes dans des conteneurs Docker"
slug: "/fr/docs/core/execution-engine/adapters/docker-adapter"
locale: "fr"
canonicalId: "core/execution-engine/adapters/docker-adapter"
canonicalSha256: "401e33558fd97003"
---

# Adaptateur Docker {#docker-adapter}

L'adaptateur Docker permet d'exécuter des commandes à l'intérieur de conteneurs Docker avec une
gestion complète du cycle de vie et des fonctionnalités avancées.

## Vue d'ensemble {#overview}

L'adaptateur Docker (`packages/core/src/adapters/docker/index.ts`) fournit l'exécution de commandes
dans les conteneurs avec :

- **Gestion du cycle de vie des conteneurs** (créer, démarrer, arrêter, supprimer)
- **Intégration Docker Compose** pour les applications multi-conteneurs
- **Gestion des volumes et des réseaux**
- **Récupération des journaux**
- **Construction et gestion d'images**
- **Vérifications de santé**

## Utilisation de base {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing container — by name (shorthand) or options object
const container = $.docker('my-app');
// same as: $.docker({ container: 'my-app' })

const files = await container`ls -la /app`.text();
console.log(files);

// Execute in a new, one-off container from an image
const ephemeral = $.docker({
  image: 'node:18-alpine',
});

await ephemeral`npm --version`;
```

`$.docker(container)` et `$.docker(options)` renvoient tous deux un `ExecutionEngine` standard
ciblant ce conteneur, avec la même API chaînable que n'importe quelle autre cible. Par défaut, un
conteneur ponctuel est supprimé après la sortie de la commande ; `autoRemove: false` conserve son
état arrêté pour inspection. L'objet d'options accepte également les noms, ports, volumes, réseaux,
étiquettes et points d'entrée. Utilisez le constructeur fluide ci-dessous pour les services de longue
durée et les limites de ressources.

## Configuration des conteneurs {#container-configuration}

### Travailler avec des conteneurs existants {#working-with-existing-containers}

```typescript
// Connect to a running container
const existing = $.docker('web-server');

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/nginx/access.log`) {
  console.log(line);
}

// With a specific user
const asRoot = $.docker({
  container: 'database',
  user: 'root'
});
```

### Exécuter dans un conteneur déjà existant {#running-in-a-container-that-already-exists}

`$.docker({ container })` exécute `docker exec`, de sorte que les montages, le réseau et la durée de
vie du conteneur sont ceux déjà définis. L'option `volumes` y est refusée plutôt qu'ignorée : les
montages sont figés lors de la création d'un conteneur, et les accepter silencieusement signifiait
que la commande s'exécutait sur un système de fichiers différent de celui attendu par l'appelant.
Fournissez une `image` (ou `runMode: 'run'`) pour créer un conteneur doté de ces montages.

`Privileged` et le `defaultEnv` du moteur s'appliquent dans les deux modes. Auparavant, ils
atteignaient `exec` mais pas `run`, ce qui faisait qu'une même configuration de cible avait deux
comportements distincts selon un mode que personne n'avait choisi explicitement.

### Créer de nouveaux conteneurs {#creating-new-containers}

La forme simple `$.docker({ image, ... })` exécute une seule commande attachée. Elle transmet
`image`, `container` (nom), `volumes`, `workdir`, `user`, `env`, `ports`, `network`, `platform`,
`pull`, `labels`, `entrypoint` et `privileged`. Pour un service géré de manière indépendante,
utilisez le constructeur fluide renvoyé par `$.docker()` sans arguments :

```typescript
// Create a named container from an image
const newContainer = $.docker()
  .ephemeral('ubuntu:22.04')
  .name('temp-ubuntu')
  .command(['sleep', '3600']);

await newContainer.start();

// With environment variables
const withEnv = $.docker()
  .ephemeral('postgres:15')
  .name('test-db')
  .env({
    POSTGRES_USER: 'admin',
    POSTGRES_PASSWORD: 'secret',
    POSTGRES_DB: 'testdb'
  });

await withEnv.start();

// With port mapping (host:container)
const webApp = $.docker()
  .ephemeral('nginx:alpine')
  .name('web')
  .port(8080, 80)
  .port(8443, 443);

await webApp.start();
```

`.start()` exécute `docker run -d` avec tout ce qui a été configuré jusqu'ici, puis le même
constructeur permet d'exécuter des commandes avec `.exec()` dans le conteneur en cours
d'exécution, de l'arrêter avec `.stop()`, de le redémarrer avec `.restart()` ou de le supprimer avec
`.remove()`. Rien ne s'exécute tant que vous n'appelez pas l'une de ces méthodes — les appels
ci-dessus ne font que construire la configuration.

## Annulation et propriété {#cancellation-and-ownership}

Le contrat de propriété et de réconciliation suivant est disponible dans Xec 0.13.0. Il n'est pas
fourni par l'ancien paquet 0.12.0.

Le mode run crée d'abord le conteneur, obtient son identifiant complet immuable, puis le démarre
avec stdout/stderr attachés. Le gestionnaire de processus ordinaire expose cette identité via
`handle.resource` (`type: 'docker-container'`, `id`). `handle.pid` identifie toujours la CLI Docker
locale, et non un processus du conteneur.

L'expiration du délai, `AbortSignal`, `handle.kill()` et la libération de l'adaptateur attendent la
fin du transport local et du conteneur détenu. Xec vérifie l'état de Docker, demande un arrêt borné
pour un conteneur encore actif et confirme sa sortie avant de rendre la main. L'arrêt utilise le
signal demandé (SIGTERM par défaut), avec une seconde avant que Docker n'escalade ; SIGKILL n'a aucun
délai de grâce. Le nettoyage partage un budget unique `managementTimeout` (60 secondes par défaut,
également utilisé lorsque les délais ordinaires de gestion sont désactivés). Une observation d'état,
un arrêt ou une suppression qui échoue reste une erreur, y compris avec `nothrow`. Un dépassement de
délai de commande ne devient le code de sortie 124 qu'après cette confirmation.

`autoRemove: false` conserve un conteneur arrêté. Un conteneur non démarré est supprimé lorsque
l'admission a été interrompue, afin qu'un démarrage en attente ne puisse échapper à l'annulation. Un
`create` sans accusé de réception n'autorise jamais un démarrage ; son erreur indique si la ressource
détenue non démarrée a été réconciliée et supprimée, ou si le nettoyage reste non confirmé. Un nom
remplacé de manière concurrente n'est jamais ciblé par le nettoyage.

L'étiquette réservée `sh.xec.execution` reçoit un UUID d'opération unique avant la création et ne
peut pas être fournie via les options utilisateur. Si la réponse de création est perdue, Xec
réconcilie cette étiquette dans le délai de gestion, vérifie l'identifiant complet et l'étiquette,
et ne supprime qu'un conteneur détenu encore non démarré. Des observations d'inventaire vides ne
prouvent pas qu'une requête en cours ne pourra jamais aboutir. Un démon indisponible, une identité
ambiguë, une ressource inattendue en cours d'exécution ou un délai épuisé renvoie une incertitude
explicite avec l'étiquette nécessaire à une inspection ultérieure ; aucune ressource voisine n'est
adoptée.

Le mode exec s'adresse à un conteneur existant dont Xec ne détient pas la durée de vie. Arrêter son
transport local ne prouve **pas** que la commande distante s'est arrêtée, et Xec n'arrête jamais le
conteneur entier pour une annulation d'exec. Pour une tâche exigeant une annulation confirmée,
utilisez un conteneur détenu en mode run disposant des accès réseau ou volume nécessaires plutôt
qu'un conteneur de service longue durée exécutant un shell. SSH et Kubernetes conservent leurs
propres contrats de transport ; ils n'acquièrent pas la garantie de propriété de Docker.

### Propriété durable {#durable-ownership}

Persistez l'intention de l'opération avant l'exécution. Définissez `operationId` sur son UUID et
`retry: { maxRetries: 0 }`. `onResource(resource, signal)` est attendu avant la création avec
l'identité du démon, puis de nouveau avant le démarrage avec l'identifiant complet du conteneur.
Persistez chaque valeur dans le même journal. Le rejet du rappel empêche l'effet suivant ; le signal
qui lui est fourni applique l'échéance de la commande.

`ExecutionResource` ne contient que `type`, `operationId`, `daemonId` et un `id` optionnel. Utilisez
`assertExecutionResource` pour valider les valeurs persistées. `inspectExecution(resource)` est en
lecture seule. `terminateExecution(resource)` arrête et supprime uniquement la ressource détenue
vérifiée. Les deux vérifient l'identifiant natif du démon ; un contexte modifié ou un démon
injoignable ne peut pas prouver l'absence. Une création sans accusé de réception dépourvue
d'identifiant complet reste inconnue même si l'inventaire est vide.

`ExecutionOutcomeUnknownError` porte `code: 'EXECUTION_OUTCOME_UNKNOWN'`,
`kind: 'outcome-unknown'` et des preuves typées sur la ressource. Conservez la barrière de cycle de
vie de l'opération jusqu'à la réconciliation. Un retour normal en mode run confirme le nettoyage ;
avec `autoRemove: true`, l'identifiant complet enregistré est absent, sans autre requête
d'inspection.

Un identifiant d'opération identifie une tentative. L'admission et la relecture idempotente
appartiennent au journal durable de l'appelant, et non à un cache en mémoire. Les nouvelles
tentatives automatiques avec un `operationId` explicite sont refusées ; une nouvelle tentative exige
un nouvel identifiant et un résultat précédent confirmé. Exec dans un conteneur existant ne peut pas
fournir ce contrat de propriété.

Pour une tâche contrainte, utilisez un identifiant d'image locale immuable, `pull: 'never'`, et
`resources: { cpus: 0.5, memoryBytes: 268435456, pidsLimit: 32 }`. Ces réglages sont appliqués par
l'adaptateur run ordinaire, sans commande Docker séparée.

## Gestion des volumes {#volume-management}

### Montage des volumes {#mounting-volumes}

```typescript
// Bind mount
const withBindMount = $.docker()
  .ephemeral('node:18')
  .volume('/local/path', '/container/path')
  .volume('/host/data', '/data', 'ro'); // read-only

// Named volume
const withNamedVolume = $.docker()
  .ephemeral('mysql:8')
  .volumes([
    'mysql-data:/var/lib/mysql',
    'mysql-config:/etc/mysql/conf.d'
  ]);
```

### Opérations sur les volumes {#volume-operations}

```typescript
// Copy files to/from a container, via $.transfer's docker:// URLs
await $.transfer.copy('/local/config.json', 'docker://app:/app/config.json');
await $.transfer.copy('docker://app:/app/logs', '/local/backup/logs', { recursive: true });

// Create a named volume
await $.docker().volume('app-data').create();

// Check it exists / inspect it
const exists = await $.docker().volume('app-data').exists();
const info = await $.docker().volume('app-data').inspect();

// Remove a volume
await $.docker().volume('old-data').remove();
```

## Configuration réseau {#network-configuration}

### Modes réseau {#network-modes}

```typescript
// Host network
const hostNetwork = $.docker().ephemeral('nginx').network('host');

// Custom network
const customNetwork = $.docker().ephemeral('api').network('my-app-network');

// No network
const isolated = $.docker().ephemeral('tool').network('none');
```

### Gestion des réseaux {#network-management}

```typescript
// Create a network
await $.docker().network('app-network').create({
  driver: 'bridge',
  subnet: '172.20.0.0/16',
  gateway: '172.20.0.1'
});

// Connect a running container to it
await $.docker().network('app-network').connect('web', {
  alias: ['web-service']
});

// Disconnect
await $.docker().network('app-network').disconnect('web');
```

## Intégration Docker Compose {#docker-compose-integration}

### Travailler avec des projets Compose {#working-with-compose-projects}

```typescript
// $.docker() with no arguments returns the fluent API; .compose(file?) from there
const compose = $.docker().compose('docker-compose.yml').withProject('myapp');

// Start services
await compose.up(/* detached */ true, /* build */ true);

// Execute a command in a service
await compose.exec('web', 'npm run migrate');

// View logs
const webLogs = await compose.logs('web', /* follow */ false, /* tail */ 100);

// Stop services
await compose.down(/* removeVolumes */ true);
```

### Opérations Compose {#compose-operations}

```typescript
const compose = $.docker().compose('docker-compose.yml');

// Restart a service
await compose.restart('web');

// List running services
const running = await compose.ps();

// Build one or more services
await compose.build('web');
```

Il n'existe aujourd'hui aucune sous-cible `.scale(...)` ou `.service(name)` sur l'API fluide Compose
— mettez à l'échelle en passant `--scale` via une commande brute si vous en avez besoin
(`` $.docker().run`compose -f docker-compose.yml up -d --scale worker=3` ``), et atteignez un
service individuel de la même manière que n'importe quel conteneur, avec
`$.docker('<compose-project>_web_1')` ou `$.docker().container(name)` une fois que vous connaissez le
nom de conteneur attribué par Compose.

## Cycle de vie des conteneurs {#container-lifecycle}

### Gestion du cycle de vie {#lifecycle-management}

```typescript
const container = $.docker().ephemeral('app:latest').name('my-app');

// Start container
await container.start();

// Check status
const status = await container.status();
console.log(status.running, status.healthy);

// Restart
await container.restart();

// Remove
await container.remove();
```

Il n'y a pas de méthode `.pause()` / `.unpause()` sur le constructeur fluide — mettez un conteneur
en pause avec une commande simple si nécessaire : `` $.docker().run`pause my-app` ``.

### Arrêt progressif {#graceful-shutdown}

`DockerAdapter.stopContainer(nameOrId, timeoutSeconds)` et `DockerContainer.stop(timeoutSeconds)`
acceptent un intervalle de grâce entier optionnel de 0 à 600 secondes. Zéro demande à Docker
d'arrêter immédiatement. L'omettre préserve la valeur par défaut configurée dans Docker. L'adaptateur
ajoute un intervalle de grâce explicite à son `managementTimeout` (en millisecondes, 60 000 par
défaut), afin que sa propre échéance de requête n'interrompe pas l'intervalle d'arrêt demandé. Un
appelant RPC doit prévoir suffisamment de temps pour les deux intervalles et le surcoût de transport.
Un `managementTimeout: 0` configuré explicitement maintient l'échéance de requête désactivée ; il ne
désactive pas l'intervalle de grâce propre à Docker.

`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds })` utilise le même contrat
d'arrêt avant de supprimer l'identité immuable observée du conteneur. Un échec de transport reste un
résultat non confirmé : inspectez l'état avant de réessayer. L'arrêt est une opération de cycle de
vie native ; il ne modifie pas l'état souhaité d'un contrôleur externe. Un contrôleur tel
qu'Omnitron peut redémarrer le conteneur tant que sa pile reste déclarée en cours d'exécution.

### Vérifications de santé {#health-checks}

```typescript
const healthy = $.docker()
  .ephemeral('app')
  .name('app')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost/health'], {
    interval: '30s',
    timeout: '3s',
    retries: 3,
    startPeriod: '40s'
  });

await healthy.start();

// Wait for the container to be running and, since a healthcheck is
// configured, for it to report healthy
await healthy.waitForReady(60000);

// Check status directly
const status = await healthy.status();
if (!status.healthy) {
  console.error('Container unhealthy');
}
```

## Gestion des images {#image-management}

### Construction d'images {#building-images}

```typescript
// Build from a Dockerfile
await $.docker()
  .build('./app', 'myapp:latest')
  .dockerfile('Dockerfile')
  .buildArg('NODE_VERSION', '18')
  .buildArg('ENV', 'production')
  .execute();

// Multi-stage build, targeting a specific stage
await $.docker()
  .build('.', 'app:prod')
  .dockerfile('Dockerfile.multi')
  .target('production')
  .execute();

// Control Docker's own build-progress output format
await $.docker()
  .build('.', 'app:dev')
  .progress('plain')
  .execute();
```

`.execute()` exécute la construction et se résout vers le tag qui a été construit. Il n'existe
aucun rappel de progression par couche — `.progress()` sélectionne uniquement lequel des styles de
sortie propres à Docker (`auto`, `plain`, `tty`) est affiché pendant la construction.

### Opérations sur les images {#image-operations}

```typescript
// Pull an image
await $.docker().pull('node:18-alpine');

// Tag and push, as plain docker commands — there's no dedicated wrapper
await $.docker().run`tag app:latest app:v1.0.0`;
await $.docker().run`push myregistry.com/app:latest`;

// Remove an image
await $.docker().rmi('old-app:v0.9.0');

// List images
const images = await $.docker().images();
```

## Journalisation {#logging}

```typescript
const container = $.docker().ephemeral('app').name('app');
await container.start();

// One-shot log retrieval
const logs = await container.logs({ tail: 50, timestamps: true });
console.log(logs);
```

`.logs({ follow: true })` sur le constructeur fluide attend malgré tout l'invocation complète de
`docker logs -f`, qui ne se termine jamais d'elle-même — ce n'est pas adapté au suivi en continu.
Pour diffuser les journaux au fil de leur arrivée, exécutez directement la commande et laissez la
gestion de flux native de Xec s'en charger :

```typescript
const container_name = 'app';
for await (const line of $`docker logs -f ${container_name}`) {
  console.log('LOG:', line);
}
```

Concernant les statistiques, il n'existe pas non plus d'API dédiée — exécutez `docker stats` de la
même manière :

```typescript
const container_name = 'app';
const stats = await $`docker stats --no-stream --format '{{json .}}' ${container_name}`.json();
console.log(stats);
```

## Options avancées des conteneurs {#advanced-container-options}

Le constructeur éphémère couvre l'essentiel de ce qu'expose `docker run` : limites de ressources,
politique de redémarrage et quelques options liées à la sécurité.

```typescript
const configured = $.docker()
  .ephemeral('app')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .privileged(false)
  .capAdd(['NET_ADMIN'])
  .capDrop(['ALL'])
  .labels({
    'com.example.app': 'web',
    'com.example.version': '1.0.0'
  });
```

Interrogez les conteneurs par étiquette avec une commande simple — il n'existe pas de constructeur de
filtre côté Xec : `` $.docker().run`ps --filter label=com.example.app=web` ``.

## Gestion des erreurs {#error-handling}

Les échecs Docker lèvent `DockerError` (contenant `container`, `operation` et `originalError`) ou,
pour une simple commande ciblant un `container`, `CommandError` — les deux étendent `ExecutionError`
et portent un champ `kind` sur lequel vous pouvez aiguiller plutôt que d'analyser le message :

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const container = $.docker('app');

try {
  await container`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Container does not exist');
    } else if (error.kind === 'connection-refused') {
      console.error('Docker daemon not accessible');
    }
  }
}
```

## Détails d'implémentation {#implementation-details}

L'adaptateur Docker est implémenté à travers :
- `packages/core/src/adapters/docker/index.ts` — implémentation principale de l'adaptateur, plus les assistants bas niveau pour compose/build
- `packages/core/src/adapters/docker/docker-fluent-api/` — l'API fluide présentée tout au long de cette page (`ephemeral()`, `container()`, `build()`, `compose()`, `network()`, `volume()`, `swarm()`)
- `packages/core/src/adapters/docker/docker-api.ts` — `DockerContainer`, un wrapper de cycle de vie de plus bas niveau utilisé en interne

## Voir aussi {#see-also}

- [Adaptateur SSH](/fr/docs/core/execution-engine/adapters/ssh-adapter)
- [Adaptateur Kubernetes](/fr/docs/core/execution-engine/adapters/k8s-adapter)
- [Diffusion en continu](/fr/docs/core/execution-engine/features/streaming)
