---
title: "表格"
description: "靜態表格算繪、具備排序與篩選功能的互動式導覽，以及資料匯出"
slug: "/zh-tw/docs/kit/table"
locale: "zh-tw"
canonicalId: "kit/table"
canonicalSha256: "83cdba564a02b1fe"
---

# 表格 {#tables}

`table` 用於單次算繪資料。`interactiveTable` 則在此基礎上加入了鍵盤導覽、選取、排序、篩選與編輯功能。

## 靜態表格 {#static-table}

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

### 欄位定義 {#columns}

每個欄位包含 `{ key, header }` 以及下列可選屬性：

- `width` - 正整數、`'auto'` 或 `'content'`
- `align` - `'left'`（預設）、`'center'`、`'right'`
- `format: (value, row) => string` - 格式化儲存格數值
- `style: (text, value, row) => string` - 為算繪後的文字著色（回傳 ANSI 字串，例如透過 `prism`）
- `ellipsis` - 當內容截斷時顯示 `...`
- `priority` - 數值越高，在窄版輸出時越晚被隱藏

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

### 表格選項 {#table-options}

- `borders` - `'single'`（預設）、`'double'`、`'rounded'`、`'ascii'`、`'none'`
- `width` - `'full'`（預設，符合終端機寬度）、`'auto'`（依內容調整），或大於 0 且不超過 1 的比例數值
- `compact` - 移除儲存格水平內距
- `showHeader`（預設 `true`）、`showRowNumbers`、`alternateRows`
- `wordWrap` - `'truncate'`（預設）或 `'wrap'`
- `alignment` - 所有欄位的預設對齊方式
- `maxHeight` - 限制算繪的資料列數
- `headerStyle` / `cellStyle` - 套用於整張表格的樣式函式
- `footer` - 字串，或包含各欄位表尾的 `{ text, columns }`；若傳入函式則會接收表格資料

欄位鍵（column keys）必須唯一。純文字標題與儲存格數值會自動移除終端機控制序列。格式化與樣式回呼則應提供受信任的顯示輸出。匯出功能會保留原始資料。

當欄位總寬度超過輸出寬度時，表格會回報隱藏了多少個欄位。互動式表格在左右移動時會保持目前焦點欄位可見，且視窗大小變更時會重新計算版面配置。設定 `width: 'auto'` 則會依內容寬度算繪所有欄位。

## 互動式表格 {#interactive-table}

`interactiveTable` 接收相同的資料與欄位定義，算繪即時互動檢視，並解析為所選取的資料列——或取消符號：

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

### 選項 {#options}

- `selectable` - `'none'`（預設）、`'single'`、`'multiple'`；`initialSelection` 可預先選取與 `data` 中相同的資料列物件
- `sortable` - 啟用排序；`initialSort: { key, direction }` 指定初始排序；單一欄位可設定 `sortable: false` 停用排序
- `filterable` - 啟用篩選輸入列；提供 `filterPlaceholder`、`filterColumns`（要搜尋的欄位鍵）或 `customFilter: (row, query) => boolean`
- `pageSize` - 每頁顯示的資料列數（預設 10）
- `message` - 顯示於表格上方的提示風格標題
- 回呼函式：`onSelect(rows)`、`onNavigate(row, index)`、`onSort(key, direction)`、`onFilter(query)`
- `validate` - 同步或非同步回呼，或 Standard Schema。若回傳錯誤訊息，表格會維持開啟狀態；在等待驗證期間同樣支援取消操作。

### 按鍵操作 {#keys}

| 按鍵 | 動作 |
|-----|--------|
| `↑` / `↓`（或 `k` / `j`） | 上下移動資料列 |
| `PageUp` / `PageDown`、`Home` / `End` | 翻頁與跳轉導覽 |
| `Space` | 切換目前焦點資料列的選取狀態 |
| `Ctrl+A` | 全選（`selectable: 'multiple'` 時） |
| `←` / `→` | 聚焦欄位，包含在窄版檢視區中隱藏的欄位 |
| `s` | 循環切換焦點欄位的排序方式（遞增、遞減、關閉） |
| `e` | 編輯焦點儲存格 |
| `Ctrl+U` | 清除選取項目，或清除作用中的篩選／編輯器輸入 |
| `/` 或 `Ctrl+F` | 進入篩選模式；輸入文字以篩選、`Ctrl+U` 清除、`Escape` 離開 |
| `Enter` | 送出選取結果 |
| `Ctrl+C` / `Escape` | 取消——Promise 解析為取消符號 |

## 匯出 {#export}

匯出函式會將 `(data, columns, options?)` 轉換為字串：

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

可用的匯出函式：`exportToCSV`、`exportToTSV`、`exportToJSON`、`exportToHTML`、`exportToMarkdown`、`exportToText`。文字格式會套用欄位的 `format` 函式；JSON 則會匯出原始數值。`options.columns` 可限制僅匯出特定欄位鍵的子集。

## 編輯功能 {#editing}

設定 `editable: true` 即可就地開啟儲存格編輯器。`editableColumns` 可限制允許編輯的欄位，`validateEdit` 若拒絕輸入值會像一般提示錯誤一樣顯示訊息，而 `onEdit` 則會在變更提交時觸發：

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

按 Escape 會離開編輯器且不提交變更；按 Enter 則提交變更。數值與布林欄位會拒絕無效的輸入。成功編輯後會一併更新選取狀態、排序與篩選結果，並只要該資料列仍可見，就會維持焦點於已編輯的資料列上。

## 大量資料 {#large-data}

算繪器僅會繪製可見視窗範圍內的資料列，而篩選與排序則會針對所有已載入的資料列運作。針對分批抵達的資料，當 `hasMore` 為 `true` 且導覽接近已載入資料尾端時，系統會呼叫 `loadMore`；在尚有更多資料時，列計數器會顯示為 `N+`。回傳空批次即代表資料結束。下方範例使用兩個記憶體內分頁；實際應用程式可在 `loadMore` 中擷取下一批資料。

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

請將傳入的訊號（signal）轉交給網路請求。當提示完成、取消或失敗時，該訊號將會中止，並忽略延遲抵達的結果。載入器錯誤會保留顯示於畫面上，且下次導覽時可重試載入。

`streamToArray` 會在提早停止時釋放讀取器（reader）並取消來源。`asyncIterableToArray` 會關閉迭代器（iterator）並在每次 yield 之間檢查取消狀態。請將同一個訊號傳遞給非同步產生器，以便停止待處理的 I/O。`loadChunked` 會依據實際分頁長度推進。`batchAsync` 則會限制並行度、在發生失敗時停止接收新任務，並等待已接收的操作完成後再拒絕（reject）。

## 匯出安全性 {#export-safety}

CSV 與 TSV 匯出支援 `escapeFormulas: true` 選項，會在以 `=`、`+`、`-` 或 `@` 開頭的數值前加上前綴，防止試算表軟體將其當作公式執行。此選項預設關閉（因為匯出器不應擅自靜默修改資料），但只要資料列包含任何不可信輸入，皆建議開啟此選項。

## 延伸閱讀 {#see-also}

- [元件](./components.md)
- [色彩與佈景主題](./theming.md)
