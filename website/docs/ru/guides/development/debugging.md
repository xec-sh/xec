---
sidebar_position: 4
title: "Методы отладки"
description: "Продвинутые методы отладки скриптов и автоматизации Xec"
slug: "/ru/docs/guides/development/debugging"
locale: "ru"
canonicalId: "guides/development/debugging"
canonicalSha256: "91942e624e2ebc0c"
---

# Методы отладки {#debugging-techniques}

## Проблема {#problem}

Отладка распределённых скриптов в разных средах (локальной, SSH, Docker, Kubernetes) — непростая задача. Обычные отладчики плохо работают с удалённым выполнением, а для понимания причины сбоя нужна прозрачность в том, как выполняются команды, в каком состоянии находится окружение и как распространяются ошибки.

## Предварительные требования {#prerequisites}

- Установленный Xec CLI с зависимостями разработки
- Инструменты отладки Node.js (`node --inspect`)
- Понимание модели выполнения Xec
- Chrome DevTools или VS Code для отладки

## Решение {#solution}

### Шаг 1. Включение режима отладки {#step-1-enable-debug-mode}

Включите подробную диагностику CLI для исследуемого скрипта.

```bash
xec --verbose run scripts/check.ts
```

Для вывода на уровне команд внутри скрипта установите `$.verbose = true`. Чтобы
отлаживать процесс Node, в котором работает Xec, запустите установленную
точку входа CLI с инспектором Node.

```bash
node --inspect-brk=127.0.0.1:9229 "$(command -v xec)" run scripts/check.ts
```

Подключите отладчик к локальной конечной точке инспектора и расставьте точки
останова в скрипте. Для доступа к удалённому инспектору используйте SSH-туннель.

### Шаг 2. Отладка на уровне команд {#step-2-command-level-debugging}

Отлаживайте отдельные команды с подробным выводом:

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

### Шаг 3. Удалённая отладка {#step-3-remote-debugging}

Отлаживайте скрипты, выполняющиеся на удалённых целях:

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

### Шаг 4. Интерактивная отладка {#step-4-interactive-debugging}

В проекте, где `tsx` установлен как зависимость разработки, VS Code может
запускать автономный скрипт, импортирующий публичные пакеты Xec. Для скриптов,
которым также требуются внедрённые глобальные объекты CLI, используйте команду
инспектора CLI из шага 1.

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

Отладка скрипта с точками останова:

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

### Шаг 5. Логирование и трассировка {#step-5-logging-and-tracing}

Подписывайтесь на структурированные события движка. Это сохраняет вызываемый
и цепочечный API и использует встроенную в него редакцию (маскирование)
диагностики.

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

### Шаг 6. Анализ ошибок {#step-6-error-analysis}

Сохраняйте классифицированную ошибку и небольшой контекст операции. Вызывающий
код верхнего уровня сможет передать эту запись в свой логгер и задать код
выхода.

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

## Лучшие практики {#best-practices}

1. **Используйте структурированное логирование**
   - Формат JSON для машинного разбора
   - Единообразные уровни логирования
   - Контекстная информация

2. **Отлаживайте поэтапно**
   - Начните с подробного вывода
   - Добавляйте точечную отладку
   - Интерактивный отладчик используйте в последнюю очередь

3. **Сохраняйте отладочную информацию**
   - Сохраняйте вывод команд
   - Фиксируйте состояние окружения
   - Логируйте время выполнения

4. **Тестируйте отладочные скрипты**
   - Добавляйте тесты специально для отладочного поведения
   - Проверяйте обработку ошибок
   - Проверяйте формат вывода логов

5. **Документируйте флаги отладки**
   - Перечисляйте все параметры отладки
   - Приводите примеры
   - Объясняйте формат вывода

## Распространённые ошибки {#common-pitfalls}

1. **Отладка в продакшене**
   - ❌ Оставлять режим отладки включённым
   - ✅ Используйте настройки отладки, привязанные к окружению

2. **Конфиденциальные данные в логах**
   - ❌ Логировать пароли или токены
   - ✅ Очищайте и маскируйте конфиденциальную информацию

3. **Влияние на производительность**
   - ❌ Чрезмерное логирование в циклах
   - ✅ Используйте условное логирование

4. **Потеря отладочного вывода**
   - ❌ Не перехватывать stderr
   - ✅ Перенаправляйте все потоки надлежащим образом

## Устранение неполадок {#troubleshooting}

### Проблема: отладчик не подключается {#issue-debugger-not-attaching}
```bash
# Check if port is available
lsof -i :9229

# Use different port
node --inspect=127.0.0.1:9230 "$(command -v xec)" run script.js

# For remote debugging
ssh -L 9229:localhost:9229 user@server
```

### Проблема: отсутствуют трассировки стека {#issue-missing-stack-traces}
```javascript
// Enable long stack traces
Error.stackTraceLimit = Infinity;

// Or use
process.env.NODE_OPTIONS = '--stack-trace-limit=1000';
```

### Проблема: не перехватываются асинхронные ошибки {#issue-async-errors-not-caught}
Ожидайте через `await` точку входа скрипта, чтобы её сбои попадали в единый
финальный обработчик.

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

### Проблема: зависшие или вышедшие из-под контроля команды {#issue-hung-or-runaway-commands}

Задавайте команде дедлайн и анализируйте классифицированный сбой. Ненулевой
код возврата и таймаут — это разные исходы.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('2m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind, error.message);
  throw error;
}
```

### Проблема: сбой удалённого подключения для отладки {#issue-remote-debug-connection-failed}
```yaml
# Configure SSH for debugging
Host debug-server
  HostName server.example.com
  User deploy
  LocalForward 9229 localhost:9229
  ServerAliveInterval 60
```

## Связанные руководства {#related-guides}

- [Среды разработки](./dev-environments.md) — настройка окружения разработки
- [Обработка ошибок](../advanced/error-handling.md) — надёжная обработка ошибок
- [Тестирование](../automation/testing.md) — тестирование скриптов Xec
