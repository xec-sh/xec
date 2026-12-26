---
title: "Tabellen"
description: "Statisches Tabellen-Rendering, interaktive Navigation mit Sortierung und Filterung sowie Datenexport"
slug: "/de/docs/kit/table"
locale: "de"
canonicalId: "kit/table"
canonicalSha256: "83cdba564a02b1fe"
---

# Tabellen {#tables}

`table` rendert Daten einmalig. `interactiveTable` ergänzt Tastaturnavigation, Auswahl, Sortierung, Filterung und Bearbeitung.

## Statische Tabelle {#static-table}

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

### Spalten {#columns}

Eine Spalte besteht aus `{ key, header }` sowie:

- `width` – eine positive Ganzzahl, `'auto'` oder `'content'`
- `align` – `'left'` (Standard), `'center'`, `'right'`
- `format: (value, row) => string` – den Zellenwert formatieren
- `style: (text, value, row) => string` – den gerenderten Text einfärben (gibt einen ANSI-String zurück, z. B. über `prism`)
- `ellipsis` – `...` beim Abschneiden anzeigen
- `priority` – höhere Werte halten eine Spalte bei schmalen Ausgaben länger sichtbar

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

### Tabellenoptionen {#table-options}

- `borders` – `'single'` (Standard), `'double'`, `'rounded'`, `'ascii'`, `'none'`
- `width` – `'full'` (Standard, Terminalbreite), `'auto'` (an Inhalt anpassen) oder ein Bruchteil größer als 0 und höchstens 1
- `compact` – horizontales Zellen-Padding entfernen
- `showHeader` (Standard `true`), `showRowNumbers`, `alternateRows`
- `wordWrap` – `'truncate'` (Standard) oder `'wrap'`
- `alignment` – Standardausrichtung für alle Spalten
- `maxHeight` – maximale Anzahl gerenderter Zeilen
- `headerStyle` / `cellStyle` – Stilfunktionen, die auf die gesamte Tabelle angewendet werden
- `footer` – ein String oder `{ text, columns }` mit spaltenweisen Fußzeilen; Funktionen erhalten die Daten

Spaltenschlüssel müssen eindeutig sein. Einfache Kopfzeilen und Werte werden von Terminal-Steuersequenzen bereinigt. Formatierungs- und Styling-Callbacks liefern vertrauenswürdige Anzeigeausgaben. Exporte behalten die Originaldaten bei.

Wenn Spalten die Ausgabebreite überschreiten, meldet die Tabelle, wie viele ausgeblendet sind. Interaktive Tabellen halten die fokussierte Spalte sichtbar, wenn Sie sich nach links oder rechts bewegen. Größenänderungen berechnen das Layout neu. `width: 'auto'` rendert alle Spalten in ihrer Inhaltsbreite.

## Interaktive Tabelle {#interactive-table}

`interactiveTable` nimmt dieselben Daten und Spalten entgegen, rendert eine Live-Ansicht und löst mit den ausgewählten Zeilen – oder dem Abbruchsymbol – auf:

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

### Optionen {#options}

- `selectable` – `'none'` (Standard), `'single'`, `'multiple'`; `initialSelection` wählt dieselben in `data` übergebenen Zeilenobjekte vorab aus
- `sortable` – Sortierung aktivieren; `initialSort: { key, direction }` startet sortiert; `sortable: false` pro Spalte schließt eine Spalte aus
- `filterable` – Filterzeile aktivieren; `filterPlaceholder`, `filterColumns` (zu durchsuchende Schlüssel) oder `customFilter: (row, query) => boolean`
- `pageSize` – sichtbare Zeilen pro Seite (Standard 10)
- `message` – eine Überschrift im Prompt-Stil über der Tabelle
- Callbacks: `onSelect(rows)`, `onNavigate(row, index)`, `onSort(key, direction)`, `onFilter(query)`
- `validate` – ein synchroner oder asynchroner Callback oder ein Standard Schema. Eine zurückgegebene Meldung hält die Tabelle geöffnet. Ein Abbruch funktioniert auch, während die Validierung aussteht.

### Tasten {#keys}

