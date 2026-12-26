---
title: "Контекст выполнения скриптов"
description: "Выбор места выполнения команд, чтение аргументов скрипта и явное разделение локальных и удалённых эффектов."
slug: "/ru/docs/scripting/basics/execution-context"
locale: "ru"
canonicalId: "scripting/basics/execution-context"
canonicalSha256: "aa7257aba154e9da"
---

# Контекст выполнения скриптов {#script-execution-context}

Скрипт выполняется в локальном процессе Xec. Его команды могут запускаться
локально или на SSH-хосте, в контейнере Docker либо в поде Kubernetes,
выбранных через CLI. Это различие важно: чтение локального файла и запуск
команды на сервере — это разные эффекты.

## Понимание `$target` и `$` {#understanding-target-and-}

| Движок | Где выполняются команды |
| --- | --- |
| `$` | Локальная машина, на которой запущен Xec |
| `$target` | Цель, выбранная с помощью `xec run`, `xec on` или `xec in` |

Команды `xec run inspect.ts`, `xec inspect.ts` и `xec -e` привязывают оба
движка к локальной машине. `xec on hosts.staging inspect.ts` привязывает
`$target` к настроенному SSH-хосту; `$` остаётся локальным. Выбор удалённой
цели не переносит сам скрипт на неё.

```typescript
// inspect.ts — Node must be installed on the selected target.
const local = await $`${process.execPath} --version`;
const selected = await $target`node --version`;
console.log({ local: local.stdout.trim(), target: selected.stdout.trim() });
```

Неудавшаяся удалённая команда не должна переключаться на `$`: это изменило бы
машину, к которой применяется операция. Обработайте ошибку или остановите
рабочий процесс.

## Глобальные переменные контекста {#global-context-variables}

При загрузке скрипта Xec предоставляет следующие значения:

| Глобальная переменная | Назначение |
| --- | --- |
| `$` | Локальный вызываемый движок выполнения |
| `$target` | Вызываемый движок выполнения, привязанный к выбранной цели |
| `$targetInfo` | Идентификатор и конфигурация цели |
| `args` | Аргументы, переданные скрипту, без исполняемого файла и пути к скрипту |
| `argv` | Интерпретатор, путь к скрипту и затем аргументы скрипта |
| `__filename`, `__dirname` | Локальный файл скрипта и его каталог |

Эти глобальные переменные принадлежат среде запуска Xec. Обычный запуск
`node inspect.ts` их не предоставляет. Библиотекам, рассчитанным на обе среды,
стоит принимать движок аргументом вместо того, чтобы полагаться на внешние
глобальные переменные.

### Информация о цели {#target-information}

`$targetInfo.type` принимает значение `local`, `ssh`, `docker` или
`kubernetes`. `name` идентифицирует выбранную цель; `host`, `container`,
`pod` и `namespace` — необязательные метаданные для соответствующего типа
цели.

```typescript
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(`Inspecting ${target.type}: ${target.name}`);
if (target.type === 'ssh') console.log(target.host);
```

Используйте эти сведения для проверки предусловий скрипта. Не логируйте
объект `config` целиком: он может содержать параметры аутентификации.

## Вспомогательные функции {#utility-functions}

Среда запуска также предоставляет утилиты из `@xec-sh/ops`, включая `fs`,
`path`, `os`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `yaml`
и `csv`. В число терминальных помощников входят `log`, `echo`, `prism`, `kit`
и `spinner`.

```typescript
const files = await glob('src/**/*.ts');
console.log(`${files.length} local source files`);
```

