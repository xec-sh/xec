---
title: "Структура команд"
description: "Як влаштовані та диспетчеризуються вбудовані команди CLI"
slug: "/uk/docs/commands/custom/command-structure"
locale: "uk"
canonicalId: "commands/custom/command-structure"
canonicalSha256: "3f78e4d86da98778"
source_files:
  - apps/xec/src/main.ts
  - apps/xec/src/utils/command-base.ts
  - apps/xec/src/utils/command-manifest.ts
  - apps/xec/src/utils/cli-command-manager.ts
---

# Структура команд {#command-structure}

Як влаштовані вбудовані команди CLI та як виклик доходить до них. Це внутрішня документація — вона не потрібна для написання власних команд; для цього див. [Створення команд](./creating-commands.md).

## Структура вихідного коду {#source-layout}

- `apps/xec/src/main.ts` — налаштування програми та маршрутизація викликів
- `apps/xec/src/utils/command-manifest.ts` — імена, описи та псевдоніми вбудованих команд
- `apps/xec/src/utils/command-base.ts` — `BaseCommand`, `SubcommandBase`, інфраструктура опцій
- `apps/xec/src/commands/*.ts` — по одному модулю на кожну вбудовану команду
- `apps/xec/src/utils/cli-command-manager.ts` — пошук і завантаження динамічних команд із `.xec/commands/`

## Маніфест команд {#the-command-manifest}

Для `xec --help` потрібне лише ім'я та один рядок опису для кожної команди — а не її реалізація. Маніфест містить метадані, необхідні для довідки, без попереднього імпорту всіх реалізацій та їхніх залежностей. Модуль команди імпортується лише тоді, коли цю команду справді викликають:

```typescript
// apps/xec/src/utils/command-manifest.ts
export interface CommandManifestEntry {
  name: string;         // as typed
  description: string;  // as shown in `xec --help`
  aliases: string[];    // alternative names
  module: string;       // module under ./commands/ that registers it
}

export const COMMAND_MANIFEST: readonly CommandManifestEntry[] = [
  { name: 'config', description: 'Manage Xec configuration', aliases: ['conf', 'cfg'], module: 'config' },
  { name: 'copy',   description: 'Copy files between targets', aliases: ['cp'], module: 'copy' },
  // Other built-in commands are declared by the same manifest.
];
```

Розбіжності між маніфестом і реальними модулями виявляє тест `apps/xec/test/command-manifest.test.ts`, який завантажує кожен модуль і завершується помилкою, якщо вони не збігаються.

Під час запуску `registerBuiltInCommands()` (у `main.ts`) імпортує один модуль, на який посилається визначене слово команди (`findCommand()` розпізнає імена та псевдоніми — `xec cfg` завантажує модуль `config`). Кожна інша команда реєструється як заглушка лише з іменем, описом і псевдонімами з маніфесту. Кореневий парсер розрізняє значення опцій і слово команди: `xec --cwd /x config get` вибирає `config`, а не `/x`. Якщо викликати описану заглушку, її обробник реєструє фактичну нативну схему та розбирає виклик.

Динамічні команди працюють за тим самим принципом: їхнє ім'я, опис і літеральні рядки `.alias()` зчитуються безпосередньо з вихідного тексту без імпорту файлу, а сам модуль імпортується лише під час виклику. Саме тому опис і псевдоніми динамічної команди з'являються у `--help` без виконання самого файлу.

## Клас BaseCommand {#basecommand}

Кожна вбудована команда — це клас, що розширює `BaseCommand` (`apps/xec/src/utils/command-base.ts`). Конструктор приймає декларативну конфігурацію; `create()` перетворює її на `Command` бібліотеки commander:

```typescript
import type { Command } from 'commander';

export interface CommandConfig {
  name: string;
  description: string;
  aliases?: string[];
  arguments?: string;              // commander argument spec, e.g. '[fileOrTask]'
  options?: Array<{
    flags: string;
    description: string;
    defaultValue?: any;
  }>;
  examples?: Array<{ command: string; description: string }>;
  validateOptions?: (options: any) => void;
}

export abstract class BaseCommand {
  constructor(protected config: CommandConfig) { /* ... */ }
  abstract create(): Command; // Implemented by the internal CLI base class
  abstract execute(args: any[]): Promise<void>;
}
```

`create()` додає до кожної команди три опції — `-o, --output <format>` (`text|json|yaml|csv`), `-c, --config <path>` та `--dry-run` — а також оголошені аргументи, псевдоніми й користувацькі опції. Короткі `-v` та `-q` належать кореневій команді; довгі `--verbose` та `--quiet` також реєструються на самій команді. Оголошений прапорець не є доказом того, що кожна команда підтримує кожен формат виведення чи попередній перегляд: обробник дії перевіряє ці комбінації перед виконанням ефектів. Оголошені приклади додаються до виведення `--help`.

### Від argv до execute() {#from-argv-to-execute}

Обробник дії, який встановлює `create()`, розпаковує формат виклику commander `(...positionals, options, command)`, об'єднує опції команди з `verbose`/`quiet` кореневої програми, зберігає походження опцій Commander, запускає перехоплювач `validateOptions`, якщо його оголошено, налаштовує форматер виведення і зрештою викликає:

