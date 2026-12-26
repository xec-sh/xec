---
title: "Mockowanie API"
description: "Mockowe serwery i usługi API do celów programistycznych i testowych"
slug: "/pl/docs/recipes/development/api-mocking"
locale: "pl"
canonicalId: "recipes/development/api-mocking"
canonicalSha256: "1ca0dd694e66cdac"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Przepis: Mockowanie API {#api-mocking-recipe}

## Dokumentacja implementacji {#implementation-reference}

Ten przepis wykorzystuje publiczne API wykonywania Xec oraz standardowe interfejsy API Node. Jego punkty wejścia w Xec to:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Przegląd {#overview}

Zadeklaruj wybrane narzędzie do mockowania w pliku lockfile aplikacji oraz jego polecenia startowe w `package.json`. Poniższe przykłady używają skryptów należących do projektu: `mock:json`, `mock:wiremock`, `mock:express` oraz `mock:graphql`. Pokazują one orkiestrację po stronie Xec; implementacja mocka oraz testy jego tras i schematów należą do aplikacji. Żadne zależności nie są instalowane niejawnie w czasie wykonywania.

## Mock JSON Server {#json-server-mock}

### Szybka konfiguracja JSON Server {#quick-json-server-setup}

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

### JSON Server z Dockerem {#json-server-with-docker}

```typescript
// docker-compose.mock.yml belongs to the project: pin its image, publish only
// a loopback test port, and mount .fixtures/api.json read-only.
await $`docker compose -f docker-compose.mock.yml up -d --wait`;
await $`docker compose -f docker-compose.mock.yml ps`;
```

## Konfiguracja WireMock {#wiremock-setup}

### WireMock do złożonego mockowania {#wiremock-for-complex-mocking}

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

## Niestandardowy serwer mockowy Express {#custom-express-mock-server}

### Serwer Express w TypeScript {#express-server-with-typescript}

```typescript
// Keep the mock server as an ordinary application module, with declared
// Express dependencies and its own route tests. Xec orchestrates that module.
await $`npm run typecheck:mock`;
await $`npm run mock:express`;
```

### Uruchamianie niestandardowego serwera {#running-the-custom-server}

```typescript
// mock:express must bind 127.0.0.1 and honor PORT; do not expose test fixtures publicly.
await $`npm run mock:express`.env({ HOST: '127.0.0.1', PORT: '3001' });
```

## Serwer mockowy GraphQL {#graphql-mock-server}

### Mock Apollo Server {#apollo-server-mock}

```typescript
// The project's GraphQL schema/resolvers remain in a tested module. Do not
// generate source strings or install dependencies at runtime in the orchestrator.
await $`npm run test:mock-schema`;
await $`npm run mock:graphql`;
```

## Testowanie z mockowymi API {#testing-with-mock-apis}

### Przykład testu integracyjnego {#integration-test-example}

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

## Konfiguracja usługi mockowej {#mock-service-configuration}

### Konfiguracja Xec {#xec-configuration}

Zapisz przykład integracji jako `scripts/test-api.ts`. Każde polecenie serwera działa na pierwszym planie; właściciel tego procesu jest również odpowiedzialny za jego zamknięcie. Nie jest potrzebne wyszukiwanie po nazwie procesu ani globalne `pkill`.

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

## Charakterystyka wydajnościowa {#performance-characteristics}

### Wydajność serwera mockowego {#mock-server-performance}

Mierz wybraną implementację mocka przy użyciu rzeczywistego kształtu danych testowych aplikacji oraz realnej współbieżności żądań.

### Czasy odpowiedzi {#response-times}

Używaj jawnych limitów czasu gotowości i żądań. Sztuczne opóźnienie powinno być zadeklarowanym scenariuszem mocka, a nie stałym uśpieniem zastępującym sprawdzenie gotowości serwera.

### Zużycie zasobów {#resource-usage}

Przypisuj mocki do interfejsu loopback i czyść wyłącznie posiadane procesy oraz kontenery. Xec nie dostarcza routera HTTP aplikacji ani nie pakietuje Express, Apollo, JSON Server czy WireMock.

## Dobre praktyki {#best-practices}

1. **Kontrola wersji danych mockowych**
   - Trzymaj `db.json` w gicie
   - Użyj `.gitignore` dla generowanych danych
   - Utrzymuj skrypty inicjujące (seed)

2. **Spójne odpowiedzi mockowe**
   - Używaj deterministycznych identyfikatorów
   - Zachowuj spójne znaczniki czasu
   - Definiuj przewidywalne scenariusze błędów

3. **Separacja środowisk**
   - Różne porty dla różnych mocków
   - Konfiguracje specyficzne dla środowiska
   - Przejrzyste konwencje nazewnictwa

4. **Zarządzanie stanem mocka**
   - Resetuj stan między uruchomieniami testów
   - Zapewnij obsługę migawek i przywracania stanu
   - Udostępnij punkty końcowe czyszczenia stanu

## Rozwiązywanie problemów {#troubleshooting}

### Typowe problemy {#common-issues}

1. **Konflikty portów**
   ```bash
   # Find process using port
   lsof -i :3000
   # Kill process
   kill -9 <PID>
   ```

2. **Uszkodzenie danych mockowych**
   ```bash
   # Restore from backup
   cp db.backup.json db.json
   # Restart server
   ```

3. **Problemy z siecią Dockera**
   ```bash
   # Use host network
   docker run --network host ...
   ```

## Powiązane przepisy {#related-recipes}

- [Konfiguracja bazy danych](./database-setup.md) - Konfiguracja bazy danych
- [Dane testowe](./test-data.md) - Generowanie danych testowych
- [Hot Reload](./hot-reload.md) - Przepływ pracy programistycznej
- [GitHub Actions](../integration/github-actions.md) - CI/CD z mockami

## Zobacz też {#see-also}

- [Operacje HTTP](../../scripting/basics/command-execution.md)
- [Cele Docker](../../targets/docker/overview.md)
- [Przewodnik testowania](../../guides/automation/testing.md)
