---
sidebar_position: 4
title: "Tecniche di debug"
description: "Tecniche avanzate di debug per script e automazioni Xec"
slug: "/it/docs/guides/development/debugging"
locale: "it"
canonicalId: "guides/development/debugging"
canonicalSha256: "91942e624e2ebc0c"
---

# Tecniche di debug {#debugging-techniques}

## Problema {#problem}

Il debug di script distribuiti su più ambienti (locale, SSH, Docker, Kubernetes) è complesso. I debugger tradizionali non funzionano bene con l'esecuzione remota e capire cosa sia andato storto richiede visibilità su esecuzione dei comandi, stato dell'ambiente e propagazione degli errori.

## Prerequisiti {#prerequisites}

- CLI Xec installata con le dipendenze di sviluppo
- Strumenti di debug Node.js (`node --inspect`)
- Comprensione del modello di esecuzione di Xec
- Chrome DevTools o VS Code per il debug

## Soluzione {#solution}

### Passaggio 1: Abilita la modalità debug {#step-1-enable-debug-mode}

Abilita la diagnostica dettagliata della CLI per lo script che stai analizzando.

```bash
xec --verbose run scripts/check.ts
```

Per l'output a livello di comando all'interno di uno script, imposta `$.verbose = true`. Per effettuare il debug del
processo Node che esegue Xec, usa l'inspector di Node sull'entry point CLI installato.

```bash
node --inspect-brk=127.0.0.1:9229 "$(command -v xec)" run scripts/check.ts
```

Collega il debugger all'endpoint loopback dell'inspector e imposta i breakpoint nello
script. Usa un tunnel SSH quando accedi a un inspector remoto.

### Passaggio 2: Debug a livello di comando {#step-2-command-level-debugging}

Esegui il debug dei singoli comandi con output dettagliato:

```javascript
#!/usr/bin/env xec

import { $, quoteForShell, dialectFor } from '@xec-sh/core';

// Enable verbose mode for specific commands
$.verbose = true;

// The result already carries the command, timing and output — no separate
// trace call needed
const result = await $`ls -la`;
console.log('Command:', result.command);
console.log('Exit code:', result.exitCode);
console.log('Duration:', result.duration, 'ms');
console.log('Output:', result.stdout);

// stdout and stderr interleaved in the order they actually arrived
console.log('Interleaved:', result.stdall);

// The exact bytes written, for output that isn't text
const raw = result.buffer();

// Debug command construction
const cmd = 'git';
const args = ['status', '--short'];
const dialect = dialectFor(true);
console.log('Executing:', [cmd, ...args].map(part => quoteForShell(part, dialect)).join(' '));
await $.exec(cmd, { args, shell: false });

// Build a command pipeline
const pipeline = $`cat file.txt`
  .pipe('grep pattern')
  .pipe('wc -l');

const lineCount = await pipeline.text();
console.log('Line count:', lineCount);
```

### Passaggio 3: Debug remoto {#step-3-remote-debugging}

Esegui il debug di script in esecuzione su target remoti:

```javascript
#!/usr/bin/env xec

import { $ } from '@xec-sh/core';

// Debug SSH execution
$.verbose = true; // echo each command as it runs, on this host or any other

const ssh = $.ssh({
  host: 'server.example.com',
  username: 'deploy'
});

// Add debugging commands
await ssh`echo "Current directory: $(pwd)"`;
await ssh`node --version`;
await ssh`echo "User: $(whoami)"`;

// Debug with breakpoints
debugger;  // Breakpoint for Node inspector
const result = await ssh`./deploy.sh`;

// Preserve the original error and report its standard message.
try {
  await ssh`./might-fail.sh`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  throw error;
}

// Debug Docker execution
const docker = $.docker({
  container: 'myapp'
});

// Inspect container state
await docker`ps aux`;
await docker`df -h`;
await docker`cat /proc/meminfo`;
```

### Passaggio 4: Debug interattivo {#step-4-interactive-debugging}

Per un progetto con `tsx` installato come dipendenza di sviluppo, VS Code può
avviare uno script autonomo che importa i pacchetti pubblici di Xec. Usa il comando CLI
con inspector indicato sopra per gli script che richiedono anche le variabili globali iniettate dalla CLI.

```json
// .vscode/launch.json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "node",
      "request": "launch",
      "name": "Debug Xec Script",
      "program": "${workspaceFolder}/.xec/scripts/debug-me.js",
      "runtimeExecutable": "node",
      "runtimeArgs": ["--import", "tsx"],
      "console": "integratedTerminal",
      "skipFiles": ["<node_internals>/**"]
    }
  ]
}
```

Esegui il debug dello script con i breakpoint:

