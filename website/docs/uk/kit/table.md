---
title: "Таблиці"
description: "Рендеринг статичних таблиць, інтерактивна навігація із сортуванням і фільтрацією, експорт даних"
slug: "/uk/docs/kit/table"
locale: "uk"
canonicalId: "kit/table"
canonicalSha256: "83cdba564a02b1fe"
---

# Таблиці {#tables}

`table` рендерить дані один раз. `interactiveTable` додає навігацію з клавіатури, вибір, сортування, фільтрацію та редагування.

## Статична таблиця {#static-table}

```typescript
import { table } from '@xec-sh/kit';

table({
  data: [
    { name: 'api', status: 'running' },
    { name: 'web', status: 'stopped' },
  ],
  columns: [
    { key: 'name', header: 'Name' },
    { key: 'status', header: 'Status' },
  ],
});
```

### Стовпці {#columns}

Стовпець — це `{ key, header }` плюс:

- `width` — додатне ціле число, `'auto'` або `'content'`
- `align` — `'left'` (за замовчуванням), `'center'`, `'right'`
- `format: (value, row) => string` — форматування значення комірки
- `style: (text, value, row) => string` — розфарбовування відрендерованого тексту (повертайте ANSI-рядок, наприклад через `prism`)
- `ellipsis` — показ `...` у разі обрізання
- `priority` — вищі значення довше утримують стовпець видимим за вузького виведення

```typescript
import { table, prism } from '@xec-sh/kit';

table({
  data: [
    { name: 'api', status: 'running', memory: 128.5 },
    { name: 'web', status: 'stopped', memory: 0 },
  ],
  columns: [
    { key: 'name', header: 'Service' },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      style: (text, value) => (value === 'running' ? prism.green(text) : prism.red(text)),
    },
    { key: 'memory', header: 'MB', align: 'right', format: (v) => v.toFixed(1) },
  ],
});
```

### Параметри таблиці {#table-options}

- `borders` — `'single'` (за замовчуванням), `'double'`, `'rounded'`, `'ascii'`, `'none'`
- `width` — `'full'` (за замовчуванням, ширина термінала), `'auto'` (за вмістом) або дріб більший за 0 і не більший за 1
- `compact` — прибрати горизонтальні відступи комірок
- `showHeader` (за замовчуванням `true`), `showRowNumbers`, `alternateRows`
- `wordWrap` — `'truncate'` (за замовчуванням) або `'wrap'`
- `alignment` — вирівнювання за замовчуванням для всіх стовпців
- `maxHeight` — обмеження кількості відрендерованих рядків
- `headerStyle` / `cellStyle` — функції стилізації, що застосовуються до всієї таблиці
- `footer` — рядок або `{ text, columns }` із нижніми колонтитулами для окремих стовпців; функції отримують дані

Ключі стовпців мають бути унікальними. Звичайні заголовки та значення очищуються від керуючих послідовностей термінала. Зворотні виклики форматування й стилізації надають довірений вигляд для відображення. Експорт зберігає вихідні дані.

Коли стовпці перевищують ширину виведення, таблиця повідомляє, скільки з них приховано. Інтерактивні таблиці утримують сфокусований стовпець видимим під час переміщення вліво або вправо. Зміна розміру перераховує макет. `width: 'auto'` рендерить усі стовпці за шириною їхнього вмісту.

## Інтерактивна таблиця {#interactive-table}

`interactiveTable` приймає ті самі дані та стовпці, рендерить живе подання й завершується вибраними рядками — або символом скасування:

```typescript
import { interactiveTable, isCancel } from '@xec-sh/kit';

const picked = await interactiveTable({
  data: [
    { id: 1, name: 'Ada', role: 'developer' },
    { id: 2, name: 'Sam', role: 'operator' },
  ],
  columns: [
    { key: 'id', header: 'ID', width: 5 },
    { key: 'name', header: 'Name', sortable: true },
    { key: 'role', header: 'Role' },
  ],
  selectable: 'multiple',   // 'none' | 'single' | 'multiple'
  sortable: true,
  filterable: true,
});

if (isCancel(picked)) process.exit(0);
console.log(`Selected ${picked.length} rows`);
```

### Параметри {#options}

- `selectable` — `'none'` (за замовчуванням), `'single'`, `'multiple'`; `initialSelection` попередньо вибирає ті самі об'єкти рядків, що передані в `data`
- `sortable` — увімкнути сортування; `initialSort: { key, direction }` запускає таблицю відсортованою; `sortable: false` на окремому стовпці вимикає сортування для нього
- `filterable` — увімкнути рядок фільтрації; `filterPlaceholder`, `filterColumns` (ключі для пошуку) або `customFilter: (row, query) => boolean`
- `pageSize` — кількість видимих рядків на сторінці (за замовчуванням 10)
- `message` — заголовок у стилі запиту над таблицею
- Зворотні виклики: `onSelect(rows)`, `onNavigate(row, index)`, `onSort(key, direction)`, `onFilter(query)`
- `validate` — синхронний або асинхронний зворотний виклик чи Standard Schema. Повернене повідомлення залишає таблицю відкритою. Скасування також працює під час очікування валідації.

### Клавіші {#keys}

