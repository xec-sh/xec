---
title: "Запити (Prompts)"
description: "Текстові запити, вибір, підтвердження та вибір дати з валідацією і скасуванням"
slug: "/uk/docs/kit/prompts"
locale: "uk"
canonicalId: "kit/prompts"
canonicalSha256: "45e4702b9c5b8fdf"
---

# Запити (Prompts) {#prompts}

Кожен запит повертає проміс. Ctrl-C, Escape та перерваний `signal` завершують його значенням `CANCEL_SYMBOL`. Перевіряйте результат за допомогою `isCancel` перед використанням значення. Помилки рендерингу, функцій зворотного виклику або потоків відхиляють проміс після очищення термінала.

```typescript
import { text, isCancel } from '@xec-sh/kit';

const name = await text({ message: 'What is your name?' });
if (isCancel(name)) process.exit(0);
```

## text {#text}

Однорядкове введення.

```typescript
import { text } from '@xec-sh/kit';

const name = await text({
  message: 'Project name?',
  placeholder: 'my-app',        // shown dimmed while empty
  initialValue: 'demo',         // pre-filled, editable
  defaultValue: 'fallback',     // used when submitted empty
});
```

Параметри: `message` (обов'язковий), `placeholder`, `initialValue`, `defaultValue`, `validate`.

## multiline {#multiline}

Багаторядкове введення. `Enter` вставляє новий рядок; подвійне натискання `Enter` наприкінці введення надсилає форму.

```typescript
import { multiline } from '@xec-sh/kit';

const description = await multiline({
  message: 'Describe the change',
  placeholder: 'What, and why',
});
```

За `showSubmit: true` під редактором відображається кнопка `[ submit ]`: `Tab` переводить на неї фокус, `Enter` на кнопці надсилає введення, а `Enter` усередині редактора завжди вставляє новий рядок.

Параметри: усе, що приймає `text`, а також `showSubmit` (за замовчуванням `false`).

## confirm {#confirm}

Перемикач «так/ні» за допомогою клавіш зі стрілками або `y`/`n`.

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

Масковане введення.

```typescript
import { password } from '@xec-sh/kit';

const secret = await password({ message: 'Enter token:', mask: '*' });
```

## select {#select}

Одиничний вибір зі списку.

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

Параметри приймають масиви лише для читання та зберігають літеральні типи значень. Рядок, число або булеве значення може використовувати саме значення як підпис. Об'єкти потребують явного `label`. Узагальнені допоміжні функції завжди можуть передавати `{ value, label }`. Вимкнені варіанти виключені з вибору та переміщення курсора. `maxItems` обмежує видиме вікно. `initialValue` попередньо вибирає доступний варіант. `showInstructions: false` приховує нижній колонтитул із підказками клавіатури.

## multiselect {#multiselect}

Множинний вибір; `Space` перемикає, `Enter` підтверджує.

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

Множинний вибір із варіантами під заголовками груп; вибір заголовка вибирає всю групу.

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

Вибір із фіксованого списку варіантів із фільтрацією під час набору тексту.

```typescript
import { autocomplete } from '@xec-sh/kit';

const pkg = await autocomplete({
  message: 'Search packages',
  options: [{ value: 'react' }, { value: 'vue' }, { value: 'svelte' }],
  filter: (search, option) => option.value.includes(search),  // optional; label/hint/value by default
});
```

`autocompleteMultiselect` забезпечує такий самий пошук із множинним вибором. `autocomplete({ completeOnTab: true, ... })` копіює сфокусований варіант у поле пошуку після натискання Tab. Публічний запит `path` умикає доповнення за замовчуванням. Нуль, `false` та порожній рядок залишаються коректними значеннями варіантів.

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

Вводьте шлях, щоб звузити вибір, використовуйте Tab для доповнення сфокусованого елемента й Enter для підтвердження.

## selectKey {#selectkey}

Відповідь одним натисканням клавіші — `value` варіанта відповідає клавіші.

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

Вибір дати; клавіші зі стрілками перемикають між днем, місяцем і роком.

```typescript
import { date } from '@xec-sh/kit';

const when = await date({
  message: 'Pick a date',
  minDate: new Date(),
});
```

Параметри: `format`, `initialValue`, `defaultValue`, `minDate`, `maxDate`, `validate`. Назви місяців і повідомлення про діапазони локалізуються через `updateSettings({ date: { ... } })`.

## group {#group}

Послідовно запускає кілька запитів і збирає відповіді в один об'єкт. Кожен елемент отримує попередні `results`.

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

Скасування зупиняє групу до виконання наступних запитів. `onCancel` отримує частково заповнені `results` і точний символ скасування як `reason`. Група очікує на асинхронний зворотний виклик, після чого повертає `CANCEL_SYMBOL`. Завершенням процесу керує сторона виклику.

## Валідація {#validation}

`text`, `multiline`, `password` і `date` приймають параметр `validate`: або функцію, що повертає `string`/`Error` із помилкою (або `undefined` для прийняття), або валідатор [Standard Schema](https://standardschema.dev), такий як Zod, Valibot або ArkType.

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

Валідація запускається під час надсилання та підтримує асинхронні зворотні виклики й схеми. Запит відображає `settings.messages.validating` під час очікування результату. Скасування залишається доступним, а запізнілий результат не може знову відкрити вже завершений запит.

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

## Скасування {#cancellation}

Кожен запит завершується експортованим значенням `CANCEL_SYMBOL`, коли користувач скасовує введення. `isCancel` є захисником типу (type guard):

```typescript
import { text, isCancel } from '@xec-sh/kit';

const value = await text({ message: 'Name?' });
if (isCancel(value)) {
  // value has the exact type typeof CANCEL_SYMBOL
  process.exit(0);
}
// value is string here
```

Запити приймають `AbortSignal` через `signal` і власні потоки `input`/`output`. Режим термінала, видимість курсора та власні слухачі відновлюються на кожному шляху завершення. Сигнал, уже перерваний до виклику, одразу повертає скасування без захоплення керування терміналом.

## Доступне виведення {#accessible-output}

`accessible: true` рендерить оновлення запиту в режимі дописування (append-only). Це прибирає керуючі послідовності термінала та зберігає звичайний текст для засобів читання з екрана й транскриптів. Той самий механізм визначення використовують запити, індикатори, журнали та потоки.

```typescript
import { text, isAccessible, updateSettings } from '@xec-sh/kit';

updateSettings({ accessible: true });
const name = await text({ message: 'Name?', accessible: isAccessible() });
```

Параметр конкретного виклику має вищий пріоритет за глобальні налаштування, за якими йде змінна середовища `ACCESSIBLE`. Явне `false` вимикає цю перевагу. Порожні значення, `0` та `false` у змінній середовища трактуються як вимкнені. Інтерактивні запити все одно потребують введення. Застосунки командного рядка мають обирати явний неінтерактивний шлях для CI та конвеєрів.

## Клавіатура {#keyboard}

Клавіші зі стрілками здійснюють навігацію; `h`/`j`/`k`/`l` всюди працюють як псевдоніми vim, а `Escape` скасовує. Додаткові псевдоніми реєструються через `updateSettings({ aliases: { w: 'up' } })` — див. [Кольори та теми](./theming.md#global-settings).

## Дивіться також {#see-also}

- [Компоненти](./components.md) — спінери, індикатори перебігу, примітки
- [Таблиці](./table.md) — статичні та інтерактивні таблиці
- [Кольори та теми](./theming.md) — перевизначення стилів усіх запитів одразу
