---
title: "Simulation d'API"
description: "Simulez des serveurs et services d'API pour le développement et les tests"
slug: "/fr/docs/recipes/development/api-mocking"
locale: "fr"
canonicalId: "recipes/development/api-mocking"
canonicalSha256: "1ca0dd694e66cdac"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Recette de simulation d'API {#api-mocking-recipe}

## Référence d'implémentation {#implementation-reference}

Cette recette utilise l'API d'exécution publique de Xec et les API standard de Node. Ses points
d'entrée Xec sont :

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Vue d'ensemble {#overview}

Déclarez l'outil de simulation choisi dans le fichier de verrouillage de l'application et ses
commandes de lancement dans `package.json`. Les exemples ci-dessous utilisent des scripts appartenant
au projet : mock:json, mock:wiremock, mock:express et mock:graphql. Ils illustrent l'orchestration
Xec ; l'implémentation des simulacres ainsi que les tests de leurs routes et schémas appartiennent à
l'application. Aucune dépendance n'est installée implicitement à l'exécution.

## Simulacre JSON Server {#json-server-mock}

### Configuration rapide de JSON Server {#quick-json-server-setup}

```typescript
import { mkdir, writeFile } from 'node:fs/promises';

await mkdir('.fixtures', { recursive: true });
await writeFile('.fixtures/api.json', JSON.stringify({
  users: [
    { id: '1', name: 'Alice', email: 'alice@example.invalid' },
    { id: '2', name: 'Bob', email: 'bob@example.invalid' }
  ]
}, null, 2));
// The project's mock:json script starts its pinned JSON Server on loopback.
// Keep it in the foreground so failure and cancellation propagate through Xec.
await $`npm run mock:json`;
```

### JSON Server avec Docker {#json-server-with-docker}

```typescript
// docker-compose.mock.yml belongs to the project: pin its image, publish only
// a loopback test port, and mount .fixtures/api.json read-only.
await $`docker compose -f docker-compose.mock.yml up -d --wait`;
await $`docker compose -f docker-compose.mock.yml ps`;
```

## Configuration de WireMock {#wiremock-setup}

### WireMock pour les simulations complexes {#wiremock-for-complex-mocking}

```typescript
import { mkdir, writeFile } from 'node:fs/promises';

await mkdir('.fixtures/wiremock/mappings', { recursive: true });
const login = {
  request: {
    method: 'POST',
    url: '/api/auth/login',
    bodyPatterns: [
      { matchesJsonPath: '$.email' },
      { matchesJsonPath: '$.password' }
    ]
  },
  response: {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    jsonBody: { token: 'synthetic-test-token' }
  }
};
await writeFile('.fixtures/wiremock/mappings/login.json', JSON.stringify(login, null, 2));
// The application owns the pinned WireMock dependency/container and its mount.
await $`npm run mock:wiremock`;
```

## Serveur de simulation Express personnalisé {#custom-express-mock-server}

### Serveur Express avec TypeScript {#express-server-with-typescript}

```typescript
// Keep the mock server as an ordinary application module, with declared
// Express dependencies and its own route tests. Xec orchestrates that module.
await $`npm run typecheck:mock`;
await $`npm run mock:express`;
```

### Exécution du serveur personnalisé {#running-the-custom-server}

```typescript
// mock:express must bind 127.0.0.1 and honor PORT; do not expose test fixtures publicly.
await $`npm run mock:express`.env({ HOST: '127.0.0.1', PORT: '3001' });
```

## Serveur de simulation GraphQL {#graphql-mock-server}

### Simulacre Apollo Server {#apollo-server-mock}

```typescript
// The project's GraphQL schema/resolvers remain in a tested module. Do not
// generate source strings or install dependencies at runtime in the orchestrator.
await $`npm run test:mock-schema`;
await $`npm run mock:graphql`;
```

## Tester avec des API simulées {#testing-with-mock-apis}

### Exemple de test d'intégration {#integration-test-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
import { getExecutionSignal } from '@xec-sh/core';

const stop = new AbortController();
const inherited = getExecutionSignal();
const signal = inherited ? AbortSignal.any([stop.signal, inherited]) : stop.signal;
const server = $`npm run mock:json`.env({ HOST: '127.0.0.1', PORT: '3001' })
  .signal(signal).nothrow().start();
