---
title: "Windows и кроссплатформенные скрипты"
description: "Что работает одинаково в любой ОС, что не может работать одинаково и как писать команды, совместимые с обеими платформами"
slug: "/ru/docs/targets/local/cross-platform"
locale: "ru"
canonicalId: "targets/local/cross-platform"
canonicalSha256: "114d706312e3c9ee"
---

# Windows и кроссплатформенные скрипты {#windows-and-cross-platform-scripts}

Xec работает в Linux, macOS и Windows, а его модульные тесты запускаются на Windows в CI. На этой странице проведена граница между тем, что гарантируется на всех платформах, и тем, что гарантировать невозможно.

Если кратко: **Xec унифицирует результаты команд, экранирование и жизненный цикл процессов, тогда как синтаксис командной оболочки определяется выбранной оболочкой.** Скрипт, который обращается к командам как к программам с аргументами, переносим. Скрипт, использующий синтаксис конкретной оболочки, переносим ровно настолько, насколько переносим этот синтаксис.

## Что работает одинаково на всех платформах {#what-is-identical-on-every-platform}

Это собственное поведение Xec, и оно не меняется от платформы к платформе:

| | |
|---|---|
| **Экранирование** | Интерполированное значение доходит до команды ровно как один аргумент, что бы в нём ни содержалось — оно экранируется для той оболочки, которая будет его разбирать. |
| **Пути** | `cd`, `cwd` и все опции путей объединяются через `path.resolve`, поэтому буква диска появляется там, где она есть в ОС. |
| **`glob`** | Везде возвращает пути с разделителем `/`, поэтому результаты можно сравнивать и передавать обратно в шаблоны. Одиночная `*` никогда не пересекает границу каталога. |
| **`lines()` и построчный перебор** | Строка заканчивается на `\n` или `\r\n`; символ перевода строки никогда не включается в строку. |
| **Таймауты и `.kill()`** | Завершают процесс и всё, что он породил — группу процессов в POSIX и `taskkill /t` в Windows. |
| **Потоки** | `stdout`, `stderr`, `buffer()` и асинхронная итерация выдают одни и те же байты. |
| **Коды возврата и `ok`** | Завершённый принудительно или с ошибкой процесс никогда не помечается как успешный. |

## Что зависит от платформы {#what-the-platform-decides}

### Оболочка {#the-shell}

При `shell: true` (значение по умолчанию) команды выполняются через `/bin/sh` в POSIX и `cmd.exe` в Windows. Экранирование подстраивается автоматически: значения заключаются в кавычки по правилам диалекта этой оболочки, чтобы защита всегда соответствовала парсеру.

Если указать другую оболочку, оба механизма переключатся вместе:

```javascript
const pattern = 'error';
const file = 'app.log';

// bash on Windows (Git Bash, WSL), with POSIX quoting to match
await $.with({ shell: 'bash' })`grep ${pattern} ${file}`;
```

Xec не пытается искать `bash` в Windows. Выбор оболочки на основе того, что случайно оказалось установлено в системе, означал бы, что одна и та же машина ведёт себя по-разному до и после установки Git — поэтому по умолчанию используется штатная оболочка платформы, а переключение всегда задаётся явно.

### Как оболочка интерпретирует вашу команду {#what-the-shell-does-with-your-command}

На этом переносимость заканчивается, и никакое экранирование этого не изменит:

```javascript
// cmd.exe prints the quotes; its echo does not strip them
await $`echo ${'hello world'}`;   // POSIX: hello world   cmd: "hello world"

// Variable references are spelled differently
await $`echo $HOME`;              // POSIX: expands        cmd: literal $HOME

// Separators, subshells, redirection to a file descriptor
await $`a && b`;                  // sh and cmd.exe support &&
await $`( a; b ) & c`;            // POSIX only

// And the tools themselves
await $`sleep 1`;                 // absent from Windows unless Git Bash is installed
await $`cat f | grep x | tr a-z A-Z`;
```

Биты прав доступа (`chmod`) и сигналы POSIX относятся к той же категории. В Windows нет ни того, ни другого: `.kill('SIGKILL')` завершает процесс и возвращает обычный ненулевой код выхода без поля `signal`, так как сообщать не о каком сигнале.

## Написание команд, работающих на обеих платформах {#writing-commands-that-work-on-both}

### Передавайте значения как аргументы, а не как текст оболочки {#pass-values-as-arguments-not-as-shell-text}

В этом заключается весь приём. Программа и её аргументы переносимы, а выражение оболочки — нет.

```javascript
const outputPath = 'report.txt';

// Portable — the value is an argument, escaped for whichever shell runs it
await $`node scripts/report.js ${outputPath}`;

// Not portable — `>` and `$HOME` are the shell's
await $`node scripts/report.js > $HOME/report.txt`;
```

### Используйте возможности среды выполнения вместо встроенных команд оболочки {#reach-for-the-runtime-instead-of-shell-built-ins}

Всё, что вы могли бы написать через `echo`, `cat`, `printf` или `test`, имеет эквивалент, работающий везде одинаково, потому что выполняется той же самой программой:

```javascript
// Instead of `echo "$SOME_VAR"`
const value = (await $`node -e ${'process.stdout.write(process.env.SOME_VAR ?? "")'}`).stdout;

// Instead of `test -d path && echo yes`
import { existsSync } from 'node:fs';
if (existsSync('reports')) { /* ... */ }
```

В большинстве случаев лучше вообще не вызывать внешнюю оболочку: `node:fs`, `node:path` и [глобальные объекты скриптов](../../scripting/basics/execution-context.md) уже закрывают задачи, для которых раньше требовались эти команды.

### Или укажите конкретную оболочку явно {#or-name-a-shell-and-mean-it}

Когда скрипту действительно нужен синтаксис POSIX, укажите это один раз явно:

```javascript
const sh = $.with({ shell: 'bash' });

await sh`for f in *.log; do gzip "$f"; done`;
```

В Windows для этого потребуется наличие `bash` — через Git for Windows или WSL — и при его отсутствии скрипт завершится с понятной ошибкой, что гораздо лучше молчаливого расхождения в поведении.

## Удалённые цели — это не локальные цели {#remote-targets-are-not-local-ones}

Цели SSH, Docker и Kubernetes выполняют команды на *удалённой* стороне, поэтому значение имеет оболочка удалённой среды, а не ваша локальная. Запуск Xec на Windows против сервера Linux даёт семантику POSIX, поскольку именно она работает на другом конце.

## Смотрите также {#see-also}

- [Конфигурация оболочки](./shell-config.md) — выбор и отключение оболочки
- [Шаблонные литералы](../../core/execution-engine/template-literals.md) — как работают интерполяция и экранирование
- [Переносимые скрипты](../../introduction/portable-scripts.md) — `$target` и переносимость между средами выполнения, а не между операционными системами
