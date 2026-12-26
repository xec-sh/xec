---
title: "Интерактивные запросы (Prompts)"
description: "Текстовые запросы, списки выбора, подтверждения и ввод даты с валидацией и отменой"
slug: "/ru/docs/kit/prompts"
locale: "ru"
canonicalId: "kit/prompts"
canonicalSha256: "45e4702b9c5b8fdf"
---

# Интерактивные запросы (Prompts) {#prompts}

Каждый запрос возвращает промис. Нажатие Ctrl-C, Escape или прерывание через `signal` разрешает промис значением `CANCEL_SYMBOL`. Проверяйте значение с помощью `isCancel` перед его использованием. Ошибки отрисовки, обратных вызовов или потоков отклоняют промис после очистки состояния терминала.

```typescript
import { text, isCancel } from '@xec-sh/kit';

const name = await text({ message: 'What is your name?' });
if (isCancel(name)) process.exit(0);
```

## text {#text}

Однострочный ввод.

```typescript
import { text } from '@xec-sh/kit';

const name = await text({
  message: 'Project name?',
  placeholder: 'my-app',        // shown dimmed while empty
  initialValue: 'demo',         // pre-filled, editable
  defaultValue: 'fallback',     // used when submitted empty
});
```

Параметры: `message` (обязательный), `placeholder`, `initialValue`, `defaultValue`, `validate`.

## multiline {#multiline}

Многострочный ввод. `Enter` вставляет перенос строки; двойное нажатие `Enter` в конце ввода отправляет результат.

```typescript
import { multiline } from '@xec-sh/kit';

const description = await multiline({
  message: 'Describe the change',
  placeholder: 'What, and why',
});
```

При `showSubmit: true` под редактором отображается кнопка `[ submit ]`: `Tab` переводит на неё фокус, `Enter` на кнопке отправляет форму, а `Enter` внутри редактора всегда вставляет перенос строки.

Параметры: всё то же, что принимает `text`, плюс `showSubmit` (по умолчанию `false`).

## confirm {#confirm}

Переключатель «да/нет» с помощью стрелок или клавиш `y`/`n`.

```typescript
import { confirm } from '@xec-sh/kit';

const ok = await confirm({ message: 'Continue?' });          // boolean
const del = await confirm({
  message: 'Delete everything?',
  active: 'Delete',      // label for true (default "Yes")
  inactive: 'Keep',      // label for false (default "No")
  initialValue: false,
});
```

## password {#password}

Маскированный ввод.

```typescript
import { password } from '@xec-sh/kit';

const secret = await password({ message: 'Enter token:', mask: '*' });
```

## select {#select}

Одиночный выбор из списка.

```typescript
import { select } from '@xec-sh/kit';

const color = await select({
  message: 'Pick a color',
  options: [
    { value: 'red', label: 'Red' },
    { value: 'blue', label: 'Blue', hint: 'recommended' },
    { value: 'green', label: 'Green', disabled: true },
  ],
});
```

Варианты принимают массивы `readonly` и сохраняют литеральные типы значений. Для строки, числа или булева значения меткой может служить само значение. Объекты требуют явного поля `label`. Обобщённые вспомогательные функции всегда могут передавать `{ value, label }`. Отключённые варианты исключаются из отправки и перемещения курсора. `maxItems` ограничивает видимое окно списка. `initialValue` предварительно выбирает доступный вариант. `showInstructions: false` скрывает нижнюю панель с подсказками по клавишам.

## multiselect {#multiselect}

Множественный выбор: `Space` переключает отметку, `Enter` отправляет результат.

```typescript
import { multiselect } from '@xec-sh/kit';

const tools = await multiselect({
  message: 'Select tools',
  options: [{ value: 'git' }, { value: 'docker' }, { value: 'k8s' }],
  required: false,        // allow empty selection
  initialValues: ['git'],
});
```

## groupMultiselect {#groupmultiselect}

Множественный выбор с вариантами под заголовками групп; выбор заголовка выбирает всю группу.

```typescript
import { groupMultiselect } from '@xec-sh/kit';

const features = await groupMultiselect({
  message: 'Enable features',
  options: {
    Frontend: [{ value: 'react' }, { value: 'vue' }],
    Backend: [{ value: 'express' }, { value: 'fastify' }],
  },
});
```

## autocomplete {#autocomplete}

Выбор с фильтрацией по мере ввода из фиксированного списка вариантов.

```typescript
import { autocomplete } from '@xec-sh/kit';

const pkg = await autocomplete({
  message: 'Search packages',
  options: [{ value: 'react' }, { value: 'vue' }, { value: 'svelte' }],
  filter: (search, option) => option.value.includes(search),  // optional; label/hint/value by default
});
```

`autocompleteMultiselect` обеспечивает такой же поиск при множественном выборе. `autocomplete({ completeOnTab: true, ... })` копирует текущий сфокусированный вариант в поле поиска по нажатию Tab. Публичный запрос `path` включает автодополнение по умолчанию. Значения ноль, `false` и пустая строка остаются допустимыми значениями вариантов.

## path {#path}

```typescript
import { path, isCancel } from '@xec-sh/kit';

const directory = await path({
  message: 'Select a directory',
  root: process.cwd(),
  directory: true,
});
if (!isCancel(directory)) console.log(directory);
```

Введите путь для сужения списка вариантов, используйте Tab для подстановки выделенного элемента и Enter для подтверждения.

## selectKey {#selectkey}

