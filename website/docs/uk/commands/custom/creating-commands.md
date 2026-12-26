---
title: "Створення власних команд"
description: "Додавання проєктних команд у каталозі .xec/commands"
slug: "/uk/docs/commands/custom/creating-commands"
locale: "uk"
canonicalId: "commands/custom/creating-commands"
canonicalSha256: "714b83351ff4258b"
---

# Створення власних команд {#creating-custom-commands}

Використовуйте проєктну команду, коли операції потрібні власні аргументи, валідація та
довідка. Розмістіть її в `.xec/commands/` і викликайте як `xec <name>`. Використовуйте задачу для
налаштованої послідовності або TypeScript-скрипт для багаторазової програми; власна
команда не потребує окремого інструменту запуску CLI.

## Структура команди {#command-structure}

Файл команди експортує функцію, яка отримує об'єкт програми
[Commander](https://github.com/tj/commander.js) від CLI та реєструє себе:

```typescript
// .xec/commands/greet.ts
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('greet [name]')
    .description('Print a greeting')
    .allowUnknownOption(false)
    .allowExcessArguments(false)
    .option('-u, --uppercase', 'Shout it')
    .action(async (name = 'World', options: { uppercase?: boolean }) => {
      const greeting = `Hello, ${name}!`;
      log.success(options.uppercase ? greeting.toUpperCase() : greeting);
    });
}
```

```bash
xec greet Alice --uppercase
# HELLO, ALICE!
```

Експорт може мати назву `command`, `setup` або бути експортом за замовчуванням —
завантажувач приймає всі три варіанти. Зареєстроване ім'я має відповідати виявленому імені файлу
(або його вкладеному імені). TypeScript трансформується за запитом; імпорт команди
має лише реєструвати її схему. Розміщуйте побічні ефекти всередині її обробника дії, щоб довідка та
виявлення команд залишалися безпечними. Встановіть `commander` як залежність для розробки, щоб отримати
тип `Command`, використаний у цих прикладах.

Завантажувач версії 0.13.0 зберігає вихідний каталог для вкладених
імпортів TypeScript, включно з імпортами, які виконуються пізніше під час дії. Для цього потрібні
синхронні модульні хуки Node (Node 22.15 або новішої версії з цим API; сам CLI
вимагає Node 22.18). Натомість пакет npm 0.12.0 переміщує трансформовану точку входу до
`.xec/.tmp/`, через що відносні імпорти та `import.meta.url` можуть вказувати на неправильне
розташування. Це виправлення доступне у версії 0.13.0.

## Що може використовувати команда {#what-a-command-can-use}

### Глобальні об'єкти скриптів — без імпортів {#script-globals--no-imports}

Усі глобальні об'єкти, доступні скриптам `xec run`, доступні також усередині команди:
`$`, `kit`, `log`, `prism`, `glob`, `fs`, `retry`, `sleep`, `within`, `yaml`
та інші. Повний перелік дивіться в розділі [Контекст виконання](../../scripting/basics/execution-context.md).

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program.command('source-count')
    .description('Count project TypeScript source files')
    .allowExcessArguments(false)
    .action(async () => {
      const files = await glob(['src/**/*.ts']);
      log.info(`${files.length} TypeScript files`);
    });
}
```

### Типізовані імпорти — навіть у мінімальному проєкті {#typed-imports--even-in-a-bare-project}

Для IntelliSense та явного визначення залежностей імпортуйте пакети статично.
У підтримуваному Node CLI пакети `@xec-sh/core`, `@xec-sh/ops`, `@xec-sh/kit` та
`@xec-sh/loader` входять до складу залежностей і надаються вашій команді,
якщо проєкт не встановив їх самостійно. Проєкт, який *вже* встановив один із них —
наприклад, щоб зафіксувати версію — зберігає власну копію: стандартне розв'язання модулів завжди має пріоритет. Встановлюйте пакети в
проєкт, коли вам потрібні типи для редактора або зафіксована версія середовища виконання. Інші
сторонні імпорти мають бути оголошені та встановлені самим проєктом.

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';
import type { ExecutionResult } from '@xec-sh/core';

export function command(program: Command) {
  program
    .command('status')
    .description('Show git status, typed')
    .action(async () => {
      const result: ExecutionResult = await $`git status --short`;
      log.info(`${result.lines().length} changed files`);
    });
}
```

