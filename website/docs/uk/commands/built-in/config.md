---
title: "config"
description: "Перегляд і редагування конфігурації проєкту, цілей, змінних і завдань"
slug: "/uk/docs/commands/built-in/config"
locale: "uk"
canonicalId: "commands/built-in/config"
canonicalSha256: "213c8db2cf57f69c"
---

# config {#config}

`xec config` редагує конфігурацію проєкту через той самий завантажувач, схему та визначення цілей, що використовуються під час виконання. Зміни зберігають коментарі та непов'язані налаштування у файлі проєкту.

```bash
xec config [command]
xec conf [command]
xec cfg [command]
```

## Читання конфігурації {#read-configuration}

```bash
xec config list
xec config list --path targets
xec config list --output json
xec config get targets.hosts.staging.host
xec config view --defaults
```

`list` зчитує розв'язану конфігурацію. `--path` вибирає вкладене піддерево. `list` також приймає `--json`. `get` вибирає одне значення за допомогою крапкової нотації. `view --defaults` позначає успадковані типові значення у людиночитаному поданні.

## Редагування значень {#edit-values}

```bash
xec config set name example
xec config set vars.REGION eu-west-1
xec config set targets.hosts.staging.port 2222 --json
xec config set vars.FEATURES '["search","reports"]' --json
xec config unset vars.OLD_REGION
```

Значення залишаються рядками, якщо `--json` не розбирає значення JSON. `set` і `unset` приймають `--dry-run`, щоб показати запропоновану зміну без зміни файлу. Редагування оновлює документ проєкту та зберігає успадковану конфігурацію у її початковому джерелі.

```bash
xec config set vars.REGION eu-central-1 --dry-run
xec config --dry-run unset vars.OLD_REGION
```

## Інтерактивне редагування {#interactive-editing}

Запустіть `xec config` у терміналі, щоб переглядати цілі, змінні, завдання, типові налаштування та користувацькі параметри. Інтерактивний редактор використовує запити Kit. Скасування завершує поточне редагування до його збереження.

Інтерактивні команди потребують як термінального введення, так і виведення. CI, перенаправлене введення, `--quiet` та режими машинного виводу потребують явних аргументів для операцій, що їх підтримують.

## Цілі {#targets}

```bash
xec config targets list
xec config targets add
xec config targets edit hosts.staging
xec config targets delete hosts.staging
xec config targets delete hosts.staging --force
```

`add` запитує SSH-хост, контейнер Docker або под Kubernetes та його параметри підключення. `edit` відкриває іменоване визначення. Кваліфікований ідентифікатор вибирає точний запис, наприклад `hosts.staging` або `containers.worker`. Просте ім'я приймається, якщо воно однозначно ідентифікує одне визначення.

`delete` запитує підтвердження. `--force` явно підтверджує видалення іменованого визначення для автоматизації. `add`, `edit` і `delete` підтримують `--dry-run`.

## Змінні {#variables}

```bash
xec config vars list
xec config vars set REGION eu-west-1
xec config vars set EMPTY ''
xec config vars set REGION
xec config vars delete REGION --force
xec config vars import .env.local
xec config vars export .env.export
```

Передавання значення до `vars set` записує це значення безпосередньо, включно з порожнім рядком. Якщо значення не передано, відкривається інтерактивний запит. Імена змінних складаються з великих літер, цифр і символів підкреслення, починаючись із літери або символу підкреслення.

`import` зчитує присвоєння з указаного файлу `.env`. `export` записує поточні змінні до вказаного файлу. Збережені посилання `$secret:` виводяться як коментарі, що скеровують читача до `xec secrets get`.

`vars delete` запитує підтвердження в терміналі, якщо не вказано `--force`. `set`, `delete` і `import` приймають `--dry-run`.

## Завдання {#tasks}

```bash
xec config tasks list
xec config tasks view build
xec config tasks create
xec config tasks validate
xec config tasks delete build --force
```

`view` показує іменоване завдання. `create` відкриває інтерактивний редактор визначень. `validate` перевіряє форми завдань, підтримувані виконавцем. `delete` підтверджує видалення точного іменованого завдання, з `--force` для автоматизації. `create` і `delete` приймають `--dry-run`.

## Типові налаштування {#defaults}

```bash
xec config defaults view
xec config defaults ssh
xec config defaults docker
xec config defaults k8s
xec config defaults commands
```

Чотири редактори записують типові налаштування цілей або команд після успішного проходження повного потоку запитів. Кожен із них приймає `--dry-run`. Звичайні файли можуть залишати типові налаштування неявними. Використовуйте `config set` для явної автоматичної зміни без взаємодії.

Поточна версія коду формує редактор типових налаштувань команд на основі зареєстрованих нативних параметрів і підкоманд. Він більше не пропонує неіснуючі схеми `exec`, `sync` або лише псевдонім `cp`. Невідомі ключі та керуючі параметри рівня виклику відхиляються. Ця зміна новіша за опубліковану версію 0.12.0.

## Валідація та діагностика doctor {#validation-and-doctor}

```bash
xec config validate
xec config doctor --dry-run
xec config doctor
xec config doctor --defaults
```

`validate` завантажує конфігурацію та повідомляє про проблеми зі схемою, цілями та визначеннями завдань. Помилки валідації повертають ненульовий код завершення. `validate --output json` повертає один документ із полями `valid`, `errors` і `warnings`. `doctor --output json` об'єднує внесені зміни та результат валідації в одному документі.

`doctor` нормалізує версію конфігурації та пропонує відсутні метадані проєкту. У поточній версії коду він перевіряє повного запропонованого кандидата перед записом будь-яких виправлень; некоректні параметри нативних команд також блокують запис. `--dry-run` перевіряє та показує такого кандидата без збереження. `--defaults` додає спільну базу (`version: '1.0'` і локальну ціль), а не дублює інвентар усіх типових параметрів CLI чи адаптерів.

Ці виправлення валідації та типових налаштувань новіші за npm 0.12.0. У тій версії переглядайте запропоновані зміни та запускайте явну валідацію після редагування. Метадані є необов'язковими, а ціль Kubernetes може коректно вибирати поди за міткою без явного імені пода.

## Довіра до конфігурації {#configuration-trust}

Конфігурація, що містить підстановку команд, може виконувати код під час завантаження. Схвалення прив'язується до переглянутого вмісту файлу.

```bash
xec config trust
xec config trust --list
xec config trust --revoke
```

`trust` знаходить найближчий файл `.xec/config.yaml` або `.xec/config.yml` без завантаження його команд, а потім запитує підтвердження. `--list` показує наявні схвалення. `--revoke` відкликає схвалення для вибраної конфігурації проєкту.

## Пов'язані посібники {#related-guides}

- [Файли конфігурації](../../configuration/config-file.md)
- [Валідація конфігурації](../../configuration/advanced/validation.md)
- [Inspect](./inspect.md)
- [Secrets](./secrets.md)
