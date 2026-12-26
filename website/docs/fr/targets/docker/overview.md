---
sidebar_position: 1
title: "Présentation de la cible Docker"
description: "Exécution de commandes en conteneur, gestion du cycle de vie et opérations Docker"
slug: "/fr/docs/targets/docker/overview"
locale: "fr"
canonicalId: "targets/docker/overview"
canonicalSha256: "b63a03b9dc78fd2a"
---

# Présentation de la cible Docker {#docker-target-overview}

Les cibles Docker exécutent des commandes à l'intérieur de conteneurs. Xec appelle votre CLI `docker` locale (`packages/core/src/adapters/docker/`) — il n'y a pas de client d'API Docker Engine embarqué — et ajoute par-dessus une API fluide (`$.docker()`) pour le cycle de vie des conteneurs, Compose, les réseaux, les volumes et les images.

```typescript
import { $ } from '@xec-sh/core';

await $.docker('my-app')`ls -la`;
```

## Configuration de la cible {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  containers:
    app:
      container: my-app  # Container name or ID

    database:
      container: postgres-db
      user: postgres      # Execute as specific user

    web-app:
      container: web-app
      user: www-data
      workdir: /app
      env:
        NODE_ENV: production
        PORT: "3000"
      tty: true

      # Ephemeral: run in a fresh container from an image instead of
      # execing into an existing one
      # image: node:22-alpine
      # runMode: run
      # volumes:
      #   - ./app:/app
      # autoRemove: true
```

## Exécution dans un conteneur {#container-execution}

```typescript
// Execute in an existing container — string shorthand
await $.docker('my-app')`ls -la`;

// Same, with options
await $.docker({ container: 'my-app', user: 'node', workdir: '/app' })`npm install`;

// Ephemeral container from an image, removed automatically after the command
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./app:/app'],
  workdir: '/app'
})`npm test`;

// Per-command environment overrides values declared on the target.
await $.docker('my-app').env({ NODE_ENV: 'production', DEBUG: 'app:*' })`npm start`;

// Interactive execution (on the process, not the engine)
await $.docker('my-app')`/bin/bash`.interactive();

// Stream output line by line
for await (const line of $.docker('my-app')`cat /data/large-file.csv`) {
  console.log(line);
}

// Pipe between containers
await $.docker('source')`cat data.sql`
  .pipe($.docker('postgres')`psql -U postgres`);
```

Les cibles sous forme d'objet transmettent leurs options de création déclarées à `docker run`, notamment l'environnement, les ports, le réseau, la plateforme, le téléchargement d'image, le point d'entrée et les étiquettes. `workingDir` et `workdir` sélectionnent le répertoire du conteneur. Les options réservées à la création passées à un conteneur existant sont rejetées avec une explication.

## L'API fluide {#the-fluent-api}

Appeler `$.docker()` sans arguments retourne l'API Docker fluide — toute la surface du constructeur, et pas seulement des raccourcis `exec` :

```typescript
const docker = $.docker();

// Ephemeral container builder — every setter here actually reaches `docker run`
await docker
  .ephemeral('node:22-alpine')
  .env({ NODE_ENV: 'test' })
  .volume('./app', '/app')
  .workdir('/app')
  .autoRemove()
  .run`npm test`;

// Persistent container management
const app = docker.container('my-app');
await app.start();
await app.exec`npm run migrate`;
const logs = await app.logs({ tail: 100 });
await app.restart();
await app.stop();

if (await app.isRunning()) {
  console.log('Container state:', await app.info());
}
```

Consultez [Cycle de vie des conteneurs](./container-lifecycle.md) pour la surface complète du constructeur (`.ports()`, `.healthcheck()`, `.memory()`, les hooks de cycle de vie, et ce qui s'applique à un conteneur persistant par rapport à un conteneur éphémère — ils ne partagent pas les mêmes options effectives).

## Docker Compose {#docker-compose}

```typescript
const compose = $.docker().compose('docker-compose.yml');
await compose.up(true, true);       // detached, build first
await compose.exec('web', 'npm test');
await compose.down(true);           // also remove volumes
```

Référence complète : [Intégration Compose](./compose-integration.md).

## Volumes et réseaux {#volumes-and-networks}

```typescript
await $.docker().volume('app-data').create({ driver: 'local' });
await $.docker().network('app-network').create({ driver: 'bridge' });
await $.docker().network('app-network').connect('my-app', { alias: ['app', 'web'] });
```

Le transfert de fichiers vers et depuis les conteneurs passe par `docker cp`, et non par une API de volumes :

```typescript
await $`docker cp ./data my-app:/app/data`;
await $`docker cp my-app:/app/logs ./logs`;
```

Détails : [Gestion des volumes](./volume-management.md), [Réseau](./networking.md).

## Gestion des images {#image-management}

```typescript
const docker = $.docker();

