---
sidebar_position: 1
title: "Огляд локальної цілі"
description: "Локальне виконання команд і керування середовищем оболонки"
slug: "/uk/docs/targets/local/overview"
locale: "uk"
canonicalId: "targets/local/overview"
canonicalSha256: "5dce1d8c754fe0a2"
---

# Огляд локальної цілі {#local-target-overview}

Локальні цілі запускають команди безпосередньо на машині, де виконується скрипт, через API `node:child_process`, який підтримується в Node, Bun і Deno. Це ціль за замовчуванням — для її використання не потрібна жодна конфігурація.

```typescript
import { $ } from '@xec-sh/core';

const greeting = await $`echo "Hello, World!"`.text();
console.log(greeting); // "Hello, World!"
```

## Конфігурація цілі {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash   # optional: path to a shell binary, or false to skip the shell
    env:
      NODE_ENV: development
    cwd: /project
```

Усі поля є необов'язковими; `local` також приймає `timeout`, `encoding`, `maxBuffer` і `throwOnNonZeroExit`. `shell` приймає логічне значення або шлях до одного виконуваного файлу — він не може містити додаткових аргументів (див. [Конфігурація оболонки](./shell-config.md)).

## Модель виконання {#execution-model}

`LocalAdapter` використовує єдину реалізацію процесів у Node, Bun і Deno. Обирайте середовище виконання, запускаючи скрипт за допомогою відповідного виконуваного файлу. У Xec 0.12 видалено `preferBun` і `forceImplementation`; окремий шлях для Bun не реалізовував повного контракту скасування й виводу.

Параметри рівня ОС налаштовуються під час створення рушія:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,
      gid: 1000,
      killSignal: 'SIGTERM',
      forceKillAfterDelay: 1000,
    },
  },
});
```

`uid` і `gid` застосовуються в Unix. Скасування, завершення дерева процесів, обмеження виводу та завершення мають однаковий життєвий цикл у кожному підтримуваному середовищі виконання. Завершене локальне скасування повертає `aborted: true` незалежно від нативного коду виходу чи сигналу.

## Змінні середовища {#environment-variables}

Команди успадковують `process.env`; усе, що передано в `env`, накладається зверху по кожному ключу — запустити команду з повністю порожнім середовищем неможливо.

```typescript
await $`echo $HOME`; // current HOME

await $.env({ NODE_ENV: 'production' })`npm run build`; // persists on the returned engine

await $.with({ env: { DEBUG: 'app:*' } })`node app.js`; // this command only
```

## Робочий каталог {#working-directory}

```typescript
$.pwd();                       // directory the engine currently uses
const proj = $.cd('/project'); // returns a new engine rooted there
await proj`npm install`;

await $`pwd`.cwd('/tmp'); // override for a single command -> /tmp

import { within } from '@xec-sh/core';
await within('/project', async () => {
  await $`npm install`;
  await $`npm test`;
}); // reverts afterward
```

## Читання виводу {#reading-output}

```typescript
const result = await $`ls -la`;
result.stdout;  // string
result.stderr;  // string
result.stdall;  // stdout and stderr merged in the order they arrived
result.exitCode;
result.ok;      // exitCode === 0 && no signal
```

Зручні методи читання доступні безпосередньо на команді в очікуванні:

```typescript
await $`echo hi`.text();          // trimmed stdout
await $`echo '{"a":1}'`.json();
await $`printf 'a\nb\n'`.lines(); // ['a', 'b']
```

Для бінарного виводу потрібен метод `.buffer()` очікуваного результату, який повертає точні записані байти, а не повторно закодований рядок:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

Потокове читання тривалої команди рядок за рядком під час її виконання:

```typescript
for await (const line of $`tail -f app.log`) {
  console.log(line);
}
```

Передавання конвеєром іншій команді або потоку:

```typescript
await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`npm install`.pipe(process.stdout);

import { createWriteStream } from 'node:fs';
await $`echo content`.pipe(createWriteStream('output.txt'));
```

Передавання вхідних даних:

```typescript
await $.with({ stdin: 'hello\n' })`cat`;

import { createReadStream } from 'node:fs';
await $.with({ stdin: createReadStream('input.txt') })`wc -l`;
```

## Доступ до активного процесу {#live-process-access}

`` $`cmd` `` є лінивим — нічого не запускається, доки вираз не буде очікувано, запущено або не буде зчитано один із наведених нижче методів доступу.

```typescript
const p = $`sleep 100`;
p.start(); // begins running, without awaiting

const handle = await p.spawned; // resolves once the process exists
p.pid;     // process id (starts the command if it hasn't already)
p.child;   // ProcessHandle: pid, stdin, stdout, stderr, kill()

p.stdin.write('input\n'); // writable immediately; buffered until the process exists
p.stdin.end();

p.kill('SIGTERM'); // signals the whole process tree, not just the direct child
await p.nothrow();
```

У POSIX команда за замовчуванням запускається у власній групі процесів (`detached: true`, якщо не перевизначено), і `.kill()` надсилає сигнал цій групі та кожному нащадку, який вийшов із неї — обгортка оболонки на кшталт `sh -c 'node server.js'` не може залишити запущений нею процес осиротілим.

## Тайм-аути {#timeouts}

```typescript
await $`npm install`.timeout(60000);
await $`npm install`.timeout('60s');
```

За замовчуванням команди завершуються через тайм-аут через 30 секунд. Тайм-аут відхиляє проміс із `TimeoutError` і завершує дерево процесів, використовуючи `killSignal` адаптера (за замовчуванням `SIGTERM`, задається при створенні, як показано вище).

## Помилки {#errors}

Ненульовий код виходу за замовчуванням викидає `CommandError` (`exitCode`, `signal`, `stdout`, `stderr`, `command`, `duration`). Для конкретної команди це можна вимкнути через `.nothrow()`:

```typescript
const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

Перегляньте [Усунення несправностей](./troubleshooting.md), щоб дізнатися значення кодів виходу та типові збої.

## Пов'язана документація {#related-documentation}

- [Конфігурація оболонки](./shell-config.md) — вибір оболонки, екранування, діалекти
- [Усунення несправностей у локальному режимі](./troubleshooting.md) — поширені проблеми та рішення
- [Рушій виконання](../../core/execution-engine/overview.md) — базова архітектура виконання
- [API локального адаптера](../../core/execution-engine/adapters/local-adapter.md) — довідник API
