---
title: "Tabele"
description: "Renderowanie tabel statycznych, interaktywna nawigacja z sortowaniem i filtrowaniem oraz eksport danych"
slug: "/pl/docs/kit/table"
locale: "pl"
canonicalId: "kit/table"
canonicalSha256: "83cdba564a02b1fe"
---

# Tabele {#tables}

`table` renderuje dane jednorazowo. `interactiveTable` dodaje nawigację klawiaturą, zaznaczanie, sortowanie, filtrowanie oraz edycję.

## Tabela statyczna {#static-table}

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

### Kolumny {#columns}

Kolumna to `{ key, header }` oraz dodatkowo:

- `width` — dodatnia liczba całkowita, `'auto'` lub `'content'`
- `align` — `'left'` (domyślnie), `'center'`, `'right'`
- `format: (value, row) => string` — formatowanie wartości komórki
- `style: (text, value, row) => string` — kolorowanie wyrenderowanego tekstu (zwraca ciąg ANSI, np. przez `prism`)
- `ellipsis` — wyświetla `...` po przycięciu
- `priority` — wyższe wartości dłużej utrzymują widoczność kolumny na wąskich wyjściach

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

### Opcje tabeli {#table-options}

- `borders` — `'single'` (domyślnie), `'double'`, `'rounded'`, `'ascii'`, `'none'`
- `width` — `'full'` (domyślnie, szerokość terminala), `'auto'` (dopasowanie do zawartości) lub ułamek większy od 0 i co najwyżej 1
- `compact` — usuwa poziome odstępy w komórkach
- `showHeader` (domyślnie `true`), `showRowNumbers`, `alternateRows`
- `wordWrap` — `'truncate'` (domyślnie) lub `'wrap'`
- `alignment` — domyślne wyrównanie dla wszystkich kolumn
- `maxHeight` — ograniczenie liczby renderowanych wierszy
- `headerStyle` / `cellStyle` — funkcje stylowania stosowane w całej tabeli
- `footer` — ciąg znaków lub `{ text, columns }` ze stopkami dla poszczególnych kolumn; funkcje otrzymują dane

Klucze kolumn muszą być unikalne. Zwykłe nagłówki i wartości są oczyszczane z sekwencji sterujących terminala. Wywołania zwrotne formatujące i stylizujące dostarczają zaufane wyjście wyświetlania. Eksporty zachowują oryginalne dane.

Gdy kolumny przekraczają szerokość wyjścia, tabela informuje, ile z nich zostało ukrytych. Tabele interaktywne utrzymują zaznaczoną kolumnę w widocznym obszarze podczas poruszania się w lewo lub w prawo. Zmiana rozmiaru terminala przelicza układ. `width: 'auto'` renderuje wszystkie kolumny w szerokościach ich zawartości.

## Tabela interaktywna {#interactive-table}

`interactiveTable` przyjmuje te same dane i kolumny, renderuje widok na żywo i rozwiązuje się z wybranymi wierszami — lub symbolem anulowania:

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

### Opcje {#options}

- `selectable` — `'none'` (domyślnie), `'single'`, `'multiple'`; `initialSelection` wstępnie zaznacza te same obiekty wierszy przekazane w `data`
- `sortable` — włącza sortowanie; `initialSort: { key, direction }` rozpoczyna od posortowanego widoku; ustawienie `sortable: false` na kolumnie wyłącza ją z sortowania
- `filterable` — włącza wiersz filtrowania; `filterPlaceholder`, `filterColumns` (klucze do przeszukiwania) lub `customFilter: (row, query) => boolean`
- `pageSize` — liczba widocznych wierszy na stronę (domyślnie 10)
- `message` — tytuł w stylu monitu nad tabelą
- Wywołania zwrotne: `onSelect(rows)`, `onNavigate(row, index)`, `onSort(key, direction)`, `onFilter(query)`
- `validate` — synchroniczne lub asynchroniczne wywołanie zwrotne albo Standard Schema. Zwrócony komunikat utrzymuje tabelę otwartą. Anulowanie działa również podczas trwającej walidacji.

### Klawisze {#keys}