Файловые утилиты работают на локальной машине, даже если `$target` — удалённая
цель. `glob` возвращает пути относительно своего рабочего каталога с
разделителями `/` на любой платформе; `{ absolute: true }` возвращает нативные
абсолютные пути. Шаблон `*` совпадает в пределах одного каталога, а `**` может
пересекать границы каталогов. Полные объявления глобальных типов и настройку
редактора см. в разделе [Настройка TypeScript](./typescript-setup.md#type-definitions-for-global-context).

## Работа с несколькими целями {#working-with-multiple-targets}

Запуск одного и того же скрипта для объявленной цели:

```bash
xec run inspect.ts
xec on hosts.staging inspect.ts
xec in containers.app inspect.ts
xec in pods.app inspect.ts
```

Внутри скрипта используйте `$target` для команд, предназначенных выбранной
цели. Если скрипту требуется конкретный тип цели, отклоняйте неподходящий
выбор до внесения каких-либо изменений:

```typescript
if ($targetInfo.type !== 'ssh') {
  throw new Error('Select an SSH target with xec on hosts.<name> inspect.ts');
}
const version = await $target`node --version`;
console.log(version.stdout.trim());
```

Когда в одном рабочем процессе нужно несколько независимо настроенных целей,
используйте [адаптеры Core](../../core/execution-engine/adapters/concept.md)
или [конвейер](../../ops/pipeline.md). Переиспользуйте их контракты
соединений и отмены вместо вызова ещё одного процесса CLI для воссоздания
цели.

## Разбор параметров {#parameter-parsing}

Скрипт получает необработанный массив `args`. Предоставляемая функция
`parseArgs` обрабатывает простые флаги, пары `--key=value` и позиционные
аргументы:

```typescript
// xec inspect.ts --label=staging --verbose
const options = parseArgs(args);
console.log(options.label);   // 'staging'
console.log(options.verbose); // true
console.log(options._);       // positional arguments
```

Значения остаются строками или булевыми величинами. Проверяйте обязательные
значения до выполнения эффектов. Когда рабочему процессу нужны типизированные
параметры, текст справки или автодополнение, опишите
[команду проекта](../../commands/custom/creating-commands.md) со схемой команд
Xec вместо создания собственного парсера аргументов.

Флаги самого CLI, такие как `--watch` и `--dry-run`, перехватываются
раннером. Размещайте их после `--`, чтобы передать скрипту:
`xec run inspect.ts -- --dry-run`. Скрипт, получивший такой аргумент, должен
сам реализовать логику пробного прогона (dry-run).

## Изоляция контекста {#context-isolation}

Каждый вызов CLI выполняется в собственном процессе. После завершения скрипта
Xec восстанавливает внедрённые глобальные переменные. При этом он не помещает
скрипт в песочницу и не отслеживает произвольные свойства, записанные в
`globalThis`.

Режим наблюдения (`--watch`) перезапускает код в том же процессе.
Вспомогательные объекты уровня модуля и явная очистка позволяют избежать
утечки состояния, таймеров или ресурсов между запусками. Запускайте только
те скрипты и импорты, которым доверяете.

## Контекст REPL {#repl-context}

Запустите интерактивный режим командой `xec run --repl`. Он предоставляет те
же локальные движки и глобальные утилиты. Команды Node REPL, такие как `.help`
и `.clear`, — это точечные команды, а не функции JavaScript.

```text
> await $`node --version`
> .help
> .clear
```

## Пользовательское расширение контекста {#custom-context-extension}

Предпочитайте обычную функцию с явным параметром движка. Её можно
импортировать, тестировать и применять локально или удалённо, не изменяя
глобальные переменные:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

async function nodeVersion(engine: CallableExecutionEngine): Promise<string> {
  const result = await engine`node --version`;
  return result.stdout.trim();
}

console.log(await nodeVersion($target));
```

## Переменные окружения {#environment-variables}

Локальные команды наследуют окружение локального процесса. Для удалённых
команд объявляйте окружение явно через `.env()`; не предполагайте, что на
целевой системе есть ваши локальные переменные или инструменты.

```typescript
const version = await $target`node --version`.env({ NODE_ENV: 'production' });
console.log(version.stdout.trim());
```

Xec читает `XEC_CONFIG` для выбора файла конфигурации, `XEC_PROFILE` для
выбора профиля и `XEC_DEBUG` для отладочного вывода. Переопределения через
переменные окружения ограничены поддерживаемыми путями данных, такими как
`XEC_VARS_APP_NAME`; переменная окружения не может заменить команду задачи.
Точный контракт конфигурации описан в разделе
[переменные окружения](../../configuration/variables/environment.md).
Передавайте секреты через предназначенное для этого окружение или провайдер
секретов и не допускайте попадания их значений в строки команд и логи.

## Лучшие практики {#best-practices}

- Проверяйте цель и аргументы до внесения изменений.
- Локальную подготовку выполняйте через `$`, а операции над выбранной целью — через `$target`.
- Для подстановки данных используйте интерполяцию теговых шаблонов; если оболочка не нужна, применяйте `exec` с `args` и `shell: false`.
- Сохраняйте ошибки и отмену. `.nothrow()` позволяет проверить код возврата завершённой команды, но не доказывает, что потерянная удалённая операция не дала эффекта.
- Отвечайте за создаваемые вами ресурсы и ожидайте их очистки в блоке `finally`.

## Полный пример {#complete-example}

Эта инспекция в режиме «только чтение» требует наличия Node на выбранной
цели. Сбой на цели завершает скрипт; команда никогда не повторяется локально.

```typescript
// inspect.ts
if (typeof $target === 'undefined' || typeof $targetInfo === 'undefined') {
  throw new Error('Run with xec run, xec on, or xec in');
}
const options = parseArgs(args);
const label = typeof options.label === 'string' ? options.label : $targetInfo.name;
const result = await $target`node --version`;
console.log(`${label}: ${result.stdout.trim()}`);
```

```bash
xec on hosts.staging inspect.ts --label=staging
```

## Связанные руководства {#related-guides}

- [Портативные скрипты](../../introduction/portable-scripts.md)
- [Настройка TypeScript](./typescript-setup.md)
- [Команды проекта](../../commands/custom/creating-commands.md)
- [Обработка ошибок](../../core/execution-engine/features/error-handling.md)
