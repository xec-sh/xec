---
title: "Windows і кросплатформні скрипти"
description: "Що поводиться однаково в кожній операційній системі, що не може бути однаковим і як писати команди, які працюють скрізь"
slug: "/uk/docs/targets/local/cross-platform"
locale: "uk"
canonicalId: "targets/local/cross-platform"
canonicalSha256: "114d706312e3c9ee"
---

# Windows і кросплатформні скрипти {#windows-and-cross-platform-scripts}

Xec працює на Linux, macOS і Windows, а його набір модульних тестів виконується на Windows у CI. Ця сторінка окреслює межу між тим, що він гарантує, і тим, що гарантувати не може.

Коротко: **Xec уніфікує результати команд, екранування та життєвий цикл, тоді як синтаксис оболонки залежить від обраної оболонки.** Скрипт, який трактує команди як програми з аргументами, є переносним. Скрипт, що покладається на синтаксис оболонки, переносний настільки, наскільки переносним є цей синтаксис.

## Що є однаковим на кожній платформі {#what-is-identical-on-every-platform}

Така поведінка належить самому Xec і не змінюється залежно від ОС:

| | |
|---|---|
| **Екранування** | Інтерпольоване значення доходить до команди як рівно один аргумент, хоч би що воно містило — екрановане саме для тієї оболонки, яка його розбиратиме. |
| **Шляхи** | `cd`, `cwd` і всі параметри шляхів об'єднуються через `path.resolve`, тож літера диска з'являється там, де вона є на платформі. |
| **`glob`** | Повертає шляхи з роздільником `/` скрізь, тому результати можна порівнювати й підставляти назад у шаблони. Одиночний `*` ніколи не перетинає межу каталогу. |
| **`lines()` і перебір за рядками** | Рядок закінчується на `\n` або `\r\n`; роздільник рядка ніколи не входить до самого рядка. |
| **Тайм-аути та `.kill()`** | Завершують процес і все, що він запустив — групу процесів у POSIX або `taskkill /t` у Windows. |
| **Потоки** | `stdout`, `stderr`, `buffer()` та асинхронна ітерація видають однакові байти. |
| **Коди завершення та `ok`** | Завершений сигналом або аварійний процес ніколи не позначається як успішний. |

## Що визначає платформа {#what-the-platform-decides}

### Оболонка {#the-shell}

За `shell: true` — значення за замовчуванням — команди запускаються через `/bin/sh` у POSIX і `cmd.exe` у Windows. Екранування узгоджується з цим вибором: значення беруться в лапки за діалектом відповідної оболонки, тож захист завжди відповідає парсеру.

Вкажіть іншу оболонку — і обидва аспекти зміняться відповідно:

```javascript
const pattern = 'error';
const file = 'app.log';

// bash on Windows (Git Bash, WSL), with POSIX quoting to match
await $.with({ shell: 'bash' })`grep ${pattern} ${file}`;
```

Xec не шукає `bash` у Windows самостійно. Вибір оболонки на основі того, що випадково встановлено в системі, призвів би до того, що та сама машина поводилася б по-різному до й після встановлення Git — тому за замовчуванням використовується рідна оболонка платформи, а перемикання є явним.

### Що оболонка робить із вашою командою {#what-the-shell-does-with-your-command}

Саме тут закінчується переносність, і жодне екранування цього не змінить:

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

Біти прав доступу (`chmod`) і сигнали POSIX належать до тієї ж категорії. У Windows немає ні того, ні іншого: `.kill('SIGKILL')` завершує процес і повертає звичайний ненульовий код виходу без поля `signal`, тому що самого сигналу не існує.

## Написання команд, які працюють на обох платформах {#writing-commands-that-work-on-both}

### Передавайте значення як аргументи, а не як текст оболонки {#pass-values-as-arguments-not-as-shell-text}

Це головний прийом. Програма та її аргументи переносні; вираз оболонки — ні.

```javascript
const outputPath = 'report.txt';

// Portable — the value is an argument, escaped for whichever shell runs it
await $`node scripts/report.js ${outputPath}`;

// Not portable — `>` and `$HOME` are the shell's
await $`node scripts/report.js > $HOME/report.txt`;
```

### Використовуйте середовище виконання замість вбудованих команд оболонки {#reach-for-the-runtime-instead-of-shell-built-ins}

Усе, що ви б написали за допомогою `echo`, `cat`, `printf` або `test`, має еквівалент, який поводиться однаково скрізь, адже це та сама програма:

```javascript
// Instead of `echo "$SOME_VAR"`
const value = (await $`node -e ${'process.stdout.write(process.env.SOME_VAR ?? "")'}`).stdout;

// Instead of `test -d path && echo yes`
import { existsSync } from 'node:fs';
if (existsSync('reports')) { /* ... */ }
```

У більшості випадків найкраще рішення — взагалі не викликати оболонку: `node:fs`, `node:path` і [глобальні об'єкти скрипту](../../scripting/basics/execution-context.md) вже перекривають те, для чого використовувалися ці команди.

### Або явно вкажіть оболонку, якщо саме вона потрібна {#or-name-a-shell-and-mean-it}

Коли скрипту справді потрібен синтаксис POSIX, вкажіть це один раз:

```javascript
const sh = $.with({ shell: 'bash' });

await sh`for f in *.log; do gzip "$f"; done`;
```

У Windows для цього має бути встановлений `bash` — із Git for Windows або WSL — інакше виконання завершиться зрозумілою помилкою, що краще за приховані розбіжності в поведінці.

## Віддалені цілі — це не локальна машина {#remote-targets-are-not-local-ones}

Ціль SSH, Docker або Kubernetes виконує команди на *віддаленому* хості, тому має значення оболонка віддаленої сторони, а не ваша локальна. Запуск Xec із Windows проти сервера Linux дає семантику POSIX, адже саме вона працює на іншому боці.

## Дивіться також {#see-also}

- [Конфігурація оболонки](./shell-config.md) — вибір і вимкнення оболонки
- [Шаблонні літерали](../../core/execution-engine/template-literals.md) — як працюють інтерполяція та екранування
- [Переносні скрипти](../../introduction/portable-scripts.md) — `$target` і переносність між середовищами, а не лише операційними системами
