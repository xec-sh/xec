---
title: "Структура команд"
description: "Как устроены и вызываются встроенные команды CLI"
slug: "/ru/docs/commands/custom/command-structure"
locale: "ru"
canonicalId: "commands/custom/command-structure"
canonicalSha256: "3f78e4d86da98778"
source_files:
  - apps/xec/src/main.ts
  - apps/xec/src/utils/command-base.ts
  - apps/xec/src/utils/command-manifest.ts
  - apps/xec/src/utils/cli-command-manager.ts
---

# Структура команд {#command-structure}

Как организованы встроенные команды CLI и как вызов доходит до их реализации. Это внутренняя документация — она не требуется для написания собственных команд; для этого см. раздел
[Создание команд](./creating-commands.md).

## Структура исходного кода {#source-layout}

- `apps/xec/src/main.ts` — настройка программы и маршрутизация вызовов
- `apps/xec/src/utils/command-manifest.ts` — имена, описания и псевдонимы
  встроенных команд
- `apps/xec/src/utils/command-base.ts` — `BaseCommand`, `SubcommandBase`,
  передача и обработка опций
- `apps/xec/src/commands/*.ts` — по одному модулю на каждую встроенную команду
- `apps/xec/src/utils/cli-command-manager.ts` — обнаружение и загрузка
  динамических команд из `.xec/commands/`

## Манифест команд {#the-command-manifest}

Для `xec --help` нужны только имена и по одной строке описания для каждой команды — не их
реализации. Манифест хранит метаданные, необходимые для справки, без предварительного импорта всех
реализаций и их зависимостей. Модуль команды
импортируется только при её фактическом вызове:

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

Расхождение между манифестом и реальными модулями отслеживается тестом
`apps/xec/test/command-manifest.test.ts`, который загружает каждый модуль и завершается с ошибкой,
если они не совпадают.

При запуске `registerBuiltInCommands()` (в `main.ts`) импортирует единственный
модуль, на который указывает распознанное слово команды (`findCommand()` разрешает
имена и псевдонимы — `xec cfg` загружает модуль `config`). Все остальные
команды регистрируются как заглушки (stubs), содержащие только имя, описание
и псевдонимы из манифеста. Корневой парсер отличает значения опций от слова команды:
`xec --cwd /x config get` выбирает `config`, а не `/x`. Если вызывается
описанная заглушка, её обработчик регистрирует настоящую нативную схему и разбирает вызов.

Динамические команды обрабатываются так же: их имя, описание и
строковые литералы `.alias()` считываются из исходного текста без
импорта файла, а сам модуль импортируется только при вызове. Поэтому
описание и псевдонимы динамической команды отображаются в `--help` без
выполнения файла.

## Класс BaseCommand {#basecommand}

Каждая встроенная команда представляет собой класс, наследующий `BaseCommand`
(`apps/xec/src/utils/command-base.ts`). Конструктор принимает декларативную
конфигурацию; метод `create()` преобразует её в объект `Command` библиотеки commander:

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

`create()` добавляет к каждой команде три опции — `-o, --output <format>`
(`text|json|yaml|csv`), `-c, --config <path>` и `--dry-run` — а также
объявленные аргументы, псевдонимы и пользовательские опции. Короткие `-v` и `-q` принадлежат корню; длинные `--verbose` и `--quiet`
также регистрируются на самой команде. Наличие объявленного флага не гарантирует, что каждая
команда поддерживает каждый формат вывода или режим предпросмотра: обработчик команды проверяет
эти комбинации перед выполнением действий. Объявленные примеры добавляются в вывод `--help`.

### От argv к execute() {#from-argv-to-execute}

Обработчик действия, который устанавливает `create()`, распаковывает сигнатуру вызова commander
`(...positionals, options, command)`, объединяет опции команды
с `verbose`/`quiet` корневой программы, сохраняет происхождение опций Commander,
запускает хук `validateOptions`
(если он объявлен), настраивает форматер вывода и наконец вызывает:

`this.execute([...positionalArgs, this.options])`. Это внутренняя форма вызова, а не автономный сценарий.

Таким образом, внутри `execute()` объединённый объект опций является **последним** элементом, а
позиционные аргументы идут перед ним — этому шаблону следует каждая команда:

```typescript
// A standalone illustration of the argument shape, not a public RunCommand class.
function readArguments(args: unknown[]) {
  const fileOrTask = args[0];
  const options = args[args.length - 1];
  return { fileOrTask, options };
}
```

