---
title: "Tablas"
description: "Renderizado estático de tablas, navegación interactiva con ordenamiento y filtrado, y exportación de datos"
slug: "/es/docs/kit/table"
locale: "es"
canonicalId: "kit/table"
canonicalSha256: "83cdba564a02b1fe"
---

# Tablas {#tables}

`table` renderiza datos una vez. `interactiveTable` añade navegación por teclado, selección, ordenamiento, filtrado y edición.

## Tabla estática {#static-table}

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

### Columnas {#columns}

Una columna es `{ key, header }` más:

- `width` - un entero positivo, `'auto'` o `'content'`
- `align` - `'left'` (por defecto), `'center'`, `'right'`
- `format: (value, row) => string` - renderiza el valor de la celda
- `style: (text, value, row) => string` - colorea el texto renderizado (devuelve una cadena ANSI, por ejemplo mediante `prism`)
- `ellipsis` - muestra `...` al truncar
- `priority` - valores más altos mantienen visible una columna durante más tiempo en salidas estrechas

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

### Opciones de tabla {#table-options}

- `borders` - `'single'` (por defecto), `'double'`, `'rounded'`, `'ascii'`, `'none'`
- `width` - `'full'` (por defecto, ancho del terminal), `'auto'` (ajustar al contenido), o una fracción mayor que 0 y como máximo 1
- `compact` - elimina el relleno horizontal de las celdas
- `showHeader` (por defecto `true`), `showRowNumbers`, `alternateRows`
- `wordWrap` - `'truncate'` (por defecto) o `'wrap'`
- `alignment` - alineación predeterminada para todas las columnas
- `maxHeight` - limita las filas renderizadas
- `headerStyle` / `cellStyle` - funciones de estilo aplicadas en toda la tabla
- `footer` - una cadena, o `{ text, columns }` con pies por columna; las funciones reciben los datos

Las claves de columna deben ser únicas. A los encabezados y valores simples se les eliminan las secuencias de control de terminal. Las devoluciones de llamada de formato y estilo proporcionan salida de visualización de confianza. Las exportaciones conservan los datos originales.

Cuando las columnas superan el ancho de salida, la tabla informa cuántas están ocultas. Las tablas interactivas mantienen visible la columna enfocada al desplazarse a la izquierda o a la derecha. Al cambiar el tamaño se recalcula el diseño. `width: 'auto'` renderiza todas las columnas con los anchos de su contenido.

## Tabla interactiva {#interactive-table}

`interactiveTable` recibe los mismos datos y columnas, renderiza una vista en vivo y se resuelve con las filas seleccionadas, o con el símbolo de cancelación:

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

### Opciones {#options}

- `selectable` - `'none'` (por defecto), `'single'`, `'multiple'`; `initialSelection` preselecciona los mismos objetos de fila suministrados en `data`
- `sortable` - habilita el ordenamiento; `initialSort: { key, direction }` inicia ordenado; `sortable: false` por columna excluye una columna
- `filterable` - habilita la línea de filtrado; `filterPlaceholder`, `filterColumns` (claves en las que buscar) o `customFilter: (row, query) => boolean`
- `pageSize` - filas visibles por página (por defecto 10)
- `message` - un título estilo prompt encima de la tabla
- Devoluciones de llamada: `onSelect(rows)`, `onNavigate(row, index)`, `onSort(key, direction)`, `onFilter(query)`
- `validate` - una devolución de llamada síncrona o asíncrona, o un Standard Schema. Un mensaje devuelto mantiene la tabla abierta. La cancelación también funciona mientras la validación está pendiente.

### Teclas {#keys}

| Tecla | Acción |
|-----|--------|
| `↑` / `↓` (o `k` / `j`) | Moverse entre filas |
| `PageUp` / `PageDown`, `Home` / `End` | Navegación por páginas y saltos |
| `Space` | Alternar la selección de la fila enfocada |
| `Ctrl+A` | Seleccionar todo (`selectable: 'multiple'`) |
| `←` / `→` | Enfocar una columna, incluidas columnas ocultas por un viewport estrecho |
| `s` | Alternar el orden en la columna enfocada entre ascendente, descendente y desactivado |
| `e` | Editar la celda enfocada |
| `Ctrl+U` | Limpiar la selección o limpiar la entrada activa de filtro/editor |
| `/` o `Ctrl+F` | Entrar en modo filtro; escribe para filtrar, `Ctrl+U` limpia, `Escape` sale |
| `Enter` | Enviar la selección |
| `Ctrl+C` / `Escape` | Cancelar: la promesa se resuelve con el símbolo de cancelación |

## Exportación {#export}

Los exportadores convierten `(data, columns, options?)` en una cadena:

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

Disponibles: `exportToCSV`, `exportToTSV`, `exportToJSON`, `exportToHTML`, `exportToMarkdown`, `exportToText`. Los formatos de texto aplican las funciones `format` de las columnas; JSON exporta los valores sin procesar. `options.columns` restringe la exportación a un subconjunto de claves de columna.

## Edición {#editing}

`editable: true` abre un editor de celdas en el sitio. `editableColumns` restringe qué columnas aceptan ediciones, `validateEdit` rechaza un valor con un mensaje renderizado como cualquier error de prompt, y `onEdit` se dispara cuando se confirma un cambio:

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

Escape sale del editor sin confirmar. Enter confirma. Las celdas numéricas y booleanas rechazan valores inválidos. Las ediciones exitosas actualizan juntas la selección, el ordenamiento y el filtrado, y mantienen el foco en la fila editada mientras permanezca visible.

## Grandes volúmenes de datos {#large-data}

El renderizador dibuja la ventana de filas visibles. El filtrado y el ordenamiento operan sobre todas las filas cargadas. Para datos que llegan en lotes, se llama a `loadMore` cuando la navegación se acerca al final de lo cargado mientras `hasMore` sea verdadero; el contador de filas muestra `N+` mientras puedan existir más. Devolver un lote vacío marca el final. Este ejemplo usa dos páginas en memoria; una aplicación puede obtener el siguiente lote dentro de `loadMore`.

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

Pasa la señal proporcionada a las solicitudes de red. Se aborta cuando el prompt se completa, se cancela o falla. Los resultados tardíos se ignoran. Los errores del cargador permanecen visibles y la siguiente navegación puede reintentar la carga.

`streamToArray` libera su lector y cancela la fuente cuando se detiene antes de tiempo. `asyncIterableToArray` cierra el iterador y observa la cancelación entre cada `yield`. Pasa la misma señal a un productor asíncrono para que la E/S pendiente pueda detenerse. `loadChunked` avanza según la longitud real de la página. `batchAsync` limita la concurrencia, detiene la admisión en caso de fallo y espera a las operaciones admitidas antes de rechazar.

## Seguridad en la exportación {#export-safety}

La exportación a CSV y TSV acepta `escapeFormulas: true`, que antepone un prefijo a los valores que comienzan con `=`, `+`, `-` o `@` para que una hoja de cálculo no los ejecute. Está desactivada por defecto —un exportador no debe alterar datos silenciosamente— y conviene activarla siempre que las filas contengan entradas no confiables.

## Véase también {#see-also}

- [Componentes](./components.md)
- [Colores y temas](./theming.md)