| Klawisz | Akcja |
|-----|--------|
| `↑` / `↓` (lub `k` / `j`) | Przechodzenie między wierszami |
| `PageUp` / `PageDown`, `Home` / `End` | Nawigacja po stronach oraz skok na początek i koniec |
| `Space` | Przełączenie zaznaczenia aktywnego wiersza |
| `Ctrl+A` | Zaznaczenie wszystkich (`selectable: 'multiple'`) |
| `←` / `→` | Zaznaczenie kolumny, w tym kolumn ukrytych przez wąskie okno widoku |
| `s` | Przełączanie sortowania aktywnej kolumny: rosnąco, malejąco i wyłączone |
| `e` | Edycja aktywnej komórki |
| `Ctrl+U` | Wyczyszczenie zaznaczenia lub wyczyszczenie aktywnego filtra/edytora |
| `/` lub `Ctrl+F` | Wejście w tryb filtrowania; wpisz tekst, aby filtrować, `Ctrl+U` czyści, `Escape` wychodzi |
| `Enter` | Zatwierdzenie wyboru |
| `Ctrl+C` / `Escape` | Anulowanie — obietnica rozwiązuje się z symbolem anulowania |

## Eksport {#export}

Eksportery zamieniają `(data, columns, options?)` na ciąg znaków:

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

Dostępne funkcje: `exportToCSV`, `exportToTSV`, `exportToJSON`, `exportToHTML`, `exportToMarkdown`, `exportToText`. Formaty tekstowe stosują funkcje `format` kolumn; JSON eksportuje surowe wartości. `options.columns` ogranicza eksport do podzbioru kluczy kolumn.

## Edycja {#editing}

`editable: true` otwiera edytor komórki w miejscu. `editableColumns` ogranicza, które kolumny pozwalają na edycję, `validateEdit` odrzuca wartość komunikatem renderowanym tak jak błąd dowolnego monitu, a `onEdit` wywołuje się po zatwierdzeniu zmiany:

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

Escape opuszcza edytor bez zapisywania. Enter zatwierdza. Komórki liczbowe i logiczne odrzucają nieprawidłowe wartości. Udane edycje aktualizują jednocześnie zaznaczenie, sortowanie oraz filtrowanie i utrzymują fokus na edytowanym wierszu, dopóki pozostaje on widoczny.

## Duże zbiory danych {#large-data}

Renderer rysuje widoczne okno wierszy. Filtrowanie i sortowanie działają na wszystkich wczytanych wierszach. W przypadku danych dostarczanych partiami `loadMore` wywoływane jest, gdy nawigacja zbliża się do końca wczytanych danych, o ile `hasMore` jest prawdziwe; licznik wierszy wyświetla `N+`, dopóki może istnieć więcej pozycji. Zwrócenie pustej partii oznacza koniec. Poniższy przykład wykorzystuje dwie strony w pamięci; aplikacja może pobierać kolejną partię wewnątrz `loadMore`.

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

Przekazuj dostarczony sygnał do żądań sieciowych. Przerywa się on, gdy monit zakończy działanie, zostanie anulowany lub zakończy się błędem. Spóźnione wyniki są ignorowane. Błędy ładowania pozostają widoczne, a kolejna nawigacja może ponowić ładowanie.

`streamToArray` zwalnia swój czytnik i anuluje źródło po wcześniejszym zatrzymaniu. `asyncIterableToArray` zamyka iterator i obserwuje anulowanie pomiędzy kolejnymi wynikami (yield). Przekazuj ten sam sygnał do asynchronicznego producenta, aby oczekujące operacje I/O mogły się zatrzymać. `loadChunked` przesuwa się o rzeczywistą długość strony. `batchAsync` ogranicza współbieżność, zatrzymuje przyjmowanie nowych operacji po błędzie i czeka na przyjęte operacje przed odrzuceniem.

## Bezpieczeństwo eksportu {#export-safety}

Eksport do CSV i TSV akceptuje `escapeFormulas: true`, co poprzedza wartości zaczynające się od `=`, `+`, `-` lub `@` odpowiednim prefiksem, aby arkusz kalkulacyjny ich nie wykonał. Opcja ta jest domyślnie wyłączona — eksporter nie może po cichu modyfikować danych — ale warto ją włączyć zawsze wtedy, gdy wiersze zawierają niezaufane dane wejściowe.

## Zobacz też {#see-also}

- [Komponenty](./components.md)
- [Kolory i motywy](./theming.md)