await docker.pull('node:22-alpine');
await docker.build('.', 'my-app:latest').execute();
console.log(await docker.images());
console.log(await docker.ps(true));   // true = include stopped
await docker.rm('old-container', true);
await docker.rmi('my-app:old');
```

## Configuration de l'adaptateur {#adapter-configuration}

Les valeurs par défaut de l'adaptateur Docker sont définies une fois, globalement, via `configure()` — et non en construisant `new DockerAdapter()` vous-même (cette instance ne serait pas reliée à `$`) :

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    docker: {
      managementTimeout: 30_000,     // inspect/ps/start/stop/cp — default 60s
      transferTimeout: 20 * 60_000,  // pull/push/build/compose up — default 10min
      defaultExecOptions: {
        User: '1000:1000',
        WorkingDir: '/workspace',
        Env: ['NODE_ENV=production'],
      },
      autoCreate: {
        enabled: true,
        image: 'alpine:latest',
        autoRemove: true,
      },
    },
  },
});
```

`defaultExecOptions.Env` sert de repli : un appel chaîné `.env(...)` (ou un champ `env` brut sur la commande) le remplace toujours pour la même clé. `autoCreate` crée et démarre de manière transparente un conteneur jetable la première fois que vous ciblez un nom de conteneur qui n'existe pas encore, et le supprime lors de `dispose()` si `autoRemove` est activé.

L'adaptateur exécute toujours un binaire `docker` local — il ne lit pas `socketPath`, `host`, `port` ou `version` depuis cette configuration, de sorte que ces champs n'ont aucun effet. Pour atteindre un démon distant, configurez-le de la même manière que pour toute autre invocation de `docker` (`DOCKER_HOST`, `docker context use`), et non via xec.

### Événements {#events}

```typescript
const adapter = $.getAdapter('docker');
adapter?.on('docker:run', (e) => console.log('run:', e.image, e.container));
adapter?.on('docker:exec', (e) => console.log('exec:', e.container, e.command));
adapter?.on('temp:cleanup', (e) => console.log('cleaned up:', e.path));
```

### Disponibilité {#availability}

```typescript
const available = await $.getAdapter('docker')?.isAvailable();
if (!available) {
  console.error('Docker is not available');
}
```

## Gestion des erreurs {#error-handling}

```typescript
import { DockerError } from '@xec-sh/core';

try {
  await $.docker('my-app')`command`;
} catch (error) {
  if (error instanceof DockerError) {
    console.error(error.container, error.operation, error.message);
  }
}

// Or without exceptions
const result = await $.docker('my-app')`command`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

## Bonnes pratiques {#best-practices}

1. **Utilisez des étiquettes d'image spécifiques** plutôt que `latest`
2. **Exécutez les conteneurs en tant qu'utilisateur non-root**
3. **Définissez des limites de ressources** pour éviter l'épuisement des ressources (`memory()`/`cpus()` sur le constructeur éphémère)
4. **Utilisez des vérifications de santé** pour les conteneurs de production (`healthcheck()` sur le constructeur)
5. **Maintenez les conteneurs en cours d'exécution** et utilisez `exec` pour les commandes répétées — l'exécution dans un conteneur existant évite complètement le démarrage du conteneur, alors qu'un conteneur éphémère en paie le coût à chaque appel

## Documentation associée {#related-documentation}

- [Cycle de vie des conteneurs](./container-lifecycle.md) - Gestion détaillée du cycle de vie
- [Intégration Compose](./compose-integration.md) - Utilisation de Docker Compose
- [Gestion des volumes](./volume-management.md) - Opérations sur les volumes
- [Réseau](./networking.md) - Réseau Docker
- [API de l'adaptateur Docker](../../core/execution-engine/adapters/docker-adapter.md) - Référence de l'API
