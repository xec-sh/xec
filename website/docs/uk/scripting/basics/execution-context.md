---
title: "Контекст виконання скриптів"
description: "Вибір місця виконання команд, читання аргументів скрипту та явне розмежування локальних і віддалених ефектів."
slug: "/uk/docs/scripting/basics/execution-context"
locale: "uk"
canonicalId: "scripting/basics/execution-context"
canonicalSha256: "aa7257aba154e9da"
---

# Контекст виконання скриптів {#script-execution-context}

Скрипт виконується в локальному процесі Xec. Його команди можуть запускатися локально або на SSH-хості, у Docker-контейнері чи Kubernetes-поді, вибраному через CLI. Ця відмінність важлива: читання локального файлу та запуск команди на сервері — це різні ефекти.

## Розуміння `$target` і `$` {#understanding-target-and-}

| Рушій | Де виконуються його команди |
| --- | --- |
| `$` | Локальна машина, на якій працює Xec |
| `$target` | Ціль, вибрана через `xec run`, `xec on` або `xec in` |

`xec run inspect.ts`, `xec inspect.ts` та `xec -e` прив'язують обидва рушії до локальної машини. `xec on hosts.staging inspect.ts` прив'язує `$target` до налаштованого SSH-хоста; `$` залишається локальним. Вибір віддаленої цілі не переносить сам скрипт.

```typescript
// inspect.ts — Node must be installed on the selected target.
const local = await $`${process.execPath} --version`;
const selected = await $target`node --version`;
console.log({ local: local.stdout.trim(), target: selected.stdout.trim() });
```

Невдала віддалена команда не повинна перемикатися на `$` як резервний варіант: це змінило б машину, що отримує операцію. Обробіть збій або зупиніть робочий процес.

## Глобальні змінні контексту {#global-context-variables}

Під час завантаження скрипту Xec надає такі значення:

| Глобальна змінна | Значення |
| --- | --- |
| `$` | Локальний рушій виконання з можливістю прямого виклику |
| `$target` | Рушій виконання з можливістю прямого виклику, прив'язаний до вибраної цілі |
| `$targetInfo` | Ідентифікація та конфігурація цілі |
| `args` | Аргументи, передані скрипту, без шляху до виконуваного файлу чи скрипту |
| `argv` | Інтерпретатор, шлях до скрипту, а далі аргументи скрипту |
| `__filename`, `__dirname` | Локальний файл і каталог скрипту |

Ці глобальні змінні належать середовищу запуску Xec. Звичайний `node inspect.ts` їх не надає. Бібліотеки, призначені для обох середовищ, повинні приймати рушій як аргумент замість залежності від глобальних змінних оточення.

### Інформація про ціль {#target-information}

`$targetInfo.type` набуває значень `local`, `ssh`, `docker` або `kubernetes`. `name` ідентифікує вибрану ціль; `host`, `container`, `pod` та `namespace` є необов'язковими метаданими для відповідного типу цілі.

```typescript
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(`Inspecting ${target.type}: ${target.name}`);
if (target.type === 'ssh') console.log(target.host);
```

Використовуйте ці відомості для перевірки передумов скрипту. Не журналюйте повний об'єкт `config`: він може містити параметри автентифікації.

## Допоміжні функції {#utility-functions}

Також середовище запуску надає утиліти з `@xec-sh/ops`, зокрема `fs`, `path`, `os`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `yaml` і `csv`. Термінальні помічники включають `log`, `echo`, `prism`, `kit` і `spinner`.

```typescript
const files = await glob('src/**/*.ts');
console.log(`${files.length} local source files`);
```

