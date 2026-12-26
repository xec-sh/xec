---
title: "Создание пользовательских команд"
description: "Добавление проектных команд в каталог .xec/commands"
slug: "/ru/docs/commands/custom/creating-commands"
locale: "ru"
canonicalId: "commands/custom/creating-commands"
canonicalSha256: "714b83351ff4258b"
---

# Создание пользовательских команд {#creating-custom-commands}

Используйте проектную команду, когда операции требуются собственные аргументы, валидация и справка. Поместите её в `.xec/commands/` и вызывайте как `xec <name>`. Для настроенной последовательности используйте задачу, а для переиспользуемой программы — скрипт на TypeScript; пользовательская команда не требует отдельного запуска CLI.

## Структура команды {#command-structure}

Файл команды экспортирует функцию, которая принимает объект программы [Commander](https://github.com/tj/commander.js) из CLI и регистрирует себя:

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

Экспорт может называться `command`, `setup` или быть экспортом по умолчанию — загрузчик принимает все три варианта. Зарегистрированное имя должно совпадать с обнаруженным именем файла (или его вложенным именем). TypeScript преобразуется по требованию; импорт команды должен только регистрировать её схему. Помещайте побочные эффекты внутрь обработчика действия, чтобы вывод справки и обнаружение команд оставались безопасными. Установите `commander` как зависимость разработки для типа `Command`, используемого в этих примерах.

Загрузчик версии 0.13.0 сохраняет исходный каталог для вложенных импортов TypeScript, включая импорты, выполняемые позже внутри действия. Для этого требуются синхронные модульные хуки Node (Node 22.15 или новее с этим API; сам CLI требует Node 22.18). В npm 0.12.0 преобразованная точка входа вместо этого переносилась в `.xec/.tmp/`, из-за чего относительные импорты и `import.meta.url` могли указывать на неверное расположение. Это исправление доступно в 0.13.0.

## Что может использовать команда {#what-a-command-can-use}

### Глобальные объекты скриптов — без импорта {#script-globals--no-imports}

Все глобальные объекты, доступные скриптам `xec run`, доступны и внутри команды: `$`, `kit`, `log`, `prism`, `glob`, `fs`, `retry`, `sleep`, `within`, `yaml` и остальные. Полный список смотрите в разделе [Контекст выполнения](../../scripting/basics/execution-context.md).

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

### Типизированные импорты — даже в пустом проекте {#typed-imports--even-in-a-bare-project}

Для работы IntelliSense и явного указания зависимостей импортируйте пакеты статически. В поддерживаемом Node CLI пакеты `@xec-sh/core`, `@xec-sh/ops`, `@xec-sh/kit` и `@xec-sh/loader` являются встроенными зависимостями и предоставляются вашей команде, если проект их ещё не установил. Проект, который *установил* один из них — например, чтобы зафиксировать версию — сохраняет собственную копию: обычное разрешение зависимостей всегда имеет приоритет. Установите эти пакеты в проекте, когда вам нужны типы для редактора или зафиксированная версия среды выполнения. Прочие сторонние импорты должны быть объявлены и установлены в проекте.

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

### Цели {#targets}

Движок отвечает за удалённое выполнение и его политику транспорта. Выполняйте предварительный просмотр до создания движка или запуска любых команд; сам по себе флаг не делает действие безопасным для предпросмотра. Этот пример только для чтения требует независимо проверенный отпечаток ключа хоста и SSH-агент:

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

Для развёртывания дополнительно требуется контракт артефактов, владения и восстановления приложения. Загрузка каталога и перезапуск процесса не являются транзакционным развёртыванием. Переиспользуйте соответствующий API развёртывания вместо встраивания отдельного протокола релиза в действие CLI.

### Конфигурация проекта {#project-configuration}

Конфигурация, которую использует остальной CLI, доступна в один импорт:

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

## Обнаружение команд {#discovery}

Xec ищет файлы команд в следующем порядке:

1. `.xec/commands/` и `.xec/cli/` в текущем каталоге
2. `.xec/commands/` в родительских каталогах, до трёх уровней вверх
3. Каталоги из `XEC_COMMANDS_PATH`, разделённые разделителем путей платформы (`:` в Unix, `;` в Windows в текущем исходном коде; npm 0.12.0 разделяет по `:`)

Регистрируются файлы с расширениями `.js`, `.mjs`, `.ts`, `.tsx`; файлы `.test.*`, `.spec.*` и скрытые файлы (начинающиеся с точки) пропускаются. Динамическая команда с тем же именем, что и у встроенной, заменяет её.

### Вложенные команды {#nested-commands}

Подкаталоги превращаются в имена, разделённые двоеточием:

:::filetree{title=".xec/commands/"}
- `db/`
  - `migrate.ts` — xec db:migrate
  - `backup.ts` — xec db:backup
- `cache/`
  - `clear.ts` — xec cache:clear
:::

## Описания и псевдонимы без выполнения {#descriptions-and-aliases-without-execution}

Команда `xec --help` должна выводить по одной строке для каждой команды без выполнения всех файлов команд — загрузка каждого из них запустила бы преобразование TypeScript и все импорты ради вывода одного предложения. Поэтому механизм обнаружения *читает* файл и извлекает:

1. Первый строковый литерал в аргументе `.description('...')` или литеральное свойство `description: '...'`
2. Если их нет — первую строку комментария `/** ... */`, открывающего файл
3. Если его нет — строчный комментарий `// Description: ...`

Псевдонимы работают так же: литеральные строки в `.alias('...')` и `.aliases([...])` учитываются ещё до загрузки файла, поэтому `xec dep` находит вашу команду `deploy`. Описание или псевдоним, *вычисляемые* во время выполнения, невидимы до фактического вызова команды — оставляйте их литералами.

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

Фактически вызываемая команда всегда загружается полностью, поэтому её собственные параметры и `--help` являются реальными.

## Ошибки и коды возврата {#errors-and-exit-codes}

Выброс исключения из обработчика действия выводится в отчёт и завершает процесс с ненулевым кодом — в CI это наблюдаемый результат. Завершившаяся с ошибкой команда могла уже внести изменения; сохраняйте причину сбоя и проверяйте состояние целевого окружения перед повторной попыткой:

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

## Тестирование команд {#testing-commands}

Файл команды — это модуль; тестируйте его как модуль:

Импортируйте экспортированную функцию `command` из реального файла команды в наборе тестов Vitest, затем зарегистрируйте её на новом экземпляре `Command` из Commander. Проверьте зарегистрированное имя, параметры и описание, а затем вызовите реальный CLI для проверки наблюдаемого поведения при выполнении. В [руководстве по тестированию команд](./command-testing.md#output-capture) приведён полный пример теста против установленного CLI.

Для сквозного тестирования сам CLI выступает тестовой оснасткой:

```bash
xec greet Alice --uppercase
xec --help | grep greet
```

## Устранение неполадок {#troubleshooting}

```bash
# See discovery: which directories were scanned, what was found, load errors
XEC_DEBUG=1 xec --help

# A command that fails to load reports its real error here too —
# a syntax error is a syntax error, not "command not found"
XEC_DEBUG=1 xec your-command
```

В загрузчике версии 0.13.0 перенесённый исходный код TypeScript на диск не записывается. `import.meta.url` сохраняет URL исходного файла с внутренним параметром запроса графа; используйте `fileURLToPath(import.meta.url)` для получения пути или `new URL('./asset', import.meta.url)` для относительных данных. Каждая загрузка получает независимое локальное состояние ESM; обычные пакеты и CommonJS сохраняют стандартный кэш Node. CLI удерживает граф на время выполнения действия и очистки, а затем снимает свои хуки. Это доверенный локальный код, а не песочница.

Авторы библиотек могут использовать `ModuleGraph` из `@xec-sh/loader` в версии 0.13.0. Удерживайте его активным на время отложенных обратных вызовов и освобождайте после их завершения. Освобождение не отменяет побочные эффекты и не очищает реестр ESM в Node; для неограниченных циклов отслеживания и перезагрузки используйте свежий процесс. Версия npm 0.12.0 по-прежнему записывает временную точку входа и сохраняет её, если включена переменная `XEC_DEBUG`.

## Совместное использование команд {#sharing-commands}

- `XEC_COMMANDS_PATH=/path/to/shared/commands` добавляет каталог в область обнаружения
- Каталог `.xec/commands/` в родительской директории обслуживает все проекты ниже по иерархии — корень монорепозитория является естественным местом для общих команд
