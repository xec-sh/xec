---
title: "Primo script"
description: "Scrivere ed eseguire il tuo primo script Xec"
slug: "/it/docs/scripting/basics/first-script"
locale: "it"
canonicalId: "scripting/basics/first-script"
canonicalSha256: "38def13edfa44453"
---

# Scrivere il tuo primo script Xec {#writing-your-first-xec-script}

Uno script Xec è un file JavaScript o TypeScript che esegue comandi in ambienti locali e remoti. Questa guida ti accompagna nella creazione del tuo primo script.

## Struttura di base dello script {#basic-script-structure}

Uno script Xec minimale è semplicemente un file JavaScript o TypeScript che utilizza il template literal `$` per l'esecuzione dei comandi:

```javascript
// hello.js
import { $ } from '@xec-sh/core';

// Execute a simple command
await $`echo "Hello from Xec!"`;

// Get the current directory
const pwd = await $`pwd`.text();
console.log(`Current directory: ${pwd}`);
```

## Eseguire lo script {#running-your-script}

Esegui il tuo script utilizzando il comando `xec run`:

```bash
xec run hello.js
```

## Argomenti dello script {#script-arguments}

Gli script ricevono i propri argomenti da riga di comando nella variabile globale `args`:

```javascript
// greet.js
import { $ } from '@xec-sh/core';

// `args` holds exactly what the script was invoked with.
const name = args[0] || 'World';
await $`echo "Hello, ${name}!"`;

// Access all arguments
console.log('All arguments:', args);
console.log('Script path:', import.meta.url);
```

Esegui con argomenti:
```bash
xec greet.js Alice
# Output: Hello, Alice!
```

## Supporto TypeScript {#typescript-support}

Xec carica gli script TypeScript senza un passaggio di compilazione separato. La transpilazione a runtime non sostituisce la validazione con `tsc --noEmit`:

```typescript
// deploy.ts
import { $ } from '@xec-sh/core';
import type { ProcessPromise } from '@xec-sh/core';

interface DeployOptions {
  environment: 'dev' | 'staging' | 'prod';
  version: string;
}

async function deploy(options: DeployOptions): Promise<void> {
  const { environment, version } = options;
  
  // Type-safe command execution
  const result: ProcessPromise = $`npm run ${`deploy:${environment}`} -- ${version}`;
  await result;
  
  console.log(`Deployed version ${version} to ${environment}`);
}

// The project must define deploy:dev, deploy:staging and deploy:prod scripts.
const environment = args[0] || 'dev';
if (environment !== 'dev' && environment !== 'staging' && environment !== 'prod') {
  throw new Error('Expected dev, staging or prod');
}
const options: DeployOptions = { environment, version: args[1] || '1.0.0' };

await deploy(options);
```

## Pattern Async/Await {#asyncawait-patterns}

Tutte le esecuzioni di comandi sono asincrone e restituiscono promise:

```javascript
// async-example.js
import { $ } from '@xec-sh/core';

// Sequential execution
async function sequentialCommands() {
  await $`echo "Step 1"`;
  await $`echo "Step 2"`;
  await $`echo "Step 3"`;
}

// Parallel execution
async function parallelCommands() {
  const outputs = await Promise.all([
    $`echo "Task 1"`.text(),
    $`echo "Task 2"`.text(),
    $`echo "Task 3"`.text()
  ]);
  
  outputs.forEach((output, i) => {
    console.log(`Task ${i + 1}: ${output}`);
  });
}

// Error handling
async function safeExecution() {
  try {
    await $`ls /nonexistent`;
  } catch (error) {
    console.error('Command failed:', error instanceof Error ? error.message : String(error));
  }
}

await sequentialCommands();
await parallelCommands();
await safeExecution();
```

## Lavorare con l'output {#working-with-output}

I comandi restituiscono oggetti con stdout, stderr e codice di uscita:

```javascript
// output.js
import { $ } from '@xec-sh/core';

// Capture output
const result = await $`ls -la`;
console.log('Files:', result.stdout);
console.log('Exit code:', result.exitCode);

// Check if command succeeded
if (result.exitCode === 0) {
  console.log('Command succeeded');
}

// Stream output in real-time
await $`echo "Line 1"; sleep 1; echo "Line 2"`.pipe(process.stdout);

// Quiet execution (suppress output)
await $`echo "This won't be displayed"`.quiet();

// Verbose mode (show command being executed)
const previousVerbose = $.verbose;
try {
  $.verbose = true;
  await $`echo "Verbose output"`;
} finally {
  $.verbose = previousVerbose;
}
```

## Variabili di contesto dello script {#script-context-variables}

Oltre a `$` e alle variabili globali di utilità, gli script associati a un target ricevono `$target` e `$targetInfo` (consulta [Contesto di esecuzione dello script](./execution-context.md)):

```javascript
// context.js
import { $ } from '@xec-sh/core';

// Standard module facilities work as usual
console.log('Script arguments:', args);
console.log('Script URL:', import.meta.url);

// When running via xec run / xec on / xec in
if (typeof $target !== 'undefined') {
  console.log('Target info:', $targetInfo);
  
  // Execute on target
  await $target`ls -la`;
  
  // Execute locally (always available)
  await $`ls -la`;
}
```

