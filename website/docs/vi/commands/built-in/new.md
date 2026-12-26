---
title: "new"
description: "Tạo các mẫu khởi tạo dự án, script, lệnh, tác vụ và hồ sơ có thể chạy được"
slug: "/vi/docs/commands/built-in/new"
locale: "vi"
canonicalId: "commands/built-in/new"
canonicalSha256: "ef1ee28157377344"
---

# new {#new}

`new` tạo khung khởi tạo nhỏ gọn do bạn sở hữu và kiểm duyệt. Lệnh này không triển khai ứng dụng hay đăng ký một runtime mở rộng nào.

:::note Khởi tạo mẫu của Xec 0.13.0
Các ví dụ sử dụng Xec 0.13.10. Phiên bản 0.12.0 có các mẫu dự án, tác vụ và hồ sơ cũ hơn, một trình tạo extension không hiệu lực và các tùy chọn không thực hiện hành vi như mô tả. Mã nguồn hiện tại đã sửa các mẫu khởi tạo đó, từ chối các bản xem trước không được hỗ trợ và loại bỏ `--from` cũng như tùy chọn `new --profile` không có tác dụng. Hãy dùng cấu hình rõ ràng đã được kiểm duyệt trên 0.12.0.
:::

## Cú pháp {#synopsis}

```bash
pnpm exec xec new [type] [name] [options]
pnpm exec xec n [type] [name] [options]
pnpm exec xec init [type] [name] [options]
```

## Tham số {#arguments}

Các loại được hỗ trợ gồm `project`, `script`, `command`, `task` và `profile`. Khi chạy trong terminal tương tác, các lựa chọn bị bỏ qua sẽ hiển thị lời nhắc. Trong pipe hoặc CI, hãy cung cấp rõ loại và tên; `new project` có thể khởi tạo ngay thư mục hiện tại.

## Tùy chọn {#options}

| Tùy chọn | Phạm vi |
| --- | --- |
| `-d, --desc <text>` | Mô tả thành phần được tạo |
| `-f, --force` | Ghi đè rõ ràng thành phần hiện có trùng tên |
| `-m, --minimal` | Dự án không kèm script mẫu và tài liệu |
| `--skip-git` | Không khởi tạo Git cho dự án |
| `--advanced` | Script/lệnh mở rộng hoặc tác vụ nhiều bước/hồ sơ mục tiêu cục bộ |
| `--js` | Tạo JavaScript thay vì TypeScript cho script/lệnh |
| `-c, --config <path>` | Tệp chỉ định rõ được chỉnh sửa bởi `new task` hoặc `new profile` |

Không có thao tác tải mẫu hay kích hoạt hồ sơ nào. Mã nguồn hiện tại từ chối `--dry-run` và `--output` phi văn bản trước khi ghi bất cứ thứ gì: lệnh không thể tạo bản xem trước khung khởi tạo tổng quát trung thực hay biên nhận có cấu trúc. Hãy tạo trong một thư mục cô lập để kiểm tra mẫu khởi tạo trước khi đưa vào sử dụng.

## Khởi tạo dự án {#project-creation}

