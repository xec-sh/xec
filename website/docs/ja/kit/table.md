---
title: "テーブル"
description: "静的テーブルのレンダリング、ソートとフィルタリングを備えた対話型ナビゲーション、データエクスポート"
slug: "/ja/docs/kit/table"
locale: "ja"
canonicalId: "kit/table"
canonicalSha256: "83cdba564a02b1fe"
---

# テーブル {#tables}

`table` はデータを 1 回レンダリングします。`interactiveTable` はキーボードナビゲーション、選択、ソート、フィルタリング、および編集機能を追加します。

## 静的テーブル {#static-table}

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

### カラム {#columns}

カラムは `{ key, header }` に加えて以下を指定できます。

- `width` - 正の整数、`'auto'`、または `'content'`
- `align` - `'left'`（デフォルト）、`'center'`、`'right'`
- `format: (value, row) => string` - セルの値をレンダリング
- `style: (text, value, row) => string` - レンダリングされたテキストに色を付ける（例: `prism` 経由で ANSI 文字列を返す）
- `ellipsis` - 切り詰められたときに `...` を表示
- `priority` - 値が大きいほど、狭い出力幅でもカラムが長く表示され続ける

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

### テーブルオプション {#table-options}

- `borders` - `'single'`（デフォルト）、`'double'`、`'rounded'`、`'ascii'`、`'none'`
- `width` - `'full'`（デフォルト、ターミナル幅）、`'auto'`（コンテンツに合わせる）、または 0 より大きく 1 以下の割合
- `compact` - セルの水平方向のパディングを削除
- `showHeader`（デフォルト `true`）、`showRowNumbers`、`alternateRows`
- `wordWrap` - `'truncate'`（デフォルト）または `'wrap'`
- `alignment` - すべてのカラムのデフォルト配置
- `maxHeight` - レンダリングする行数の上限
- `headerStyle` / `cellStyle` - テーブル全体に適用されるスタイル関数
- `footer` - 文字列、またはカラムごとのフッターを持つ `{ text, columns }`。関数を指定した場合はデータを受け取る

カラムキーは一意である必要があります。プレーンなヘッダーと値からはターミナル制御シーケンスが除去されます。フォーマットおよびスタイルのコールバックは信頼された表示出力を提供します。エクスポートでは元のデータが保持されます。

カラムが出力幅を超える場合、テーブルは非表示になっているカラム数を報告します。対話型テーブルでは、左右に移動するとフォーカス中のカラムが表示状態に保たれます。リサイズするとレイアウトが再計算されます。`width: 'auto'` はすべてのカラムをそれぞれのコンテンツ幅でレンダリングします。

## 対話型テーブル {#interactive-table}

`interactiveTable` は同じデータとカラムを受け取り、ライブビューをレンダリングして、選択された行（またはキャンセルシンボル）で解決します。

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

### オプション {#options}

- `selectable` - `'none'`（デフォルト）、`'single'`、`'multiple'`。`initialSelection` は `data` で渡されたものと同じ行オブジェクトを事前選択する
- `sortable` - ソートを有効化。`initialSort: { key, direction }` でソート済み状態で開始。カラムごとの `sortable: false` でそのカラムをソート対象外にする
- `filterable` - フィルター行を有効化。`filterPlaceholder`、`filterColumns`（検索対象のキー）、または `customFilter: (row, query) => boolean`
- `pageSize` - 1 ページあたりの表示行数（デフォルト 10）
- `message` - テーブル上部に表示するプロンプト風のタイトル
- コールバック: `onSelect(rows)`、`onNavigate(row, index)`、`onSort(key, direction)`、`onFilter(query)`
- `validate` - 同期または非同期のコールバック、あるいは Standard Schema。メッセージが返されるとテーブルは開いたままになる。バリデーションの待機中もキャンセルが可能

### キー操作 {#keys}

