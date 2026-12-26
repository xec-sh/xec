---
title: "Выполнение команд"
description: "Выполнение команд через теговые шаблонные литералы в скриптах Xec"
slug: "/ru/docs/scripting/basics/command-execution"
locale: "ru"
canonicalId: "scripting/basics/command-execution"
canonicalSha256: "1f18202d28104d00"
---

# Выполнение команд с помощью шаблонных литералов {#command-execution-with-template-literals}

Основа Xec — синтаксис шаблонных литералов для выполнения команд. В этом руководстве описано выполнение команд с помощью тегового шаблона `$`.

## Базовый синтаксис {#basic-syntax}

Функция `$` использует шаблонные литералы JavaScript для выполнения команд оболочки:

```javascript
import { $ } from '@xec-sh/core';

// Simple command
await $`echo "Hello, World!"`;

// With variables
const name = 'Alice';
await $`echo "Hello, ${name}!"`;

// Multi-line commands
await $`
  echo "Line 1"
  echo "Line 2"
  echo "Line 3"
`;
```

## API ProcessPromise {#processpromise-api}

Каждая команда возвращает объект `ProcessPromise` с широкими возможностями управления:

```javascript
const promise = $`ls -la`;

// ProcessPromise methods (chainable)
promise
  .quiet()        // Suppress stdout/stderr
  .nothrow()      // Don't throw on non-zero exit
  .timeout(5000)  // Set timeout in milliseconds
  .cwd('/tmp')    // Set working directory
  .env({KEY: 'value'}) // Set environment variables
  .pipe(process.stdout)   // Pipe output to stream

// stdin is a property, not a method — write to it directly
promise.stdin.end('input');

// Await for result
const result = await promise;
```

## Работа с выводом {#working-with-output}

### Захват вывода {#capturing-output}

```javascript
// Get stdout as a trimmed string
const files = await $`ls`.text();
console.log(files);

// Access all properties
const result = await $`echo "test"`;
console.log(result.stdout);    // 'test\n'
console.log(result.stderr);    // ''
console.log(result.exitCode);  // 0
console.log(result.signal);    // undefined
console.log(result.duration);  // execution time in ms
```

### Потоковый вывод {#streaming-output}

```javascript
// Stream to stdout in real-time
await $`npm install`.pipe(process.stdout);

// Stream to file
import { createWriteStream } from 'fs';
const logFile = createWriteStream('output.log');
await $`npm test`.pipe(logFile);

// Stream stderr separately
await $`npm build`
  .pipe(process.stdout)
  .stderr(process.stderr);
```

### Тихий и подробный режимы {#quiet-and-verbose-modes}

```javascript
// Quiet mode - suppress all output
await $`npm install`.quiet();

// Verbose mode - show each command before it runs. Unlike `.quiet()`, this
// is a setting on the engine, not something chained onto one command.
$.verbose = true;
await $`rm -rf node_modules`;
// Output: $ rm -rf node_modules

// Combine with quiet to see the command but not its output
await $`npm test`.quiet();
```

## Обработка ошибок {#error-handling}

### Поведение по умолчанию {#default-behavior}

По умолчанию команды выбрасывают исключение при ненулевом коде завершения:

```javascript
import { CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error('Command failed:', error.message);
  console.error('Exit code:', error.exitCode);
  console.error('Stderr:', error.stderr);
}
```

### Режим без выброса исключений {#non-throwing-mode}

Используйте `.nothrow()` для ручной обработки ошибок:

```javascript
const result = await $`exit 1`.nothrow();

if (result.exitCode !== 0) {
  console.log('Command failed with exit code:', result.exitCode);
} else {
  console.log('Command succeeded');
}

// Or use the ok property (true only when exitCode is 0 and no signal fired)
if (!result.ok) {
  console.error('Failed:', result.cause);
}
```

### Логика повторных попыток {#retry-logic}

