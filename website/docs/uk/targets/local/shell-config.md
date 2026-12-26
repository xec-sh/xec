---
sidebar_position: 2
title: "Налаштування оболонки"
description: "Вибір оболонки, лапкування та кросплатформне екранування команд для локального виконання"
slug: "/uk/docs/targets/local/shell-config"
locale: "uk"
canonicalId: "targets/local/shell-config"
canonicalSha256: "f9b2c8ac4aa1b460"
---

# Налаштування оболонки {#shell-configuration}

Опція `shell` визначає, чи виконується команда через оболонку та через яку саме. Кожне значення, інтерпольоване в шаблон `` $`...` ``, автоматично береться в лапки відповідно до цієї оболонки.

## Опція `shell` {#the-shell-option}

`shell` має тип `boolean | string`:

- **`true` (за замовчуванням)** — делегує вбудованій обробці оболонки Node: `/bin/sh -c "command"` у POSIX, `cmd.exe` у Windows. Саме це виконується, коли `shell` не задано.
- **рядок** — шлях або просте ім'я одного виконуваного файлу, що викликається як `<shell> -c "command"`. Це має бути лише виконуваний файл: `'/bin/bash -i'` не є коректним шляхом, і його запуск завершиться помилкою `ENOENT` — окремого поля для додаткових прапорців немає.
- **`false`** — без оболонки. `command` виконується як `argv[0]` з `args` як аргументами; конвеєри, перенаправлення та розширення `$VAR` недоступні.

```typescript
await $`ls -la`; // shell: true (default)

await $.shell('/bin/bash')`echo $BASH_VERSION`;
await $.shell('/bin/zsh')`echo $ZSH_VERSION`;

// Skip the shell. This needs args as a separate array, which the template
// literal form can't produce — it always collapses to one command string.
await $.exec('node', { args: ['--version'], shell: false });
```

`.shell(...)` доступний як на `$` (зберігається в поверненому рушії), так і на окремій ще не запущеній команді — `` $`cmd`.shell('/bin/zsh') ``, застосовуючись перед її стартом.

Рядкова оболонка завжди викликається з `-c`, тому це працює для оболонок, що приймають цей прапорець для рядка команди — `bash`, `zsh`, `sh`, `dash` і `fish` це підтримують. У Windows залишайте `cmd.exe` як значення за замовчуванням (`shell: true`): явне `shell: 'cmd.exe'` все одно викликатиметься з `-c`, чого `cmd.exe` не розуміє — їй потрібне `/c`, тож таким чином її не можна обрати як рядкову оболонку.

## Налаштування оболонки цілі {#configuring-a-targets-shell}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash
```

Поля `shellArgs` не існує — усе задається через `shell`, і воно приймає рівно один шлях до виконуваного файлу.

## Файли ініціалізації {#startup-files}

Рядкова оболонка запускається неінтерактивно через `-c`, тому інтерактивні файли та файли входу в систему не підвантажуються автоматично:

| Оболонка | Підвантажується через `-c` |
|-------|------------------|
| bash  | `$BASH_ENV`, якщо задано — не `.bashrc` і не `.bash_profile` |
| zsh   | `$ZDOTDIR/.zshenv` — не `.zshrc` |
| sh    | нічого |

Підвантажуйте потрібне явно:

```typescript
await $.shell('/bin/bash')`source ~/.bashrc && my-alias`;
```

## Лапкування та екранування {#quoting-and-escaping}

Значення, інтерпольовані в шаблон `` $`...` ``, беруться в лапки для тієї оболонки, яка їх виконуватиме. Діалект (`'posix'`, `'cmd'` або `'powershell'`) визначається з поточного налаштування `.shell(...)`, а не з операційної системи хоста:

```typescript
const userInput = "'; rm -rf /";
await $`echo ${userInput}`; // one literal argument, not executed

await $.shell('pwsh')`echo ${userInput}`; // quoted for PowerShell, even on Linux
```

Лапкування запобігає лише ін'єкції *значень*. Воно не може зупинити ін'єкцію *опцій* — значення `-rf` є цілком коректним аргументом у будь-якому діалекті. Використовуйте явний роздільник `--` у місці виклику, якщо значення може контролюватися зловмисником і розпізнаватися як прапорець.

Щоб узяти в лапки значення, яке ви самостійно підставляєте в рядок команди — для `$.exec()`, згенерованого скрипту чи рядка журналу — замість шаблону з автоекрануванням:

```typescript
import { quoteForShell } from '@xec-sh/core';

const userInput = process.argv[2] ?? 'hello world';
const safe = quoteForShell(userInput, 'posix');
await $.exec('echo ' + safe);
```

## Портативність {#portability}

`sh` доступний лише в POSIX — без масивів, `[[ ]]` та фігурного розширення:

```typescript
// Fails under /bin/sh
await $.shell('/bin/sh')`[[ -f file ]] && echo exists`;

// Works under any POSIX shell
await $`[ -f file ] && echo exists`;
await $.shell('/bin/bash')`[[ -f file ]] && echo exists`;
```

Жодна з цих можливостей не працює у Windows, де оболонкою за замовчуванням є `cmd.exe` — там немає `[`. Див. [Скрипти для Windows та кросплатформні скрипти](./cross-platform.md), щоб дізнатися, що працює однаково в різних операційних системах, а що — ні.

## Пов'язана документація {#related-documentation}

- [Огляд локальної цілі](./overview.md) — основи роботи з локальною ціллю
- [Скрипти для Windows та кросплатформні скрипти](./cross-platform.md) — що працює однаково в будь-якій ОС
- [Усунення несправностей](./troubleshooting.md) — типові проблеми з оболонками
