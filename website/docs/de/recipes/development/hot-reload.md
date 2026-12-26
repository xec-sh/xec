---
title: "Entwicklungsworkflows mit Hot Reload"
description: "Hot-Reload- und Live-Entwicklungsworkflows mit Xec umsetzen"
slug: "/de/docs/recipes/development/hot-reload"
locale: "de"
canonicalId: "recipes/development/hot-reload"
canonicalSha256: "5e1217d7ccc785ae"
source_files:
  - apps/xec/src/commands/watch.ts
  - packages/loader/src/watch/file-watcher.ts
---

# Entwicklungsworkflows mit Hot Reload {#hot-reload-development-workflows}

## Problemstellung {#problem}

Einrichtung effizienter Entwicklungsworkflows mit automatischen Rebuilds, Hot
Module Replacement und synchronisiertem Browser-Reload über mehrere Dienste und
Umgebungen hinweg.

## Lösung {#solution}

Xec bietet integrierte Funktionen zur Dateiüberwachung und Befehlsausführung,
während der gewählte Entwicklungsserver für HMR und Backend-Neustarts zuständig
ist. Nutzen Sie den gemeinsamen Xec-Watcher für zusätzliche Build-Schritte,
statt einen zweiten Watcher oder ein eigenes Reload-Protokoll einzuführen.

## Kurzes Beispiel {#quick-example}

```typescript
// The package scripts own their framework's HMR/restart behavior.
// Xec awaits both programs and propagates failure and cancellation.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`
], { maxConcurrency: 2 });
```

## Vollständige Hot-Reload-Rezepte {#complete-hot-reload-recipes}

### Konfiguration {#configuration}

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

### Full-Stack-Entwicklungsserver {#full-stack-development-server}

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

### Hot Reload für die mobile Entwicklung {#mobile-development-hot-reload}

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

## Anwendungsbeispiele {#usage-examples}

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

## Bewährte Praktiken {#best-practices}

1. **Dateiüberwachung effizient einsetzen** mit geeigneten Ausschlussmustern
2. **Schnelle Änderungen entprellen (Debouncing)**, um unnötige Rebuilds zu vermeiden
3. **Ordnungsgemäßes Beenden (Graceful Shutdown)** für alle Prozesse umsetzen
4. **Hot Module Replacement verwenden**, wann immer möglich
5. **Build- und Serve-Prozesse trennen**
6. **Speichernutzung überwachen** während langer Entwicklungssitzungen
7. **Abhängigkeiten zwischenspeichern** für schnellere Rebuilds

## Fehlerbehebung {#troubleshooting}

### Port wird bereits verwendet {#port-already-in-use}

Prüfen Sie den Listener und den konfigurierten Server-Port. Stoppen Sie nur den
Entwicklungsprozess, der Ihnen gehört, oder wählen Sie über die Konfiguration
dieses Servers einen anderen Port.

```bash
lsof -i :3000
```

### Hot Reload funktioniert nicht {#hot-reload-not-working}

Prüfen Sie zuerst die Ausgabe des Entwicklungsservers. Vergewissern Sie sich
bezüglich des überwachten Pfads, der ignorierten Verzeichnisse und ob das Tool
einen vollständigen Neustart erwartet oder HMR unterstützt. Nutzen Sie den
Watcher von Xec für Dateien außerhalb des Überwachungsgraphen dieses
Frameworks; vermeiden Sie es, dass zwei Werkzeuge dasselbe Ausgabeverzeichnis
neu erstellen.

## Verwandte Themen {#related-topics}

- [Datenbankeinrichtung](database-setup.md)
- [API-Mocking](api-mocking.md)
- [Generierung von Testdaten](test-data.md)
- [Docker-Entwicklung](../deployment/docker-deploy.md)