```javascript
import { retry } from '@xec-sh/ops';

// A fresh command is created for each attempt. Re-awaiting one ProcessPromise
// returns its existing result and does not execute the command again.
const result = await retry(
  () => $`curl --fail https://api.example.com/health`,
  { maxAttempts: 3, initialDelay: 1000 },
);
```

Повторяйте только те операции, которые безопасно выполнять повторно. Неизвестный удалённый исход не доказывает, что команда не подействовала.

## Окружение и рабочий каталог {#environment-and-working-directory}

### Задание переменных окружения {#setting-environment-variables}

```javascript
// Set single variable
await $`echo $MY_VAR`.env({ MY_VAR: 'test' });

// Merge with existing environment
await $`node script.js`.env({
  ...process.env,
  NODE_ENV: 'production',
  API_KEY: 'secret'
});

// Using environment in template
const apiKey = 'secret123';
await $`curl -H "Authorization: ${apiKey}" https://api.example.com`;
```

### Рабочий каталог {#working-directory}

```javascript
// Change working directory
await $`npm install`.cwd('/path/to/project');

// Chain multiple operations
await $`pwd`.cwd('/tmp');  // Outputs: /tmp

// Use with relative paths
const projectDir = './my-project';
await $`npm test`.cwd(projectDir);
```

## Перенаправление ввода/вывода {#inputoutput-redirection}

### Передача ввода {#providing-input}

`stdin` — это свойство (поток записи `Writable`), а не метод. В него можно писать ещё до запуска команды: данные буферизуются и передаются процессу сразу после его создания.

```javascript
// Provide stdin as a string
const cat = $`cat`;
cat.stdin.end('Hello from stdin\n');
await cat;

// Pipe from a file
import { createReadStream } from 'fs';
const sort = $`sort`;
createReadStream('input.txt').pipe(sort.stdin);
await sort;

// Interactive input — inherit the parent's stdio wholesale
await $`npm init`.interactive();
```

### Перенаправление вывода {#output-redirection}

```javascript
// Redirect to file (shell style)
await $`echo "test" > output.txt`;

// Programmatic redirection
import { createWriteStream } from 'fs';
const outFile = createWriteStream('output.txt');
await $`ls -la`.pipe(outFile);

// Append to file
await $`echo "append" >> output.txt`;
```

## Конвейеры и цепочки {#pipes-and-chains}

### Конвейеры оболочки {#shell-pipes}

```javascript
// Using shell pipe operator
await $`cat file.txt | grep "pattern" | wc -l`;

// Multiple pipes
await $`ps aux | grep node | awk '{print $2}'`;
```

### Программные конвейеры {#programmatic-pipes}

```javascript
// Pipe between commands
await $`ls`.pipe($`grep ".js"`);

// Process output before piping
const processed = await $`cat data.json`.json();
await $`echo ${JSON.stringify(processed)} | jq '.'`;
```

## Обработка таймаутов {#timeout-handling}

```javascript
// Set timeout in milliseconds
try {
  await $`sleep 10`.timeout(5000);
} catch (error) {
  console.error('Command timed out after 5 seconds');
}

// With custom timeout error handling
const result = await $`long-running-command`
  .timeout(30000)
  .nothrow();

if (!result.ok) {
  console.log(`Command did not finish: ${result.cause}`);
}
```

Процесс, завершённый сигналом, никогда не считается успешным (`ok`), а его `exitCode` равен `128+n` для сигнала с номером `n`. Поле `result.signal` заполняется, когда сигнал приходит непосредственно дочернему процессу (например, после `.kill('SIGTERM')`); если же сигнал перехватывает оболочка-обёртка, поле `signal` может отсутствовать, и о произошедшем говорят только код завершения и `cause` — поэтому ветвитесь по `.ok`/`.cause`, а не по `signal`.

## Возможности оболочки {#shell-features}

### Подстановка переменных {#variable-expansion}

```javascript
// Shell variable expansion — $HOME passes through to the shell untouched.
// ${...} inside the template is JavaScript interpolation, not shell syntax,
// so `echo ${HOME}` would be a ReferenceError unless HOME is a JS variable.
await $`echo $HOME`;
await $`echo $HOME/Documents`;