| Taste | Aktion |
|-----|--------|
| `↑` / `↓` (oder `k` / `j`) | Zwischen Zeilen bewegen |
| `PageUp` / `PageDown`, `Home` / `End` | Seitenweise und Sprung-Navigation |
| `Space` | Auswahl der fokussierten Zeile umschalten |
| `Ctrl+A` | Alle auswählen (`selectable: 'multiple'`) |
| `←` / `→` | Eine Spalte fokussieren, einschließlich Spalten, die durch einen schmalen Viewport ausgeblendet sind |
| `s` | Sortierung der fokussierten Spalte durch aufsteigend, absteigend und aus schalten |
| `e` | Fokussierte Zelle bearbeiten |
| `Ctrl+U` | Auswahl aufheben oder aktive Filter-/Editor-Eingabe leeren |
| `/` oder `Ctrl+F` | Filtermodus aktivieren; tippen zum Filtern, `Ctrl+U` leert, `Escape` beendet |
| `Enter` | Auswahl absenden |
| `Ctrl+C` / `Escape` | Abbrechen — das Promise wird mit dem Abbruchsymbol aufgelöst |

## Export {#export}

Exporter wandeln `(data, columns, options?)` in einen String um:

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

Verfügbar: `exportToCSV`, `exportToTSV`, `exportToJSON`, `exportToHTML`, `exportToMarkdown`, `exportToText`. Textformate wenden die `format`-Funktionen der Spalten an; JSON exportiert Rohwerte. `options.columns` beschränkt den Export auf eine Teilmenge der Spaltenschlüssel.

## Bearbeitung {#editing}

`editable: true` öffnet einen Zellen-Editor direkt an Ort und Stelle. `editableColumns` beschränkt, welche
Spalten Bearbeitungen zulassen, `validateEdit` lehnt einen Wert mit einer Meldung ab, die wie jeder
andere Eingabeaufforderungsfehler gerendert wird, und `onEdit` wird ausgelöst, wenn eine Änderung übernommen wird:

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

Escape verlässt den Editor ohne Übernahme. Enter übernimmt. Numerische und boolesche Zellen lehnen ungültige Werte ab. Erfolgreiche Bearbeitungen aktualisieren Auswahl, Sortierung und Filterung gemeinsam und halten den Fokus auf der bearbeiteten Zeile, solange sie sichtbar bleibt.

## Große Datenmengen {#large-data}

Der Renderer zeichnet das sichtbare Zeilenfenster. Filterung und Sortierung arbeiten auf allen geladenen Zeilen. Bei Daten, die in Batches eintreffen, wird `loadMore` aufgerufen,
sobald sich die Navigation dem Ende der geladenen Daten nähert, während `hasMore` wahr ist; der Zeilenzähler
zeigt `N+` an, solange weitere Daten existieren könnten. Die Rückgabe eines leeren Batches markiert das Ende. Dieses Beispiel verwendet zwei In-Memory-Seiten; eine Anwendung kann den nächsten Batch innerhalb von `loadMore` abrufen.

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

Übergeben Sie das bereitgestellte Signal an Netzwerkanfragen. Es bricht ab, wenn die Eingabeaufforderung abgeschlossen, abgebrochen oder fehlgeschlagen ist. Verspätete Ergebnisse werden ignoriert. Fehler beim Laden bleiben sichtbar, und die nächste Navigation kann das Laden erneut versuchen.

`streamToArray` gibt seinen Reader frei und bricht die Quelle ab, wenn sie vorzeitig gestoppt wird. `asyncIterableToArray` schließt den Iterator und berücksichtigt Abbrüche zwischen den Yields. Übergeben Sie dasselbe Signal an einen asynchronen Producer, damit ausstehende E/A gestoppt werden kann. `loadChunked` rückt um die tatsächliche Seitenlänge vor. `batchAsync` begrenzt die Nebenläufigkeit, stoppt die Annahme bei Fehlern und wartet auf angenommene Operationen, bevor abgelehnt wird.

## Exportsicherheit {#export-safety}

Der CSV- und TSV-Export akzeptiert `escapeFormulas: true`, wodurch Werten, die mit
`=`, `+`, `-` oder `@` beginnen, ein Präfix vorangestellt wird, sodass eine Tabellenkalkulation sie nicht ausführt.
Dies ist standardmäßig deaktiviert — ein Exporter darf Daten nicht stillschweigend verändern — und sollte
immer aktiviert werden, sobald die Zeilen nicht vertrauenswürdige Eingaben enthalten.

## Siehe auch {#see-also}

- [Komponenten](./components.md)
- [Farben & Theming](./theming.md)