`this.execute([...positionalArgs, this.options])`. Це внутрішній формат виклику, а не окремий скрипт.

Тому всередині `execute()` об'єднаний об'єкт опцій є **останнім** елементом, а позиційні аргументи передують йому — цього шаблону дотримується кожна команда:

```typescript
// A standalone illustration of the argument shape, not a public RunCommand class.
function readArguments(args: unknown[]) {
  const fileOrTask = args[0];
  const options = args[args.length - 1];
  return { fileOrTask, options };
}
```

Усе, що викидається з `execute()`, перехоплюється обробником дії та передається до `handleError()` з `@xec-sh/ops`, яка виводить розширену помилку й завершує роботу з кодом зі свого зіставлення `getExitCode()` — таблиця наведена в [довіднику CLI](../cli-reference.md#exit-codes).

### Реєстрація {#registration}

Модуль команди експортує за замовчуванням функцію, яка її реєструє:

Вбудована функція реєстрації створює екземпляр класу команди та передає `cmd.create()` у `program.addCommand(...)`. Команди проєкту використовують публічну реєстрацію `command(program)`, показану в [Створення команд](./creating-commands.md), і не імпортують внутрішні `RunCommand` чи `BaseCommand`.

### Допоміжні методи для роботи з конфігурацією {#configuration-aware-helpers}

`BaseCommand` містить механізми, необхідні команді для роботи з конфігурацією проєкту; усе це ініціалізується на вимогу методом `initializeConfig()`:

- `initializeConfig(options)` — створює `ConfigurationManager` (з урахуванням `--config` і профілю), `TargetResolver` та `TaskManager`.
- `getCommandDefaults()` — власні значення за замовчуванням команди з розділу `commands.<name>` конфігурації; `applyDefaults()` виконує об'єднання лише після перевірки за фактичною нативною схемою. Явно передані значення переважають над налаштованими, а конфігурація перевизначає значення парсера за замовчуванням. У цьому беруть участь лише команди, що оголошують підтримку значень за замовчуванням із конфігурації.
- `resolveTarget(spec)` / `findTargets(pattern)` — пошук налаштованих цілей (`hosts.web-1`, `containers.*`).
- `createTargetEngine(target)` — зіставляє визначену ціль із рушієм виконання: `local` повертає глобальний `$`, `ssh`/`docker`/`kubernetes` повертають `$.ssh(...)`, `$.docker(...)`, `$.k8s(...)`, побудовані з конфігурації цілі (включно з політикою ключів хоста SSH та `env` для конкретної цілі).

### Допоміжні методи виведення та взаємодії {#output-and-interaction-helpers}

Однорідний UX забезпечується базовим класом, а не кожною командою окремо: `output()`/`table()` проходять через `OutputFormatter` і враховують `-o text|json|yaml|csv`; `startSpinner()`/`stopSpinner()` та `log()` враховують тихий режим; інтерактивні дії використовують `@xec-sh/kit` і мають явно обробляти скасування; `isDryRun()`/`isVerbose()`/`isQuiet()` зчитують об'єднані опції.

### Клас SubcommandBase {#subcommandbase}

Команди, що є групами підкоманд (наприклад, `docker`), розширюють `SubcommandBase`, реалізують `setupSubcommands(command)` та успадковують `execute()`, яка виводить довідку, якщо підкоманду не вказано.

`ConfigAwareCommand` — це псевдонім зворотної сумісності для `BaseCommand`: деякі модулі досі імпортують його під цією назвою.

## Маршрутизація викликів {#invocation-routing}

`run()` у `main.ts` маршрутизує поточний вихідний код у такому порядку. Явна межа локального argv та виправлена область видимості опцій є новішими за npm 0.12.0:

1. Окремий `--version`/`-V` виводить версію і завершує роботу — без завантаження команд і читання конфігурації.
2. Визначення кореневих опцій та застосування `--cwd`. Явний `-- <executable> [args]` запускає локальний argv без завантаження команд проєкту, конфігурації чи цілей.
3. Виявлення вибраної нативної команди. Кореневі `-e` / `--eval` та `--repl` спрямовуються через команду run; ці ж прапорці після слова команди належать цій команді або скрипту.
4. Слово команди, яке є шляхом до скрипту, запускається через середовище виконання скриптів.
5. Ім'я налаштованого завдання, яке не належить команді, запускається через TaskManager з тією самою граматикою іменованих параметрів, що й `xec run <task>`.
6. Інші імена виконуваних файлів запускаються локально з буквальним argv. Прямих форм із префіксом цілі не існує; вибором цілі керують `on`, `in` та визначення завдань. Імовірна одруківка у вбудованій команді, якої немає в PATH, отримує підказку та завершується з кодом `127`.
7. Нативна диспетчеризація Commander обробляє вбудовані команди та команди проєкту за іменем або псевдонімом. Відсутність аргументів показує довідку; некоректні опції/аргументи є помилками парсера.

## Пов'язані теми {#related-topics}

- [Створення команд](./creating-commands.md) — написання динамічних команд у `.xec/commands/`
- [Тестування команд](./command-testing.md) — стратегії тестування
- [Довідник CLI](../cli-reference.md) — прапорці, змінні середовища, коди виходу
