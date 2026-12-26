---
sidebar_position: 2
title: "Настройка оболочки"
description: "Выбор оболочки, экранирование и кроссплатформенное квотирование команд для локального выполнения"
slug: "/ru/docs/targets/local/shell-config"
locale: "ru"
canonicalId: "targets/local/shell-config"
canonicalSha256: "f9b2c8ac4aa1b460"
---

# Настройка оболочки {#shell-configuration}

Параметр `shell` определяет, запускается ли команда через оболочку и через
какую именно. Каждое значение, интерполированное в шаблон `` $`...` ``,
автоматически квотируется для этой оболочки.

## Параметр `shell` {#the-shell-option}

`shell` имеет тип `boolean | string`:

- **`true` (по умолчанию)** — делегирует выполнение встроенной обработке
  оболочки в Node: `/bin/sh -c "command"` в POSIX и `cmd.exe` в Windows. Именно
  этот режим используется, если параметр `shell` не задан.
- **строка** — путь или просто имя одного исполняемого файла, вызываемого как
  `<shell> -c "command"`. Это должен быть именно один исполняемый файл:
  значение `'/bin/bash -i'` не является допустимым путём, и его запуск
  завершится ошибкой `ENOENT` — отдельного поля для дополнительных флагов нет.
- **`false`** — без оболочки. `command` выполняется как `argv[0]` с `args` в
  качестве аргументов; конвейеры, перенаправления и раскрытие `$VAR`
  недоступны.

```typescript
await $`ls -la`; // shell: true (default)

await $.shell('/bin/bash')`echo $BASH_VERSION`;
await $.shell('/bin/zsh')`echo $ZSH_VERSION`;

// Skip the shell. This needs args as a separate array, which the template
// literal form can't produce — it always collapses to one command string.
await $.exec('node', { args: ['--version'], shell: false });
```

Метод `.shell(...)` есть как у `$` (сохраняется на возвращаемом экземпляре
движка), так и у отдельной отложенной команды — `` $`cmd`.shell('/bin/zsh') ``,
применяясь до её запуска.

Строковая оболочка всегда вызывается с флагом `-c`, поэтому этот способ
работает для оболочек, принимающих такой флаг для строки команды — `bash`,
`zsh`, `sh`, `dash` и `fish` его поддерживают. В Windows оставляйте `cmd.exe`
по умолчанию (`shell: true`): явно указанная строка `shell: 'cmd.exe'` всё
равно будет вызвана с `-c`, чего `cmd.exe` не понимает — ей нужен ключ `/c`,
поэтому выбрать её строкой таким образом нельзя.

## Настройка оболочки цели {#configuring-a-targets-shell}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash
```

Поля `shellArgs` не существует — весь механизм задаётся через `shell`, и он
принимает ровно один путь к исполняемому файлу.

## Файлы инициализации {#startup-files}

Строковая оболочка запускается неинтерактивно через `-c`, поэтому
интерактивные и login-файлы инициализации не подключаются автоматически:

| Оболочка | Подключается при `-c` |
|-------|------------------|
| bash  | `$BASH_ENV`, если задана — не `.bashrc` и не `.bash_profile` |
| zsh   | `$ZDOTDIR/.zshenv` — не `.zshrc` |
| sh    | ничего |

Подключайте всё необходимое явно:

```typescript
await $.shell('/bin/bash')`source ~/.bashrc && my-alias`;
```

## Квотирование и экранирование {#quoting-and-escaping}

Значения, интерполированные в шаблон `` $`...` ``, квотируются для той
оболочки, которая будет их выполнять. Диалект (`'posix'`, `'cmd'` или
`'powershell'`) определяется по текущему значению `.shell(...)`, а не по ОС
хоста:

```typescript
const userInput = "'; rm -rf /";
await $`echo ${userInput}`; // one literal argument, not executed

await $.shell('pwsh')`echo ${userInput}`; // quoted for PowerShell, even on Linux
```

Квотирование предотвращает только подстановку *значений*. Оно не защищает от
подстановки *параметров* — значение `-rf` является корректным аргументом в
любом диалекте. Используйте явный разделитель `--` в месте вызова, если
значение может контролироваться злоумышленником и быть прочитано как флаг.

Чтобы заквотировать значение при самостоятельной сборке строки команды — для
`$.exec()`, сгенерированного скрипта или строки лога — вместо шаблона с
автоэкранированием:

```typescript
import { quoteForShell } from '@xec-sh/core';

const userInput = process.argv[2] ?? 'hello world';
const safe = quoteForShell(userInput, 'posix');
await $.exec('echo ' + safe);
```

## Переносимость {#portability}

Оболочка `sh` доступна только в POSIX — без массивов, без `[[ ]]` и без
фигурного раскрытия:

```typescript
// Fails under /bin/sh
await $.shell('/bin/sh')`[[ -f file ]] && echo exists`;

// Works under any POSIX shell
await $`[ -f file ] && echo exists`;
await $.shell('/bin/bash')`[[ -f file ]] && echo exists`;
```

Ничего из этого не работает в Windows, где оболочкой по умолчанию выступает
`cmd.exe` — в ней есть `[`. Подробнее о том, что переносится между
операционными системами, а что нет, читайте в разделе
[Скрипты для Windows и кроссплатформенные скрипты](./cross-platform.md).

## Связанная документация {#related-documentation}

- [Обзор локальной цели](./overview.md) — основы работы с локальной целью
- [Скрипты для Windows и кроссплатформенные скрипты](./cross-platform.md) — что работает одинаково в любой ОС
- [Устранение неполадок](./troubleshooting.md) — типичные проблемы с оболочкой
