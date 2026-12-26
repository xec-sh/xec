---
title: "Przepływy programistyczne z hot reload"
description: "Wdrażaj przepływy pracy z hot reload i programowaniem na żywo przy użyciu Xec"
slug: "/pl/docs/recipes/development/hot-reload"
locale: "pl"
canonicalId: "recipes/development/hot-reload"
canonicalSha256: "5e1217d7ccc785ae"
source_files:
  - apps/xec/src/commands/watch.ts
  - packages/loader/src/watch/file-watcher.ts
---

# Przepływy programistyczne z hot reload {#hot-reload-development-workflows}

## Problem {#problem}

Konfigurowanie wydajnych przepływów programistycznych z automatycznym ponownym
budowaniem, mechanizmem hot module replacement (HMR) oraz zsynchronizowanym
przeładowywaniem przeglądarki w wielu usługach i środowiskach.

## Rozwiązanie {#solution}

Xec zapewnia zintegrowane obserwowanie plików oraz wykonywanie poleceń, podczas
gdy wybrany serwer deweloperski odpowiada za HMR i restarty backendu. Do
dodatkowych kroków budowania używaj współdzielonego obserwatora (watchera) Xec
zamiast wprowadzać drugi mechanizm obserwacji lub protokół przeładowywania.

## Szybki przykład {#quick-example}

```typescript
// The package scripts own their framework's HMR/restart behavior.
// Xec awaits both programs and propagates failure and cancellation.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`
], { maxConcurrency: 2 });
```

## Kompletne przepisy na hot reload {#complete-hot-reload-recipes}

### Konfiguracja {#configuration}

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

### Pełnostosowy serwer deweloperski {#full-stack-development-server}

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

### Hot reload w programowaniu mobilnym {#mobile-development-hot-reload}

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

## Przykłady użycia {#usage-examples}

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

## Dobre praktyki {#best-practices}

1. **Efektywnie obserwuj pliki**, stosując odpowiednie wzorce ignorowania (`ignore`)
2. **Opóźniaj szybkie zmiany (debounce)**, aby uniknąć nadmiernych przebudowań
3. **Zaimplementuj łagodne zamykanie (graceful shutdown)** dla wszystkich procesów
4. **Używaj hot module replacement**, gdy jest to możliwe
5. **Rozdziel procesy budowania i serwowania**
6. **Monitoruj zużycie pamięci** podczas długich sesji programistycznych
7. **Buforuj zależności**, aby przyspieszyć kolejne kompilacje

## Rozwiązywanie problemów {#troubleshooting}

### Port jest już zajęty {#port-already-in-use}

Sprawdź proces nasłuchujący oraz skonfigurowany port serwera. Zatrzymaj
wyłącznie proces deweloperski, którego jesteś właścicielem, albo wybierz inny
port w konfiguracji tego serwera.

```bash
lsof -i :3000
```

### Hot reload nie działa {#hot-reload-not-working}

W pierwszej kolejności sprawdź wyjście serwera deweloperskiego. Potwierdź
obserwowaną ścieżkę, ignorowane katalogi oraz to, czy narzędzie wymaga pełnego
restartu, czy obsługuje HMR. Obserwatora Xec używaj dla plików spoza grafu
obserwacji danego frameworka; unikaj sytuacji, w której dwa narzędzia przebudowują
ten sam katalog wyjściowy.

## Powiązane tematy {#related-topics}

- [Konfiguracja bazy danych](database-setup.md)
- [Mockowanie API](api-mocking.md)
- [Generowanie danych testowych](test-data.md)
- [Programowanie z Dockerem](../deployment/docker-deploy.md)
