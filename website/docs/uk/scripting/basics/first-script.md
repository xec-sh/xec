---
title: "Перший скрипт"
description: "Написання та запуск вашого першого Xec-скрипту"
slug: "/uk/docs/scripting/basics/first-script"
locale: "uk"
canonicalId: "scripting/basics/first-script"
canonicalSha256: "38def13edfa44453"
---

# Написання вашого першого Xec-скрипту {#writing-your-first-xec-script}

Скрипт Xec — це файл JavaScript або TypeScript, який виконує команди в локальному та віддаленому середовищах. Цей посібник проведе вас через створення вашого першого скрипту.

## Базова структура скрипту {#basic-script-structure}

Мінімальний скрипт Xec — це просто файл JavaScript або TypeScript, який використовує шаблонний літерал `$` для виконання команд:

```javascript
// hello.js
import { $ } from '@xec-sh/core';

// Execute a simple command
await $`echo "Hello from Xec!"`;

// Get the current directory
const pwd = await $`pwd`.text();
console.log(`Current directory: ${pwd}`);
```

## Запуск вашого скрипту {#running-your-script}

Виконайте ваш скрипт за допомогою команди `xec run`:

```bash
xec run hello.js
```

## Аргументи скрипту {#script-arguments}

Скрипти отримують аргументи командного рядка через глобальну змінну `args`:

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

Запуск з аргументами:
```bash
xec greet.js Alice
# Output: Hello, Alice!
```

## Підтримка TypeScript {#typescript-support}

Xec завантажує TypeScript-скрипти без окремого етапу компіляції. Транспіляція під час виконання не замінює перевірку `tsc --noEmit`:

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

## Патерни Async/Await {#asyncawait-patterns}

Усі виконання команд є асинхронними та повертають проміси:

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

## Робота з виводом {#working-with-output}

Команди повертають об'єкти зі значеннями stdout, stderr та кодом виходу:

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

## Змінні контексту скрипту {#script-context-variables}

Крім `$` та глобальних утиліт, скрипти, прив'язані до цільового середовища, отримують `$target` та
`$targetInfo` (див.
[Контекст виконання скрипту](./execution-context.md)):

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

## Інтерактивні скрипти {#interactive-scripts}

Скрипти можуть використовувати підказки (prompts) для взаємодії з користувачем:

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

## Режим спостереження {#watch-mode}

Запускайте скрипти в режимі спостереження, щоб автоматично перезапускати їх при зміні файлів:

```bash
xec run script.js --watch
```

Ваш скрипт виконуватиметься повторно щоразу, коли ви зберігатимете зміни, що прискорює ітерації розробки.

## Стилі спінерів {#spinner-styles}

Xec надає кілька вбудованих стилів спінерів з автоматичним резервним режимом для різних термінальних середовищ:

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

Кожен стиль автоматично й плавно спрощується в терміналах без підтримки Unicode:

- **Термінали з Unicode**: повні анімовані кадри з оптимальним інтервалом
- **ASCII-термінали**: спрощені резервні кадри зі скоригованими затримками
- **Середовища CI**: оптимізовані для читабельності журналів

## Наступні кроки {#next-steps}

- Дізнайтеся про [контекст виконання](./execution-context.md) та роботу з цільовими середовищами
- Ознайомтеся з [патернами виконання команд](./command-execution.md) для розширеного використання
- Налаштуйте [конфігурацію TypeScript](./typescript-setup.md) для кращої типобезпеки
- Відкрийте [патерни обробки помилок](../patterns/error-handling.md) для надійних скриптів

## Повний приклад {#complete-example}

Ось повний приклад, що поєднує кілька концепцій:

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

Цей приклад демонструє:
- Інтерактивні підказки для введення даних користувачем
- Індикатори прогресу зі спінерами
- Умовну логіку на основі вибору користувача
- Обробку помилок із належними кодами виходу
- Кольоровий вивід для кращої читабельності