Утиліти файлової системи працюють на локальній машині, навіть коли `$target` є віддаленим. `glob` повертає шляхи відносно свого робочого каталогу з роздільниками `/` на кожній платформі; `{ absolute: true }` повертає нативні абсолютні шляхи. `*` збігається в межах одного каталогу, а `**` може перетинати каталоги. Див. [налаштування TypeScript](./typescript-setup.md#type-definitions-for-global-context), щоб переглянути повні глобальні оголошення та налаштування редактора.

## Робота з кількома цілями {#working-with-multiple-targets}

Запустіть один і той самий скрипт проти оголошеної цілі:

```bash
xec run inspect.ts
xec on hosts.staging inspect.ts
xec in containers.app inspect.ts
xec in pods.app inspect.ts
```

Усередині скрипту використовуйте `$target` для команд, призначених для цього вибору. Якщо скрипт вимагає один конкретний тип цілі, відхиляйте несумісний вибір до внесення змін:

```typescript
if ($targetInfo.type !== 'ssh') {
  throw new Error('Select an SSH target with xec on hosts.<name> inspect.ts');
}
const version = await $target`node --version`;
console.log(version.stdout.trim());
```

Для кількох незалежно налаштованих цілей в одному робочому процесі використовуйте [адаптери Core](../../core/execution-engine/adapters/concept.md) або [конвеєр](../../ops/pipeline.md). Повторно використовуйте їхні контракти з'єднань і скасування замість запуску іншого процесу CLI для відтворення цілі.

## Розбір параметрів {#parameter-parsing}

Скрипт отримує необроблені `args`. Наданий `parseArgs` обробляє прості прапорці, пари `--key=value` та позиційні аргументи:

```typescript
// xec inspect.ts --label=staging --verbose
const options = parseArgs(args);
console.log(options.label);   // 'staging'
console.log(options.verbose); // true
console.log(options._);       // positional arguments
```

Значення залишаються рядками або булевими значеннями. Валідуйте обов'язкові значення до виконання ефектів. Коли робочому процесу потрібні типізовані параметри, текст довідки або автодоповнення, визначте [команду проєкту](../../commands/custom/creating-commands.md) за схемою команд Xec замість написання ще одного парсера аргументів.

Власні прапорці CLI, як-от `--watch` і `--dry-run`, поглинаються самим виконавцем. Розміщуйте їх після `--`, щоб передати скрипту: `xec run inspect.ts -- --dry-run`. Скрипт, який отримує такий аргумент, має сам реалізувати власну поведінку пробного запуску (dry-run).

## Ізоляція контексту {#context-isolation}

Виклик CLI має власний процес. Xec відновлює впроваджені глобальні змінні після завершення скрипту. Він не ізолює скрипт у пісочниці та не відстежує довільні значення, присвоєні у `globalThis`.

Режим спостереження (`--watch`) перезапускає код у тому самому процесі. Допоміжні функції на рівні модуля та явне очищення запобігають витоку стану, таймерів чи ресурсів між виконаннями. Запускайте лише ті скрипти й імпорти, яким довіряєте.

## Контекст REPL {#repl-context}

Запустіть інтерактивний виконавець командою `xec run --repl`. Він надає ті самі локальні рушії та глобальні утиліти. Команди Node REPL на зразок `.help` і `.clear` є точковими командами (dot-commands), а не функціями JavaScript.

```text
> await $`node --version`
> .help
> .clear
```

## Користувацьке розширення контексту {#custom-context-extension}

Віддавайте перевагу звичайній функції з явним аргументом рушія. Її можна імпортувати, тестувати та використовувати локально або віддалено без зміни глобальних змінних:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

async function nodeVersion(engine: CallableExecutionEngine): Promise<string> {
  const result = await engine`node --version`;
  return result.stdout.trim();
}

console.log(await nodeVersion($target));
```

## Змінні середовища {#environment-variables}

Локальні команди успадковують локальне середовище процесу. Оголошуйте середовище віддалених команд явно через `.env()`; не припускайте, що ціль має ваші локальні змінні чи інструменти.

```typescript
const version = await $target`node --version`.env({ NODE_ENV: 'production' });
console.log(version.stdout.trim());
```

Xec читає `XEC_CONFIG` для вибору файлу конфігурації, `XEC_PROFILE` для вибору профілю та `XEC_DEBUG` для налагоджувального виводу. Перевизначення конфігурації обмежені підтримуваними шляхами даних на зразок `XEC_VARS_APP_NAME`; змінна середовища не може замінити команду задачі. Точний контракт конфігурації див. у розділі [змінні середовища](../../configuration/variables/environment.md). Передавайте секрети через призначене для цього середовище або провайдер секретів і тримайте їхні значення поза рядками команд і журналами.

## Найкращі практики {#best-practices}

- Перевіряйте ціль і аргументи до внесення змін.
- Виконуйте локальну підготовку на `$`, а операції на вибраній цілі — на `$target`.
- Використовуйте інтерполяцію в тегованих шаблонах для даних; використовуйте `exec` з `args` та `shell: false`, коли оболонка не потрібна.
- Зберігайте збої та скасування. `.nothrow()` дає змогу перевірити код завершення виконаної команди; він не доводить, що втрачена віддалена операція не мала ефекту.
- Володійте ресурсами, які створюєте, й очікуйте їхнього очищення у `finally`.

## Повний приклад {#complete-example}

Ця перевірка лише для читання вимагає наявності Node на вибраній цілі. Збій цілі перериває скрипт; він ніколи не повторює команду локально.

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

## Пов'язані посібники {#related-guides}

- [Переносимі скрипти](../../introduction/portable-scripts.md)
- [Налаштування TypeScript](./typescript-setup.md)
- [Команди проєкту](../../commands/custom/creating-commands.md)
- [Обробка помилок](../../core/execution-engine/features/error-handling.md)
