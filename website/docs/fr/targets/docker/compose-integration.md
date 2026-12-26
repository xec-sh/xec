---
sidebar_position: 5
title: "Intégration Docker Compose"
description: "Travailler avec Docker Compose dans Xec"
slug: "/fr/docs/targets/docker/compose-integration"
locale: "fr"
canonicalId: "targets/docker/compose-integration"
canonicalSha256: "0057409f76ec7dc7"
---

# Intégration Docker Compose {#docker-compose-integration}

## Vue d'ensemble {#overview}

Xec s'intègre avec Docker Compose via l'API fluide Docker : `$.docker().compose(file?)` renvoie un
gestionnaire Compose lié à un fichier Compose optionnel (la découverte automatique de la CLI
`docker compose` s'applique lorsqu'aucun fichier n'est fourni). Toutes les opérations délèguent à
`docker compose`, tout ce que la CLI prend en charge est donc disponible.

## Obtenir un gestionnaire Compose {#getting-a-compose-handle}

```typescript
import { $ } from '@xec-sh/core';

// Default compose file discovery (docker-compose.yml, compose.yaml, ...)
const compose = $.docker().compose();

// Explicit file
const prod = $.docker().compose('docker-compose.prod.yml');

// Builder options
const staged = $.docker()
  .compose('docker-compose.yml')
  .withProject('myapp-staging')       // -p project name
  .withProfiles('frontend', 'debug')  // --profile ...
  .withEnv({ TAG: 'v1.2.3' });        // environment for the compose process
```

`withEnv` applique des variables d'environnement à chaque commande Compose. Des gestionnaires avec
des valeurs différentes peuvent s'exécuter simultanément, et l'environnement du processus appelant est
préservé.

Le constructeur accepte un seul fichier Compose. Pour des surcharges `-f file1 -f file2`, passez
directement à l'adaptateur, qui accepte un tableau :

```typescript
const compose = $.docker().compose();

const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.composeUp({ file: ['docker-compose.yml', 'docker-compose.override.yml'] });
```

## Démarrer et arrêter des services {#starting-and-stopping-services}

```typescript
const compose = $.docker().compose();

// Start all services, detached (default). Second argument builds first.
await compose.up();            // docker compose up -d
await compose.up(true, true);  // docker compose up -d --build

// Start / stop / restart specific services
await compose.start('web', 'api');
await compose.stop('web');
await compose.restart('web', 'worker');

// Build services
await compose.build();          // all
await compose.build('web');     // specific

// Tear down. First argument removes volumes, second removes images.
await compose.down();           // docker compose down
await compose.down(true);       // docker compose down -v
```

## Exécuter des commandes dans des services {#executing-commands-in-services}

```typescript
const compose = $.docker().compose();

// Execute in a running service container
const result = await compose.exec('web', 'npm test');
console.log(result.stdout);

await compose.exec('api', 'python manage.py migrate');
```

Pour des sessions interactives ou davantage de contrôle (utilisateur, répertoire de travail, flux),
ciblez directement le conteneur sous-jacent avec l'adaptateur Docker :

```typescript
// Compose containers are named <project>-<service>-<index>
await $.docker({ container: 'myapp-web-1', user: 'node' })`npm run repl`.interactive();
```

## Journaux et statut {#logs-and-status}

```typescript
const compose = $.docker().compose();

// All service logs
const logs = await compose.logs();

// One service, last 100 lines
const webLogs = await compose.logs('web', false, 100);

// List service containers
const status = await compose.ps();   // docker compose ps output
console.log(status);
```

Pour un suivi en direct des journaux, itérez sur la sortie de la commande :

```typescript
for await (const line of $`docker compose logs -f --tail 100 web`) {
  console.log(`[web] ${line}`);
}
```

## Mise à l'échelle {#scaling}

Il n'y a pas de méthode dédiée de mise à l'échelle — utilisez la forme CLI :

```typescript
await $`docker compose up -d --scale worker=5 --no-recreate`;
```

## Configuration via les cibles Xec {#configuration-via-xec-targets}

Les conteneurs gérés par Compose sont des conteneurs Docker ordinaires ; ils peuvent donc être
adressés en tant que cibles Xec une fois démarrés :

```yaml
# .xec/config.yaml
targets:
  containers:
    web:
      container: myapp-web-1
    db:
      container: myapp-db-1
```

```bash
xec in containers.web "npm test"
xec logs containers.web --follow
```

## Exemple CI/CD {#cicd-example}

```typescript
import { $ } from '@xec-sh/core';

async function integrationTests() {
  const compose = $.docker().compose('docker-compose.test.yml');

  try {
    await compose.up(true, true);          // build and start
    await compose.exec('web', 'npm run wait-for-db');
    const tests = await compose.exec('web', 'npm test');
    console.log(tests.stdout);
  } finally {
    await compose.down(true);              // clean up incl. volumes
  }
}
```

## Documentation connexe {#related-documentation}

- [Vue d'ensemble des cibles Docker](./overview.md) - Bases de l'exécution Docker
- [Cycle de vie des conteneurs](./container-lifecycle.md) - Gestion des conteneurs
- [Gestion des volumes](./volume-management.md) - Opérations sur les volumes
- [Réseaux](./networking.md) - Réseautage Docker
