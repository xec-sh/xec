---
title: "Génération de données de test"
description: "Générer des données de test réalistes pour le développement et les tests"
slug: "/fr/docs/recipes/development/test-data"
locale: "fr"
canonicalId: "recipes/development/test-data"
canonicalSha256: "9532fcca1a54006b"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# Recette de génération de données de test {#test-data-generation-recipe}

## Référence d'implémentation {#implementation-reference}

Cette recette utilise l'API publique d'exécution de Xec et les API standard de Node. Ses points d'entrée Xec sont :

- `apps/xec/src/commands/run.ts`
- `packages/core/src/core/execution-engine.ts`

## Aperçu {#overview}

Cette recette montre comment générer des données de test réalistes pour le développement et les tests à l'aide de jeux de données déterministes et de flux Node standard, orchestrés par Xec. Si l'application nécessite des noms ou des paramètres régionaux générés de manière réaliste, déclarez et testez un générateur dédié dans cette application ; Xec n'embarque pas Faker.

## Génération de données de base {#basic-data-generation}

### Génération de données utilisateur {#user-data-generation}

```typescript
// scripts/generate-users.ts
import { mkdir, writeFile } from 'node:fs/promises';

// Fixed values make failures reproducible; these addresses cannot receive email.
const users = Array.from({ length: 100 }, (_, index) => ({
  id: index + 1,
  name: `Fixture user ${index + 1}`,
  email: `user-${index + 1}@example.invalid`,
  role: index === 0 ? 'admin' : 'user',
  active: index % 10 !== 0
}));
await mkdir('.fixtures', { recursive: true });
await writeFile('.fixtures/users.json', JSON.stringify(users, null, 2));
```

### Génération de données produit {#product-data-generation}

```typescript
// scripts/generate-products.ts
import { mkdir, writeFile } from 'node:fs/promises';

const categories = ['books', 'hardware', 'clothing'] as const;
const products = Array.from({ length: 100 }, (_, index) => ({
  id: index + 1,
  sku: `FIXTURE-${String(index + 1).padStart(4, '0')}`,
  name: `Fixture product ${index + 1}`,
  category: categories[index % categories.length],
  priceCents: 100 + index * 37,
  stock: index % 20
}));
await mkdir('.fixtures', { recursive: true });
await writeFile('.fixtures/products.json', JSON.stringify(products, null, 2));
```

## Génération de données relationnelles {#relational-data-generation}

### Données de commandes et de transactions {#order-and-transaction-data}

```typescript
// scripts/generate-orders.ts
import { mkdir, writeFile } from 'node:fs/promises';

// IDs refer to the deterministic 100-user and 100-product datasets above.
const orders = Array.from({ length: 250 }, (_, index) => ({
  id: index + 1,
  userId: (index % 100) + 1,
  productId: ((index * 7) % 100) + 1,
  quantity: (index % 3) + 1,
  state: index % 5 === 0 ? 'pending' : 'completed'
}));
await mkdir('.fixtures', { recursive: true });
await writeFile('.fixtures/orders.json', JSON.stringify(orders, null, 2));
```

## Données de séries temporelles {#time-series-data}

### Données de métriques et d'analytique {#metrics-and-analytics-data}

```typescript
// scripts/generate-metrics.ts
import { mkdir, writeFile } from 'node:fs/promises';

const start = Date.parse('2026-01-01T00:00:00Z');
const metrics = Array.from({ length: 1440 }, (_, minute) => ({
  timestamp: new Date(start + minute * 60_000).toISOString(),
  requests: 100 + (minute % 60),
  errors: minute % 17 === 0 ? 1 : 0
}));
await mkdir('.fixtures', { recursive: true });
await writeFile('.fixtures/metrics.json', JSON.stringify(metrics, null, 2));
```

## Amorçage de base de données {#database-seeding}

### Amorçage PostgreSQL {#postgresql-seeding}

```typescript
// scripts/seed-postgres.ts
// The application's seed command owns schema validation, parameterized writes
// and transaction boundaries. It must reject non-test database configurations.
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error('TEST_DATABASE_URL is required');
await $`npm run db:seed -- .fixtures`.env({ DATABASE_URL: databaseUrl });
await $`npm run db:verify-fixtures`.env({ DATABASE_URL: databaseUrl });
// No success is reported if either application command fails.
```

