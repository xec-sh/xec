---
title: "Simulación de API"
description: "Simula servidores y servicios de API para desarrollo y pruebas"
slug: "/es/docs/recipes/development/api-mocking"
locale: "es"
canonicalId: "recipes/development/api-mocking"
canonicalSha256: "1ca0dd694e66cdac"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Receta de simulación de API {#api-mocking-recipe}

## Referencia de implementación {#implementation-reference}

Esta receta utiliza la API pública de ejecución de Xec y las API estándar de Node. Sus puntos de entrada en Xec son:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Descripción general {#overview}

Declara la herramienta de simulación elegida en el lockfile de la aplicación y sus comandos de lanzamiento en `package.json`. Los siguientes ejemplos utilizan los scripts propiedad del proyecto `mock:json`, `mock:wiremock`, `mock:express` y `mock:graphql`. Muestran la orquestación con Xec; la implementación del simulacro y sus pruebas de rutas/esquemas pertenecen a la aplicación. No se instala ninguna dependencia implícitamente en tiempo de ejecución.

## Simulación con JSON Server {#json-server-mock}

### Configuración rápida de JSON Server {#quick-json-server-setup}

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

### JSON Server con Docker {#json-server-with-docker}

```typescript
// docker-compose.mock.yml belongs to the project: pin its image, publish only
// a loopback test port, and mount .fixtures/api.json read-only.
await $`docker compose -f docker-compose.mock.yml up -d --wait`;
await $`docker compose -f docker-compose.mock.yml ps`;
```

## Configuración de WireMock {#wiremock-setup}

### WireMock para simulaciones complejas {#wiremock-for-complex-mocking}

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

## Servidor de simulación personalizado en Express {#custom-express-mock-server}

### Servidor Express con TypeScript {#express-server-with-typescript}

```typescript
// Keep the mock server as an ordinary application module, with declared
// Express dependencies and its own route tests. Xec orchestrates that module.
await $`npm run typecheck:mock`;
await $`npm run mock:express`;
```

### Ejecución del servidor personalizado {#running-the-custom-server}

```typescript
// mock:express must bind 127.0.0.1 and honor PORT; do not expose test fixtures publicly.
await $`npm run mock:express`.env({ HOST: '127.0.0.1', PORT: '3001' });
```

## Servidor de simulación GraphQL {#graphql-mock-server}

### Simulación con Apollo Server {#apollo-server-mock}

```typescript
// The project's GraphQL schema/resolvers remain in a tested module. Do not
// generate source strings or install dependencies at runtime in the orchestrator.
await $`npm run test:mock-schema`;
await $`npm run mock:graphql`;
```

## Pruebas con API simuladas {#testing-with-mock-apis}

### Ejemplo de prueba de integración {#integration-test-example}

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

## Configuración del servicio de simulación {#mock-service-configuration}

### Configuración de Xec {#xec-configuration}

Guarda el ejemplo de integración como `scripts/test-api.ts`. Cada comando del servidor se ejecuta en primer plano; el propietario de ese proceso también es responsable de su apagado. No hace falta buscar por nombre de proceso ni usar un `pkill` global.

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

## Características de rendimiento {#performance-characteristics}

### Rendimiento del servidor simulado {#mock-server-performance}

Mide la implementación de simulación seleccionada con la forma real del fixture de la aplicación y su concurrencia de solicitudes.

### Tiempos de respuesta {#response-times}

Usa plazos límite explícitos de disponibilidad y de solicitud. La latencia artificial debe ser un escenario de simulación declarado, no una espera fija que sustituya la aceptación del servidor.

### Uso de recursos {#resource-usage}

Vincula los simulacros a loopback y limpia únicamente los procesos y contenedores propios. Xec no proporciona un enrutador HTTP de aplicación ni incluye Express, Apollo, JSON Server ni WireMock.

## Mejores prácticas {#best-practices}

1. **Control de versiones de los datos simulados**
   - Mantén `db.json` en git
   - Usa `.gitignore` para los datos generados
   - Mantén scripts de inicialización (seed)

2. **Respuestas simuladas consistentes**
   - Usa IDs deterministas
   - Marcas de tiempo consistentes
   - Escenarios de error predecibles

3. **Separación de entornos**
   - Puertos distintos para diferentes simulacros
   - Configuraciones específicas por entorno
   - Convenciones de nomenclatura claras

4. **Gestión del estado simulado**
   - Restablece entre ejecuciones de prueba
   - Capacidades de instantánea y restauración
   - Endpoints claros para reiniciar el estado

## Solución de problemas {#troubleshooting}

### Problemas comunes {#common-issues}

1. **Conflictos de puertos**
   ```bash
   # Find process using port
   lsof -i :3000
   # Kill process
   kill -9 <PID>
   ```

2. **Corrupción de datos simulados**
   ```bash
   # Restore from backup
   cp db.backup.json db.json
   # Restart server
   ```

3. **Problemas de red en Docker**
   ```bash
   # Use host network
   docker run --network host ...
   ```

## Recetas relacionadas {#related-recipes}

- [Configuración de base de datos](./database-setup.md) - Configuración de bases de datos
- [Datos de prueba](./test-data.md) - Generación de datos de prueba
- [Recarga en caliente](./hot-reload.md) - Flujo de trabajo de desarrollo
- [GitHub Actions](../integration/github-actions.md) - CI/CD con simulacros

## Véase también {#see-also}

- [Operaciones HTTP](../../scripting/basics/command-execution.md)
- [Destinos Docker](../../targets/docker/overview.md)
- [Guía de pruebas](../../guides/automation/testing.md)
