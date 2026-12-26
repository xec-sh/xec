---
title: "Erstes Skript"
description: "Ihr erstes Xec-Skript schreiben und ausführen"
slug: "/de/docs/scripting/basics/first-script"
locale: "de"
canonicalId: "scripting/basics/first-script"
canonicalSha256: "38def13edfa44453"
---

# Ihr erstes Xec-Skript schreiben {#writing-your-first-xec-script}

Ein Xec-Skript ist eine JavaScript- oder TypeScript-Datei, die Befehle in lokalen und entfernten Umgebungen ausführt. Diese Anleitung begleitet Sie bei der Erstellung Ihres ersten Skripts.

## Grundlegende Skriptstruktur {#basic-script-structure}

Ein minimales Xec-Skript ist einfach eine JavaScript- oder TypeScript-Datei, die das `$`-Template-Literal für die Befehlsausführung nutzt:

```javascript
// hello.js
import { $ } from '@xec-sh/core';

// Execute a simple command
await $`echo "Hello from Xec!"`;

// Get the current directory
const pwd = await $`pwd`.text();
console.log(`Current directory: ${pwd}`);
```

## Skript ausführen {#running-your-script}

Führen Sie Ihr Skript mit dem Befehl `xec run` aus:

```bash
xec run hello.js
```

## Skriptargumente {#script-arguments}

Skripte erhalten ihre Befehlszeilenargumente über die globale Variable `args`:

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

Mit Argumenten ausführen:
```bash
xec greet.js Alice
# Output: Hello, Alice!
```

## TypeScript-Unterstützung {#typescript-support}

Xec lädt TypeScript-Skripte ohne separaten Kompilierungsschritt. Die Transpilierung zur Laufzeit ersetzt keine Validierung mit `tsc --noEmit`:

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

## Async/Await-Muster {#asyncawait-patterns}

Alle Befehlsausführungen sind asynchron und geben Promises zurück:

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

## Mit der Ausgabe arbeiten {#working-with-output}

Befehle geben Objekte mit stdout, stderr und Exit-Code zurück:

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

## Skript-Kontextvariablen {#script-context-variables}

Über `$` und die Hilfs-Globalen hinaus erhalten zielgebundene Skripte `$target` und `$targetInfo` (siehe [Skript-Ausführungskontext](./execution-context.md)):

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

## Interaktive Skripte {#interactive-scripts}

Skripte können Eingabeaufforderungen für die Benutzerinteraktion verwenden:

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

## Watch-Modus {#watch-mode}

Führen Sie Skripte im Watch-Modus aus, um sie bei Dateiänderungen automatisch erneut auszuführen:

```bash
xec run script.js --watch
```

Ihr Skript wird jedes Mal neu ausgeführt, wenn Sie Änderungen speichern, was Entwicklungsiterationen beschleunigt.

## Spinner-Stile {#spinner-styles}

Xec bietet mehrere eingebaute Spinner-Stile mit automatischem Fallback für unterschiedliche Terminalumgebungen:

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

Jeder Stil passt sich in Nicht-Unicode-Terminals automatisch abgestuft an:

- **Unicode-Terminals**: Vollständig animierte Frames mit optimalem Timing
- **ASCII-Terminals**: Vereinfachte Fallback-Frames mit angepassten Verzögerungen
- **CI-Umgebungen**: Optimiert für die Lesbarkeit von Protokollen

## Nächste Schritte {#next-steps}

- Lernen Sie den [Ausführungskontext](./execution-context.md) und die Arbeit mit Zielen kennen
- Entdecken Sie [Befehlsausführungsmuster](./command-execution.md) für fortgeschrittene Anwendungsfälle
- Richten Sie die [TypeScript-Konfiguration](./typescript-setup.md) für bessere Typsicherheit ein
- Entdecken Sie [Fehlerbehandlungsmuster](../patterns/error-handling.md) für robuste Skripte

## Vollständiges Beispiel {#complete-example}

Hier ist ein vollständiges Beispiel, das mehrere Konzepte kombiniert:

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

Dieses Beispiel demonstriert:
- Interaktive Eingabeaufforderungen für Benutzereingaben
- Fortschrittsanzeigen mit Spinnern
- Bedingte Logik basierend auf Benutzerauswahlen
- Fehlerbehandlung mit passenden Exit-Codes
- Farbige Ausgabe für bessere Lesbarkeit