try {
  await HealthChecker.create().http('http://127.0.0.1:3001/users', { timeout: 1000 })
    .waitUntilHealthy({ timeout: 10_000, interval: 100, signal });
  const response = await fetch('http://127.0.0.1:3001/users', { signal: AbortSignal.any([signal, AbortSignal.timeout(2000)]) });
  if (!response.ok) throw new Error(`Mock returned HTTP ${response.status}`);
  const users: unknown = await response.json();
  if (!Array.isArray(users) || users.length !== 2) throw new Error('Expected both configured fixture users');
  await $`npm run test:api`.env({ API_URL: 'http://127.0.0.1:3001' }).signal(signal);
} finally {
  stop.abort();
  await server; // Terminate only the process owned here; never pkill by command name.
}
```

## Configuration du service de simulation {#mock-service-configuration}

### Configuration Xec {#xec-configuration}

Enregistrez l'exemple d'intégration sous `scripts/test-api.ts`. Chaque commande de serveur s'exécute
au premier plan ; le propriétaire de ce processus est également responsable de son arrêt. Aucune
recherche par nom de processus ni aucun `pkill` global n'est nécessaire.

```yaml
version: '1.0'
tasks:
  mock:json:
    command: npm run mock:json
  mock:wiremock:
    command: npm run mock:wiremock
  mock:graphql:
    command: npm run mock:graphql
  test:api:
    description: Start one owned mock, await health, test and clean up
    command: xec run scripts/test-api.ts
```

## Caractéristiques de performance {#performance-characteristics}

### Performance du serveur de simulation {#mock-server-performance}

Mesurez l'implémentation de simulation choisie avec la forme réelle des fixtures de l'application et
la concurrence des requêtes.

### Temps de réponse {#response-times}

Utilisez des échéances explicites de disponibilité et de requête. Une latence artificielle doit être
un scénario de simulation déclaré, et non une pause fixe tenant lieu de validation d'acceptation
du serveur.

### Utilisation des ressources {#resource-usage}

Liez les serveurs simulés à la boucle locale et ne nettoyez que les processus et conteneurs détenus.
Xec ne fournit pas de routeur HTTP applicatif et n'embarque ni Express, ni Apollo, ni JSON Server, ni
WireMock.

## Bonnes pratiques {#best-practices}

1. **Versionner les données de simulation**
   - Conserver `db.json` dans git
   - Utiliser `.gitignore` pour les données générées
   - Maintenir des scripts d'amorçage

2. **Réponses de simulation cohérentes**
   - Utiliser des identifiants déterministes
   - Horodatages cohérents
   - Scénarios d'erreur prévisibles

3. **Séparation des environnements**
   - Ports différents pour différents simulacres
   - Configurations propres à chaque environnement
   - Conventions de nommage claires

4. **Gestion de l'état des simulacres**
   - Réinitialiser entre les exécutions de tests
   - Capacités d'instantané et de restauration
   - Points de terminaison dédiés à la remise à zéro de l'état

## Dépannage {#troubleshooting}

### Problèmes courants {#common-issues}

1. **Conflits de ports**
   ```bash
   # Find process using port
   lsof -i :3000
   # Kill process
   kill -9 <PID>
   ```

2. **Corruption des données simulées**
   ```bash
   # Restore from backup
   cp db.backup.json db.json
   # Restart server
   ```

3. **Problèmes réseau Docker**
   ```bash
   # Use host network
   docker run --network host ...
   ```

## Recettes connexes {#related-recipes}

- [Configuration de base de données](./database-setup.md) - Configuration de base de données
- [Données de test](./test-data.md) - Générer des données de test
- [Rechargement à chaud](./hot-reload.md) - Flux de travail de développement
- [GitHub Actions](../integration/github-actions.md) - CI/CD avec des simulacres

## Voir aussi {#see-also}

- [Opérations HTTP](../../scripting/basics/command-execution.md)
- [Cibles Docker](../../targets/docker/overview.md)
- [Guide des tests](../../guides/automation/testing.md)