## Génération de données en masse {#bulk-data-generation}

### Génération de grands jeux de données {#large-dataset-generation}

```typescript
// scripts/generate-bulk.ts
import { mkdir } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

function* rows(count: number) {
  for (let id = 1; id <= count; id++) {
    yield JSON.stringify({ id, name: `Fixture ${id}`, active: id % 7 !== 0 }) + '\n';
  }
}
await mkdir('.fixtures', { recursive: true });
// pipeline observes backpressure and rejects file errors instead of claiming success.
await pipeline(Readable.from(rows(100_000)), createWriteStream('.fixtures/users.ndjson'));
```

## Gestion des données de test {#test-data-management}

### Script de nettoyage des données {#data-cleanup-script}

```typescript
// scripts/cleanup-test-data.ts
import { rm } from 'node:fs/promises';

// Delete only this recipe's generated files. Database/Redis cleanup belongs to
// the application fixture lifecycle, never a generic TRUNCATE or FLUSHALL here.
for (const file of ['users.json', 'products.json', 'orders.json', 'metrics.json', 'users.ndjson']) {
  await rm(`.fixtures/${file}`, { force: true });
}
```

## Configuration {#configuration}

### Configuration de tâche Xec {#xec-task-configuration}

Enregistrez les exemples ci-dessus sous `scripts/` avec les noms ci-dessous. La tâche d'amorçage requiert les scripts `db:seed` et `db:verify-fixtures` déclarés par l'application ainsi qu'une base de données de test isolée.

```yaml
version: '1.0'
tasks:
  data:generate:
    description: Generate deterministic fixtures
    steps:
      - name: Users
        command: xec run scripts/generate-users.ts
      - name: Products
        command: xec run scripts/generate-products.ts
      - name: Orders
        command: xec run scripts/generate-orders.ts
      - name: Metrics
        command: xec run scripts/generate-metrics.ts
  data:seed:
    command: xec run scripts/seed-postgres.ts
  data:cleanup:
    description: Remove only the fixture files generated by this recipe
    command: xec run scripts/cleanup-test-data.ts
```

## Caractéristiques de performance {#performance-characteristics}

### Performance de génération {#generation-performance}

Mesurez la forme et le nombre d'enregistrements prévus sur le runtime cible. Aucune estimation générique d'enregistrements par seconde ne s'applique à tous les générateurs.

### Utilisation mémoire {#memory-usage}

Utilisez l'exemple en flux continu pour les fichiers volumineux ; les exemples basés sur des tableaux conservent intentionnellement leurs petits jeux de données en mémoire.

### Performance d'E/S {#io-performance}

Attendez séparément l'achèvement du flux et l'acceptation par la base de données. Le vérificateur d'amorçage de l'application contrôle le nombre d'enregistrements insérés et les relations.

## Bonnes pratiques {#best-practices}

1. **Génération déterministe**
   ```typescript
   const fixedEpoch = Date.parse('2026-01-01T00:00:00Z');
   console.log(new Date(fixedEpoch).toISOString());
   ```

2. **Relations réalistes**
   - Maintenir l'intégrité référentielle
   - Utiliser des distributions pondérées
   - Respecter les règles métier

3. **Optimisation des performances**
   - Diffuser en flux les grands jeux de données
   - Regrouper les insertions en base par lots
   - Utiliser les formats adaptés (NDJSON pour la diffusion en flux)

4. **Variété des données**
   - Inclure des cas limites
   - Varier les distributions de données
   - Tester les conditions aux bornes

## Recettes associées {#related-recipes}

- [Configuration de base de données](./database-setup.md) - Configuration de base de données
- [Simulation d'API](./api-mocking.md) - Serveurs simulés
- [Rechargement à chaud](./hot-reload.md) - Flux de développement
- [Sauvegarde et restauration](../maintenance/backup-restore.md) - Sauvegarde des données

## Voir aussi {#see-also}

- [Opérations sur les fichiers](../../scripting/basics/command-execution.md)
- [Traitement des données](../../scripting/patterns/streaming.md)
- [Guide des tests](../../guides/automation/testing.md)
