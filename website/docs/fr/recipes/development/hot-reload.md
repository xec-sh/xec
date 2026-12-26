---
title: "Workflows de développement avec rechargement à chaud"
description: "Mettre en place le rechargement à chaud et des workflows de développement en direct avec Xec"
slug: "/fr/docs/recipes/development/hot-reload"
locale: "fr"
canonicalId: "recipes/development/hot-reload"
canonicalSha256: "5e1217d7ccc785ae"
source_files:
  - apps/xec/src/commands/watch.ts
  - packages/loader/src/watch/file-watcher.ts
---

# Workflows de développement avec rechargement à chaud {#hot-reload-development-workflows}

## Problème {#problem}

Mettre en place des workflows de développement efficaces avec reconstruction
automatique, remplacement de modules à chaud (HMR) et rechargement synchronisé
du navigateur entre plusieurs services et environnements.

## Solution {#solution}

Xec fournit des fonctionnalités intégrées de surveillance de fichiers et
d'exécution de commandes, tandis que le serveur de développement choisi gère le
HMR et les redémarrages du backend. Utilisez l'observateur partagé de Xec pour
les étapes de construction supplémentaires plutôt que d'introduire un second
observateur ou un autre protocole de rechargement.

## Exemple rapide {#quick-example}

```typescript
// The package scripts own their framework's HMR/restart behavior.
// Xec awaits both programs and propagates failure and cancellation.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`
], { maxConcurrency: 2 });
```

## Recettes complètes de rechargement à chaud {#complete-hot-reload-recipes}

### Configuration {#configuration}

```yaml
version: '1.0'
tasks:
  dev:
    description: Start the project development servers
    command: xec run scripts/dev-server.ts
  watch-assets:
    description: Rebuild additional assets through Xec's shared watcher
    command: xec watch local "src/assets/**/*" --command "npm run build:assets"
```

### Serveur de développement full-stack {#full-stack-development-server}

```typescript
// scripts/dev-server.ts
import { $ } from '@xec-sh/core';

// Vite/React/your backend runtime own HMR and process replacement. Xec does not
// create another WebSocket protocol or rewrite the application's configuration.
// Define these scripts in package.json before starting this orchestrator.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`,
  $`xec watch local "src/assets/**/*" --command "npm run build:assets"`
], { maxConcurrency: 3 });
```

### Rechargement à chaud pour le développement mobile {#mobile-development-hot-reload}

```typescript
// Let the project's installed mobile toolchain own hot reload and device selection.
// Start the desired emulator separately; do not start every device implicitly.
const platform = args[0];
if (platform === 'react-native') {
  await $`npm run dev:mobile`;
} else if (platform === 'flutter') {
  await $`flutter run --hot`;
} else {
  throw new Error('Select react-native or flutter');
}
```

## Exemples d'utilisation {#usage-examples}

```bash
# Start full development environment
xec dev

# Watch specific files
xec watch local "src/**/*.ts" --command "npm run build"

# Run the full-stack script directly
xec run scripts/dev-server.ts

# Mobile development
xec run scripts/mobile-dev.ts react-native
```

## Bonnes pratiques {#best-practices}

1. **Utilisez la surveillance de fichiers efficacement** avec des motifs d'exclusion appropriés
2. **Temporisez les changements rapides (debounce)** pour éviter les reconstructions excessives
3. **Implémentez un arrêt gracieux** pour tous les processus
4. **Utilisez le remplacement de modules à chaud (HMR)** lorsque c'est possible
5. **Séparez les processus de construction et de service**
6. **Surveillez l'utilisation de la mémoire** lors de longues sessions de développement
7. **Mettez les dépendances en cache** pour accélérer les reconstructions

## Dépannage {#troubleshooting}

### Port déjà utilisé {#port-already-in-use}

Inspectez le processus à l'écoute et le port configuré du serveur. N'arrêtez que
le processus de développement qui vous appartient, ou sélectionnez un autre port
via la configuration de ce serveur.

```bash
lsof -i :3000
```

### Le rechargement à chaud ne fonctionne pas {#hot-reload-not-working}

Vérifiez d'abord la sortie du serveur de développement. Confirmez le chemin
surveillé, les répertoires ignorés et si l'outil attend un redémarrage complet ou
prend en charge le HMR. Utilisez l'observateur de Xec pour les fichiers situés en
dehors du graphe de surveillance de ce framework ; évitez que deux outils ne
reconstruisent le même répertoire de sortie.

## Sujets associés {#related-topics}

- [Configuration de base de données](database-setup.md)
- [Simulation d'API](api-mocking.md)
- [Génération de données de test](test-data.md)
- [Développement Docker](../deployment/docker-deploy.md)