// JavaScript variable in command
const dir = '/tmp';
await $`cd ${dir} && ls`;
```

### Шаблоны имён файлов (Globbing) {#globbing}

```javascript
// Shell globbing
await $`rm *.tmp`;
await $`ls **/*.js`;

// Escape globbing when needed
const filename = 'file[1].txt';
await $`cat ${filename}`;  // May not work as expected
await $`cat "${filename}"`; // Properly escaped
```

### Подстановка команд {#command-substitution}

```javascript
// Using command substitution
await $`echo "Current date: $(date)"`;

// JavaScript alternative
const date = await $`date`.text();
await $`echo "Current date: ${date}"`;
```

## Продвинутые приёмы {#advanced-patterns}

### Условное выполнение {#conditional-execution}

```javascript
// Shell conditional operators
await $`test -f file.txt && echo "File exists"`;
await $`test -d dir || mkdir dir`;

// JavaScript conditionals
const fileExists = await $`test -f file.txt`.nothrow();
if (fileExists.exitCode === 0) {
  await $`cat file.txt`;
} else {
  await $`touch file.txt`;
}
```

### Фоновые процессы {#background-processes}

```javascript
// Start background process (returns immediately)
const server = $`npm run server`;

// Do other work
await $`npm test`;

// Wait for background process
await server;

// Or kill it
server.kill('SIGTERM');
```

### Группы процессов {#process-groups}

```javascript
// Execute multiple commands in sequence, echoing each one first
$.verbose = true;

async function buildProject() {
  const steps = [
    $`npm install`,
    $`npm run lint`,
    $`npm run test`,
    $`npm run build`
  ];
  
  for (const step of steps) {
    await step;
  }
}

// Execute in parallel
async function parallelTasks() {
  const results = await Promise.all([
    $`npm run test:unit`,
    $`npm run test:integration`,
    $`npm run test:e2e`
  ]);
  
  results.forEach((result, i) => {
    console.log(`Task ${i}: Exit code ${result.exitCode}`);
  });
}
```

## Различия платформ {#platform-differences}

### Кросс-платформенные команды {#cross-platform-commands}

```javascript
import { platform } from 'os';

// Platform-specific commands
if (platform() === 'win32') {
  await $`dir`;
} else {
  await $`ls`;
}

// Use cross-platform alternatives
await $`node -e "console.log(process.cwd())"`;  // Instead of pwd
await $`node -e "console.log(os.homedir())"`; // Instead of echo $HOME
```

### Выбор оболочки {#shell-selection}

```javascript
// Xec defaults to /bin/sh on Unix and cmd.exe on Windows — the same default
// Node's child_process.spawn({ shell: true }) uses. Setting process.env.SHELL
// has no effect on which shell actually runs the command.

// Force a specific shell (advanced)
await $`echo $BASH_VERSION`.shell('/bin/bash');
```

## Оптимизация производительности {#performance-optimization}

### Пакетирование команд {#command-batching}

```javascript
// Inefficient - multiple shell invocations
await $`mkdir -p dir1`;
await $`mkdir -p dir2`;
await $`mkdir -p dir3`;

// Efficient - single shell invocation
await $`mkdir -p dir1 dir2 dir3`;

// Or use shell features
await $`
  mkdir -p dir1
  mkdir -p dir2
  mkdir -p dir3
`;
```

### Буферизация вывода {#output-buffering}

```javascript
// For large outputs, stream instead of buffering
// Bad for large files
const hugeFile = await $`cat very-large-file.txt`;

// Good - stream processing
await $`cat very-large-file.txt`.pipe(process.stdout);

