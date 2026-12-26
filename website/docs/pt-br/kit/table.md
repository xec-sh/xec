---
title: "Tabelas"
description: "Renderização de tabelas estáticas, navegação interativa com ordenação e filtragem, exportação de dados"
slug: "/pt-br/docs/kit/table"
locale: "pt-br"
canonicalId: "kit/table"
canonicalSha256: "83cdba564a02b1fe"
---

# Tabelas {#tables}

`table` renderiza os dados uma única vez. `interactiveTable` adiciona navegação por teclado, seleção, ordenação, filtragem e edição.

## Tabela estática {#static-table}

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

### Colunas {#columns}

Uma coluna é `{ key, header }` mais:

- `width` - um inteiro positivo, `'auto'` ou `'content'`
- `align` - `'left'` (padrão), `'center'`, `'right'`
- `format: (value, row) => string` - formata o valor da célula
- `style: (text, value, row) => string` - colore o texto renderizado (retorne uma string ANSI, por exemplo via `prism`)
- `ellipsis` - exibe `...` quando truncado
- `priority` - valores maiores mantêm a coluna visível por mais tempo em saídas estreitas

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

### Opções da tabela {#table-options}

- `borders` - `'single'` (padrão), `'double'`, `'rounded'`, `'ascii'`, `'none'`
- `width` - `'full'` (padrão, largura do terminal), `'auto'` (ajusta ao conteúdo), ou uma fração maior que 0 e no máximo 1
- `compact` - remove o preenchimento horizontal das células
- `showHeader` (padrão `true`), `showRowNumbers`, `alternateRows`
- `wordWrap` - `'truncate'` (padrão) ou `'wrap'`
- `alignment` - alinhamento padrão para todas as colunas
- `maxHeight` - limita as linhas renderizadas
- `headerStyle` / `cellStyle` - funções de estilo aplicadas em toda a tabela
- `footer` - uma string, ou `{ text, columns }` com rodapés por coluna; funções recebem os dados

As chaves das colunas devem ser únicas. Cabeçalhos e valores simples têm sequências de controle de terminal removidas. Callbacks de formatação e estilo fornecem saída de exibição confiável. As exportações preservam os dados originais.

Quando as colunas excedem a largura da saída, a tabela informa quantas estão ocultas. Tabelas interativas mantêm a coluna em foco visível conforme você se move para a esquerda ou direita. O redimensionamento recalcula o layout. `width: 'auto'` renderiza todas as colunas na largura de seu conteúdo.

## Tabela interativa {#interactive-table}

`interactiveTable` recebe os mesmos dados e colunas, renderiza uma visualização ao vivo e resolve com as linhas selecionadas — ou com o símbolo de cancelamento:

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

### Opções {#options}

- `selectable` - `'none'` (padrão), `'single'`, `'multiple'`; `initialSelection` pré-seleciona os mesmos objetos de linha fornecidos em `data`
- `sortable` - habilita ordenação; `initialSort: { key, direction }` inicia ordenado; `sortable: false` por coluna desabilita a ordenação daquela coluna
- `filterable` - habilita a linha de filtro; `filterPlaceholder`, `filterColumns` (chaves a pesquisar) ou `customFilter: (row, query) => boolean`
- `pageSize` - linhas visíveis por página (padrão 10)
- `message` - um título no estilo de prompt acima da tabela
- Callbacks: `onSelect(rows)`, `onNavigate(row, index)`, `onSort(key, direction)`, `onFilter(query)`
- `validate` - um callback síncrono ou assíncrono, ou um Standard Schema. Uma mensagem retornada mantém a tabela aberta. O cancelamento também funciona enquanto a validação está pendente.

### Teclas {#keys}

| Tecla | Ação |
|-----|--------|
| `↑` / `↓` (ou `k` / `j`) | Mover entre linhas |
| `PageUp` / `PageDown`, `Home` / `End` | Navegação por página e salto para início/fim |
| `Space` | Alternar seleção da linha em foco |
| `Ctrl+A` | Selecionar tudo (`selectable: 'multiple'`) |
| `←` / `→` | Focar uma coluna, incluindo colunas ocultas por viewport estreito |
| `s` | Alternar ordenação na coluna em foco entre ascendente, descendente e desligada |
| `e` | Editar a célula em foco |
| `Ctrl+U` | Limpar seleção ou limpar a entrada ativa do filtro/editor |
| `/` ou `Ctrl+F` | Entrar no modo de filtro; digite para filtrar, `Ctrl+U` limpa, `Escape` sai |
| `Enter` | Enviar a seleção |
| `Ctrl+C` / `Escape` | Cancelar — a promise resolve com o símbolo de cancelamento |

## Exportação {#export}

Os exportadores transformam `(data, columns, options?)` em uma string:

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

Disponíveis: `exportToCSV`, `exportToTSV`, `exportToJSON`, `exportToHTML`, `exportToMarkdown`, `exportToText`. Os formatos de texto aplicam as funções `format` das colunas; JSON exporta valores brutos. `options.columns` restringe a exportação a um subconjunto de chaves de coluna.

## Edição {#editing}

`editable: true` abre um editor de célula no local. `editableColumns` restringe quais
colunas aceitam edições, `validateEdit` rejeita um valor com uma mensagem renderizada
como qualquer erro de prompt, e `onEdit` dispara quando uma alteração é confirmada:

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

Escape sai do editor sem confirmar. Enter confirma. Células numéricas e booleanas rejeitam valores inválidos. Edições bem-sucedidas atualizam seleção, ordenação e filtragem em conjunto, mantendo o foco na linha editada enquanto ela permanecer visível.

## Grandes volumes de dados {#large-data}

O renderizador desenha a janela de linhas visível. Filtragem e ordenação operam sobre todas as linhas carregadas. Para dados que chegam em lotes, `loadMore` é chamado
quando a navegação se aproxima do fim do que está carregado enquanto `hasMore` for verdadeiro; o contador de linhas
exibe `N+` enquanto puder haver mais. Retornar um lote vazio marca o fim. Este exemplo usa duas páginas em memória; uma aplicação pode buscar o próximo lote dentro de `loadMore`.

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

Passe o sinal fornecido para requisições de rede. Ele é abortado quando o prompt é concluído, cancelado ou falha. Resultados tardios são ignorados. Erros do carregador permanecem visíveis e a próxima navegação pode tentar carregar novamente.

`streamToArray` libera seu leitor e cancela a fonte quando interrompido antecipadamente. `asyncIterableToArray` fecha o iterador e observa o cancelamento entre as produções (*yields*). Passe o mesmo sinal para um produtor assíncrono para que E/S pendente possa parar. `loadChunked` avança pelo comprimento real da página. `batchAsync` limita a concorrência, interrompe novas admissões em caso de falha e aguarda as operações já admitidas antes de rejeitar.

## Segurança na exportação {#export-safety}

As exportações CSV e TSV aceitam `escapeFormulas: true`, que adiciona um prefixo a valores
que começam com `=`, `+`, `-` ou `@` para que uma planilha não os execute.
Isso vem desabilitado por padrão — um exportador não deve alterar dados silenciosamente — e vale
habilitar sempre que as linhas contiverem entrada não confiável.

## Veja também {#see-also}

- [Componentes](./components.md)
- [Cores e Temas](./theming.md)
