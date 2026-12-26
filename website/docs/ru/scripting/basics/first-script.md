---
title: "Первый скрипт"
description: "Написание и запуск вашего первого скрипта Xec"
slug: "/ru/docs/scripting/basics/first-script"
locale: "ru"
canonicalId: "scripting/basics/first-script"
canonicalSha256: "38def13edfa44453"
---

# Написание первого скрипта Xec {#writing-your-first-xec-script}

Скрипт Xec — это файл на JavaScript или TypeScript, который выполняет команды в локальных и удалённых окружениях. Это руководство поможет вам создать свой первый скрипт.

## Базовая структура скрипта {#basic-script-structure}

Минимальный скрипт Xec — это просто файл JavaScript или TypeScript, использующий шаблонный литерал `$` для выполнения команд:

```javascript
// hello.js
import { $ } from '@xec-sh/core';

// Execute a simple command
await $`echo "Hello from Xec!"`;

// Get the current directory
const pwd = await $`pwd`.text();
console.log(`Current directory: ${pwd}`);
```

## Запуск скрипта {#running-your-script}

Запустите ваш скрипт с помощью команды `xec run`:

```bash
xec run hello.js
```

## Аргументы скрипта {#script-arguments}

Скрипты получают аргументы командной строки через глобальную переменную `args`:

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

Запуск с аргументами:
```bash
xec greet.js Alice
# Output: Hello, Alice!
```

## Поддержка TypeScript {#typescript-support}

Xec загружает скрипты TypeScript без отдельного шага компиляции. Транспиляция во время выполнения не заменяет проверку `tsc --noEmit`:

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

## Шаблоны Async/Await {#asyncawait-patterns}

Все выполнения команд асинхронны и возвращают промисы:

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

## Работа с выводом {#working-with-output}

Команды возвращают объекты со стандартным выводом, выводом ошибок и кодом возврата:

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

## Переменные контекста скрипта {#script-context-variables}

Помимо `$` и глобальных утилит, скрипты, привязанные к цели, получают `$target` и `$targetInfo` (подробнее в [Контексте выполнения скрипта](./execution-context.md)):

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

## Интерактивные скрипты {#interactive-scripts}

Скрипты могут использовать интерактивные запросы для взаимодействия с пользователем:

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

## Режим отслеживания {#watch-mode}

Запускайте скрипты в режиме отслеживания, чтобы они автоматически перезапускались при изменении файлов:

```bash
xec run script.js --watch
```

Ваш скрипт будет перезапускаться каждый раз при сохранении изменений, ускоряя итерации разработки.

## Стили спиннеров {#spinner-styles}

Xec предоставляет несколько встроенных стилей спиннеров с автоматическим откатом для различных терминальных окружений:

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

Каждый стиль автоматически адаптируется в терминалах без поддержки Unicode:

- **Терминалы с Unicode**: полные анимированные кадры с оптимальными задержками
- **ASCII-терминалы**: упрощённые резервные кадры с настроенными паузами
- **Среды CI**: оптимизированы для удобочитаемости логов

## Следующие шаги {#next-steps}

- Изучите [контекст выполнения](./execution-context.md) и работу с целями
- Ознакомьтесь с [шаблонами выполнения команд](./command-execution.md) для продвинутого использования
- Настройте [конфигурацию TypeScript](./typescript-setup.md) для лучшей типобезопасности
- Откройте [шаблоны обработки ошибок](../patterns/error-handling.md) для создания надёжных скриптов

## Полный пример {#complete-example}

Вот полный пример, объединяющий несколько концепций:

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

Этот пример демонстрирует:
- Интерактивные запросы для ввода данных пользователем
- Индикаторы прогресса со спиннерами
- Условную логику на основе выбора пользователя
- Обработку ошибок с корректными кодами возврата
- Цветной вывод для лучшей читаемости