| キー | 操作 |
|-----|--------|
| `↑` / `↓`（または `k` / `j`） | 行間の移動 |
| `PageUp` / `PageDown`、`Home` / `End` | ページ移動および先頭・末尾へのジャンプ |
| `Space` | フォーカス中の行の選択を切り替え |
| `Ctrl+A` | すべて選択（`selectable: 'multiple'` の場合） |
| `←` / `→` | 狭いビューポートで隠れているカラムを含め、カラムにフォーカス |
| `s` | フォーカス中のカラムのソートを昇順・降順・オフで切り替え |
| `e` | フォーカス中のセルを編集 |
| `Ctrl+U` | 選択を解除、またはアクティブなフィルター／エディタ入力をクリア |
| `/` または `Ctrl+F` | フィルターモードに入る。入力で絞り込み、`Ctrl+U` でクリア、`Escape` で終了 |
| `Enter` | 選択を確定 |
| `Ctrl+C` / `Escape` | キャンセル — Promise はキャンセルシンボルで解決 |

## エクスポート {#export}

エクスポータは `(data, columns, options?)` を文字列に変換します。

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

利用可能な関数: `exportToCSV`、`exportToTSV`、`exportToJSON`、`exportToHTML`、`exportToMarkdown`、`exportToText`。テキスト形式はカラムの `format` 関数を適用します。JSON は生の値をエクスポートします。`options.columns` を指定すると、エクスポート対象をカラムキーのサブセットに制限できます。

## 編集 {#editing}

`editable: true` を指定すると、その場でセルエディタが開きます。`editableColumns` は編集を受け付けるカラムを制限し、`validateEdit` は通常のプロンプトエラーと同様にレンダリングされるメッセージで値を拒否し、`onEdit` は変更が確定したときに呼び出されます。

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

Escape キーは変更を確定せずにエディタを閉じます。Enter キーは変更を確定します。数値および真偽値のセルは無効な値を拒否します。編集が成功すると、選択状態、ソート、フィルタリングがまとめて更新され、編集された行が表示されている間はその行にフォーカスが維持されます。

## 大規模データ {#large-data}

レンダラーは表示中の行ウィンドウのみを描画します。フィルタリングとソートは読み込み済みのすべての行に対して実行されます。バッチで到着するデータについては、`hasMore` が `true` の間にナビゲーションが読み込み済みデータの末尾に近づくと `loadMore` が呼び出されます。さらにデータが存在し得る間、行カウンタには `N+` と表示されます。空のバッチを返すと末尾に到達したことを示します。次の例ではメモリ上の 2 ページを使用していますが、アプリケーションでは `loadMore` 内で次のバッチを取得できます。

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

渡されたシグナルをネットワークリクエストに引き継いでください。プロンプトが完了、キャンセル、または失敗すると、このシグナルは中断されます。遅延して到着した結果は破棄されます。ローダーのエラーは表示されたままになり、次回のナビゲーションで読み込みを再試行できます。

`streamToArray` は早期に停止された際にリーダーを解放し、ソースをキャンセルします。`asyncIterableToArray` はイテレータを閉じ、yield の合間でキャンセルを監視します。保留中の I/O を停止できるよう、同じシグナルを非同期プロデューサにも渡してください。`loadChunked` は実際のページ長に従って処理を進めます。`batchAsync` は同時実行数を制限し、失敗時には新規受付を停止し、すでに受け付けた操作の完了を待ってから拒否（reject）します。

## エクスポートの安全性 {#export-safety}

CSV および TSV のエクスポートは `escapeFormulas: true` を受け付けます。これにより、`=`、`+`、`-`、`@` で始まる値にプレフィックスが付けられ、スプレッドシート上で数式として実行されるのを防ぎます。エクスポータがデータを暗黙のうちに改変しないようデフォルトではオフになっていますが、行に信頼できない入力が含まれる場合は常に有効にすることをおすすめします。

## 関連項目 {#see-also}

- [コンポーネント](./components.md)
- [カラーとテーマ設定](./theming.md)
