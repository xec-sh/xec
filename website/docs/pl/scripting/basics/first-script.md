---
title: "Pierwszy skrypt"
description: "Pisanie i uruchamianie pierwszego skryptu Xec"
slug: "/pl/docs/scripting/basics/first-script"
locale: "pl"
canonicalId: "scripting/basics/first-script"
canonicalSha256: "38def13edfa44453"
---

# Pisanie pierwszego skryptu Xec {#writing-your-first-xec-script}

Skrypt Xec to plik JavaScript lub TypeScript wykonujący polecenia w środowiskach
lokalnych i zdalnych. Ten przewodnik przeprowadzi Cię przez tworzenie Twojego
pierwszego skryptu.

## Podstawowa struktura skryptu {#basic-script-structure}

Minimalny skrypt Xec to po prostu plik JavaScript lub TypeScript wykorzystujący
literał szablonowy `$` do wykonywania poleceń:

```javascript
// hello.js
import { $ } from '@xec-sh/core';

// Execute a simple command
await $`echo "Hello from Xec!"`;

// Get the current directory
const pwd = await $`pwd`.text();
console.log(`Current directory: ${pwd}`);
```

## Uruchamianie skryptu {#running-your-script}

Wykonaj skrypt za pomocą polecenia `xec run`:

```bash
xec run hello.js
```

## Argumenty skryptu {#script-arguments}

Skrypty otrzymują argumenty wiersza poleceń w zmiennej globalnej `args`:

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

Uruchom z argumentami:
```bash
xec greet.js Alice
# Output: Hello, Alice!
```

## Obsługa TypeScript {#typescript-support}

Xec ładuje skrypty TypeScript bez osobnego kroku kompilacji. Transpilacja w czasie
wykonania nie zastępuje walidacji poleceniem `tsc --noEmit`:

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

## Wzorce Async/Await {#asyncawait-patterns}

Wszystkie wywołania poleceń są asynchroniczne i zwracają obietnice:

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

## Praca z wyjściem {#working-with-output}

Polecenia zwracają obiekty zawierające standardowe wyjście, wyjście błędów oraz kod
wyjścia:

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

## Zmienne kontekstu skryptu {#script-context-variables}

Poza `$` i narzędziowymi zmiennymi globalnymi, skrypty powiązane z celem otrzymują
zmienne `$target` oraz `$targetInfo` (zobacz
[Kontekst wykonania skryptu](./execution-context.md)):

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

## Skrypty interaktywne {#interactive-scripts}

Skrypty mogą korzystać z monitów do interakcji z użytkownikiem:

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

## Tryb obserwacji {#watch-mode}

Uruchamiaj skrypty w trybie obserwacji, aby automatycznie wykonywać je ponownie po
zmianach w plikach:

```bash
xec run script.js --watch
```

Twój skrypt uruchomi się ponownie po każdym zapisaniu zmian, co przyspiesza iterację
podczas tworzenia kodu.

## Style wskaźników aktywności {#spinner-styles}

Xec udostępnia kilka wbudowanych stylów wskaźników aktywności (spinnerów) z
automatycznym trybem awaryjnym dla różnych środowisk terminalowych:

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

Każdy styl automatycznie degraduje w czytelny sposób w terminalach bez obsługi Unicode:

- **Terminale Unicode**: pełne animowane klatki z optymalnym taktowaniem
- **Terminale ASCII**: uproszczone klatki awaryjne ze skorygowanymi opóźnieniami
- **Środowiska CI**: zoptymalizowane pod kątem czytelności logów

## Następne kroki {#next-steps}

- Poznaj [kontekst wykonania](./execution-context.md) oraz pracę z celami
- Zbadaj [wzorce wykonywania poleceń](./command-execution.md) dla bardziej zaawansowanych zastosowań
- Skonfiguruj [TypeScript](./typescript-setup.md), aby uzyskać lepsze bezpieczeństwo typów
- Odkryj [wzorce obsługi błędów](../patterns/error-handling.md) dla niezawodnych skryptów

## Kompletny przykład {#complete-example}

Oto kompletny przykład łączący wiele koncepcji:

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

Ten przykład demonstruje:
- Interaktywne monity do zbierania danych od użytkownika
- Wskaźniki postępu ze spinnerami
- Logikę warunkową opartą na wyborach użytkownika
- Obsługę błędów z właściwymi kodami wyjścia
- Kolorowane wyjście dla lepszej czytelności
