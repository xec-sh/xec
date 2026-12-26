---
title: "Tableaux"
description: "Rendu de tableaux statiques, navigation interactive avec tri et filtrage, et exportation de données"
slug: "/fr/docs/kit/table"
locale: "fr"
canonicalId: "kit/table"
canonicalSha256: "83cdba564a02b1fe"
---

# Tableaux {#tables}

`table` affiche les données en une seule fois. `interactiveTable` ajoute la navigation au clavier, la sélection, le tri, le filtrage et l'édition.

## Tableau statique {#static-table}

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

### Colonnes {#columns}

Une colonne est `{ key, header }` accompagné de :

- `width` - un entier positif, `'auto'` ou `'content'`
- `align` - `'left'` (par défaut), `'center'`, `'right'`
- `format: (value, row) => string` - formate la valeur de la cellule
- `style: (text, value, row) => string` - colore le texte rendu (renvoie une chaîne ANSI, par exemple via `prism`)
- `ellipsis` - affiche `...` en cas de troncature
- `priority` - des valeurs plus élevées conservent une colonne visible plus longtemps sur les sorties étroites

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

### Options du tableau {#table-options}

- `borders` - `'single'` (par défaut), `'double'`, `'rounded'`, `'ascii'`, `'none'`
- `width` - `'full'` (par défaut, largeur du terminal), `'auto'` (adapté au contenu), ou une fraction strictement supérieure à 0 et au plus égale à 1
- `compact` - supprime le remplissage horizontal des cellules
- `showHeader` (`true` par défaut), `showRowNumbers`, `alternateRows`
- `wordWrap` - `'truncate'` (par défaut) ou `'wrap'`
- `alignment` - alignement par défaut pour toutes les colonnes
- `maxHeight` - plafonne le nombre de lignes affichées
- `headerStyle` / `cellStyle` - fonctions de style appliquées à l'ensemble du tableau
- `footer` - une chaîne, ou `{ text, columns }` avec des pieds de colonne ; les fonctions reçoivent les données

Les clés de colonne doivent être uniques. Les en-têtes et valeurs bruts sont débarrassés des séquences de contrôle du terminal. Les fonctions de formatage et de style fournissent une sortie d'affichage de confiance. Les exports conservent les données d'origine.

Lorsque les colonnes dépassent la largeur de sortie, le tableau indique combien sont masquées. Les tableaux interactifs gardent la colonne active visible lorsque vous vous déplacez à gauche ou à droite. Le redimensionnement recalcule la mise en page. `width: 'auto'` affiche toutes les colonnes à la largeur de leur contenu.

## Tableau interactif {#interactive-table}

`interactiveTable` prend les mêmes données et colonnes, affiche une vue interactive et se résout avec les lignes sélectionnées — ou le symbole d'annulation :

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

### Options {#options}

- `selectable` - `'none'` (par défaut), `'single'`, `'multiple'` ; `initialSelection` présélectionne les mêmes objets de ligne fournis dans `data`
- `sortable` - active le tri ; `initialSort: { key, direction }` démarre déjà trié ; `sortable: false` par colonne exclut une colonne du tri
- `filterable` - active la ligne de filtrage ; `filterPlaceholder`, `filterColumns` (clés à rechercher), ou `customFilter: (row, query) => boolean`
- `pageSize` - lignes visibles par page (10 par défaut)
- `message` - un titre de style invite au-dessus du tableau
- Fonctions de rappel : `onSelect(rows)`, `onNavigate(row, index)`, `onSort(key, direction)`, `onFilter(query)`
- `validate` - un rappel synchrone ou asynchrone, ou un Standard Schema. Un message renvoyé maintient le tableau ouvert. L'annulation fonctionne également pendant qu'une validation est en attente.

### Touches {#keys}

| Touche | Action |
|-----|--------|
| `↑` / `↓` (ou `k` / `j`) | Se déplacer entre les lignes |
| `PageUp` / `PageDown`, `Home` / `End` | Navigation par page et saut aux extrémités |
| `Space` | Basculer la sélection de la ligne ciblée |
| `Ctrl+A` | Tout sélectionner (`selectable: 'multiple'`) |
| `←` / `→` | Cibler une colonne, y compris les colonnes masquées par une fenêtre étroite |
| `s` | Faire défiler le tri sur la colonne ciblée : croissant, décroissant et désactivé |
| `e` | Éditer la cellule ciblée |
| `Ctrl+U` | Effacer la sélection, ou effacer la saisie active du filtre ou de l'éditeur |
| `/` ou `Ctrl+F` | Passer en mode filtre ; saisir pour filtrer, `Ctrl+U` efface, `Escape` quitte |
| `Enter` | Valider la sélection |
| `Ctrl+C` / `Escape` | Annuler — la promesse se résout avec le symbole d'annulation |

## Export {#export}

Les exporteurs transforment `(data, columns, options?)` en une chaîne :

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

Disponibles : `exportToCSV`, `exportToTSV`, `exportToJSON`, `exportToHTML`, `exportToMarkdown`, `exportToText`. Les formats texte appliquent les fonctions `format` des colonnes ; JSON exporte les valeurs brutes. `options.columns` restreint l'export à un sous-ensemble de clés de colonnes.

## Édition {#editing}

`editable: true` ouvre un éditeur de cellule en place. `editableColumns` restreint les colonnes qui acceptent les modifications, `validateEdit` rejette une valeur avec un message affiché comme toute erreur d'invite, et `onEdit` se déclenche lorsqu'une modification est validée :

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

Échap quitte l'éditeur sans valider. Entrée valide. Les cellules numériques et booléennes rejettent les valeurs invalides. Les modifications réussies mettent à jour ensemble la sélection, le tri et le filtrage, et maintiennent le focus sur la ligne modifiée tant qu'elle reste visible.

## Données volumineuses {#large-data}

Le moteur de rendu dessine la fenêtre de lignes visibles. Le filtrage et le tri opèrent sur toutes les lignes chargées. Pour les données qui arrivent par lots, `loadMore` est appelé lorsque la navigation approche de la fin des données chargées tant que `hasMore` est vrai ; le compteur de lignes affiche `N+` tant que d'autres lignes peuvent exister. Renvoyer un lot vide marque la fin. Cet exemple utilise deux pages en mémoire ; une application peut récupérer le lot suivant dans `loadMore`.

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

Transmettez le signal fourni aux requêtes réseau. Il est abandonné lorsque l'invite se termine, est annulée ou échoue. Les résultats tardifs sont ignorés. Les erreurs de chargement restent visibles et la navigation suivante peut réessayer le chargement.

`streamToArray` libère son lecteur et annule la source en cas d'arrêt anticipé. `asyncIterableToArray` ferme l'itérateur et observe l'annulation entre les valeurs produites. Transmettez le même signal à un producteur asynchrone afin que les E/S en attente puissent s'arrêter. `loadChunked` avance selon la longueur réelle de la page. `batchAsync` limite la concurrence, arrête l'admission en cas d'échec et attend les opérations déjà admises avant de rejeter.

## Sécurité de l'export {#export-safety}

Les exports CSV et TSV acceptent `escapeFormulas: true`, qui préfixe les valeurs commençant par `=`, `+`, `-` ou `@` afin qu'un tableur ne les exécute pas. Cette option est désactivée par défaut — un exporteur ne doit pas altérer les données silencieusement — et mérite d'être activée dès que les lignes contiennent des entrées non fiables.

## Voir aussi {#see-also}

- [Composants](./components.md)
- [Couleurs et thèmes](./theming.md)