Всё, что выбрасывается из `execute()`, перехватывается обработчиком действия и
передаётся в `handleError()` из `@xec-sh/ops`, который выводит расширенное сообщение об
ошибке и завершает процесс с кодом из таблицы `getExitCode()` — сама таблица
приведена в [справочнике CLI](../cli-reference.md#exit-codes).

### Регистрация {#registration}

Модуль команды по умолчанию экспортирует функцию, которая её регистрирует:

Встроенная функция регистрации создаёт экземпляр класса команды и передаёт
`cmd.create()` в `program.addCommand(...)`. Проектные команды используют публичную
регистрацию `command(program)`, показанную в разделе [Создание команд](./creating-commands.md),
и не импортируют внутренние `RunCommand` или `BaseCommand`.

### Вспомогательные методы для работы с конфигурацией {#configuration-aware-helpers}

`BaseCommand` содержит всё необходимое для работы команды с
конфигурацией проекта; все компоненты инициализируются по требованию через
`initializeConfig()`:

- `initializeConfig(options)` — создаёт `ConfigurationManager` (с учётом
  `--config` и профиля), `TargetResolver` и `TaskManager`.
- `getCommandDefaults()` — значения по умолчанию для самой команды из
  секции `commands.<name>` конфигурации; `applyDefaults()` объединяет их
  только после валидации по реальной нативной схеме. Явно переданные значения имеют приоритет
  над значениями из конфигурации, а конфигурация переопределяет значения по умолчанию парсера. В этом участвуют только
  команды, объявившие поддержку значений по умолчанию из конфигурации.
- `resolveTarget(spec)` / `findTargets(pattern)` — поиск настроенных целевых узлов
  (`hosts.web-1`, `containers.*`).
- `createTargetEngine(target)` — сопоставляет разрешённый целевой узел с движком
  выполнения: `local` возвращает глобальный `$`, а `ssh`/`docker`/`kubernetes`
  возвращают `$.ssh(...)`, `$.docker(...)`, `$.k8s(...)`, сконфигурированные на основе
  параметров цели (включая политику проверки ключей хоста SSH и `env` для конкретной цели).

### Вспомогательные методы для вывода и взаимодействия {#output-and-interaction-helpers}

Единообразный UX обеспечивается базовым классом, а не каждой командой по отдельности:
`output()`/`table()` проходят через `OutputFormatter` и учитывают
`-o text|json|yaml|csv`; `startSpinner()`/`stopSpinner()` и `log()` учитывают
режим quiet; интерактивные действия используют `@xec-sh/kit` и должны явно обрабатывать отмену;
`isDryRun()`/`isVerbose()`/`isQuiet()` читают объединённые опции.

### Класс SubcommandBase {#subcommandbase}

Команды, представляющие собой группы подкоманд (например, `docker`), наследуются от
`SubcommandBase`, реализуют `setupSubcommands(command)` и наследуют метод
`execute()`, который выводит справку, если подкоманда не указана.

`ConfigAwareCommand` — это псевдоним обратной совместимости для `BaseCommand`:
некоторые модули всё ещё импортируют его под этим именем.

## Маршрутизация вызовов {#invocation-routing}

`run()` в `main.ts` маршрутизирует вызовы в текущем исходном коде в следующем порядке. Явная граница локальных
`argv` и исправленная область видимости опций появились позже версии npm 0.12.0:

1. Одиночный флаг `--version`/`-V` выводит версию и завершает работу — без загрузки
   команд и без чтения конфигурации.
2. Разрешаются корневые опции и применяется `--cwd`. Явная конструкция `-- <executable> [args]`
   запускает локальный `argv` без загрузки проектных команд, конфигурации или целей.
3. Обнаруживается выбранная нативная команда. Корневые `-e` / `--eval` и `--repl`
   маршрутизируются через команду run; те же флаги после имени команды относятся
   к этой команде или скрипту.
4. Слово команды, являющееся путём к скрипту, выполняется через среду запуска скриптов.
5. Имя настроенной задачи, не занятое командой, выполняется через TaskManager с
   той же грамматикой именованных параметров, что и `xec run <task>`.
6. Прочие имена исполняемых файлов запускаются локально с буквальным `argv`. Прямых форм с префиксом
   целевого узла нет; за выбор цели отвечают `on`, `in` и определения задач.
   Вероятная опечатка во встроенной команде, отсутствующей в PATH, получает
   подсказку и завершается с кодом `127`.
7. Нативная диспетчеризация Commander обрабатывает встроенные и проектные команды по имени или
   псевдониму. Запуск без аргументов выводит справку; недопустимые опции или аргументы вызывают ошибку парсера.

## Связанные темы {#related-topics}

- [Создание команд](./creating-commands.md) — написание динамических команд в
  `.xec/commands/`
- [Тестирование команд](./command-testing.md) — стратегии тестирования
- [Справочник CLI](../cli-reference.md) — флаги, переменные окружения и коды
  возврата
