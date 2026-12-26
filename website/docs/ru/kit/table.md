---
title: "Таблицы"
description: "Отрисовка статических таблиц, интерактивная навигация с сортировкой и фильтрацией, экспорт данных"
slug: "/ru/docs/kit/table"
locale: "ru"
canonicalId: "kit/table"
canonicalSha256: "83cdba564a02b1fe"
---

# Таблицы {#tables}

`table` отрисовывает данные один раз. `interactiveTable` добавляет навигацию с клавиатуры, выбор строк, сортировку, фильтрацию и редактирование.

## Статическая таблица {#static-table}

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

### Колонки {#columns}

Колонка описывается объектом `{ key, header }` и дополнительными полями:

- `width` — положительное целое число, `'auto'` или `'content'`
- `align` — `'left'` (по умолчанию), `'center'`, `'right'`
- `format: (value, row) => string` — форматирование значения ячейки
- `style: (text, value, row) => string` — раскрашивание отформатированного текста (возвращает ANSI-строку, например через `prism`)
- `ellipsis` — отображение `...` при обрезке
- `priority` — более высокие значения дольше сохраняют колонку видимой при узком выводе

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

### Параметры таблицы {#table-options}

- `borders` — `'single'` (по умолчанию), `'double'`, `'rounded'`, `'ascii'`, `'none'`
- `width` — `'full'` (по умолчанию, ширина терминала), `'auto'` (по содержимому) или доля больше 0 и не больше 1
- `compact` — убирает горизонтальные отступы в ячейках
- `showHeader` (по умолчанию `true`), `showRowNumbers`, `alternateRows`
- `wordWrap` — `'truncate'` (по умолчанию) или `'wrap'`
- `alignment` — выравнивание по умолчанию для всех колонок
- `maxHeight` — ограничение числа отображаемых строк
- `headerStyle` / `cellStyle` — функции стилизации, применяемые ко всей таблице
- `footer` — строка или `{ text, columns }` с нижними колонтитулами для отдельных колонок; функции получают данные таблицы

Ключи колонок должны быть уникальными. Обычные заголовки и значения очищаются от управляющих последовательностей терминала. Функции форматирования и стилизации предоставляют доверенный отображаемый вывод. Экспорт сохраняет исходные данные.

Когда колонки не помещаются в ширину вывода, таблица сообщает, сколько из них скрыто. Интерактивные таблицы удерживают сфокусированную колонку в видимой области при перемещении влево или вправо. Изменение размера окна пересчитывает макет. `width: 'auto'` отрисовывает все колонки по ширине их содержимого.

## Интерактивная таблица {#interactive-table}

`interactiveTable` принимает те же данные и колонки, отрисовывает живое представление и разрешает промис выбранными строками — либо символом отмены:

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

### Параметры {#options}

- `selectable` — `'none'` (по умолчанию), `'single'`, `'multiple'`; `initialSelection` предварительно выбирает те же объекты строк, которые переданы в `data`
- `sortable` — включает сортировку; `initialSort: { key, direction }` задаёт начальную сортировку; `sortable: false` на отдельной колонке исключает её из сортировки
- `filterable` — включает строку фильтрации; `filterPlaceholder`, `filterColumns` (ключи для поиска) или `customFilter: (row, query) => boolean`
- `pageSize` — число видимых строк на странице (по умолчанию 10)
- `message` — заголовок в стиле запроса над таблицей
- Обратные вызовы: `onSelect(rows)`, `onNavigate(row, index)`, `onSort(key, direction)`, `onFilter(query)`
- `validate` — синхронный или асинхронный обратный вызов либо Standard Schema. Возвращённое сообщение оставляет таблицу открытой. Отмена также работает во время ожидания валидации.

### Клавиши {#keys}

| Клавиша | Действие |
|-----|--------|
| `↑` / `↓` (или `k` / `j`) | Перемещение между строками |
| `PageUp` / `PageDown`, `Home` / `End` | Постраничная навигация и переход к началу/концу |
| `Space` | Переключение выбора сфокусированной строки |
| `Ctrl+A` | Выбрать все (`selectable: 'multiple'`) |
| `←` / `→` | Фокус на колонке, включая колонки, скрытые при узкой области просмотра |
| `s` | Циклическое переключение сортировки по сфокусированной колонке: по возрастанию, по убыванию и выключено |
| `e` | Редактирование сфокусированной ячейки |
| `Ctrl+U` | Сброс выбора либо очистка активного поля фильтра или редактора |
| `/` или `Ctrl+F` | Вход в режим фильтрации; ввод фильтрует строки, `Ctrl+U` очищает, `Escape` выходит |
| `Enter` | Подтверждение выбора |
| `Ctrl+C` / `Escape` | Отмена — промис разрешается символом отмены |

## Экспорт {#export}

Функции экспорта преобразуют `(data, columns, options?)` в строку:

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

Доступны: `exportToCSV`, `exportToTSV`, `exportToJSON`, `exportToHTML`, `exportToMarkdown`, `exportToText`. Текстовые форматы применяют функции `format` колонок; JSON экспортирует необработанные значения. `options.columns` ограничивает экспорт подмножеством ключей колонок.

## Редактирование {#editing}

`editable: true` открывает встроенный редактор ячейки. `editableColumns` ограничивает набор колонок, доступных для редактирования, `validateEdit` отклоняет значение с выводом сообщения, как в любом запросе, а `onEdit` срабатывает при фиксации изменения:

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

Escape закрывает редактор без сохранения. Enter фиксирует изменение. Числовые и булевы ячейки отклоняют некорректные значения. Успешное редактирование согласованно обновляет выбор, сортировку и фильтрацию, удерживая фокус на отредактированной строке, пока она остаётся видимой.

## Большие данные {#large-data}

Отрисовщик выводит только видимое окно строк. Фильтрация и сортировка работают по всем загруженным строкам. Для данных, поступающих пакетами, при приближении навигации к концу загруженного списка вызывается `loadMore`, пока `hasMore` равно `true`; счётчик строк показывает `N+`, пока могут существовать ещё данные. Возврат пустого пакета отмечает конец данных. В этом примере используются две страницы в памяти; приложение может загружать следующий пакет внутри `loadMore`.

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

Передавайте предоставленный сигнал отмены в сетевые запросы. Он прерывается при завершении, отмене или ошибке запроса. Запоздалые результаты игнорируются. Ошибки загрузчика остаются видимыми, а следующая навигация позволяет повторить загрузку.

`streamToArray` освобождает reader и отменяет источник при досрочной остановке. `asyncIterableToArray` закрывает итератор и отслеживает отмену между вызовами `yield`. Передавайте тот же сигнал в асинхронный источник, чтобы остановить незавершённый ввод-вывод. `loadChunked` продвигается на фактическую длину полученной страницы. `batchAsync` ограничивает конкурентность, прекращает приём новых задач при сбое и дожидается уже запущенных операций перед отклонением промиса.

## Безопасность экспорта {#export-safety}

Экспорт в CSV и TSV поддерживает параметр `escapeFormulas: true`, который добавляет префикс к значениям, начинающимся с `=`, `+`, `-` или `@`, чтобы табличный процессор не выполнил их как формулы. По умолчанию эта опция отключена — экспортёр не должен молча изменять данные — и её стоит включать всякий раз, когда строки содержат недоверенный ввод.

## Смотрите также {#see-also}

- [Компоненты](./components.md)
- [Цвета и темы](./theming.md)
