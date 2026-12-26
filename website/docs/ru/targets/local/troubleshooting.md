---
sidebar_position: 3
title: "Устранение неполадок локальной цели"
description: "Частые проблемы и решения при локальном выполнении команд"
slug: "/ru/docs/targets/local/troubleshooting"
locale: "ru"
canonicalId: "targets/local/troubleshooting"
canonicalSha256: "be030a803a13e634"
---

# Устранение неполадок локальной цели {#local-target-troubleshooting}

## Команда не найдена {#command-not-found}

С оболочкой по умолчанию (`shell: true`) отсутствующая команда не вызывает исключение JavaScript — оболочка запускается, не находит команду и завершается с кодом 127:

```typescript
import { CommandError } from '@xec-sh/core';

try {
  await $`does-not-exist`;
} catch (error) {
  if (error instanceof CommandError) {
    error.exitCode; // 127
    error.stderr;   // "...: does-not-exist: command not found" (wording varies by shell)
    error.message;  // already includes "127 (command not found)"
  }
}
```

`CommandError` сопоставляет частые коды возврата и добавляет их расшифровку к сообщению, поэтому вам не нужна собственная таблица соответствий для распространённых кодов (127, 126, 137, 139, ...; полный список приведён [ниже](#exit-codes)).

```typescript
const path = await $.which('command-name');       // null if not found
await $.env({ PATH: `/usr/local/bin:${process.env.PATH}` })`command-name`;
await $`/usr/local/bin/command-name`;              // full path
```

На macOS бинарные файлы Homebrew в `/opt/homebrew/bin` являются частым случаем этой же проблемы, если этот каталог ещё не добавлен в `PATH`. У скачанного скрипта также может потребоваться снять атрибут карантина перед выполнением: `` await $`xattr -d com.apple.quarantine ./script.sh` ``.

## Отказано в доступе {#permission-denied}

Код возврата 126 означает, что файл существует, но не является исполняемым:

```typescript
await $`chmod +x ./script.sh`;
await $`./script.sh`;

// Or invoke the interpreter directly, which doesn't need +x
await $`bash script.sh`;
```

## Рабочий каталог не существует {#working-directory-does-not-exist}

```typescript
import { existsSync, mkdirSync } from 'node:fs';

if (!existsSync('/project')) mkdirSync('/project', { recursive: true });
await $.cd('/project')`npm install`;
```

Несуществующий `cwd` приводит к сбою в момент порождения процесса, а не раньше — ошибка проявляется как неудачный запуск процесса, а не как отдельная ошибка «неверный каталог».

## Синтаксические ошибки оболочки {#shell-syntax-errors}

Синтаксис, специфичный для Bash (`[[ ]]`, массивы), не работает под `/bin/sh`. Смотрите POSIX-совместимые эквиваленты в разделе [Переносимость](./shell-config.md#portability).

## Переменные окружения {#environment-variables}

Команды всегда наследуют `process.env`; `env` накладывает дополнительные ключи поверх него — способа запустить команду с полностью пустым окружением нет.

```typescript
await $`echo $HOME`;                            // inherited
await $.env({ MY_VAR: 'value' })`echo $MY_VAR`;  // added
```

Если ожидаемая вами переменная не задана, проверьте, сохраняется ли она при запуске оболочки — смотрите [Файлы запуска](./shell-config.md#startup-files).

## Буфер и кодировка {#buffer-and-encoding}

Задайте `maxBuffer` на уровне всего процесса или на производном движке для команд, которым нужен другой лимит:

```typescript
import { $, configure } from '@xec-sh/core';

configure({ maxBuffer: 100 * 1024 * 1024 });   // every command after this

const generous = $.with({ maxBuffer: 500 * 1024 * 1024 });
await generous`pg_dump mydb`;                   // only this one
```

`encoding` остаётся настройкой уровня движка: задавайте её через `configure()`.

Превышение `maxBuffer` (по умолчанию 10 МБ) завершает процесс принудительно и отклоняет промис с ошибкой `MaxBufferExceededError`, содержащей всё, что было собрано до отсечения:

```typescript
import { MaxBufferExceededError } from '@xec-sh/core';

try {
  await $`cat huge-file`;
} catch (error) {
  if (error instanceof MaxBufferExceededError) {
    error.limit;          // bytes
    error.partialStdout;  // output collected before the kill
  }
}
```

`result.stdout` всегда является декодированным текстом, что приводит к потерям при работе с произвольными байтами. Для бинарного вывода читайте `.buffer()` на ожидаемом результате — этот метод возвращает точные записанные байты:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

## Тайм-ауты {#timeouts}

По умолчанию команды завершаются по тайм-ауту через 30 секунд:

```typescript
await $`slow-command`.timeout(0);      // disable
await $`slow-command`.timeout('5m');   // duration string
await $`slow-command`.timeout(300000); // same, in milliseconds

import { TimeoutError } from '@xec-sh/core';

try {
  await $`potentially-slow-command`.timeout(5000);
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
}
```

Тайм-аут завершает всё дерево процессов (смотрите ниже), используя `killSignal` адаптера — задаётся один раз при создании движка (по умолчанию `SIGTERM`), а не второй аргумент `.timeout(duration, signal)`, к которому локальное выполнение не обращается.

## Завершение команды и её дочерних процессов {#killing-a-command-and-its-children}

По умолчанию локальные команды запускаются в собственной группе процессов. `.kill()` — вызванный напрямую, по тайм-ауту или при переполнении `maxBuffer` — отправляет сигнал всей этой группе, а также любому потомку, который вышел за её пределы, так что обёртка оболочки (`sh -c 'node server.js'`) не сможет оставить запущенный процесс сиротой:

```typescript
const p = $`long-running-build`;
process.on('SIGINT', () => p.kill('SIGTERM'));
```

## Коды возврата {#exit-codes}

`CommandError.exitCode` хранит сырой код возврата; сообщение об ошибке уже объясняет распространённые значения:

| Код | Значение |
|------|---------|
| 2 | неверное использование встроенных команд оболочки |
| 126 | файл найден, но не является исполняемым |
| 127 | команда не найдена |
| 130 | SIGINT (Ctrl-C) |
| 134 | SIGABRT |
| 137 | SIGKILL, часто завершение по OOM |
| 139 | ошибка сегментации |
| 141 | SIGPIPE, читатель закрыл поток раньше времени |
| 143 | SIGTERM |

## Типы ошибок {#error-types}

| Класс | Выбрасывается, когда |
|-------|-------------|
| `CommandError` | ненулевой код возврата — содержит `.exitCode`, `.signal`, `.stdout`, `.stderr`, `.command`, `.duration` |
| `TimeoutError` | истекло время `.timeout()` |
| `MaxBufferExceededError` | stdout/stderr превысили `maxBuffer` |
| `AdapterError` | процесс вообще не удалось запустить (неверный `cwd`, неверный путь к оболочке, ...) |

Все они наследуются от `ExecutionError`, который содержит стабильное свойство `.kind` (например, `'command-failed'`, `'timeout'`) для ветвления без привязки к формулировке сообщения, и флаг `.recoverable`.

```typescript
import { CommandError, TimeoutError } from '@xec-sh/core';

try {
  await $`deploy.sh`;
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
  else if (error instanceof CommandError) { /* ... */ }
  else throw error;
}
```

Полностью отключите исключения с помощью `.nothrow()`:

```typescript
const result = await $`deploy.sh`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## Отладка команды {#debugging-a-command}

Выводите каждую команду в момент её выполнения:

```typescript
$.verbose = true; // writes "$ <command>" to stderr, credentials masked
```

`result.stdall` возвращает stdout и stderr, объединённые в том порядке, в котором они фактически поступали — это полезно, когда важно, какой шаг вывел конкретную строку, что теряется при раздельных строках `stdout`/`stderr`:

```typescript
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

Подпишитесь на события жизненного цикла команд, например, чтобы логировать всё, что запускает скрипт:

```typescript
$.on('command:start', ({ command, cwd }) => console.log('>', command, cwd));
$.on('command:complete', ({ command, exitCode, duration }) =>
  console.log('<', command, exitCode, `${duration}ms`));
$.on('command:error', ({ command, error }) => console.error('!', command, error));
```

Сообщение об ошибке сбойной команды уже указывает место её вызова (`at file.ts:42`), поэтому не нужно реализовывать собственное отслеживание стека вызовов.

Если вам нужно наблюдать за командой во время её работы, а не после завершения, смотрите [доступ к живому процессу](./overview.md#live-process-access) — `.spawned`, `.child` и `.pid` предоставляют реальные потоки stdout/stderr и PID без ожидания завершения.

## Связанная документация {#related-documentation}

- [Обзор локальной цели](./overview.md) — основы локального выполнения
- [Настройка оболочки](./shell-config.md) — конфигурация оболочки и экранирование
- [Обработка ошибок](../../scripting/patterns/error-handling.md) — паттерны обработки ошибок
- [Руководство по отладке](../../guides/development/debugging.md) — расширенная отладка
