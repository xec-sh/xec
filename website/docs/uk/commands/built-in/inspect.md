---
title: "inspect"
description: "Інспектування завдань, цілей, змінних, скриптів, команд і локального середовища виконання"
slug: "/uk/docs/commands/built-in/inspect"
locale: "uk"
canonicalId: "commands/built-in/inspect"
canonicalSha256: "a87b764d2b2a0d3b"
---

# inspect {#inspect}

`xec inspect` зчитує визначення проєкту через стандартні менеджери конфігурації та завдань. Команда відображає вибрані ресурси, обчислені значення та плани виконання.

```bash
xec inspect [type] [name] [options]
xec i [type] [name] [options]
```

## Типи ресурсів {#resource-types}

| Тип | Вміст | Необов'язкова назва |
| --- | --- | --- |
| `tasks` | Визначення та метадані завдань | Назва завдання |
| `targets` | Налаштовані хости, контейнери, поди та локальні цілі | Повна або коротка назва цілі |
| `vars` | Змінні конфігурації | Назва змінної |
| `scripts` | Файли в `.xec/scripts` | Назва скрипту |
| `commands` | Вбудовані та виявлені користувацькі команди | Назва команди |
| `system` | Спостереження за локальним середовищем виконання та системою | Категорія системи |
| `cache` | Статистика кешу модулів | `stats` або `clear` |
| `all` | Ресурси проєкту та системні спостереження | Фільтр назви ресурсу |

Запуск `xec inspect` без аргументів відкриває меню Kit. Для цього потрібен інтерактивний термінал. Скасування закриває поточне інспектування. Для конвеєрів і CI явно вказуйте тип ресурсу.

## Завдання та плани виконання {#tasks-and-execution-plans}

```bash
xec inspect tasks
xec inspect tasks deploy --explain
xec inspect tasks deploy --explain --output json
xec inspect tasks deploy --resolve
```

`--explain` запитує в менеджера завдань план виконання для зазначеного завдання та додає його до метаданих результату. `--resolve` додає інтерпольовані значення або помилку обчислення поряд із початковим визначенням.

## Цілі {#targets}

```bash
xec inspect targets
xec inspect targets hosts.staging
xec inspect targets hosts.staging --validate
```

Повний кваліфікований ідентифікатор вибирає відповідну налаштовану область дії. Коротка назва може відображати записи з кількох груп цілей. Для названої цілі `--validate` обчислює її визначення та повідомляє про будь-яку помилку розпізнавання. Щоб перевірити віддалену доступність, використовуйте команду виконання або перевірки справності.

## Змінні {#variables}

```bash
xec inspect vars
xec inspect vars REGION
xec inspect vars --resolve --output json
```

Результати для змінних містять збережене значення, його тип та ознаку наявності інтерполяції. `--resolve` додає обчислене значення або помилку обчислення до метаданих.

## Скрипти та команди {#scripts-and-commands}

```bash
xec inspect scripts
xec inspect commands
xec inspect commands deploy
```

Інспектування скриптів повертає шляхи та метадані з `.xec/scripts`. Інспектування команд використовує механізм виявлення команд CLI та показує як вбудовані, так і користувацькі визначення, включно з помилками виявлення.

## Локальна система {#local-system}

```bash
xec inspect system
xec inspect system runtime --output json
xec inspect system hardware --explain
xec inspect system tools
```

Категорії системи: `runtime`, `os`, `hardware`, `environment`, `network`, `tools` та `project`. Версії інструментів отримуються з їхніх фактичних локальних команд перевірки версії. Відсутні інструменти позначаються як недоступні. Той самий шлях інспектування працює в налаштуваннях середовища розробки, тестування та виробництва.

`--explain` виводить докладну інформацію про систему в текстовому режимі. Машинний вивід зберігає структурований результат.

## Кеш модулів {#module-cache}

```bash
xec inspect cache
xec inspect cache stats --output json
xec inspect cache clear
```

`stats` повідомляє кількість записів у пам'яті, записів у файловій системі, розмір і каталог кешу. `clear` явно видаляє кешовані модулі через завантажувач модулів.

## Фільтрація та виведення {#filtering-and-output}

```bash
xec inspect targets --filter 'staging|worker'
xec inspect tasks --format tree
xec inspect tasks --output json
xec inspect vars --output yaml
xec inspect targets --output csv
```

`--filter` застосовує нечутливий до регістру регулярний вираз JavaScript до кожної назви ресурсу та його даних. `--format` вибирає `table`, `tree`, `json` або `yaml`. Спільний прапорець `--output` вибирає `text`, `json`, `yaml` або `csv` для автоматизації. Вивід у форматах JSON та YAML містить повні записи ресурсів, включно з метаданими.

| Параметр | Дія |
| --- | --- |
| `-c, --config <path>` | Завантажити вказаний файл конфігурації |
| `-p, --profile <name>` | Обрати профіль конфігурації |
| `-f, --filter <pattern>` | Фільтрувати назви та дані |
| `-r, --resolve` | Додати результати інтерполяції |
| `-e, --explain` | Додати план названого завдання або докладний системний вигляд |
| `--validate` | Перевірити визначення названих цілей |
| `-v, --verbose` | Додати розширену текстову діагностику |

## Пов'язані посібники {#related-guides}

- [Config](./config.md)
- [Конфігурація завдань](../../configuration/tasks/overview.md)
- [Користувацькі команди](../custom/creating-commands.md)
