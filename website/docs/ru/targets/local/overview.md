---
sidebar_position: 1
title: "Обзор локальной цели"
description: "Локальное выполнение команд и управление окружением оболочки"
slug: "/ru/docs/targets/local/overview"
locale: "ru"
canonicalId: "targets/local/overview"
canonicalSha256: "5dce1d8c754fe0a2"
---

# Обзор локальной цели {#local-target-overview}

Локальные цели выполняют команды непосредственно на машине, запускающей скрипт, через API `node:child_process`, поддерживаемый в Node, Bun и Deno. Это цель по умолчанию — для её использования не требуется никакой настройки.

```typescript
import { $ } from '@xec-sh/core';

const greeting = await $`echo "Hello, World!"`.text();
console.log(greeting); // "Hello, World!"
```

## Конфигурация цели {#target-configuration}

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

Все поля необязательны; `local` также принимает `timeout`, `encoding`, `maxBuffer` и `throwOnNonZeroExit`. `shell` принимает булево значение или путь к одному исполняемому файлу — он не может содержать дополнительные аргументы (см. [Настройка оболочки](./shell-config.md)).

## Модель выполнения {#execution-model}

`LocalAdapter` использует единую реализацию работы с процессами в Node, Bun и Deno. Среда выполнения выбирается путём запуска скрипта соответствующим исполняемым файлом. В Xec 0.12 удалены `preferBun` и `forceImplementation`; отдельный путь для Bun не реализовывал полный контракт отмены и вывода.

Параметры уровня ОС задаются при создании движка:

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

`uid` и `gid` применяются в Unix. Отмена, завершение дерева процессов, ограничения вывода и завершение работы используют один и тот же жизненный цикл на всех поддерживаемых средах выполнения. Завершённая локальная отмена фиксирует `aborted: true` независимо от нативного кода завершения или сигнала.

## Переменные окружения {#environment-variables}

Команды наследуют `process.env`; всё, что передано через `env`, накладывается поверх по каждому ключу — способа запустить команду с полностью пустым окружением нет.

```typescript
await $`echo $HOME`; // current HOME

await $.env({ NODE_ENV: 'production' })`npm run build`; // persists on the returned engine

await $.with({ env: { DEBUG: 'app:*' } })`node app.js`; // this command only
```

## Рабочий каталог {#working-directory}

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

## Чтение вывода {#reading-output}

```typescript
const result = await $`ls -la`;
result.stdout;  // string
result.stderr;  // string
result.stdall;  // stdout and stderr merged in the order they arrived
result.exitCode;
result.ok;      // exitCode === 0 && no signal
```

Удобные методы чтения, доступные прямо на ожидающей команде:

```typescript
await $`echo hi`.text();          // trimmed stdout
await $`echo '{"a":1}'`.json();
await $`printf 'a\nb\n'`.lines(); // ['a', 'b']
```

Для бинарного вывода требуется `.buffer()` у уже полученного с `await` результата, который возвращает точные записанные байты, а не повторно закодированную строку:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

Потоковое чтение длительной команды строка за строкой по мере выполнения:

```typescript
for await (const line of $`tail -f app.log`) {
  console.log(line);
}
```

Перенаправление (pipe) в другую команду или в поток:

```typescript
await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`npm install`.pipe(process.stdout);

import { createWriteStream } from 'node:fs';
await $`echo content`.pipe(createWriteStream('output.txt'));
```

Передача входных данных:

```typescript
await $.with({ stdin: 'hello\n' })`cat`;

import { createReadStream } from 'node:fs';
await $.with({ stdin: createReadStream('input.txt') })`wc -l`;
```

## Доступ к живому процессу {#live-process-access}

Конструкция `` $`cmd` `` ленивая — ничего не запускается, пока её не передадут в `await`, не вызовут старт или не обратятся к одному из перечисленных ниже живых свойств.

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

В POSIX команда по умолчанию запускается в собственной группе процессов (`detached: true`, если не переопределено), и `.kill()` посылает сигнал этой группе плюс любому потомку, вышедшему из неё — обёртка оболочки вроде `sh -c 'node server.js'` не сможет оставить запущенный процесс-сироту.

## Тайм-ауты {#timeouts}

```typescript
await $`npm install`.timeout(60000);
await $`npm install`.timeout('60s');
```

По умолчанию команды завершаются по тайм-ауту через 30 секунд. Тайм-аут отклоняет промис с `TimeoutError` и завершает дерево процессов, используя заданный для адаптера `killSignal` (по умолчанию `SIGTERM`, настраивается при создании, как показано выше).

## Ошибки {#errors}

Ненулевой код завершения по умолчанию выбрасывает `CommandError` (`exitCode`, `signal`, `stdout`, `stderr`, `command`, `duration`). Отключить это для отдельной команды можно с помощью `.nothrow()`:

```typescript
const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

Значения кодов завершения и распространённые сбои описаны в разделе [Устранение неполадок](./troubleshooting.md).

## Связанная документация {#related-documentation}

- [Настройка оболочки](./shell-config.md) — выбор оболочки, экранирование, диалекты
- [Устранение неполадок для локальной цели](./troubleshooting.md) — распространённые проблемы и решения
- [Движок выполнения](../../core/execution-engine/overview.md) — архитектура ядра выполнения
- [API локального адаптера](../../core/execution-engine/adapters/local-adapter.md) — справочник по API