### Цільові середовища {#targets}

Рушій відповідає за віддалене виконання та його політику транспорту. Перевіряйте план перед
створенням рушія або запуском будь-якої команди; сам лише прапорець не робить
дію безпечною для попереднього перегляду. Цей приклад лише для читання вимагає незалежно
перевіреного відбитка ключа хоста та SSH-агента:

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';

export function command(program: Command) {
  program.command('check-host <host>')
    .description('Read uptime from a verified SSH host')
    .requiredOption('--host-key <fingerprint>', 'Verified SHA256 host fingerprint')
    .option('--username <name>', 'Remote account', 'deploy')
    .option('--dry-run', 'Print the target without connecting')
    .allowExcessArguments(false)
    .action(async (host: string, options: { hostKey: string; username: string; dryRun?: boolean }) => {
      if (options.dryRun) {
        log.info(`Would read uptime from ${options.username}@${host}`);
        return;
      }
      const remote = $.ssh({ host, username: options.username,
        expectedHostFingerprint: options.hostKey, agent: process.env.SSH_AUTH_SOCK });
      const result = await remote`uptime`.timeout(10_000);
      log.info(result.stdout.trim());
    });
}
```

Розгортанню додатково потрібні контракти артефакту застосунку, володіння ресурсами та
відновлення. Завантаження каталогу й перезапуск процесу не є
транзакційним розгортанням. Повторно використовуйте відповідний API розгортання замість того, щоб вбудовувати
окремий протокол релізу в дію CLI.

### Конфігурація проєкту {#project-configuration}

Конфігурація, яку використовує решта CLI, доступна за одним імпортом:

```typescript
import type { Command } from 'commander';
import { ConfigurationManager } from '@xec-sh/ops';

export function command(program: Command) {
  program
    .command('hosts')
    .description('List configured SSH targets')
    .action(async () => {
      const config = await new ConfigurationManager().load();
      const hosts = config.targets?.hosts ?? {};
      for (const name of Object.keys(hosts)) {
        log.info(name);
      }
    });
}
```

## Виявлення команд {#discovery}

Xec шукає файли команд у таких місцях:

1. `.xec/commands/` і `.xec/cli/` у поточному каталозі
2. `.xec/commands/` у батьківських каталогах, до трьох рівнів угору
3. Каталоги зі змінної `XEC_COMMANDS_PATH`, розділені платформеним роздільником шляхів
   (`:` в Unix, `;` у Windows у поточних вихідних кодах; npm 0.12.0 розділяє за `:`)

Реєструються файли з розширеннями `.js`, `.mjs`, `.ts`, `.tsx`; файли `.test.*`,
`.spec.*` та файли, що починаються з крапки, пропускаються. Динамічна команда з таким самим ім'ям, як
вбудована, замінює її.

### Вкладені команди {#nested-commands}

Підкаталоги перетворюються на імена, розділені двокрапкою:

:::filetree{title=".xec/commands/"}
- `db/`
  - `migrate.ts` — xec db:migrate
  - `backup.ts` — xec db:backup
- `cache/`
  - `clear.ts` — xec cache:clear
:::
## Описи та псевдоніми без виконання {#descriptions-and-aliases-without-execution}

Команда `xec --help` має виводити по одному рядку для кожної команди без виконання всіх файлів команд —
їхнє завантаження запустило б трансформацію TypeScript і все, що кожен
файл імпортує, лише заради виведення одного речення. Тому механізм виявлення *читає* файл і бере:

1. Перший літеральний аргумент `.description('...')` або літеральну
   властивість `description: '...'`
2. За їхньої відсутності — перший рядок коментаря `/** ... */`, що відкриває файл
3. За його відсутності — рядковий коментар `// Description: ...`

