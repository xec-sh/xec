---
title: "Bảng (Tables)"
description: "Hiển thị bảng tĩnh, điều hướng tương tác có sắp xếp và lọc, và xuất dữ liệu"
slug: "/vi/docs/kit/table"
locale: "vi"
canonicalId: "kit/table"
canonicalSha256: "83cdba564a02b1fe"
---

# Bảng (Tables) {#tables}

`table` hiển thị dữ liệu một lần. `interactiveTable` bổ sung điều hướng bằng bàn phím, chọn dòng, sắp xếp, lọc và chỉnh sửa.

## Bảng tĩnh {#static-table}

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

### Cột {#columns}

Một cột gồm `{ key, header }` cộng thêm:

- `width` - số nguyên dương, `'auto'` hoặc `'content'`
- `align` - `'left'` (mặc định), `'center'`, `'right'`
- `format: (value, row) => string` - định dạng giá trị ô
- `style: (text, value, row) => string` - tô màu văn bản đã định dạng (trả về chuỗi ANSI, ví dụ qua `prism`)
- `ellipsis` - hiển thị `...` khi bị cắt ngắn
- `priority` - giá trị cao hơn giúp cột được giữ hiển thị lâu hơn trên màn hình hẹp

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

### Tùy chọn bảng {#table-options}

- `borders` - `'single'` (mặc định), `'double'`, `'rounded'`, `'ascii'`, `'none'`
- `width` - `'full'` (mặc định, chiều rộng terminal), `'auto'` (khớp nội dung) hoặc một phân số lớn hơn 0 và nhỏ hơn hoặc bằng 1
- `compact` - bỏ khoảng đệm ngang trong ô
- `showHeader` (mặc định `true`), `showRowNumbers`, `alternateRows`
- `wordWrap` - `'truncate'` (mặc định) hoặc `'wrap'`
- `alignment` - căn lề mặc định cho tất cả các cột
- `maxHeight` - giới hạn số dòng được hiển thị
- `headerStyle` / `cellStyle` - các hàm tạo kiểu áp dụng cho toàn bảng
- `footer` - một chuỗi, hoặc `{ text, columns }` kèm chân trang cho từng cột; hàm sẽ nhận toàn bộ dữ liệu

Khóa cột phải là duy nhất. Tiêu đề và giá trị thuần được loại bỏ các chuỗi điều khiển terminal. Các callback định dạng và tạo kiểu cung cấp đầu ra hiển thị đáng tin cậy. Khi xuất dữ liệu, giá trị gốc vẫn được giữ nguyên.

Khi số cột vượt quá chiều rộng đầu ra, bảng sẽ báo cáo có bao nhiêu cột đang bị ẩn. Bảng tương tác giữ cột đang được chọn luôn hiển thị khi bạn di chuyển sang trái hoặc phải. Thay đổi kích thước cửa sổ sẽ tính lại bố cục. `width: 'auto'` hiển thị tất cả cột theo chiều rộng nội dung của chúng.

## Bảng tương tác {#interactive-table}

`interactiveTable` nhận cùng dữ liệu và cấu hình cột, hiển thị giao diện trực tiếp và resolve với các dòng đã chọn — hoặc ký hiệu hủy bỏ:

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

### Tùy chọn {#options}

- `selectable` - `'none'` (mặc định), `'single'`, `'multiple'`; `initialSelection` chọn sẵn đúng các đối tượng dòng đã truyền trong `data`
- `sortable` - bật tính năng sắp xếp; `initialSort: { key, direction }` bắt đầu ở trạng thái đã sắp xếp; đặt `sortable: false` trên từng cột để loại trừ cột đó
- `filterable` - bật dòng lọc; `filterPlaceholder`, `filterColumns` (các khóa dùng để tìm kiếm) hoặc `customFilter: (row, query) => boolean`
- `pageSize` - số dòng hiển thị mỗi trang (mặc định 10)
- `message` - tiêu đề kiểu prompt ở phía trên bảng
- Callback: `onSelect(rows)`, `onNavigate(row, index)`, `onSort(key, direction)`, `onFilter(query)`
- `validate` - callback đồng bộ hoặc bất đồng bộ, hoặc Standard Schema. Trả về thông báo lỗi sẽ giữ bảng tiếp tục mở. Việc hủy vẫn hoạt động trong lúc đang chờ xác thực.

### Phím tắt {#keys}

