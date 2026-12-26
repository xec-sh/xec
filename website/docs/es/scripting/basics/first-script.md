---
title: "Primer script"
description: "Cómo escribir y ejecutar su primer script de Xec"
slug: "/es/docs/scripting/basics/first-script"
locale: "es"
canonicalId: "scripting/basics/first-script"
canonicalSha256: "38def13edfa44453"
---

# Cómo escribir su primer script de Xec {#writing-your-first-xec-script}

Un script de Xec es un archivo JavaScript o TypeScript que ejecuta comandos en entornos locales y remotos. Esta guía le acompaña en la creación del primero.

## Estructura básica de un script {#basic-script-structure}

Un script mínimo de Xec es simplemente un archivo JavaScript o TypeScript que utiliza la plantilla literal `$` para la ejecución de comandos:

```javascript
// hello.js
import { $ } from '@xec-sh/core';

// Execute a simple command
await $`echo "Hello from Xec!"`;

// Get the current directory
const pwd = await $`pwd`.text();
console.log(`Current directory: ${pwd}`);
```

## Ejecución de su script {#running-your-script}

Ejecute su script mediante el comando `xec run`:

```bash
xec run hello.js
```

## Argumentos del script {#script-arguments}

Los scripts reciben sus argumentos de línea de comandos como la variable global `args`:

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

Ejecutar con argumentos:
```bash
xec greet.js Alice
# Output: Hello, Alice!
```

## Compatibilidad con TypeScript {#typescript-support}

Xec carga scripts de TypeScript sin un paso de compilación separado. La transpilación en tiempo de ejecución no sustituye la validación con `tsc --noEmit`:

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

## Patrones Async/Await {#asyncawait-patterns}

Todas las ejecuciones de comandos son asíncronas y devuelven promesas:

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

## Trabajo con la salida {#working-with-output}

Los comandos devuelven objetos con stdout, stderr y código de salida:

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

## Variables de contexto del script {#script-context-variables}

Más allá de `$` y las variables globales de utilidad, los scripts vinculados a un destino reciben `$target` y `$targetInfo` (consulte [Contexto de ejecución de scripts](./execution-context.md)):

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

## Scripts interactivos {#interactive-scripts}

Los scripts pueden utilizar avisos interactivos para solicitar datos al usuario:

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

## Modo de observación {#watch-mode}

Ejecute scripts en modo de observación (`watch mode`) para volver a ejecutarlos automáticamente cuando cambien los archivos:

```bash
xec run script.js --watch
```

Su script volverá a ejecutarse cada vez que guarde cambios, agilizando la iteración durante el desarrollo.

## Estilos de indicadores giratorios {#spinner-styles}

Xec proporciona varios estilos integrados de indicadores giratorios (`spinner`) con degradación automática para distintos entornos de terminal:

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

Cada estilo se degrada automáticamente con elegancia en terminales sin soporte Unicode:

- **Terminales Unicode**: fotogramas animados completos con temporización óptima
- **Terminales ASCII**: fotogramas alternativos simplificados con retardos ajustados
- **Entornos de CI**: optimizados para la legibilidad de los registros

## Próximos pasos {#next-steps}

- Aprenda sobre el [contexto de ejecución](./execution-context.md) y el trabajo con destinos
- Explore los [patrones de ejecución de comandos](./command-execution.md) para un uso avanzado
- Configure la [configuración de TypeScript](./typescript-setup.md) para una mejor seguridad de tipos
- Descubra los [patrones de manejo de errores](../patterns/error-handling.md) para scripts robustos

## Ejemplo completo {#complete-example}

Este es un ejemplo completo que combina varios conceptos:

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

Este ejemplo demuestra:
- Avisos interactivos para la entrada del usuario
- Indicadores de progreso con spinners
- Lógica condicional basada en las elecciones del usuario
- Manejo de errores con códigos de salida adecuados
- Salida con colores para una mejor legibilidad
