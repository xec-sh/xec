---
title: "Flussi di sviluppo con Hot Reload"
description: "Implementare flussi di lavoro con hot reload e sviluppo live usando Xec"
slug: "/it/docs/recipes/development/hot-reload"
locale: "it"
canonicalId: "recipes/development/hot-reload"
canonicalSha256: "5e1217d7ccc785ae"
source_files:
  - apps/xec/src/commands/watch.ts
  - packages/loader/src/watch/file-watcher.ts
---

# Flussi di sviluppo con Hot Reload {#hot-reload-development-workflows}

## Problema {#problem}

Configurare flussi di lavoro di sviluppo efficienti con ricompilazione automatica, hot module replacement e ricaricamento sincronizzato del browser tra più servizi e ambienti.

## Soluzione {#solution}

Xec fornisce funzionalità integrate di monitoraggio dei file ed esecuzione dei comandi, mentre il server di sviluppo selezionato gestisce l'HMR e i riavvii del backend. Usa il watcher condiviso di Xec per passaggi di build aggiuntivi anziché introdurre un secondo watcher o un altro protocollo di ricaricamento.

## Esempio rapido {#quick-example}

```typescript
// The package scripts own their framework's HMR/restart behavior.
// Xec awaits both programs and propagates failure and cancellation.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`
], { maxConcurrency: 2 });
```

## Ricette complete per l'Hot Reload {#complete-hot-reload-recipes}

### Configurazione {#configuration}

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

### Server di sviluppo full-stack {#full-stack-development-server}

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

### Hot Reload per lo sviluppo mobile {#mobile-development-hot-reload}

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

## Esempi di utilizzo {#usage-examples}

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

## Buone pratiche {#best-practices}

1. **Usa il monitoraggio dei file in modo efficiente** con pattern di esclusione appropriati
2. **Applica il debounce alle modifiche rapide** per evitare ricompilazioni eccessive
3. **Implementa l'arresto controllato** per tutti i processi
4. **Usa l'hot module replacement** quando possibile
5. **Separa i processi di build e di esecuzione**
6. **Monitora l'utilizzo della memoria** durante le sessioni di sviluppo prolungate
7. **Metti in cache le dipendenze** per build più veloci

## Risoluzione dei problemi {#troubleshooting}

### Porta già in uso {#port-already-in-use}

Ispeziona il listener e la porta configurata del server. Arresta solo il processo di sviluppo di tua proprietà oppure seleziona un'altra porta tramite la configurazione di quel server.

```bash
lsof -i :3000
```

### L'Hot Reload non funziona {#hot-reload-not-working}

Controlla prima l'output del server di sviluppo. Verifica il percorso monitorato, le directory ignorate e se lo strumento prevede un riavvio completo oppure supporta l'HMR. Usa il watcher di Xec per i file esterni al grafo di monitoraggio del framework; evita che due strumenti ricompilino la stessa directory di output.

## Argomenti correlati {#related-topics}

- [Configurazione del database](database-setup.md)
- [Mocking delle API](api-mocking.md)
- [Generazione dei dati di test](test-data.md)
- [Sviluppo con Docker](../deployment/docker-deploy.md)