Trước khi chạy `pnpm add`, hãy cấu hình [registry cho pnpm 12](../../introduction/installation.md#project-installation) trong dự án được tạo.

```bash
pnpm exec xec new project automation --skip-git --desc 'Project operations'
cd automation
pnpm add -D -E @xec-sh/cli@0.13.10
pnpm exec xec run check
```

Trong một dự án Node đã có sẵn, lệnh sử dụng thư mục dự án hiện tại và siêu dữ liệu của nó. Hãy kiểm tra lại thư mục được phát hiện; việc truyền tên không ép tạo dự án lồng nhau khi `package.json` đã tồn tại. `--force` cho phép thay thế cấu hình Xec của dự án đó.

Khung khởi tạo tiêu chuẩn bao gồm một tác vụ `hello` có thể chạy được và một chuỗi `check` kiểm tra Node rồi gọi `hello`. Chế độ tối giản chỉ giữ lại cấu hình gọn nhẹ. Lệnh không tự động cài đặt các gói phụ thuộc thay bạn.

:::filetree{title="Dự án tiêu chuẩn"}
- `.xec/`
  - `config.yaml` — Định nghĩa tác vụ có thể chạy được
  - `.gitignore` — Danh sách loại trừ tệp cục bộ được tạo sẵn
  - `scripts/`
    - `example.ts` — Ví dụ script cục bộ
  - `commands/` — Các lệnh gốc của dự án
- `package.json` — Siêu dữ liệu dự án mới và kiểu lệnh
- `README.md` — Hướng dẫn sử dụng; nội dung README hiện có được giữ nguyên
:::

### Khởi tạo Git {#git-integration}

Trong terminal tương tác, lệnh sẽ đề nghị khởi tạo Git trừ khi có cờ `--skip-git`. Khi chạy không tương tác, lệnh không khởi tạo Git. Mã nguồn hiện tại chỉ chạy `git init` sau khi được xác nhận; nó không stage cây thư mục làm việc hay tạo commit. Hãy kiểm tra lại nội dung được tạo và tự mình commit.

## Script {#script-creation}

```bash
pnpm exec xec new script inspect-runtime --desc 'Inspect the local runtime'
pnpm exec xec run .xec/scripts/inspect-runtime.ts
pnpm exec xec new script inspect-target --advanced --js
pnpm exec xec run .xec/scripts/inspect-target.js -- --dry-run
```

### Tệp script {#file-permissions}

Các script được ghi vào `.xec/scripts/` và được cấp quyền thực thi. Mẫu cơ bản thực hiện các quan sát cục bộ. Mẫu nâng cao tự phân tích các đối số `--env`, `--dry-run` và `--verbose` của riêng nó. Môi trường development chọn cục bộ; staging/production yêu cầu mục tiêu SSH được cấu hình tương ứng và không bao giờ tự lùi về thực thi cục bộ. Cơ chế thử lại chỉ áp dụng cho thao tác kiểm tra runtime mang tính lũy đẳng (idempotent).

Trong mã nguồn hiện tại, chế độ xem trước của nó không cho phép đánh giá lệnh trong cấu hình và không thực thi bước kiểm tra runtime. Nó vẫn là một chương trình bình thường mà bạn phải kiểm duyệt trước khi thêm các tác động thực tế hoặc thêm hành vi thử lại.

## Lệnh gốc {#command-creation}

```bash
pnpm exec xec new command inspect-app
pnpm exec xec inspect-app --help
pnpm exec xec new command inventory --advanced --js
pnpm exec xec inventory list
```

Các lệnh được ghi vào `.xec/commands/` và đăng ký thông qua Commander. Ví dụ nâng cao minh họa các lệnh con và xác nhận rõ ràng. Các hành động tạo/xóa mẫu của nó chỉ mang tính minh họa; chúng không lưu trữ danh mục bền vững nào. Hãy thay thế chúng bằng thao tác sở hữu thực tế trước khi coi lệnh đó là một API ứng dụng.

Không cần tệp kê khai extension, lớp CLI cơ sở riêng hay trình phân tích chuyển tiếp thứ hai nào. Xem [Phát triển lệnh gốc](../custom/creating-commands.md).

## Tác vụ và hồ sơ {#task-creation}

```bash
pnpm exec xec new task inspect --advanced --desc 'Check runtime and print a message'
pnpm exec xec run inspect --message 'Reviewed input'
pnpm exec xec new profile staging --advanced
XEC_PROFILE=staging pnpm exec xec run inspect
```

Các tác vụ và hồ sơ được thêm vào tệp dự án, hoặc tệp `--config` được chọn rõ ràng. Các mục đã tồn tại cùng tên cần `--force` để thay thế. Cấu hình được tạo ra sẽ được xác thực trước khi lưu, và phần mô tả vẫn giữ nguyên dạng dữ liệu YAML nguyên bản ngay cả khi chứa dấu câu hoặc ký tự xuống dòng.

Tác vụ nâng cao có một tham số chuỗi được khai báo, một ánh xạ biến môi trường của tác vụ và hai bước lệnh cục bộ. Nó không tự bịa ra lịch chạy, hook sự kiện, triển khai tự động hay khôi phục (rollback).

### Hồ sơ {#profile-creation}

Hồ sơ nâng cao bổ sung biến `NODE_ENV` cho mục tiêu cục bộ; nó không tham chiếu tới hồ sơ cơ sở hay máy chủ từ xa không tồn tại. Ví dụ cuối cùng sử dụng cú pháp gán biến môi trường chuẩn POSIX.

## Extension không được hỗ trợ {#extension-creation}

`new extension` hiện thất bại trước khi tạo tệp, vì Xec không có trình nạp extension. Khóa cấu hình `extensions` cũ cũng bị từ chối trước khi khởi tạo provider hoặc thay thế lệnh. Thay vào đó hãy dùng các lệnh gốc, tác vụ tường minh hoặc các gói nhập thông thường.

## Xác thực và lỗi {#validation}

Tên không được chứa dấu phân tách đường dẫn. Tên dự án dùng chữ cái, chữ số, dấu gạch nối và dấu gạch dưới; tên script cho phép thêm dấu chấm; tên lệnh/tác vụ/hồ sơ cho phép thêm dấu hai chấm. Thư mục hiện tại là một trường hợp khởi tạo dự án tường minh, chứ không phải cách thoát khỏi kiểm tra đường dẫn tùy tiện.

### Lỗi {#error-handling}

Không có lời nhắc nào được mặc định là đồng ý trong tiến trình không tương tác. Đầu vào không hợp lệ, tính năng không được hỗ trợ và thao tác ghi đè bị từ chối đều trả về trạng thái thất bại. Xem [quy ước mã thoát dùng chung](../cli-reference.md#exit-codes); các mã số riêng theo từng loại thành phần không được cam kết.

## Xem thêm {#see-also}

- [Run](./run.md)
- [Chỉnh sửa cấu hình](./config.md)
- [Phát triển lệnh gốc](../custom/creating-commands.md)
- [Cài đặt](../../introduction/installation.md)