// Or process line by line as the command runs
for await (const line of $`cat very-large-file.txt`) {
  // Process each line
}
```

## Вопросы безопасности {#security-considerations}

### Защита от инъекции команд {#command-injection-prevention}

Шаблонная интерполяция экранирует каждое переданное значение, поэтому она безопасна по умолчанию — дополнительная библиотека экранирования не требуется:

```javascript
// SAFE - interpolated values are quoted as a single argument, not parsed
// by the shell. This prints the literal string "; rm -rf /"; it does not
// run it.
const userInput = '; rm -rf /';
await $`echo ${userInput}`;
```

Массив, переданный в `` $`...` `` или `$.run(...)`, служит для передачи целой команды в виде заранее собранных фрагментов, а не механизмом экранирования — его элементы подставляются в командную строку без экранирования. Интерполяция недоверенных данных в такой массив столь же опасна, как ручная склейка строки:

```javascript
const userInput = '; printf injected';
// Unsafe: $.exec('echo ' + userInput) would execute injected shell syntax.
// Use tagged interpolation below instead:
await $`echo ${userInput}`;
```

Если массив аргументов (`argv`) собирается полностью из недоверенных частей, отключайте оболочку полностью вместо того, чтобы полагаться на кавычки и экранирование:

```javascript
const userInput = '; printf injected';
// SAFE - no shell is involved, so there is nothing to inject into
await $.execute({ command: 'echo', args: [userInput], shell: false });
```

### Конфиденциальные данные {#sensitive-data}

```javascript
// quiet controls output, not authorization or visibility in the process table
const password = 'secret123';
await $`mysql -u root -p${password}`.quiet();  // Avoid passing real secrets as CLI arguments

// Use environment variables for secrets
await $`mysql -u root`.env({ MYSQL_PWD: password });
```

## Полный пример {#complete-example}

Ниже приведён развёрнутый пример, демонстрирующий различные шаблоны выполнения команд:

```javascript
// deploy.js - Complete deployment script
import { $ } from '@xec-sh/core';
import { prism } from '@xec-sh/kit';

async function deploy() {
  console.log(prism.blue('Starting deployment...'));
  
  // Check prerequisites
  const gitStatus = await $`git status --porcelain`.text();
  if (gitStatus) {
    throw new Error('Working directory not clean');
  }
  
  // Build the project
  console.log(prism.yellow('Building project...'));
  await $`npm run build`
    .timeout(60000)
    .pipe(process.stdout);
  
  // Run tests
  console.log(prism.yellow('Running tests...'));
  const testResult = await $`npm test`.nothrow();
  if (testResult.exitCode !== 0) {
    console.error(prism.red('Tests failed!'));
    console.error(testResult.stderr);
    throw new Error('Command did not meet deployment acceptance');
  }
  
  // Create deployment directory
  const deployDir = '/var/www/app';
  await $`sudo mkdir -p ${deployDir}`.quiet();
  
  // Copy files
  console.log(prism.yellow('Copying files...'));
  $.verbose = true;
  await $`sudo rsync -av --delete dist/ ${deployDir}/`;
  
  // Restart service
  console.log(prism.yellow('Restarting service...'));
  await $`sudo systemctl restart app.service`;
  
  // Verify deployment
  const healthCheck = await $`curl -f http://localhost:3000/health`
    .timeout(5000)
    .nothrow();
  
  if (healthCheck.exitCode === 0) {
    console.log(prism.green('✅ Deployment successful!'));
  } else {
    console.error(prism.red('❌ Health check failed'));
    await $`sudo systemctl status app.service`;
    throw new Error('Command did not meet deployment acceptance');
  }
}

// Execute with error handling
await deploy().catch(error => {
  console.error(prism.red('Deployment failed:'), error.message);
  process.exitCode = 1;
});
```

Этот пример иллюстрирует:
- Проверку ошибок через `.nothrow()`
- Обработку таймаутов
- Потоковый вывод
- Условное выполнение
- Управление сервисами
- Проверки работоспособности (health checks)
- Корректную обработку ошибок и кодов завершения