| Клавіша | Дія |
|-----|--------|
| `↑` / `↓` (або `k` / `j`) | Переміщення між рядками |
| `PageUp` / `PageDown`, `Home` / `End` | Посторінкова навігація та перехід на початок/кінець |
| `Space` | Перемкнути вибір сфокусованого рядка |
| `Ctrl+A` | Вибрати все (`selectable: 'multiple'`) |
| `←` / `→` | Сфокусувати стовпець, зокрема приховані через вузьку область перегляду |
| `s` | Циклічно перемикати сортування сфокусованого стовпця: за зростанням, за спаданням і вимкнено |
| `e` | Редагувати сфокусовану комірку |
| `Ctrl+U` | Очистити вибір або очистити активний фільтр / поле редактора |
| `/` або `Ctrl+F` | Увійти в режим фільтрації; вводьте текст для фільтрації, `Ctrl+U` очищує, `Escape` виходить |
| `Enter` | Підтвердити вибір |
| `Ctrl+C` / `Escape` | Скасувати — проміс завершується символом скасування |

## Експорт {#export}

Експортери перетворюють `(data, columns, options?)` на рядок:

```typescript
import { exportToCSV, exportToJSON, exportToMarkdown } from '@xec-sh/kit';

const rows = [{ id: 1, name: 'Ada' }, { id: 2, name: 'Sam' }];
const columns = [
  { key: 'id', header: 'ID' },
  { key: 'name', header: 'Name' },
];

exportToCSV(rows, columns);                          // "ID","Name" ...
exportToJSON(rows, columns, { prettyPrint: true });  // array of objects, keyed by column key
exportToMarkdown(rows, columns);                     // | ID | Name | ...
```

Доступні функції: `exportToCSV`, `exportToTSV`, `exportToJSON`, `exportToHTML`, `exportToMarkdown`, `exportToText`. Текстові формати застосовують функції `format` стовпців; JSON експортує сирі значення. `options.columns` обмежує експорт підмножиною ключів стовпців.

## Редагування {#editing}

`editable: true` відкриває редактор комірки на місці. `editableColumns` обмежує, які стовпці приймають зміни, `validateEdit` відхиляє значення з повідомленням, яке рендериться як будь-яка помилка запиту, а `onEdit` спрацьовує після фіксації зміни:

```typescript
import { interactiveTable } from '@xec-sh/kit';

const data = [{ id: 1, name: 'Ada' }];
const columns = [{ key: 'id', header: 'ID' }, { key: 'name', header: 'Name' }];
const changes: { id: number; column: string; oldValue: unknown; newValue: unknown }[] = [];

const rows = await interactiveTable({
  data,
  columns,
  editable: true,
  editableColumns: ['name'],
  validateEdit: (row, column, value) =>
    String(value).trim() === '' ? 'Cannot be empty' : undefined,
  onEdit: (row, column, oldValue, newValue) => {
    changes.push({ id: row.id, column, oldValue, newValue });
  },
});
```

Escape виходить із редактора без збереження. Enter зберігає зміну. Числові та булеві комірки відхиляють некоректні значення. Успішне редагування синхронно оновлює вибір, сортування та фільтрацію й утримує фокус на відредагованому рядку, доки він залишається видимим.

## Великі дані {#large-data}

Рендерер малює видиме вікно рядків. Фільтрація та сортування працюють з усіма завантаженими рядками. Для даних, що надходять пакетами, `loadMore` викликається, коли навігація наближається до кінця завантаженого масиву, поки `hasMore` є `true`; лічильник рядків показує `N+`, доки можуть існувати наступні дані. Повернення порожнього пакета позначає кінець. Цей приклад використовує дві сторінки в пам'яті; застосунок може завантажувати наступний пакет усередині `loadMore`.

```typescript
import { interactiveTable } from '@xec-sh/kit';

const pages = [
  [{ id: 1, name: 'api' }],
  [{ id: 2, name: 'web' }],
];
let page = 1;

await interactiveTable({
  data: pages[0],
  columns: [{ key: 'id', header: 'ID' }, { key: 'name', header: 'Name' }],
  hasMore: true,
  loadMore: async signal => {
    signal.throwIfAborted();
    return pages[page++] ?? [];
  },
});
```

Передавайте наданий сигнал у мережеві запити. Він переривається, коли запит завершується, скасовується або зазнає збою. Запізнілі результати ігноруються. Помилки завантажувача залишаються видимими, і наступна навігація може повторити спробу завантаження.

`streamToArray` звільняє свій reader і скасовує джерело в разі дострокової зупинки. `asyncIterableToArray` закриває ітератор і відстежує скасування між yield. Передавайте той самий сигнал асинхронному виробнику, щоб незавершені операції вводу-виводу могли зупинитися. `loadChunked` просувається на фактичну довжину сторінки. `batchAsync` обмежує конкурентність, зупиняє допуск нових операцій у разі збою та очікує на вже допущені операції перед відхиленням.

## Безпека експорту {#export-safety}

Експорт у CSV та TSV приймає `escapeFormulas: true`, що додає префікс до значень, які починаються з `=`, `+`, `-` або `@`, щоб табличний редактор не виконував їх як формули. За замовчуванням параметр вимкнений — експортер не має мовчки змінювати дані — але його варто вмикати щоразу, коли рядки містять недовірені дані.

## Дивіться також {#see-also}

- [Компоненти](./components.md)
- [Кольори та теми](./theming.md)