## Script interattivi {#interactive-scripts}

Gli script possono utilizzare prompt per l'interazione con l'utente:

```javascript
// interactive.js
import { $ } from '@xec-sh/core';
import * as kit from '@xec-sh/kit';

// Ask for user input
const name = await kit.text({
  message: 'What is your name?',
  placeholder: 'John Doe'
});

const shouldContinue = await kit.confirm({
  message: 'Do you want to continue?'
});

if (kit.isCancel(name) || kit.isCancel(shouldContinue)) throw new Error('Cancelled');

if (shouldContinue) {
  await $`echo "Hello, ${name}!"`;
}

// Select from options
const environment = await kit.select({
  message: 'Choose environment:',
  options: [
    { value: 'dev', label: 'Development' },
    { value: 'staging', label: 'Staging' },
    { value: 'prod', label: 'Production' }
  ]
});

if (kit.isCancel(environment)) throw new Error('Cancelled');
console.log(`Selected ${environment}`);
```

## Modalità Watch {#watch-mode}

Esegui gli script in modalità watch per rieseguirli automaticamente alla modifica dei file:

```bash
xec run script.js --watch
```

Il tuo script verrà rieseguito ogni volta che salvi le modifiche, rendendo più rapida l'iterazione di sviluppo.

## Stili degli spinner {#spinner-styles}

Xec fornisce diversi stili di spinner integrati con fallback automatico per i differenti ambienti da terminale:

```javascript
import * as kit from '@xec-sh/kit';

// Available spinner styles
const styles = [
  'braille', // Default: smooth Braille pattern (⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏)
  'circle',  // Traditional circle (◐◓◑◒)
  'dots',    // Pulsing dots (⠄⠆⠇⠋⠙⠸⠰⠠⠰⠸⠙⠋⠇⠆)
  'line',    // Minimal line (-\\|/)
  'arrow',   // Arrow rotation (←↖↑↗→↘↓↙)
  'binary',  // Binary style (01)
  'moon'     // Moon phases (🌑🌒🌓🌔🌕🌖🌗🌘)
];

// Use different styles
const spinner1 = kit.spinner({ style: 'braille' });
const spinner2 = kit.spinner({ style: 'arrow' });
const spinner3 = kit.spinner({ style: 'moon' });

// Custom frames
const customSpinner = kit.spinner({
  frames: ['🌟', '⭐', '✨', '💫'],
  delay: 150
});
```

Ogni stile degrada automaticamente con eleganza nei terminali non Unicode:

- **Terminali Unicode**: frame completamente animati con tempistiche ottimali
- **Terminali ASCII**: frame di fallback semplificati con ritardi adattati
- **Ambienti CI**: ottimizzati per la leggibilità dei log

## Prossimi passi {#next-steps}

- Approfondisci il [contesto di esecuzione](./execution-context.md) e l'uso dei target
- Esplora i [pattern di esecuzione dei comandi](./command-execution.md) per un utilizzo avanzato
- Configura [TypeScript](./typescript-setup.md) per una maggiore sicurezza dei tipi
- Scopri i [pattern di gestione degli errori](../patterns/error-handling.md) per script robusti

## Esempio completo {#complete-example}

Ecco un esempio completo che combina più concetti:

```javascript
// build-and-deploy.js
import { $ } from '@xec-sh/core';
import * as kit from '@xec-sh/kit';

async function main() {
  // Show intro
  kit.intro(kit.prism.cyan('Build and Deploy Script'));
  
  // Get deployment target
  const target = await kit.select({
    message: 'Select deployment target:',
    options: [
      { value: 'local', label: 'Local Development' },
      { value: 'staging', label: 'Staging Server' },
      { value: 'production', label: 'Production Server' }
    ]
  });
  
  if (kit.isCancel(target)) { kit.cancel('Cancelled'); return; }

  // Build the project with different spinner styles
  const buildSpinner = kit.spinner({ style: 'braille' });
  const testSpinner = kit.spinner({ style: 'arrow' });
  buildSpinner.start('Building project...');

  try {
    await $`npm run build`;
    buildSpinner.stop('Build complete');

    // Run tests with arrow style
    testSpinner.start('Running tests...');
    await $`npm test`;
    testSpinner.stop('Tests passed');
    
    // Deploy based on target
    if (target === 'production') {
      const confirm = await kit.confirm({
        message: 'Are you sure you want to deploy to production?'
      });
      
      if (kit.isCancel(confirm) || !confirm) {
        kit.cancel('Deployment cancelled');
        return;
      }
    }
    
    buildSpinner.start(`Deploying to ${target}...`);
    await $`npm run deploy:${target}`;
    buildSpinner.stop(`Deployed to ${target}`);
    
    // Show success
    kit.outro(kit.prism.green('✨ Deployment complete!'));
    
  } catch (error) {
    buildSpinner.stop('Failed');
    testSpinner.stop('Failed');
    kit.log.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

await main();
```

Questo esempio dimostra:
- Prompt interattivi per l'input dell'utente
- Indicatori di avanzamento con spinner
- Logica condizionale basata sulle scelte dell'utente
- Gestione degli errori con codici di uscita appropriati
- Output colorato per una migliore leggibilità
