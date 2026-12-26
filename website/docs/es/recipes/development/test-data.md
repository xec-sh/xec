---
title: "Generación de datos de prueba"
description: "Genera datos de prueba realistas para desarrollo y pruebas"
slug: "/es/docs/recipes/development/test-data"
locale: "es"
canonicalId: "recipes/development/test-data"
canonicalSha256: "9532fcca1a54006b"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# Receta de generación de datos de prueba {#test-data-generation-recipe}

## Referencia de implementación {#implementation-reference}

La receta utiliza la API pública de ejecución de Xec y las API estándar de Node. Sus puntos de entrada en Xec son:

- `apps/xec/src/commands/run.ts`
- `packages/core/src/core/execution-engine.ts`

## Descripción general {#overview}

Esta receta demuestra cómo generar datos de prueba realistas para desarrollo y pruebas mediante fixtures deterministas y flujos estándar de Node, orquestados por Xec. Si la aplicación necesita nombres o configuraciones regionales generadas de forma realista, declara y prueba un generador dedicado en esa aplicación; Xec no incluye Faker.

## Generación básica de datos {#basic-data-generation}

### Generación de datos de usuarios {#user-data-generation}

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

### Generación de datos de productos {#product-data-generation}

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

## Generación de datos relacionales {#relational-data-generation}

### Datos de pedidos y transacciones {#order-and-transaction-data}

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

## Generación de datos de series temporales {#time-series-data}

### Datos de métricas y analítica {#metrics-and-analytics-data}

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

## Carga inicial de base de datos {#database-seeding}

### Carga inicial en PostgreSQL {#postgresql-seeding}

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

## Generación masiva de datos {#bulk-data-generation}

### Generación de grandes conjuntos de datos {#large-dataset-generation}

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

## Gestión de datos de prueba {#test-data-management}

### Script de limpieza de datos {#data-cleanup-script}

```typescript
// scripts/cleanup-test-data.ts
import { rm } from 'node:fs/promises';

// Delete only this recipe's generated files. Database/Redis cleanup belongs to
// the application fixture lifecycle, never a generic TRUNCATE or FLUSHALL here.
for (const file of ['users.json', 'products.json', 'orders.json', 'metrics.json', 'users.ndjson']) {
  await rm(`.fixtures/${file}`, { force: true });
}
```

## Configuración {#configuration}

### Configuración de tareas de Xec {#xec-task-configuration}

Guarda los ejemplos anteriores bajo `scripts/` con los nombres indicados a continuación. La tarea de carga inicial requiere los scripts declarados `db:seed` y `db:verify-fixtures` de la aplicación y una base de datos de pruebas aislada.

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

## Características de rendimiento {#performance-characteristics}

### Rendimiento de generación {#generation-performance}

Mide la forma y la cantidad de registros previstas en el entorno de ejecución de destino. Ninguna afirmación genérica de registros por segundo aplica a todos los generadores.

### Uso de memoria {#memory-usage}

Usa el ejemplo de transmisión en flujo para archivos grandes; los ejemplos basados en arreglos mantienen intencionadamente sus conjuntos de datos pequeños en memoria.

### Rendimiento de E/S {#io-performance}

Espera por separado la finalización del flujo y la aceptación de la base de datos. El verificador de carga inicial de la aplicación comprueba la cantidad de registros insertados y las relaciones.

## Mejores prácticas {#best-practices}

1. **Generación determinista**
   ```typescript
   const fixedEpoch = Date.parse('2026-01-01T00:00:00Z');
   console.log(new Date(fixedEpoch).toISOString());
   ```

2. **Relaciones realistas**
   - Mantén la integridad referencial
   - Usa distribuciones ponderadas
   - Sigue las reglas de negocio

3. **Optimización del rendimiento**
   - Transmite conjuntos de datos grandes en flujo continuo
   - Agrupa las inserciones en base de datos por lotes
   - Usa formatos adecuados (NDJSON para transmisión)

4. **Variedad de datos**
   - Incluye casos límite
   - Varía las distribuciones de datos
   - Prueba condiciones de frontera

## Recetas relacionadas {#related-recipes}

- [Configuración de base de datos](./database-setup.md) - Configuración de bases de datos
- [Simulación de API](./api-mocking.md) - Servidores simulados
- [Recarga en caliente](./hot-reload.md) - Flujo de trabajo de desarrollo
- [Copia de seguridad y restauración](../maintenance/backup-restore.md) - Respaldo de datos

## Ver también {#see-also}

- [Operaciones de archivos](../../scripting/basics/command-execution.md)
- [Procesamiento de datos](../../scripting/patterns/streaming.md)
- [Guía de pruebas](../../guides/automation/testing.md)
