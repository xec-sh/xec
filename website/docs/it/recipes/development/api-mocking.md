---
title: "Mocking delle API"
description: "Server API e servizi mock per sviluppo e test"
slug: "/it/docs/recipes/development/api-mocking"
locale: "it"
canonicalId: "recipes/development/api-mocking"
canonicalSha256: "1ca0dd694e66cdac"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Ricetta per il mocking delle API {#api-mocking-recipe}

## Riferimento all'implementazione {#implementation-reference}

Questa ricetta utilizza l'API pubblica di esecuzione di Xec e le API standard di
Node. I relativi punti di ingresso in Xec sono:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Panoramica {#overview}

Dichiara lo strumento di mock scelto nel lockfile dell'applicazione e i relativi
comandi di avvio in `package.json`. Gli esempi seguenti usano gli script di
proprietà del progetto `mock:json`, `mock:wiremock`, `mock:express` e
`mock:graphql`. Mostrano l'orchestrazione con Xec; l'implementazione del mock e i
test delle sue rotte e schemi appartengono all'applicazione. Nessuna dipendenza
viene installata implicitamente a runtime.

## Mock con JSON Server {#json-server-mock}

### Configurazione rapida di JSON Server {#quick-json-server-setup}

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

## Configurazione di WireMock {#wiremock-setup}

### WireMock per mocking complesso {#wiremock-for-complex-mocking}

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

## Server mock personalizzato con Express {#custom-express-mock-server}

### Server Express con TypeScript {#express-server-with-typescript}

```typescript
// Keep the mock server as an ordinary application module, with declared
// Express dependencies and its own route tests. Xec orchestrates that module.
await $`npm run typecheck:mock`;
await $`npm run mock:express`;
```

### Esecuzione del server personalizzato {#running-the-custom-server}

```typescript
// mock:express must bind 127.0.0.1 and honor PORT; do not expose test fixtures publicly.
await $`npm run mock:express`.env({ HOST: '127.0.0.1', PORT: '3001' });
```

## Server mock GraphQL {#graphql-mock-server}

### Mock con Apollo Server {#apollo-server-mock}

```typescript
// The project's GraphQL schema/resolvers remain in a tested module. Do not
// generate source strings or install dependencies at runtime in the orchestrator.
await $`npm run test:mock-schema`;
await $`npm run mock:graphql`;
```

## Test con API mock {#testing-with-mock-apis}

### Esempio di test di integrazione {#integration-test-example}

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

## Configurazione del servizio mock {#mock-service-configuration}

### Configurazione Xec {#xec-configuration}

Salva l'esempio di integrazione come `scripts/test-api.ts`. Ciascun comando del
server viene eseguito in primo piano; il proprietario di quel processo possiede
anche il suo arresto. Non sono necessari né la ricerca per nome del processo né
un `pkill` globale.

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

## Caratteristiche prestazionali {#performance-characteristics}

### Prestazioni del server mock {#mock-server-performance}

Misura l'implementazione di mock scelta con la struttura reale delle fixture e
la concorrenza delle richieste dell'applicazione.

### Tempi di risposta {#response-times}

Usa scadenze esplicite per prontezza e richieste. La latenza artificiale
dovrebbe essere uno scenario mock dichiarato, non uno sleep fisso usato come
sostituto della verifica che il server stia accettando connessioni.

### Utilizzo delle risorse {#resource-usage}

Associa i mock all'interfaccia di loopback ed esegui la pulizia soltanto dei
processi e dei container posseduti. Xec non fornisce un router HTTP applicativo né
include in bundle Express, Apollo, JSON Server o WireMock.

## Buone pratiche {#best-practices}

1. **Controllo di versione dei dati mock**
   - Mantieni `db.json` in git
   - Usa `.gitignore` per i dati generati
   - Mantieni aggiornati gli script di seed

2. **Risposte mock coerenti**
   - Usa ID deterministici
   - Timestamp coerenti
   - Scenari di errore prevedibili

3. **Separazione degli ambienti**
   - Porte diverse per mock diversi
   - Configurazioni specifiche per ambiente
   - Convenzioni di denominazione chiare

4. **Gestione dello stato dei mock**
   - Ripristina tra un'esecuzione di test e l'altra
   - Funzionalità di snapshot e ripristino
   - Endpoint dedicati per azzerare lo stato

## Risoluzione dei problemi {#troubleshooting}

### Problemi comuni {#common-issues}

1. **Conflitti di porta**
   ```bash
   # Find process using port
   lsof -i :3000
   # Kill process
   kill -9 <PID>
   ```

2. **Corruzione dei dati mock**
   ```bash
   # Restore from backup
   cp db.backup.json db.json
   # Restart server
   ```

3. **Problemi di rete Docker**
   ```bash
   # Use host network
   docker run --network host ...
   ```

## Ricette correlate {#related-recipes}

- [Configurazione del database](./database-setup.md) - Configurazione del database
- [Dati di test](./test-data.md) - Generazione dei dati di test
- [Hot reload](./hot-reload.md) - Flusso di lavoro di sviluppo
- [GitHub Actions](../integration/github-actions.md) - CI/CD con i mock

## Vedi anche {#see-also}

- [Operazioni HTTP](../../scripting/basics/command-execution.md)
- [Target Docker](../../targets/docker/overview.md)
- [Guida ai test](../../guides/automation/testing.md)
