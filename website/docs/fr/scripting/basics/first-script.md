---
title: "Premier script"
description: "Écrire et exécuter votre premier script Xec"
slug: "/fr/docs/scripting/basics/first-script"
locale: "fr"
canonicalId: "scripting/basics/first-script"
canonicalSha256: "38def13edfa44453"
---

# Écrire votre premier script Xec {#writing-your-first-xec-script}

Un script Xec est un fichier JavaScript ou TypeScript qui exécute des commandes dans des environnements locaux et distants. Ce guide vous accompagne dans la création de votre tout premier script.

## Structure de base d'un script {#basic-script-structure}

Un script Xec minimal est simplement un fichier JavaScript ou TypeScript qui utilise le gabarit littéral `$` pour l'exécution de commandes :

```javascript
// hello.js
import { $ } from '@xec-sh/core';

// Execute a simple command
await $`echo "Hello from Xec!"`;

// Get the current directory
const pwd = await $`pwd`.text();
console.log(`Current directory: ${pwd}`);
```

## Exécuter votre script {#running-your-script}

Exécutez votre script à l'aide de la commande `xec run` :

```bash
xec run hello.js
```

## Arguments du script {#script-arguments}

Les scripts reçoivent leurs arguments de ligne de commande via la variable globale `args` :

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

Exécuter avec des arguments :
```bash
xec greet.js Alice
# Output: Hello, Alice!
```

## Prise en charge de TypeScript {#typescript-support}

Xec charge les scripts TypeScript sans étape de compilation séparée. La transpilation à l'exécution ne remplace pas la validation par `tsc --noEmit` :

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

## Modèles Async/Await {#asyncawait-patterns}

Toutes les exécutions de commandes sont asynchrones et retournent des promesses :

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

## Exploiter la sortie {#working-with-output}

Les commandes retournent des objets contenant `stdout`, `stderr` et le code de sortie :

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

## Variables de contexte du script {#script-context-variables}

Au-delà de `$` et des variables globales utilitaires, les scripts liés à une cible reçoivent `$target` et `$targetInfo` (voir [Contexte d'exécution de script](./execution-context.md)) :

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

## Scripts interactifs {#interactive-scripts}

Les scripts peuvent utiliser des invites pour interagir avec l'utilisateur :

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

## Mode surveillance {#watch-mode}

Exécutez les scripts en mode surveillance pour les réexécuter automatiquement à chaque modification de fichier :

```bash
xec run script.js --watch
```

Votre script se réexécutera dès que vous enregistrerez des modifications, accélérant ainsi les itérations de développement.

## Styles d'indicateurs de chargement {#spinner-styles}

Xec fournit plusieurs styles d'indicateurs de chargement intégrés avec repli automatique selon les environnements de terminal :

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

Chaque style se dégrade automatiquement avec élégance dans les terminaux non Unicode :

- **Terminaux Unicode** : images animées complètes avec une cadence optimale
- **Terminaux ASCII** : images de repli simplifiées avec des délais ajustés
- **Environnements CI** : optimisés pour la lisibilité des journaux

## Étapes suivantes {#next-steps}

- Découvrir le [contexte d'exécution](./execution-context.md) et l'utilisation des cibles
- Explorer les [modèles d'exécution de commandes](./command-execution.md) pour un usage avancé
- Configurer [TypeScript](./typescript-setup.md) pour une meilleure sûreté de typage
- Découvrir les [modèles de gestion des erreurs](../patterns/error-handling.md) pour des scripts robustes

## Exemple complet {#complete-example}

Voici un exemple complet combinant plusieurs concepts :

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

Cet exemple illustre :
- Les invites interactives pour la saisie utilisateur
- Les indicateurs de progression avec animations de chargement
- La logique conditionnelle basée sur les choix de l'utilisateur
- La gestion des erreurs avec des codes de sortie appropriés
- La sortie colorée pour une meilleure lisibilité