```javascript
#!/usr/bin/env xec
// .xec/scripts/debug-me.js

import { $ } from '@xec-sh/core';

/** @param {string} env */
async function deployStep(env) {
  debugger;  // VS Code will break here
  
  const config = await loadConfig(env);
  console.log('Configuration loaded for', env);
  
  debugger;  // Another breakpoint
  
  await $`npm run build`;
  await $`npm test`;
  
  return config;
}

/** @param {string} env */
async function loadConfig(env) {
  // Set conditional breakpoints
  if (env === 'production') {
    debugger;
  }
  
  return JSON.parse(
    await $.readFile(`.xec/config.${env}.json`)
  );
}

// Main execution
const env = process.argv[2] || 'development';
await deployStep(env);
```

### Passaggio 5: Logging e tracciamento {#step-5-logging-and-tracing}

Iscriviti agli eventi strutturati dell'engine. Questo preserva l'API richiamabile e
concatenabile e utilizza la relativa redazione diagnostica esistente.

```typescript
import { $, dispose } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(JSON.stringify({ type: 'start', command: event.command, adapter: event.adapter }));
});
$.on('command:complete', event => {
  console.log(JSON.stringify({ type: 'complete', exitCode: event.exitCode, duration: event.duration }));
});
$.on('command:error', event => {
  console.error(JSON.stringify({ type: 'error', error: event.error, duration: event.duration }));
});

try {
  await $`node --version`;
} finally {
  await dispose();
}
```

### Passaggio 6: Analisi degli errori {#step-6-error-analysis}

Preserva un errore classificato e un piccolo contesto operativo. Il chiamante di livello superiore
può inoltrare questo record al proprio logger esistente e impostare il codice di uscita.

```typescript
import { $, CommandError, ExecutionError, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(JSON.stringify({
    operation: 'build',
    target: 'local',
    kind: error instanceof ExecutionError ? error.kind : 'application-error',
    exitCode: error instanceof CommandError ? error.exitCode : undefined,
    message: error instanceof Error ? error.message : String(error),
  }));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

## Best practice {#best-practices}

1. **Usa il logging strutturato**
   - Formato JSON per il parsing automatico
   - Livelli di log coerenti
   - Informazioni contestuali

2. **Esegui il debug in modo incrementale**
   - Inizia con l'output dettagliato
   - Aggiungi debug mirato
   - Usa il debugger interattivo per ultimo

3. **Preserva le informazioni di debug**
   - Salva gli output dei comandi
   - Acquisisci lo stato dell'ambiente
   - Registra le informazioni sulle tempistiche

4. **Testa gli script di debug**
   - Prevedi casi di test specifici per il debug
   - Verifica la gestione degli errori
   - Controlla il formato dell'output dei log

5. **Documenta i flag di debug**
   - Elenca tutte le opzioni di debug
   - Fornisci esempi
   - Spiega il formato dell'output

## Errori comuni {#common-pitfalls}

1. **Debug in produzione**
   - ❌ Lasciare attiva la modalità debug
   - ✅ Usa impostazioni di debug specifiche per ambiente

2. **Dati sensibili nei log**
   - ❌ Registrare password o token
   - ✅ Sanifica le informazioni sensibili

3. **Impatto sulle prestazioni**
   - ❌ Logging eccessivo nei cicli
   - ✅ Usa il logging condizionale

4. **Perdita dell'output di debug**
   - ❌ Non acquisire stderr
   - ✅ Reindirizza tutti gli stream in modo appropriato

## Risoluzione dei problemi {#troubleshooting}

### Problema: Il debugger non si collega {#issue-debugger-not-attaching}
```bash
# Check if port is available
lsof -i :9229

# Use different port
node --inspect=127.0.0.1:9230 "$(command -v xec)" run script.js

# For remote debugging
ssh -L 9229:localhost:9229 user@server
```

### Problema: Stack trace mancanti {#issue-missing-stack-traces}
```javascript
// Enable long stack traces
Error.stackTraceLimit = Infinity;

// Or use
process.env.NODE_OPTIONS = '--stack-trace-limit=1000';
```

### Problema: Errori asincroni non intercettati {#issue-async-errors-not-caught}
Attendi con `await` il punto di ingresso dello script in modo che i suoi errori raggiungano un unico gestore finale.

```typescript
import { $, dispose } from '@xec-sh/core';

async function check(): Promise<void> {
  await $`npm test`;
}
try {
  await check();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### Problema: Comandi bloccati o fuori controllo {#issue-hung-or-runaway-commands}

Imposta una scadenza sul comando e ispeziona l'errore classificato. Un'uscita diversa da
zero e un timeout sono esiti distinti.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('2m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind, error.message);
  throw error;
}
```

### Problema: Connessione di debug remoto non riuscita {#issue-remote-debug-connection-failed}
```yaml
# Configure SSH for debugging
Host debug-server
  HostName server.example.com
  User deploy
  LocalForward 9229 localhost:9229
  ServerAliveInterval 60
```

## Guide correlate {#related-guides}

- [Ambienti di sviluppo](./dev-environments.md) - Configurazione dello sviluppo
- [Gestione degli errori](../advanced/error-handling.md) - Gestione robusta degli errori
- [Testing](../automation/testing.md) - Test degli script Xec
