---
title: "Tabelle"
description: "Rendering di tabelle statiche, navigazione interattiva con ordinamento e filtro, esportazione dati"
slug: "/it/docs/kit/table"
locale: "it"
canonicalId: "kit/table"
canonicalSha256: "83cdba564a02b1fe"
---

# Tabelle {#tables}

`table` renderizza i dati una sola volta. `interactiveTable` aggiunge navigazione da tastiera, selezione, ordinamento, filtro e modifica.

## Tabella statica {#static-table}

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

### Colonne {#columns}

Una colonna è `{ key, header }` più:

- `width` - un intero positivo, `'auto'` oppure `'content'`
- `align` - `'left'` (predefinito), `'center'`, `'right'`
- `format: (value, row) => string` - renderizza il valore della cella
- `style: (text, value, row) => string` - colora il testo renderizzato (restituisce una stringa ANSI, ad es. tramite `prism`)
- `ellipsis` - mostra `...` quando troncato
- `priority` - valori più alti mantengono visibile una colonna più a lungo su output stretti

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

### Opzioni della tabella {#table-options}

- `borders` - `'single'` (predefinito), `'double'`, `'rounded'`, `'ascii'`, `'none'`
- `width` - `'full'` (predefinito, larghezza del terminale), `'auto'` (adatta al contenuto), oppure una frazione maggiore di 0 e al massimo 1
- `compact` - rimuove la spaziatura orizzontale delle celle
- `showHeader` (predefinito `true`), `showRowNumbers`, `alternateRows`
- `wordWrap` - `'truncate'` (predefinito) oppure `'wrap'`
- `alignment` - allineamento predefinito per tutte le colonne
- `maxHeight` - limita il numero di righe renderizzate
- `headerStyle` / `cellStyle` - funzioni di stile applicate all'intera tabella
- `footer` - una stringa, oppure `{ text, columns }` con piè di pagina per colonna; le funzioni ricevono i dati

Le chiavi delle colonne devono essere univoche. Intestazioni e valori semplici vengono ripuliti dalle sequenze di controllo del terminale. I callback di formattazione e stile forniscono output di visualizzazione attendibile. Le esportazioni mantengono i dati originali.

Quando le colonne superano la larghezza dell'output, la tabella indica quante sono nascoste. Le tabelle interattive mantengono visibile la colonna con il focus mentre ti sposti a sinistra o a destra. Il ridimensionamento ricalcola il layout. `width: 'auto'` renderizza tutte le colonne alla larghezza del loro contenuto.

## Tabella interattiva {#interactive-table}

`interactiveTable` accetta gli stessi dati e le stesse colonne, renderizza una vista live e si risolve con le righe selezionate — oppure con il simbolo di annullamento:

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

### Opzioni {#options}

- `selectable` - `'none'` (predefinito), `'single'`, `'multiple'`; `initialSelection` preseleziona gli stessi oggetti riga forniti in `data`
- `sortable` - abilita l'ordinamento; `initialSort: { key, direction }` avvia ordinato; `sortable: false` per colonna esclude una colonna
- `filterable` - abilita la riga di filtro; `filterPlaceholder`, `filterColumns` (chiavi in cui cercare), oppure `customFilter: (row, query) => boolean`
- `pageSize` - righe visibili per pagina (predefinito 10)
- `message` - un titolo in stile prompt sopra la tabella
- Callback: `onSelect(rows)`, `onNavigate(row, index)`, `onSort(key, direction)`, `onFilter(query)`
- `validate` - un callback sincrono o asincrono, oppure uno Standard Schema. Un messaggio restituito mantiene la tabella aperta. L'annullamento funziona anche mentre la validazione è in sospeso.

### Tasti {#keys}

| Tasto | Azione |
|-----|--------|
| `↑` / `↓` (o `k` / `j`) | Spostati tra le righe |
| `PageUp` / `PageDown`, `Home` / `End` | Navigazione per pagina e salti |
| `Space` | Attiva/disattiva la selezione della riga evidenziata |
| `Ctrl+A` | Seleziona tutto (`selectable: 'multiple'`) |
| `←` / `→` | Sposta il focus su una colonna, incluse quelle nascoste da un viewport stretto |
| `s` | Cicla l'ordinamento sulla colonna evidenziata tra crescente, decrescente e disattivato |
| `e` | Modifica la cella evidenziata |
| `Ctrl+U` | Cancella la selezione oppure svuota l'input attivo del filtro/editor |
| `/` o `Ctrl+F` | Entra in modalità filtro; digita per filtrare, `Ctrl+U` svuota, `Escape` esce |
| `Enter` | Invia la selezione |
| `Ctrl+C` / `Escape` | Annulla — la promise si risolve con il simbolo di annullamento |

## Esportazione {#export}

Gli esportatori trasformano `(data, columns, options?)` in una stringa:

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

Disponibili: `exportToCSV`, `exportToTSV`, `exportToJSON`, `exportToHTML`, `exportToMarkdown`, `exportToText`. I formati testuali applicano le funzioni `format` delle colonne; JSON esporta i valori grezzi. `options.columns` limita l'esportazione a un sottoinsieme di chiavi di colonna.

## Modifica {#editing}

`editable: true` apre un editor di cella sul posto. `editableColumns` limita quali colonne accettano modifiche, `validateEdit` rifiuta un valore con un messaggio renderizzato come qualsiasi errore di prompt, e `onEdit` viene eseguito al confermare una modifica:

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

Escape esce dall'editor senza confermare. Enter conferma. Le celle numeriche e booleane rifiutano valori non validi. Le modifiche riuscite aggiornano insieme selezione, ordinamento e filtro, e mantengono il focus sulla riga modificata finché rimane visibile.

## Dati di grandi dimensioni {#large-data}

Il renderer disegna la finestra delle righe visibili. Filtro e ordinamento operano su tutte le righe caricate. Per i dati che arrivano in batch, `loadMore` viene chiamato quando la navigazione si avvicina alla fine dei dati caricati mentre `hasMore` è true; il contatore delle righe mostra `N+` finché possono esisterne altre. Restituire un batch vuoto segna la fine. Questo esempio usa due pagine in memoria; un'applicazione può recuperare il batch successivo dentro `loadMore`.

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

Passa il segnale fornito alle richieste di rete. Viene interrotto quando il prompt termina, viene annullato o fallisce. I risultati tardivi vengono ignorati. Gli errori di caricamento restano visibili e la navigazione successiva può ritentare il caricamento.

`streamToArray` rilascia il proprio reader e annulla la sorgente quando viene fermato anticipatamente. `asyncIterableToArray` chiude l'iteratore e osserva l'annullamento tra gli yield. Passa lo stesso segnale a un produttore asincrono così l'I/O in sospeso può fermarsi. `loadChunked` avanza in base alla lunghezza effettiva della pagina. `batchAsync` limita la concorrenza, interrompe l'ammissione in caso di errore e attende le operazioni ammesse prima di rifiutare.

## Sicurezza nell'esportazione {#export-safety}

Le esportazioni CSV e TSV accettano `escapeFormulas: true`, che antepone un prefisso ai valori che iniziano con `=`, `+`, `-` o `@` affinché un foglio di calcolo non li esegua. È disattivato per impostazione predefinita — un esportatore non deve alterare i dati silenziosamente — e conviene attivarlo ogni volta che le righe contengono input non attendibili.

## Vedi anche {#see-also}

- [Componenti](./components.md)
- [Colori e temi](./theming.md)
