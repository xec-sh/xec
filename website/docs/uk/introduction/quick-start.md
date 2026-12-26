---
sidebar_position: 2
sidebar_label: "Швидкий старт"
title: "Швидкий старт"
description: "Запуск скрипту, визначення завдання, перегляд конфігурації та вибір цілі"
slug: "/uk/docs/introduction/quick-start"
locale: "uk"
canonicalId: "introduction/quick-start"
canonicalSha256: "1afbd2f5f3c82993"
---

# Швидкий старт {#quick-start}

Використовуйте Node.js 22.18.0 або новішу версію. Якщо потрібно виконати одну наявну команду, встановіть Xec і
перейдіть одразу до [прикладу завдання](#project-configuration). Скрипт нижче
показує, як зчитати аргумент та обробити вивід команди.

## Встановлення у вашому проєкті {#installation}

Налаштуйте [реєстр проєкту](./installation.md#project-installation) для npm
або pnpm 12. Публічне встановлення не потребує токена. Запускайте команди npm у
каталозі, що містить `package.json`.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
```

Закомітьте налаштування реєстру проєкту, маніфест і lockfile. У прикладах
нижче використовується `npx xec` для запуску локального CLI. У pnpm використовуйте `pnpm exec xec`.

## Запуск скрипту {#execute-a-script}

Створіть `inspect.ts`:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const label = args[0] ?? 'local';
const version = await $`node --version`.text();
console.log({ label, version });
```

```bash
npx xec run inspect.ts workstation
```

Xec надає `$`, `args` та інші задокументовані глобальні об'єкти скрипту. Посилання на типи
допомагає редактору розуміти їх; воно не запускає Xec. Якщо натомість ви запускаєте код усередині
наявного застосунку, імпортуйте `$` із `@xec-sh/core` явно.

Використовуйте TypeScript, коли робочому процесу потрібні розбір даних, типізовані вхідні параметри, розгалуження або
`try`/`finally`. Файл, завантажений Xec, виконується з привілеями процесу CLI;
він не ізольований у пісочниці.

## Надання назви повторюваній роботі {#project-configuration}

Створіть `.xec/config.yaml`:

```yaml
version: "1.0"
name: first-xec-project

tasks:
  check-node:
    description: Report the local Node.js version
    command: node --version

  greet:
    description: Greet a named operator
    params:
      - name: name
        type: string
        default: engineer
    env:
      GREETING: "Hello, ${params.name}"
    command: node -e "console.log(process.env.GREETING)"

  check:
    description: Run the project checks in order
    steps:
      - name: Node version
        task: check-node
      - name: Greeting
        task: greet
```

```bash
npx xec inspect tasks
npx xec inspect tasks check --explain
npx xec run check
npx xec run greet -p name=Ada
```

`check-node`, `greet` і `check` належать цьому проєкту. `xec run` — це вбудована команда,
яка їх запускає. Привітання передається через змінну середовища, а не
стає частиною команди оболонки. Xec 0.13.10 також передає підтримувані підстановки команд YAML
через екранування аргументів у Core. Зберігайте авторську
конфігурацію довіреною: її буквальні команди та скрипти є виконуваним кодом.

## Вибір цілі {#working-with-different-environments}

Для наявного SSH-сервера доповніть ту саму конфігурацію таким чином:

```yaml
targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      hostKeyChecking: strict
```

Перевірте й зафіксуйте ключ хоста сервера за вашою процедурою довіри SSH перед
використанням строгого режиму. Потім виконайте:

```bash
npx xec inspect targets
npx xec on hosts.build "node --version"
```

Для наявного контейнера Docker або пода Kubernetes відповідними вбудованими командами
будуть:

```bash
npx xec in containers.app "node --version"
npx xec in pods.api "node --version"
```

Останні дві команди вимагають відповідних визначень цілей і запущених
ресурсів. Xec не створює застосунок і не встановлює Node у цілі лише тому,
що її назва з'явилася в командному рядку.

## Явна обробка результатів {#error-handling}

У скрипті Xec:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const result = await $`node -e "process.exit(3)"`.nothrow();
if (!result.ok) {
  console.error(`The check exited with ${result.exitCode}`);
}
```

За замовчуванням команди відхиляються при ненульовому коді виходу. `.nothrow()` дозволяє перевірити
результат завершеної команди; збої транспорту та невизначене віддалене завершення
все одно вимагають окремої обробки. Не повторюйте команду, що змінює стан, лише
через те, що викликач втратив її відповідь.

## Розширення інтерфейсу проєкту {#creating-custom-commands}

Обирайте [динамічні команди](../commands/custom/creating-commands.md), коли операторам
потрібні структуровані параметри, контекстна довідка чи підтвердження. Тримайте реалізацію
у функціях для повторного використання та застосовуйте [конвеєри Ops](../ops/pipeline.md), коли крокам
потрібен явний граф залежностей. Жоден із підходів не потребує альтернативного запускача оболонки.

`--dry-run` залежить від вибраної команди. У версії 0.13.10 попередні перегляди скриптів і завдань
не виконують програму. Конфігурація, що вимагає обчислення виконуваних значень,
відхиляється під час попереднього перегляду. Попередній перегляд не може довести наявність з'єднання, справність
сервісу або остаточний результат; див. [контракт `run`](../commands/built-in/run.md).

## Див. також {#see-also}

- [Ваша перша автоматизація](../guides/automation/first-automation.md) запускає автоматичний тест каталогу.
- [Проєктування робочого процесу проєкту](../guides/automation/workflow-design.md) додає перевірку Ops із типізованим параметром.
- [Основні концепції](./core-concepts.md): виконання, цілі та володіння.
- [Конфігурація](../configuration/overview.md): файли, профілі та змінні.
- [Завдання](../configuration/tasks/overview.md): підтримувана поведінка завдань та обмеження.
- [Довідник `run`](../commands/built-in/run.md): аргументи та режими виконання.