Псевдоніми працюють так само: літеральні рядки `.alias('...')` та `.aliases([...])`
враховуються ще до того, як файл будь-коли завантажиться, тож `xec dep` знайде вашу
команду `deploy`. Опис або псевдонім, *обчислений* під час виконання, невидимий,
доки команду не буде фактично викликано — залишайте їх літеральними.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('deploy')
    .alias('dep')                       // found without executing the file
    .description('Deploy the app')      // ditto
    .action(async () => { /* ... */ });
}
```

Команда, яку фактично викликають, завжди завантажується повністю, тому її власні опції
та `--help` є справжніми.

## Помилки та коди виходу {#errors-and-exit-codes}

Викидання винятку з обробника дії фіксується у звіті та завершує роботу з ненульовим кодом — у CI це і є
спостережуваний результат. Команда, що завершилася з помилкою, могла вже внести зміни;
збережіть причину помилки та перевірте цільове середовище перед повторною спробою:

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('migrate')
    .description('Run database migrations')
    .action(async () => {
      // The normal execution error retains status, bounded output and cause.
      // Do not retry a migration until its effects have been inspected.
      await $`./bin/migrate`;
    });
}
```

## Тестування команд {#testing-commands}

Файл команди є модулем; тестуйте його відповідно:

Імпортуйте експортовану функцію `command` з вашого реального файлу команди в наборі тестів
Vitest, а потім зареєструйте її на новому екземплярі `Command` від Commander. Перевірте зареєстроване ім'я,
опції та опис, а також викличте реальний CLI для перевірки спостережуваної поведінки
виконання. [Посібник із тестування команд](./command-testing.md#output-capture) містить
повний тест із використанням установленого CLI.

Для наскрізної перевірки сам CLI виступає тестовим середовищем:

```bash
xec greet Alice --uppercase
xec --help | grep greet
```

## Усунення несправностей {#troubleshooting}

```bash
# See discovery: which directories were scanned, what was found, load errors
XEC_DEBUG=1 xec --help

# A command that fails to load reports its real error here too —
# a syntax error is a syntax error, not "command not found"
XEC_DEBUG=1 xec your-command
```

У завантажувачі 0.13.0 переміщені файли вихідного коду TypeScript не записуються на диск.
`import.meta.url` зберігає URL авторського файлу з приватним параметром запиту графа; використовуйте
`fileURLToPath(import.meta.url)` для отримання шляху або `new URL('./asset', import.meta.url)`
для відносних даних. Кожне завантаження отримує незалежний локальний стан ESM; «голі» пакети (bare packages) та
CommonJS зберігають звичайний кеш Node. CLI утримує граф протягом виконання дії та
очищення, після чого скасовує реєстрацію своїх хуків. Це довірений локальний код, а не ізольована пісочниця.

Автори бібліотек можуть використовувати `ModuleGraph` з `@xec-sh/loader` у версії 0.13.0.
Підтримуйте його живим протягом відкладених зворотних викликів і звільняйте ресурси після їх завершення.
Звільнення не скасовує побічні ефекти та не вилучає дані з реєстру ESM Node; використовуйте новий
процес для необмежених циклів спостереження/перезавантаження. Пакет npm 0.12.0 все ще записує тимчасову
точку входу та зберігає її, коли ввімкнено `XEC_DEBUG`.

## Спільне використання команд {#sharing-commands}

- `XEC_COMMANDS_PATH=/path/to/shared/commands` додає каталог до пошуку команд
- Каталог `.xec/commands/` у батьківській теці обслуговує кожен проєкт під ним —
  корінь монорепозиторію є природним місцем для спільних команд
