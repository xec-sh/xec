---
sidebar_position: 2
sidebar_label: "Быстрый старт"
title: "Быстрый старт"
description: "Запуск скрипта, определение задачи, проверка конфигурации и выбор цели"
slug: "/ru/docs/introduction/quick-start"
locale: "ru"
canonicalId: "introduction/quick-start"
canonicalSha256: "1afbd2f5f3c82993"
---

# Быстрый старт {#quick-start}

Используйте Node.js 22.18.0 или новее. Если вам нужна одна существующая команда, установите Xec и переходите сразу к [примеру задачи](#project-configuration). Приведённый ниже скрипт показывает, как прочитать аргумент и обработать вывод команды.

## Установка в проект {#installation}

Настройте [реестр проекта](./installation.md#project-installation) для npm или pnpm 12. Для публичной установки токен не требуется. Выполняйте команды npm в каталоге, содержащем `package.json`.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
```

Закоммитьте настройки реестра проекта, манифест и lock-файл. В примерах ниже для запуска локального CLI используется `npx xec`. При работе с pnpm используйте `pnpm exec xec`.

## Запуск скрипта {#execute-a-script}

Создайте `inspect.ts`:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const label = args[0] ?? 'local';
const version = await $`node --version`.text();
console.log({ label, version });
```

```bash
npx xec run inspect.ts workstation
```

Xec предоставляет `$`, `args` и другие документированные глобальные объекты скриптов. Ссылка на типы помогает редактору понимать их; сама по себе она не запускает Xec. Если же вы выполняете код внутри существующего приложения, импортируйте `$` из `@xec-sh/core` явно.

Используйте TypeScript, когда рабочему процессу требуются разбор данных, типизированные входные параметры, ветвление или `try`/`finally`. Файл, загруженный Xec, выполняется с привилегиями процесса CLI; он не изолирован в песочнице.

## Именование повторяющейся работы {#project-configuration}

Создайте `.xec/config.yaml`:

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

`check-node`, `greet` и `check` принадлежат этому проекту. `xec run` — встроенная команда, которая их запускает. Приветствие передаётся через переменную окружения, а не становится частью команды оболочки. Xec 0.13.10 также пропускает поддерживаемые подстановки команд в YAML через экранирование аргументов Core. Храните созданную конфигурацию как доверенную: её литеральные команды и скрипты являются исполняемым кодом.

## Выбор цели {#working-with-different-environments}

Для существующего SSH-сервера расширьте ту же конфигурацию:

```yaml
targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      hostKeyChecking: strict
```

Проверьте и запишите ключ хоста сервера с помощью вашей процедуры доверия SSH, прежде чем включать строгий режим. Затем выполните:

```bash
npx xec inspect targets
npx xec on hosts.build "node --version"
```

Для существующего контейнера Docker или пода Kubernetes соответствующие встроенные вызовы выглядят так:

```bash
npx xec in containers.app "node --version"
npx xec in pods.api "node --version"
```

Эти две последние команды требуют соответствующих определений целей и запущенных ресурсов. Xec не создаёт приложение и не устанавливает Node на целевом узле только потому, что его имя указано в командной строке.

## Явная обработка результатов {#error-handling}

В скрипте Xec:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const result = await $`node -e "process.exit(3)"`.nothrow();
if (!result.ok) {
  console.error(`The check exited with ${result.exitCode}`);
}
```

По умолчанию команды отклоняются при ненулевом коде завершения. `.nothrow()` позволяет изучить результат завершившейся команды; сбои транспорта и неопределённость удалённого завершения по-прежнему требуют отдельной обработки. Не повторяйте команду, изменяющую состояние, только из-за того, что вызывающая сторона потеряла её ответ.

## Развитие интерфейса проекта {#creating-custom-commands}

Выбирайте [динамические команды](../commands/custom/creating-commands.md), когда операторам нужны структурированные опции, контекстная справка или подтверждение. Храните реализацию в переиспользуемых функциях и используйте [пайплайны Ops](../ops/pipeline.md), когда шагам нужен явный граф зависимостей. Ни то, ни другое не требует альтернативного запуска оболочки.

Флаг `--dry-run` зависит от выбранной команды. В 0.13.10 предпросмотр скриптов и задач не запускает программу. Конфигурация, требующая вычисляемых значений, во время предпросмотра отклоняется. Предпросмотр не может доказать наличие соединения, работоспособность сервиса или итоговый результат; см. [контракт `run`](../commands/built-in/run.md).

## См. также {#see-also}

- [Ваша первая автоматизация](../guides/automation/first-automation.md) запускает автоматический тест каталога.
- [Проектирование рабочего процесса проекта](../guides/automation/workflow-design.md) добавляет проверку Ops с типизированной опцией.
- [Базовые концепции](./core-concepts.md): выполнение, цели и владение ресурсами.
- [Конфигурация](../configuration/overview.md): файлы, профили и переменные.
- [Задачи](../configuration/tasks/overview.md): поддерживаемое поведение задач и ограничения.
- [Справочник `run`](../commands/built-in/run.md): аргументы и режимы выполнения.