| Phím | Hành động |
|-----|--------|
| `↑` / `↓` (hoặc `k` / `j`) | Di chuyển giữa các dòng |
| `PageUp` / `PageDown`, `Home` / `End` | Điều hướng theo trang và nhảy nhanh |
| `Space` | Bật/tắt chọn dòng đang trỏ |
| `Ctrl+A` | Chọn tất cả (`selectable: 'multiple'`) |
| `←` / `→` | Trỏ sang cột khác, bao gồm cả các cột bị ẩn do khung nhìn hẹp |
| `s` | Chuyển vòng chế độ sắp xếp trên cột đang trỏ: tăng dần, giảm dần và tắt |
| `e` | Chỉnh sửa ô đang trỏ |
| `Ctrl+U` | Xóa vùng chọn, hoặc xóa nội dung đang nhập ở bộ lọc/trình chỉnh sửa |
| `/` hoặc `Ctrl+F` | Vào chế độ lọc; gõ để lọc, `Ctrl+U` xóa nội dung, `Escape` thoát |
| `Enter` | Gửi danh sách dòng đã chọn |
| `Ctrl+C` / `Escape` | Hủy — promise resolve với ký hiệu hủy bỏ |

## Xuất dữ liệu {#export}

Các trình xuất dữ liệu chuyển đổi `(data, columns, options?)` thành một chuỗi:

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

Các hàm sẵn có: `exportToCSV`, `exportToTSV`, `exportToJSON`, `exportToHTML`, `exportToMarkdown`, `exportToText`. Các định dạng văn bản áp dụng hàm `format` của cột; JSON xuất ra giá trị thô. `options.columns` giới hạn việc xuất theo một tập con các khóa cột.

## Chỉnh sửa {#editing}

`editable: true` mở trình chỉnh sửa ô ngay tại chỗ. `editableColumns` giới hạn những
cột nào cho phép chỉnh sửa, `validateEdit` từ chối giá trị kèm thông báo lỗi hiển thị
giống như mọi prompt thông thường, và `onEdit` kích hoạt khi thay đổi được xác nhận:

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

Escape thoát khỏi trình chỉnh sửa mà không lưu. Enter xác nhận lưu. Các ô kiểu số và boolean từ chối giá trị không hợp lệ. Chỉnh sửa thành công sẽ cập nhật đồng bộ trạng thái chọn, sắp xếp và lọc, đồng thời giữ tiêu điểm trên dòng vừa sửa nếu dòng đó vẫn đang hiển thị.

## Dữ liệu lớn {#large-data}

Trình kết xuất chỉ vẽ cửa sổ các dòng đang hiển thị. Việc lọc và sắp xếp hoạt động trên toàn bộ các dòng đã nạp. Với dữ liệu đến theo từng đợt, `loadMore` được gọi
khi điều hướng gần đến cuối phần đã nạp trong lúc `hasMore` là `true`; bộ đếm dòng
hiển thị `N+` khi có thể còn dữ liệu. Trả về một mảng rỗng sẽ đánh dấu kết thúc. Ví dụ này dùng hai trang trong bộ nhớ; ứng dụng thực tế có thể tải đợt tiếp theo bên trong `loadMore`.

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

Hãy truyền signal được cấp cho các yêu cầu mạng. Nó sẽ tự hủy khi prompt hoàn tất, bị hủy hoặc thất bại. Các kết quả đến muộn sẽ bị bỏ qua. Lỗi khi tải vẫn được hiển thị và lần điều hướng tiếp theo có thể thử tải lại.

`streamToArray` giải phóng reader và hủy nguồn khi bị dừng sớm. `asyncIterableToArray` đóng iterator và kiểm tra trạng thái hủy giữa các lần `yield`. Hãy truyền cùng signal đó cho producer bất đồng bộ để có thể dừng các tác vụ I/O đang chờ. `loadChunked` tiến bước theo độ dài thực tế của trang. `batchAsync` giới hạn mức đồng thời, ngừng tiếp nhận mới khi có lỗi và chờ các thao tác đã tiếp nhận hoàn tất trước khi reject.

## An toàn khi xuất dữ liệu {#export-safety}

Xuất CSV và TSV hỗ trợ tùy chọn `escapeFormulas: true`, thêm tiền tố cho các giá trị
bắt đầu bằng `=`, `+`, `-` hoặc `@` để bảng tính không thực thi chúng.
Tùy chọn này tắt theo mặc định — trình xuất không được âm thầm làm biến đổi dữ liệu — và nên
bật bất cứ khi nào các dòng có chứa dữ liệu đầu vào không đáng tin cậy.

## Xem thêm {#see-also}

- [Thành phần UI](./components.md)
- [Màu sắc & Giao diện](./theming.md)
