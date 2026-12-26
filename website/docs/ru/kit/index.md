---
title: "Библиотека Kit"
description: "Интерактивные запросы, спиннеры, таблицы и цвета для консольных приложений"
slug: "/ru/docs/kit"
locale: "ru"
canonicalId: "kit/index"
canonicalSha256: "0d6d1eff3673bdf5"
---

# Библиотека Kit {#kit-library}

`@xec-sh/kit` обеспечивает терминальный интерфейс Xec CLI и работает как самостоятельная библиотека для интерактивных запросов (prompts), спиннеров, индикаторов прогресса, таблиц и цветов. Поддерживаются Node.js 20+ и Bun 1.2+. В Kit 0.13 нет внешних зависимостей времени выполнения — управление терминалом и цвета используют собственный ANSI-модуль Kit.

Настройте [реестр проекта](../introduction/installation.md#project-installation) для npm.

```bash
npm install --save-exact @xec-sh/kit@0.13.10
```

Ядро интерактивных запросов адаптировано из [Clack](https://github.com/bombshell-dev/clack) (MIT).

## Полный сценарий диалога {#a-complete-prompt-flow}

```typescript
import { intro, outro, text, select, confirm, isCancel } from '@xec-sh/kit';

async function configure() {
  intro('create-app');
  const name = await text({ message: 'Project name?' });
  if (isCancel(name)) return;

  const template = await select({
    message: 'Pick a template',
    options: [
      { value: 'ts', label: 'TypeScript' },
      { value: 'js', label: 'JavaScript' },
    ],
  });
  if (isCancel(template)) return;

  const approved = await confirm({ message: 'Use these settings?' });
  if (approved !== true) return;
  outro(`${name} uses ${template}`);
}

await configure();
```

## Что где находится {#what-is-where}

| Область | Экспорты | Страница |
|------|---------|------|
| Запросы ввода | `text`, `multiline`, `confirm`, `password`, `select`, `multiselect`, `groupMultiselect`, `autocomplete`, `autocompleteMultiselect`, `selectKey`, `date`, `path`, `group`, `isCancel`, `CANCEL_SYMBOL` | [Запросы ввода](./prompts.md) |
| Компоненты вывода | `log`, `note`, `box`, `spinner`, `progress`, `tasks`, `taskLog`, `intro`, `outro`, `cancel`, `stream` | [Компоненты](./components.md) |
| Таблицы | `table`, `interactiveTable`, `exportToCSV` и другие экспортёры | [Таблицы](./table.md) |
| Цвета и темы | `prism`, `settings`, `updateSettings`, `DEFAULT_THEME`, `isAccessible` | [Цвета и темизация](./theming.md) |

## Принципы проектирования {#design-rules}

- **Любой запрос можно отменить.** Ctrl-C, Escape и прерванный `AbortSignal` возвращают `CANCEL_SYMBOL`. Функция `isCancel` сужает тип результата перед использованием. Отмена в `group` останавливает оставшиеся запросы.
- **Одна тема, семь ролей.** Компоненты никогда не задают цвета жёстко — они берут их из темы (`accent`, `activity`, `success`, `warning`, `error`, `info`, `muted`), которую можно полностью переопределить одним вызовом `updateSettings`. См. [Цвета и темизация](./theming.md).
- **Unicode с откатом к ASCII.** Символы, кадры спиннера и рамки автоматически упрощаются в терминалах без поддержки Unicode.
- **Единый режим доступности (accessible output).** Опции конкретного вызова, глобальные настройки и переменная `ACCESSIBLE` включают построчный режим добавления (append-only) для запросов и индикаторов.
- **Подключаемая валидация.** Запросы принимают обычную функцию или любой валидатор стандарта [Standard Schema](https://standardschema.dev) с синхронными или асинхронными результатами. См. [Запросы ввода](./prompts.md#validation).

## Использование в скриптах Xec {#use-in-xec-scripts}

В скриптах Xec библиотека доступна без отдельной установки — через глобальный объект `kit` и модуль `prism` для работы с цветами:

```typescript
// deploy.ts — run with: xec deploy.ts
const env = await kit.select({
  message: 'Deploy where?',
  options: [{ value: 'staging' }, { value: 'production' }],
});
```

## Запуск галереи компонентов {#run-the-component-gallery}

Каждый пример Kit можно запустить через Bun из корня репозитория без сборки пакета:

```bash
bun packages/kit/examples/01-text.ts
bun packages/kit/examples/15-interactive-table.ts
bun packages/kit/examples/20-full-app.ts
ACCESSIBLE=1 NO_COLOR=1 bun packages/kit/examples/17-stream.ts
```

[Галерея из 21 примера](https://github.com/xec-sh/xec/tree/main/packages/kit/examples) охватывает запросы ввода, валидацию, автодополнение, таблицы, потоковый вывод, темы и отмену операций. Примеры в рабочем пространстве импортируют публичную точку входа исходников; установленные приложения импортируют `@xec-sh/kit`. Примеры хранят состояние в памяти, используют синтетические значения и не разворачивают инфраструктуру.

Утилита для работы с цветами терминала в Kit называется `prism`. Она не связана с React-системой дизайна Omnitron Prism, используемой для отрисовки этого сайта документации.

## См. также {#see-also}

- [Запросы ввода](./prompts.md)
- [Компоненты](./components.md)
- [Таблицы](./table.md)
- [Цвета и темизация](./theming.md)
