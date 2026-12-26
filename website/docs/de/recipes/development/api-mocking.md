---
title: "API-Mocking"
description: "API-Server und -Dienste für Entwicklung und Tests mocken"
slug: "/de/docs/recipes/development/api-mocking"
locale: "de"
canonicalId: "recipes/development/api-mocking"
canonicalSha256: "1ca0dd694e66cdac"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Rezept für API-Mocking {#api-mocking-recipe}

## Implementierungsreferenz {#implementation-reference}

Dieses Rezept verwendet die öffentliche Ausführungs-API von Xec sowie Standard-Node-APIs. Seine Xec-Einstiegspunkte sind:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Überblick {#overview}

Deklarieren Sie das gewählte Mock-Werkzeug im Lockfile der Anwendung und seine Startbefehle in `package.json`. Die folgenden Beispiele verwenden projekteigene Skripte `mock:json`, `mock:wiremock`, `mock:express` und `mock:graphql`. Sie zeigen die Xec-Orchestrierung; die Mock-Implementierung sowie deren Routen- und Schema-Tests gehören zur Anwendung. Zur Laufzeit werden keine Abhängigkeiten implizit installiert.

## JSON-Server-Mock {#json-server-mock}

### Schnelle JSON-Server-Einrichtung {#quick-json-server-setup}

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

### JSON-Server mit Docker {#json-server-with-docker}

```typescript
// docker-compose.mock.yml belongs to the project: pin its image, publish only
// a loopback test port, and mount .fixtures/api.json read-only.
await $`docker compose -f docker-compose.mock.yml up -d --wait`;
await $`docker compose -f docker-compose.mock.yml ps`;
```

## WireMock-Einrichtung {#wiremock-setup}

### WireMock für komplexes Mocking {#wiremock-for-complex-mocking}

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

## Benutzerdefinierter Express-Mock-Server {#custom-express-mock-server}

### Express-Server mit TypeScript {#express-server-with-typescript}

```typescript
// Keep the mock server as an ordinary application module, with declared
// Express dependencies and its own route tests. Xec orchestrates that module.
await $`npm run typecheck:mock`;
await $`npm run mock:express`;
```

### Benutzerdefinierten Server ausführen {#running-the-custom-server}

```typescript
// mock:express must bind 127.0.0.1 and honor PORT; do not expose test fixtures publicly.
await $`npm run mock:express`.env({ HOST: '127.0.0.1', PORT: '3001' });
```

## GraphQL-Mock-Server {#graphql-mock-server}

### Apollo-Server-Mock {#apollo-server-mock}

```typescript
// The project's GraphQL schema/resolvers remain in a tested module. Do not
// generate source strings or install dependencies at runtime in the orchestrator.
await $`npm run test:mock-schema`;
await $`npm run mock:graphql`;
```

## Testen mit Mock-APIs {#testing-with-mock-apis}

### Beispiel für einen Integrationstest {#integration-test-example}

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

## Mock-Service-Konfiguration {#mock-service-configuration}

### Xec-Konfiguration {#xec-configuration}

Speichern Sie das Integrationsbeispiel als `scripts/test-api.ts`. Jeder Server-Befehl läuft im Vordergrund; der Eigentümer dieses Prozesses besitzt auch dessen Beendigung. Es sind weder Prozessnamens-Suchen noch ein globales `pkill` erforderlich.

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

## Leistungsmerkmale {#performance-characteristics}

### Leistung des Mock-Servers {#mock-server-performance}

Messen Sie die gewählte Mock-Implementierung mit der realen Fixture-Struktur und Anfrage-Nebenläufigkeit der Anwendung.

### Antwortzeiten {#response-times}

Verwenden Sie explizite Bereitschafts- und Anfragefristen. Künstliche Latenz sollte ein deklariertes Mock-Szenario sein und kein festes `sleep`, das als Ersatz für die Server-Akzeptanz dient.

### Ressourcennutzung {#resource-usage}

Binden Sie Mocks an Loopback und bereinigen Sie ausschließlich eigene Prozesse und Container. Xec stellt keinen Anwendungs-HTTP-Router bereit und bündelt weder Express noch Apollo, JSON Server oder WireMock.

## Best Practices {#best-practices}

1. **Mock-Daten versionieren**
   - `db.json` in Git behalten
   - `.gitignore` für generierte Daten verwenden
   - Seed-Skripte pflegen

2. **Konsistente Mock-Antworten**
   - Deterministische IDs verwenden
   - Konsistente Zeitstempel
   - Vorhersagbare Fehlerszenarien

3. **Umgebungstrennung**
   - Unterschiedliche Ports für verschiedene Mocks
   - Umgebungsspezifische Konfigurationen
   - Klare Namenskonventionen

4. **Verwaltung des Mock-Zustands**
   - Zwischen Testläufen zurücksetzen
   - Snapshot- und Wiederherstellungsfunktionen
   - Eindeutige Endpunkte zum Zurücksetzen des Zustands

## Fehlerbehebung {#troubleshooting}

### Häufige Probleme {#common-issues}

1. **Port-Konflikte**
   ```bash
   # Find process using port
   lsof -i :3000
   # Kill process
   kill -9 <PID>
   ```

2. **Beschädigung der Mock-Daten**
   ```bash
   # Restore from backup
   cp db.backup.json db.json
   # Restart server
   ```

3. **Docker-Netzwerkprobleme**
   ```bash
   # Use host network
   docker run --network host ...
   ```

## Verwandte Rezepte {#related-recipes}

- [Datenbankeinrichtung](./database-setup.md) - Datenbankkonfiguration
- [Testdaten](./test-data.md) - Testdaten generieren
- [Hot Reload](./hot-reload.md) - Entwicklungs-Workflow
- [GitHub Actions](../integration/github-actions.md) - CI/CD mit Mocks

## Siehe auch {#see-also}

- [HTTP-Operationen](../../scripting/basics/command-execution.md)
- [Docker-Targets](../../targets/docker/overview.md)
- [Testleitfaden](../../guides/automation/testing.md)
