---
title: "config"
description: "Просмотр и редактирование конфигурации проекта, целей, переменных и задач"
slug: "/ru/docs/commands/built-in/config"
locale: "ru"
canonicalId: "commands/built-in/config"
canonicalSha256: "213c8db2cf57f69c"
---

# config {#config}

Команда `xec config` редактирует конфигурацию проекта через тот же загрузчик, схему и определения целей, которые используются при выполнении. Изменения сохраняют комментарии и несвязанные настройки в файле проекта.

```bash
xec config [command]
xec conf [command]
xec cfg [command]
```

## Чтение конфигурации {#read-configuration}

```bash
xec config list
xec config list --path targets
xec config list --output json
xec config get targets.hosts.staging.host
xec config view --defaults
```

Подкоманда `list` считывает итоговую конфигурацию. Флаг `--path` выбирает вложенное поддерево. Для `list` также поддерживается `--json`. Подкоманда `get` выбирает одно значение по точечной нотации. `view --defaults` выделяет унаследованные значения по умолчанию в человекочитаемом представлении.

## Изменение значений {#edit-values}

```bash
xec config set name example
xec config set vars.REGION eu-west-1
xec config set targets.hosts.staging.port 2222 --json
xec config set vars.FEATURES '["search","reports"]' --json
xec config unset vars.OLD_REGION
```

Значения остаются строками, если только `--json` не разбирает JSON-значение. `set` и `unset` принимают `--dry-run`, чтобы показать предлагаемое изменение без изменения файла. Редактирование изменяет документ проекта и сохраняет унаследованную конфигурацию в её исходном источнике.

```bash
xec config set vars.REGION eu-central-1 --dry-run
xec config --dry-run unset vars.OLD_REGION
```

## Интерактивное редактирование {#interactive-editing}

Запустите `xec config` в терминале, чтобы просматривать цели, переменные, задачи, значения по умолчанию и пользовательские настройки. Интерактивный редактор использует запросы Kit. Отмена завершает текущее редактирование до его сохранения.

Для интерактивных команд требуются и терминальный ввод, и терминальный вывод. В CI, при перенаправленном вводе, с флагом `--quiet` и в режимах машинного вывода для поддерживаемых операций необходимо передавать явные аргументы.

## Цели {#targets}

```bash
xec config targets list
xec config targets add
xec config targets edit hosts.staging
xec config targets delete hosts.staging
xec config targets delete hosts.staging --force
```

`add` запрашивает SSH-хост, контейнер Docker или под Kubernetes и параметры подключения к нему. `edit` открывает именованное определение. Квалифицированный идентификатор выбирает точную запись, например `hosts.staging` или `containers.worker`. Неполное имя принимается, если оно однозначно определяет одну запись.

`delete` запрашивает подтверждение. `--force` явно подтверждает удаление именованного определения для автоматизации. `add`, `edit` и `delete` поддерживают `--dry-run`.

## Переменные {#variables}

```bash
xec config vars list
xec config vars set REGION eu-west-1
xec config vars set EMPTY ''
xec config vars set REGION
xec config vars delete REGION --force
xec config vars import .env.local
xec config vars export .env.export
```

Передача значения в `vars set` записывает это значение напрямую, включая пустую строку. Если значение не указано, открывается интерактивный запрос. Имена переменных используют заглавные буквы, цифры и символы подчёркивания и начинаются с буквы или подчёркивания.

`import` считывает присваивания из указанного файла `.env`. `export` записывает текущие переменные в указанный файл. Сохранённые ссылки `$secret:` выводятся как комментарии, отсылающие читателя к `xec secrets get`.

`vars delete` запрашивает подтверждение в терминале, если не передан `--force`. `set`, `delete` и `import` принимают `--dry-run`.

## Задачи {#tasks}

```bash
xec config tasks list
xec config tasks view build
xec config tasks create
xec config tasks validate
xec config tasks delete build --force
```

`view` показывает указанную задачу. `create` открывает интерактивный редактор определения. `validate` проверяет формы задач, поддерживаемые исполнителем. `delete` подтверждает удаление указанной задачи, а для автоматизации поддерживает `--force`. `create` и `delete` принимают `--dry-run`.

## Значения по умолчанию {#defaults}

```bash
xec config defaults view
xec config defaults ssh
xec config defaults docker
xec config defaults k8s
xec config defaults commands
```

Четыре редактора записывают значения по умолчанию для целей или команд после успешного прохождения всей цепочки запросов. Каждый из них принимает `--dry-run`. В обычных файлах значения по умолчанию можно оставлять неявными. Для явного неинтерактивного изменения используйте `config set`.

Актуальный исходный код строит редактор значений по умолчанию для команд на основе зарегистрированных опций и подкоманд встроенных команд. Он больше не предлагает несуществующие схемы `exec`, `sync` или только-псевдонима `cp`. Неизвестные ключи и элементы управления, относящиеся только к конкретному вызову, отклоняются. Это изменение появилось после опубликованной версии 0.12.0.

## Валидация и диагностика (doctor) {#validation-and-doctor}

```bash
xec config validate
xec config doctor --dry-run
xec config doctor
xec config doctor --defaults
```

`validate` загружает конфигурацию и сообщает о проблемах со схемой, целями и определениями задач. Ошибки валидации приводят к ненулевому коду завершения. `validate --output json` возвращает единый документ с полями `valid`, `errors` и `warnings`. `doctor --output json` включает внесённые изменения и результат валидации в один документ.

`doctor` нормализует версию конфигурации и предлагает отсутствующие метаданные проекта. В актуальном исходном коде он проверяет весь предлагаемый вариант конфигурации перед записью каких-либо исправлений; некорректные опции встроенных команд также блокируют запись. Флаг `--dry-run` проверяет и показывает предлагаемый вариант без его сохранения. `--defaults` добавляет общую базовую конфигурацию (`version: '1.0'` и локальную цель `local`), а не дублирующий перечень всех значений по умолчанию для CLI или адаптеров.

Эти исправления валидации и значений по умолчанию появились после npm-версии 0.12.0. В том релизе проверяйте предлагаемые правки и запускайте явную валидацию после редактирования. Метаданные необязательны, а цель Kubernetes может корректно выбирать поды по меткам без явного имени пода.

## Доверие к конфигурации {#configuration-trust}

Конфигурация, содержащая подстановку команд, может выполнять код во время загрузки. Одобрение связывается с проверенным содержимым файла.

```bash
xec config trust
xec config trust --list
xec config trust --revoke
```

`trust` находит ближайший файл `.xec/config.yaml` или `.xec/config.yml`, не выполняя содержащиеся в нём команды, а затем запрашивает одобрение. `--list` показывает существующие одобрения. `--revoke` отзывает одобрение для выбранной конфигурации проекта.

## Связанные руководства {#related-guides}

- [Файлы конфигурации](../../configuration/config-file.md)
- [Валидация конфигурации](../../configuration/advanced/validation.md)
- [Inspect](./inspect.md)
- [Secrets](./secrets.md)