Ответ одним нажатием клавиши — свойство `value` варианта задаёт саму клавишу.

```typescript
import { selectKey } from '@xec-sh/kit';

const action = await selectKey({
  message: 'Action?',
  options: [
    { value: 'd', label: 'Deploy' },
    { value: 'r', label: 'Rollback' },
  ],
});
```

## date {#date}

Выбор даты: стрелки переключают между днём, месяцем и годом.

```typescript
import { date } from '@xec-sh/kit';

const when = await date({
  message: 'Pick a date',
  minDate: new Date(),
});
```

Параметры: `format`, `initialValue`, `defaultValue`, `minDate`, `maxDate`, `validate`. Названия месяцев и сообщения о допустимом диапазоне локализуются через `updateSettings({ date: { ... } })`.

## group {#group}

Последовательный запуск нескольких запросов с объединением ответов в один объект. Каждый шаг получает предыдущие `results`.

```typescript
import { group, text, select, cancel, isCancel } from '@xec-sh/kit';

const answers = await group(
  {
    name: () => text({ message: 'Name?' }),
    kind: () => select({ message: 'Kind?', options: [{ value: 'lib' }, { value: 'app' }] }),
    entry: ({ results }) => text({ message: `Entry point for ${results.name}?` }),
  },
  {
    onCancel: ({ results }) => {
      cancel(`Cancelled after ${Object.keys(results).length} answers`);
    },
  }
);
if (!isCancel(answers)) console.log(answers.name, answers.kind, answers.entry);
```

Отмена останавливает группу до запуска последующих запросов. `onCancel` получает частично заполненные `results` и точный символ отмены в качестве `reason`. Группа ожидает завершения асинхронного обратного вызова и затем возвращает `CANCEL_SYMBOL`. Завершение процесса остаётся ответственностью вызывающего кода.

## Валидация {#validation}

`text`, `multiline`, `password` и `date` принимают параметр `validate`: либо функцию, возвращающую ошибку в виде `string`/`Error` (или `undefined` при успешной проверке), либо валидатор [Standard Schema](https://standardschema.dev), такой как Zod, Valibot или ArkType.

```typescript
import { text } from '@xec-sh/kit';
import { z } from 'zod';

// A function
const age = await text({
  message: 'Enter your age:',
  validate(value) {
    if (!value) return 'Please enter a value';
    if (Number.isNaN(Number.parseInt(value, 10))) return 'Please enter a number';
    return undefined;
  },
});

// A schema — the first issue's message is shown
const name = await text({
  message: 'Enter your name (letters only)',
  validate: z.string().regex(/^[a-z]+$/i, 'Name can only contain letters'),
});
```

Валидация запускается при отправке и поддерживает асинхронные функции и схемы. Во время ожидания результата запрос отображает `settings.messages.validating`. Отмена остаётся доступной, а запоздалый результат проверки не может повторно открыть уже завершённый запрос.

```typescript
import { text } from '@xec-sh/kit';
import { stat } from 'node:fs/promises';

const file = await text({
  message: 'Existing file',
  async validate(value) {
    if (!value) return 'Enter a file path';
    try {
      return (await stat(value)).isFile() ? undefined : 'Select a file';
    } catch {
      return 'File is unavailable';
    }
  },
});
```

## Отмена {#cancellation}

При отмене пользователем каждый запрос разрешается экспортируемым символом `CANCEL_SYMBOL`. `isCancel` служит защитником типа:

```typescript
import { text, isCancel } from '@xec-sh/kit';

const value = await text({ message: 'Name?' });
if (isCancel(value)) {
  // value has the exact type typeof CANCEL_SYMBOL
  process.exit(0);
}
// value is string here
```

Запросы принимают `AbortSignal` через `signal` и пользовательские потоки `input`/`output`. Режим терминала, видимость курсора и собственные обработчики восстанавливаются при любом пути завершения. Сигнал, уже прерванный до вызова, немедленно возвращает отмену, не захватывая терминал.

## Доступный вывод {#accessible-output}

`accessible: true` включает вывод обновлений запроса только в режиме добавления строк. Он удаляет управляющие последовательности терминала и сохраняет обычный текст для программ чтения с экрана и стенограмм терминала. Тот же механизм разрешения используется запросами, индикаторами, журналами и потоками.

```typescript
import { text, isAccessible, updateSettings } from '@xec-sh/kit';

updateSettings({ accessible: true });
const name = await text({ message: 'Name?', accessible: isAccessible() });
```

Параметр отдельного вызова имеет приоритет над глобальными настройками, за которыми следует переменная окружения `ACCESSIBLE`. Явное значение `false` отключает эту настройку. Пустое значение, `0` и `false` в переменной окружения считаются отключением. Интерактивные запросы по-прежнему требуют ввода. Консольные приложения должны выбирать явный неинтерактивный путь для CI и конвейеров (pipes).

## Клавиатура {#keyboard}

Навигация осуществляется клавишами со стрелками; клавиши `h`/`j`/`k`/`l` работают везде как псевдонимы в стиле vim, `Escape` отменяет ввод. Дополнительные псевдонимы регистрируются через `updateSettings({ aliases: { w: 'up' } })` — смотрите [Цвета и темы](./theming.md#global-settings).

## Смотрите также {#see-also}

- [Компоненты](./components.md) — спиннеры, прогресс, заметки
- [Таблицы](./table.md) — статические и интерактивные таблицы
- [Цвета и темы](./theming.md) — перенастройка оформления всех запросов сразу
