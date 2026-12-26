---
title: "Primeiro Script"
description: "Escrevendo e executando seu primeiro script Xec"
slug: "/pt-br/docs/scripting/basics/first-script"
locale: "pt-br"
canonicalId: "scripting/basics/first-script"
canonicalSha256: "38def13edfa44453"
---

# Escrevendo Seu Primeiro Script Xec {#writing-your-first-xec-script}

Um script Xec é um arquivo JavaScript ou TypeScript que executa comandos em ambientes locais e remotos. Este guia mostra como criar o seu primeiro script.

## Estrutura Básica de Script {#basic-script-structure}

Um script Xec mínimo é apenas um arquivo JavaScript ou TypeScript que utiliza o template literal `$` para execução de comandos:

```javascript
// hello.js
import { $ } from '@xec-sh/core';

// Execute a simple command
await $`echo "Hello from Xec!"`;

// Get the current directory
const pwd = await $`pwd`.text();
console.log(`Current directory: ${pwd}`);
```

## Executando Seu Script {#running-your-script}

Execute seu script usando o comando `xec run`:

```bash
xec run hello.js
```

## Argumentos do Script {#script-arguments}

Os scripts recebem seus argumentos de linha de comando por meio da variável global `args`:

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

Execute com argumentos:
```bash
xec greet.js Alice
# Output: Hello, Alice!
```

## Suporte a TypeScript {#typescript-support}

O Xec carrega scripts TypeScript sem uma etapa separada de compilação. A transpilação em tempo de execução não substitui a validação com `tsc --noEmit`:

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

## Padrões Async/Await {#asyncawait-patterns}

Todas as execuções de comandos são assíncronas e retornam promises:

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

## Trabalhando com Saída {#working-with-output}

Os comandos retornam objetos com stdout, stderr e código de saída:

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

## Variáveis de Contexto do Script {#script-context-variables}

Além de `$` e das variáveis globais utilitárias, scripts vinculados a um alvo recebem `$target` e `$targetInfo` (consulte [Contexto de Execução de Script](./execution-context.md)):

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

## Scripts Interativos {#interactive-scripts}

Os scripts podem usar prompts para interação com o usuário:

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

## Modo de Observação (Watch) {#watch-mode}

Execute scripts em modo watch para reexecutar automaticamente quando houver alterações no arquivo:

```bash
xec run script.js --watch
```

Seu script será executado novamente sempre que você salvar alterações, agilizando o ciclo de desenvolvimento.

## Estilos de Spinner {#spinner-styles}

O Xec fornece vários estilos de spinner nativos com fallback automático para diferentes ambientes de terminal:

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

Cada estilo degrada automaticamente de forma elegante em terminais sem suporte a Unicode:

- **Terminais Unicode**: Quadros animados completos com temporização ideal
- **Terminais ASCII**: Quadros de fallback simplificados com atrasos ajustados
- **Ambientes de CI**: Otimizado para legibilidade em logs

## Próximos Passos {#next-steps}

- Aprenda sobre o [contexto de execução](./execution-context.md) e como trabalhar com alvos
- Explore [padrões de execução de comandos](./command-execution.md) para uso avançado
- Configure a [configuração do TypeScript](./typescript-setup.md) para maior segurança de tipos
- Descubra [padrões de tratamento de erros](../patterns/error-handling.md) para scripts robustos

## Exemplo Completo {#complete-example}

Aqui está um exemplo completo combinando vários conceitos:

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

Este exemplo demonstra:
- Prompts interativos para entrada do usuário
- Indicadores de progresso com spinners
- Lógica condicional baseada nas escolhas do usuário
- Tratamento de erros com códigos de saída adequados
- Saída colorida para melhor legibilidade
