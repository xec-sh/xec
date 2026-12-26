---
title: "Thư viện Kit"
description: "Hộp thoại nhập liệu, con quay chờ, bảng biểu và màu sắc cho ứng dụng dòng lệnh"
slug: "/vi/docs/kit"
locale: "vi"
canonicalId: "kit/index"
canonicalSha256: "0d6d1eff3673bdf5"
---

# Thư viện Kit {#kit-library}

`@xec-sh/kit` cung cấp giao diện terminal cho CLI của Xec và hoạt động như một thư viện độc lập cho các hộp thoại nhập liệu (prompt), con quay chờ (spinner), thanh tiến trình, bảng biểu và màu sắc. Thư viện hỗ trợ Node.js 20+ và Bun 1.2+. Kit 0.13 không có phần phụ thuộc lúc chạy (runtime dependency). Các điều khiển terminal và màu sắc dùng chung module ANSI riêng của Kit.

Thiết lập [registry của dự án](../introduction/installation.md#project-installation) cho npm.

```bash
npm install --save-exact @xec-sh/kit@0.13.10
```

Phần lõi của prompt được điều chỉnh từ [Clack](https://github.com/bombshell-dev/clack) (MIT).

## Một luồng prompt hoàn chỉnh {#a-complete-prompt-flow}

```typescript
import { intro, outro, text, select, confirm, isCancel } from '@xec-sh/kit';

async function configure() {
  intro('create-app');
  const name = await text({ message: 'Project name?' });
  if (isCancel(name)) return;

  const template = await select({
    message: 'Pick a template',
    options: [
      { value: 'ts', label: 'TypeScript' },
      { value: 'js', label: 'JavaScript' },
    ],
  });
  if (isCancel(template)) return;

  const approved = await confirm({ message: 'Use these settings?' });
  if (approved !== true) return;
  outro(`${name} uses ${template}`);
}

await configure();
```

## Thành phần nằm ở đâu {#what-is-where}

| Nhóm | Thành phần xuất khẩu (Exports) | Trang |
|------|---------|------|
| Hộp thoại nhập liệu | `text`, `multiline`, `confirm`, `password`, `select`, `multiselect`, `groupMultiselect`, `autocomplete`, `autocompleteMultiselect`, `selectKey`, `date`, `path`, `group`, `isCancel`, `CANCEL_SYMBOL` | [Prompts](./prompts.md) |
| Thành phần đầu ra | `log`, `note`, `box`, `spinner`, `progress`, `tasks`, `taskLog`, `intro`, `outro`, `cancel`, `stream` | [Components](./components.md) |
| Bảng biểu | `table`, `interactiveTable`, `exportToCSV` và các trình xuất khác | [Tables](./table.md) |
| Màu sắc và chủ đề | `prism`, `settings`, `updateSettings`, `DEFAULT_THEME`, `isAccessible` | [Colors & Theming](./theming.md) |

## Quy tắc thiết kế {#design-rules}

- **Mọi prompt đều có thể hủy.** Nhấn Ctrl-C, Escape hoặc một tín hiệu bị hủy (aborted signal) sẽ trả về `CANCEL_SYMBOL`. `isCancel` thu hẹp kiểu kết quả trước khi sử dụng. Một nhóm bị hủy sẽ dừng các prompt còn lại của nó.
- **Một chủ đề (theme), bảy vai trò.** Các thành phần không bao giờ mã hóa cứng màu sắc — chúng lấy từ một theme (`accent`, `activity`, `success`, `warning`, `error`, `info`, `muted`) mà chỉ một lần gọi `updateSettings` có thể định kiểu lại. Xem [Màu sắc & Chủ đề](./theming.md).
- **Unicode có dự phòng ASCII.** Các ký hiệu, khung hình spinner và đường viền tự động hạ cấp trên các terminal không hỗ trợ Unicode.
- **Đầu ra hỗ trợ khả năng tiếp cận (accessible) được dùng chung.** Các tùy chọn theo từng lần gọi, thiết lập toàn cục và `ACCESSIBLE` chọn chế độ hiển thị chỉ nối thêm (append-only) cho các prompt và chỉ báo.
- **Xác thực có thể cắm ghép.** Các prompt chấp nhận một hàm thuần túy hoặc bất kỳ trình xác thực [Standard Schema](https://standardschema.dev) nào với kết quả đồng bộ hoặc bất đồng bộ. Xem [Prompts](./prompts.md#validation).

## Sử dụng trong Xec Scripts {#use-in-xec-scripts}

Các script Xec có sẵn kit mà không cần cài đặt — nó khả dụng qua biến toàn cục `kit` và qua `prism` cho màu sắc:

```typescript
// deploy.ts — run with: xec deploy.ts
const env = await kit.select({
  message: 'Deploy where?',
  options: [{ value: 'staging' }, { value: 'production' }],
});
```

## Chạy bộ sưu tập thành phần {#run-the-component-gallery}

Mỗi ví dụ của Kit đều có thể chạy trực tiếp bằng Bun từ thư mục gốc của kho lưu trữ mà không cần build gói:

```bash
bun packages/kit/examples/01-text.ts
bun packages/kit/examples/15-interactive-table.ts
bun packages/kit/examples/20-full-app.ts
ACCESSIBLE=1 NO_COLOR=1 bun packages/kit/examples/17-stream.ts
```

[Bộ sưu tập 21 ví dụ](https://github.com/xec-sh/xec/tree/main/packages/kit/examples) bao quát các prompt, xác thực, tự động hoàn thành, bảng biểu, truyền luồng, chủ đề và hủy bỏ. Các ví dụ trong workspace import điểm vào mã nguồn công khai; các ứng dụng đã cài đặt thì import `@xec-sh/kit`. Các ví dụ lưu trạng thái trong bộ nhớ và dùng các giá trị giả lập; chúng không triển khai hạ tầng thật.

Trình trợ giúp màu sắc terminal của Kit có tên là `prism`. Nó tách biệt với hệ thống thiết kế React Omnitron Prism dùng để kết xuất trang tài liệu này.

## Xem thêm {#see-also}

- [Prompts](./prompts.md)
- [Thành phần](./components.md)
- [Bảng biểu](./table.md)
- [Màu sắc & Chủ đề](./theming.md)
