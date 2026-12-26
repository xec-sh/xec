---
sidebar_position: 4
title: "Прийоми налагодження"
description: "Розширені прийоми налагодження скриптів і автоматизацій Xec"
slug: "/uk/docs/guides/development/debugging"
locale: "uk"
canonicalId: "guides/development/debugging"
canonicalSha256: "91942e624e2ebc0c"
---

# Прийоми налагодження {#debugging-techniques}

## Проблема {#problem}

Налагодження розподілених скриптів у кількох середовищах (локальне, SSH, Docker, Kubernetes) є складним завданням. Традиційні налагоджувачі погано працюють із віддаленим виконанням, а розуміння того, що пішло не так, потребує прозорості виконання команд, стану середовища та поширення помилок.

## Передумови {#prerequisites}

- Установлений Xec CLI із залежностями розробки
- Інструменти налагодження Node.js (`node --inspect`)
- Розуміння моделі виконання Xec
- Chrome DevTools або VS Code для налагодження

## Рішення {#solution}

### Крок 1. Увімкніть режим налагодження {#step-1-enable-debug-mode}

Увімкніть докладну діагностику CLI для скрипту, який ви досліджуєте.

```bash
xec --verbose run scripts/check.ts
```

Для виводу на рівні окремих команд усередині скрипту встановіть `$.verbose = true`. Щоб налагодити процес Node, у якому запущено Xec, використовуйте інспектор Node на встановленій точці входу CLI.

```bash
node --inspect-brk=127.0.0.1:9229 "$(command -v xec)" run scripts/check.ts
```

Підключіть налагоджувач до локальної (loopback) кінцевої точки інспектора й поставте точки зупинки у скрипті. Для доступу до віддаленого інспектора використовуйте SSH-тунель.

### Крок 2. Налагодження на рівні команд {#step-2-command-level-debugging}

Налагоджуйте окремі команди з докладним виводом:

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

### Крок 3. Віддалене налагодження {#step-3-remote-debugging}

Налагоджуйте скрипти, що виконуються на віддалених цілях:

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

### Крок 4. Інтерактивне налагодження {#step-4-interactive-debugging}

Для проєкту з установленим `tsx` як залежністю розробки VS Code може запускати автономний скрипт, що імпортує публічні пакети Xec. Використовуйте наведену вище команду інспектора CLI для скриптів, яким також потрібні впроваджені глобальні змінні CLI.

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

Скрипт налагодження з точками зупинки:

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

### Крок 5. Журналювання та трасування {#step-5-logging-and-tracing}

Підпишіться на структуровані події рушія. Це зберігає API виклику й побудови ланцюжків та використовує наявне маскування діагностичних даних.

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

### Крок 6. Аналіз помилок {#step-6-error-analysis}

Зберігайте класифіковану помилку та невеликий контекст операції. Виклик верхнього рівня може передати цей запис до наявного логера та встановити код виходу.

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

## Найкращі практики {#best-practices}

1. **Використовуйте структуроване журналювання**
   - Формат JSON для машинного розбору
   - Узгоджені рівні журналювання
   - Контекстна інформація

2. **Налагоджуйте поступово**
   - Починайте з докладного виводу
   - Додавайте точкове налагодження
   - Використовуйте інтерактивний налагоджувач в останню чергу

3. **Зберігайте інформацію для налагодження**
   - Зберігайте вивід команд
   - Фіксуйте стан середовища
   - Журналюйте часові характеристики

4. **Тестуйте скрипти налагодження**
   - Майте тестові сценарії спеціально для налагодження
   - Перевіряйте обробку помилок
   - Перевіряйте формат виводу журналу

5. **Документуйте прапорці налагодження**
   - Перелічіть усі параметри налагодження
   - Наведіть приклади
   - Поясніть формат виводу

## Типові помилки {#common-pitfalls}

1. **Налагодження у продакшні**
   - ❌ Залишення увімкненого режиму налагодження
   - ✅ Використовуйте налаштування налагодження відповідно до середовища

2. **Чутливі дані в журналах**
   - ❌ Журналювання паролів або токенів
   - ✅ Очищайте та маскуйте чутливу інформацію

3. **Вплив на продуктивність**
   - ❌ Надмірне журналювання в циклах
   - ✅ Використовуйте умовне журналювання

4. **Втрачений вивід налагодження**
   - ❌ Відсутність захоплення `stderr`
   - ✅ Перенаправляйте всі потоки належним чином

## Усунення несправностей {#troubleshooting}

### Проблема: налагоджувач не підключається {#issue-debugger-not-attaching}
```bash
# Check if port is available
lsof -i :9229

# Use different port
node --inspect=127.0.0.1:9230 "$(command -v xec)" run script.js

# For remote debugging
ssh -L 9229:localhost:9229 user@server
```

### Проблема: відсутні трасування стека {#issue-missing-stack-traces}
```javascript
// Enable long stack traces
Error.stackTraceLimit = Infinity;

// Or use
process.env.NODE_OPTIONS = '--stack-trace-limit=1000';
```

### Проблема: асинхронні помилки не перехоплюються {#issue-async-errors-not-caught}
Очікуйте через `await` точку входу скрипту, щоб її збої доходили до єдиного фінального обробника.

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

### Проблема: завислі або неконтрольовані команди {#issue-hung-or-runaway-commands}

Встановлюйте обмеження за часом на команду та перевіряйте класифікований збій. Ненульовий код завершення та тайм-аут — це різні результати.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('2m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind, error.message);
  throw error;
}
```

### Проблема: не вдалося підключитися для віддаленого налагодження {#issue-remote-debug-connection-failed}
```yaml
# Configure SSH for debugging
Host debug-server
  HostName server.example.com
  User deploy
  LocalForward 9229 localhost:9229
  ServerAliveInterval 60
```

## Пов'язані посібники {#related-guides}

- [Середовища розробки](./dev-environments.md) — налаштування розробки
- [Обробка помилок](../advanced/error-handling.md) — надійна обробка помилок
- [Тестування](../automation/testing.md) — тестування скриптів Xec
