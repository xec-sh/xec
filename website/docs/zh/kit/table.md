---
title: "表格"
description: "静态表格渲染、支持排序与筛选的交互式导航以及数据导出"
slug: "/zh/docs/kit/table"
locale: "zh"
canonicalId: "kit/table"
canonicalSha256: "83cdba564a02b1fe"
---

# 表格 {#tables}

`table` 用于一次性渲染数据。`interactiveTable` 则增加了键盘导航、选择、排序、筛选和编辑功能。

## 静态表格 {#static-table}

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

### 列定义 {#columns}

列定义为一个 `{ key, header }` 对象，并可附加以下属性：

- `width` - 正整数、`'auto'` 或 `'content'`
- `align` - `'left'`（默认）、`'center'`、`'right'`
- `format: (value, row) => string` - 格式化单元格值
- `style: (text, value, row) => string` - 为渲染文本着色（返回 ANSI 字符串，例如通过 `prism` 生成）
- `ellipsis` - 截断时显示 `...`
- `priority` - 数值越高，在窄输出宽度下该列保留可见的时间越久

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

### 表格选项 {#table-options}

- `borders` - `'single'`（默认）、`'double'`、`'rounded'`、`'ascii'`、`'none'`
- `width` - `'full'`（默认，终端宽度）、`'auto'`（自适应内容）或大于 0 且至多为 1 的比例值
- `compact` - 移除水平方向单元格内边距
- `showHeader`（默认 `true`）、`showRowNumbers`、`alternateRows`
- `wordWrap` - `'truncate'`（默认）或 `'wrap'`
- `alignment` - 所有列的默认对齐方式
- `maxHeight` - 限制渲染的行数上限
- `headerStyle` / `cellStyle` - 应用于整个表格的样式函数
- `footer` - 字符串，或包含各列页脚的 `{ text, columns }`；若为函数则会接收数据作为参数

列键必须唯一。普通表头与单元格值中的终端控制序列会被剥离。格式化与样式回调应提供可信的显示输出。导出功能会保留原始数据。

当列宽超出输出宽度时，表格会报告有多少列被隐藏。交互式表格会在左右移动时保持当前聚焦列可见，终端尺寸变化时会重新计算布局。`width: 'auto'` 会按内容宽度渲染所有列。

## 交互式表格 {#interactive-table}

`interactiveTable` 接收相同的数据与列定义，渲染实时视图，并最终以选中的行（或取消符号）解析：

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

### 选项 {#options}

- `selectable` - `'none'`（默认）、`'single'`、`'multiple'`；`initialSelection` 用于预选 `data` 中传入的同一批行对象
- `sortable` - 启用排序；`initialSort: { key, direction }` 指定初始排序；可在单列设置 `sortable: false` 以取消该列排序
- `filterable` - 启用筛选行；支持 `filterPlaceholder`、`filterColumns`（要搜索的列键）或 `customFilter: (row, query) => boolean`
- `pageSize` - 每页可见行数（默认 10）
- `message` - 显示在表格上方的提示样式标题
- 回调：`onSelect(rows)`、`onNavigate(row, index)`、`onSort(key, direction)`、`onFilter(query)`
- `validate` - 同步或异步回调，或 Standard Schema。若返回错误消息则会保持表格开启。等待校验期间同样支持取消操作。

### 按键说明 {#keys}

| 按键 | 操作 |
|-----|--------|
| `↑` / `↓`（或 `k` / `j`） | 在行之间移动 |
| `PageUp` / `PageDown`、`Home` / `End` | 翻页与跳转导航 |
| `Space` | 切换聚焦行的选中状态 |
| `Ctrl+A` | 全选（`selectable: 'multiple'`） |
| `←` / `→` | 聚焦列，包括窄视口下被隐藏的列 |
| `s` | 按升序、降序和关闭循环切换聚焦列的排序状态 |
| `e` | 编辑当前聚焦的单元格 |
| `Ctrl+U` | 清空选中项，或清空当前筛选/编辑器输入 |
| `/` 或 `Ctrl+F` | 进入筛选模式；输入内容筛选，`Ctrl+U` 清空，`Escape` 退出 |
| `Enter` | 提交所选内容 |
| `Ctrl+C` / `Escape` | 取消——Promise 以取消符号解析 |

## 导出 {#export}

导出器将 `(data, columns, options?)` 转换为字符串：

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

可用函数：`exportToCSV`、`exportToTSV`、`exportToJSON`、`exportToHTML`、`exportToMarkdown`、`exportToText`。文本类格式会应用列的 `format` 函数；JSON 导出原始值。`options.columns` 可将导出限制为列键的子集。

## 编辑 {#editing}

`editable: true` 可就地打开单元格编辑器。`editableColumns` 用于限制允许编辑的列，`validateEdit` 会在拒绝值时像普通提示错误一样渲染错误消息，`onEdit` 则在变更提交时触发：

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

按 Escape 退出编辑器且不提交更改，按 Enter 提交。数值型和布尔型单元格会拒绝无效值。编辑成功后会同步更新选中状态、排序与筛选结果，并在该行仍可见时保持焦点停留在被编辑的行上。

## 大数据量处理 {#large-data}

渲染器仅绘制可见的行窗口，而筛选与排序作用于所有已加载的行。对于分批到达的数据，当 `hasMore` 为 true 且导航接近已加载末尾时，会调用 `loadMore`；在可能存在更多数据时，行计数器会显示 `N+`。返回空批次即表示已到末尾。下面示例使用了两个内存分页；实际应用中可以在 `loadMore` 内拉取下一批数据。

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

请将传入的 signal 传递给网络请求。当提示完成、被取消或失败时，该信号会中止，迟到的结果会被忽略。加载器错误会保持可见，后续导航可以重试加载。

`streamToArray` 会在提前停止时释放其 reader 并取消数据源。`asyncIterableToArray` 会关闭迭代器并在每次 yield 之间观察取消状态。请将同一 signal 传递给异步生产者，以便及时停止挂起的 I/O。`loadChunked` 按实际分页长度递增。`batchAsync` 限制并发数、在失败时停止准入，并在拒绝前等待已准入的操作完成。

## 导出安全 {#export-safety}

CSV 与 TSV 导出支持 `escapeFormulas: true`，它会在以 `=`、`+`、`-` 或 `@` 开头的值前添加前缀，防止电子表格将其作为公式执行。该选项默认关闭——导出器不得静默篡改数据——只要行中包含不可信输入，就值得开启此选项。

## 另请参阅 {#see-also}

- [组件](./components.md)
- [颜色与主题](./theming.md)
