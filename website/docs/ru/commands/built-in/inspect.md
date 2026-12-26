---
title: "inspect"
description: "Инспектирование задач, целей, переменных, скриптов, команд и локальной среды выполнения"
slug: "/ru/docs/commands/built-in/inspect"
locale: "ru"
canonicalId: "commands/built-in/inspect"
canonicalSha256: "a87b764d2b2a0d3b"
---

# inspect {#inspect}

`xec inspect` считывает определения проекта через стандартные менеджеры конфигурации и задач. Команда отображает выбранные ресурсы, вычисленные значения и планы выполнения.

```bash
xec inspect [type] [name] [options]
xec i [type] [name] [options]
```

## Типы ресурсов {#resource-types}

| Тип | Содержимое | Необязательное имя |
| --- | --- | --- |
| `tasks` | Определения и метаданные задач | Имя задачи |
| `targets` | Настроенные хосты, контейнеры, поды и локальные цели | Квалифицированное или краткое имя цели |
| `vars` | Переменные конфигурации | Имя переменной |
| `scripts` | Файлы в `.xec/scripts` | Имя скрипта |
| `commands` | Встроенные и обнаруженные пользовательские команды | Имя команды |
| `system` | Сведения о локальной среде выполнения и окружении | Категория системы |
| `cache` | Статистика кэша модулей | `stats` или `clear` |
| `all` | Ресурсы проекта и системные сведения | Фильтр по имени ресурса |

Запуск `xec inspect` без аргументов открывает меню Kit. Для этого требуется интерактивный терминал. Отмена закрывает текущую инспекцию. Для конвейеров и CI указывайте тип ресурса явно.

## Задачи и планы выполнения {#tasks-and-execution-plans}

```bash
xec inspect tasks
xec inspect tasks deploy --explain
xec inspect tasks deploy --explain --output json
xec inspect tasks deploy --resolve
```

Флаг `--explain` запрашивает у менеджера задач план выполнения для указанной задачи и включает его в метаданные результата. Флаг `--resolve` добавляет вычисленные значения интерполяции или ошибку разрешения наряду с исходным определением.

## Цели {#targets}

```bash
xec inspect targets
xec inspect targets hosts.staging
xec inspect targets hosts.staging --validate
```

Квалифицированный идентификатор выбирает соответствующую область конфигурации. Краткое имя может выводить записи из нескольких групп целей. Для указанной цели флаг `--validate` разрешает её определение и сообщает о любых ошибках. Для проверки удалённого подключения используйте команду выполнения или проверки состояния.

## Переменные {#variables}

```bash
xec inspect vars
xec inspect vars REGION
xec inspect vars --resolve --output json
```

Результаты по переменным включают сохранённое значение, его тип и признак наличия интерполяции. Флаг `--resolve` добавляет в метаданные вычисленное значение или ошибку его разрешения.

## Скрипты и команды {#scripts-and-commands}

```bash
xec inspect scripts
xec inspect commands
xec inspect commands deploy
```

Инспектирование скриптов выводит пути и метаданные из `.xec/scripts`. Инспектирование команд использует механизм обнаружения команд CLI и отображает как встроенные, так и пользовательские определения, включая ошибки обнаружения.

## Локальная система {#local-system}

```bash
xec inspect system
xec inspect system runtime --output json
xec inspect system hardware --explain
xec inspect system tools
```

Системные категории включают `runtime`, `os`, `hardware`, `environment`, `network`, `tools` и `project`. Версии инструментов определяются путём вызова их реальных локальных команд проверки версии. Отсутствующие инструменты помечаются как недоступные. Один и тот же механизм инспектирования работает при настройках окружения для разработки, тестирования и продакшена.

Флаг `--explain` выводит подробную системную информацию в текстовом режиме. Машиночитаемый вывод сохраняет структурированный результат.

## Кэш модулей {#module-cache}

```bash
xec inspect cache
xec inspect cache stats --output json
xec inspect cache clear
```

`stats` выводит количество записей в памяти и в файловой системе, размер и директорию кэша. `clear` явно удаляет кэшированные модули через загрузчик модулей.

## Фильтрация и вывод {#filtering-and-output}

```bash
xec inspect targets --filter 'staging|worker'
xec inspect tasks --format tree
xec inspect tasks --output json
xec inspect vars --output yaml
xec inspect targets --output csv
```

Флаг `--filter` применяет регистронезависимое регулярное выражение JavaScript к имени каждого ресурса и его данным. Флаг `--format` выбирает `table`, `tree`, `json` или `yaml`. Общий флаг `--output` задаёт формат `text`, `json`, `yaml` или `csv` для автоматизации. Вывод в JSON и YAML содержит полные записи ресурсов, включая метаданные.

| Параметр | Действие |
| --- | --- |
| `-c, --config <path>` | Загрузить указанный файл конфигурации |
| `-p, --profile <name>` | Выбрать профиль конфигурации |
| `-f, --filter <pattern>` | Фильтровать имена и данные |
| `-r, --resolve` | Включить результаты интерполяции |
| `-e, --explain` | Включить план указанной задачи или подробный обзор системы |
| `--validate` | Проверить определения указанной цели |
| `-v, --verbose` | Включить дополнительную текстовую диагностику |

## Связанные руководства {#related-guides}

- [Config](./config.md)
- [Конфигурация задач](../../configuration/tasks/overview.md)
- [Пользовательские команды](../custom/creating-commands.md)
