---
sidebar_position: 3
title: "Усунення несправностей локальної цілі"
description: "Поширені проблеми та рішення для локального виконання команд"
slug: "/uk/docs/targets/local/troubleshooting"
locale: "uk"
canonicalId: "targets/local/troubleshooting"
canonicalSha256: "be030a803a13e634"
---

# Усунення несправностей локальної цілі {#local-target-troubleshooting}

## Команду не знайдено {#command-not-found}

З оболонкою за замовчуванням (`shell: true`) відсутня команда не спричиняє винятку JavaScript — оболонка запускається, не знаходить команду й завершується з кодом 127:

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

`CommandError` перевіряє поширені коди виходу й додає їхнє пояснення до повідомлення, тож вам не потрібна власна таблиця пошуку для частих випадків (127, 126, 137, 139, ...; повний перелік наведено [нижче](#exit-codes)).

```typescript
const path = await $.which('command-name');       // null if not found
await $.env({ PATH: `/usr/local/bin:${process.env.PATH}` })`command-name`;
await $`/usr/local/bin/command-name`;              // full path
```

На macOS бінарні файли Homebrew у `/opt/homebrew/bin` є поширеним випадком тієї самої проблеми, якщо цей каталог ще не додано до `PATH`. Для завантаженого скрипту також може знадобитися прибрати атрибут карантину, перш ніж він зможе виконуватися: `` await $`xattr -d com.apple.quarantine ./script.sh` ``.

## Доступ заборонено {#permission-denied}

Код виходу 126 означає, що файл існує, але не є виконуваним:

```typescript
await $`chmod +x ./script.sh`;
await $`./script.sh`;

// Or invoke the interpreter directly, which doesn't need +x
await $`bash script.sh`;
```

## Робочий каталог не існує {#working-directory-does-not-exist}

```typescript
import { existsSync, mkdirSync } from 'node:fs';

if (!existsSync('/project')) mkdirSync('/project', { recursive: true });
await $.cd('/project')`npm install`;
```

Неіснуючий `cwd` спричиняє збій під час породження процесу, а не раніше — помилка проявляється як невдале створення процесу, а не окрема помилка «неправильний каталог».

## Синтаксичні помилки оболонки {#shell-syntax-errors}

Синтаксис, специфічний для Bash (`[[ ]]`, масиви), зазнає збою під `/bin/sh`. Дивіться [Портативність](./shell-config.md#portability), щоб дізнатися про POSIX-сумісні еквіваленти.

## Змінні оточення {#environment-variables}

Команди завжди успадковують `process.env`; `env` накладає додаткові ключі поверх нього — запустити команду з повністю порожнім середовищем неможливо.

```typescript
await $`echo $HOME`;                            // inherited
await $.env({ MY_VAR: 'value' })`echo $MY_VAR`;  // added
```

Якщо очікувана змінна не встановлена, перевірте, чи вона зберігається після ініціалізації оболонки — дивіться [Файли запуску](./shell-config.md#startup-files).

## Буфер і кодування {#buffer-and-encoding}

Задайте `maxBuffer` на рівні всього процесу або на похідному рушії для команд, яким потрібен інший ліміт:

```typescript
import { $, configure } from '@xec-sh/core';

configure({ maxBuffer: 100 * 1024 * 1024 });   // every command after this

const generous = $.with({ maxBuffer: 500 * 1024 * 1024 });
await generous`pg_dump mydb`;                   // only this one
```

`encoding` залишається налаштуванням рівня рушія: задавайте його через `configure()`.

Перевищення `maxBuffer` (за замовчуванням 10 МБ) завершує процес і відхиляє виклик із `MaxBufferExceededError`, зберігаючи все, що було зібрано до моменту обриву:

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

`result.stdout` завжди є декодованим текстом, що призводить до втрат для довільних байтів. Для двійкового виводу натомість викликайте `.buffer()` на очікуваному результаті — цей метод повертає точні записані байти:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

## Тайм-аути {#timeouts}

Команди завершуються за тайм-аутом через 30 секунд за замовчуванням:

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

Тайм-аут завершує все дерево процесів (дивіться нижче), використовуючи сигнал `killSignal` адаптера — він налаштовується один раз під час створення рушія (за замовчуванням `SIGTERM`), а не через другий аргумент `.timeout(duration, signal)`, до якого локальне виконання не звертається.

## Завершення команди та її дочірніх процесів {#killing-a-command-and-its-children}

Локальні команди за замовчуванням виконуються у власній групі процесів. `.kill()` — незалежно від того, чи викликаний безпосередньо, через тайм-аут чи через переповнення `maxBuffer` — надсилає сигнал усій цій групі, а також усім нащадкам, що вийшли з неї, тож обгортка оболонки (`sh -c 'node server.js'`) не зможе залишити запущені нею процеси без нагляду:

```typescript
const p = $`long-running-build`;
process.on('SIGINT', () => p.kill('SIGTERM'));
```

## Коди виходу {#exit-codes}

`CommandError.exitCode` містить сирий код виходу; повідомлення про помилку вже пояснює найпоширеніші з них:

| Код | Значення |
|------|---------|
| 2 | неправильне використання вбудованих команд оболонки |
| 126 | знайдено, але не є виконуваним |
| 127 | команду не знайдено |
| 130 | SIGINT (Ctrl-C) |
| 134 | SIGABRT |
| 137 | SIGKILL, часто завершення через OOM |
| 139 | помилка сегментації |
| 141 | SIGPIPE, читач закрився завчасно |
| 143 | SIGTERM |

## Типи помилок {#error-types}

| Клас | Коли викидається |
|-------|-------------|
| `CommandError` | ненульовий код виходу — містить `.exitCode`, `.signal`, `.stdout`, `.stderr`, `.command`, `.duration` |
| `TimeoutError` | вичерпано час `.timeout()` |
| `MaxBufferExceededError` | stdout/stderr перевищив `maxBuffer` |
| `AdapterError` | процес узагалі не вдалося породити (неправильний `cwd`, неправильний шлях до оболонки, ...) |

Усі вони розширюють `ExecutionError`, який має стабільне поле `.kind` (наприклад, `'command-failed'`, `'timeout'`) для розгалуження без залежності від формулювання повідомлень, а також прапорець `.recoverable`.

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

Щоб повністю вимкнути винятки, використовуйте `.nothrow()`:

```typescript
const result = await $`deploy.sh`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## Налагодження команди {#debugging-a-command}

Виводьте кожну команду під час її виконання:

```typescript
$.verbose = true; // writes "$ <command>" to stderr, credentials masked
```

`result.stdall` повертає stdout і stderr, об'єднані в тому порядку, в якому вони фактично надходили — це корисно, коли важливо знати, який крок вивів певний рядок, адже окремі рядки `stdout`/`stderr` втрачають цей порядок:

```typescript
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

Підписуйтеся на події життєвого циклу команди, наприклад, щоб журналювати все, що запускає скрипт:

```typescript
$.on('command:start', ({ command, cwd }) => console.log('>', command, cwd));
$.on('command:complete', ({ command, exitCode, duration }) =>
  console.log('<', command, exitCode, `${duration}ms`));
$.on('command:error', ({ command, error }) => console.error('!', command, error));
```

Повідомлення про помилку команди вже вказує місце виклику (`at file.ts:42`), тому не потрібно реалізовувати власне відстеження стека викликів.

Щоб стежити за командою під час її виконання, а не після завершення, дивіться [доступ до живого процесу](./overview.md#live-process-access) — `.spawned`, `.child` і `.pid` надають реальні потоки stdout/stderr і PID без очікування завершення.

## Пов'язана документація {#related-documentation}

- [Огляд локального виконання](./overview.md) - основи локального виконання
- [Налаштування оболонки](./shell-config.md) - конфігурація оболонки та екранування
- [Обробка помилок](../../scripting/patterns/error-handling.md) - патерни обробки помилок
- [Посібник із налагодження](../../guides/development/debugging.md) - розширене налагодження
