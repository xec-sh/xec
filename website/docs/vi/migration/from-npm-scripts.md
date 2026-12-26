---
title: "Chuyển đổi từ npm Scripts"
description: "Đưa một tác vụ kiểm tra của npm vào Xec mà vẫn giữ nguyên thứ tự lệnh, hành vi lỗi và các bên gọi hiện có."
slug: "/vi/docs/migration/from-npm-scripts"
locale: "vi"
canonicalId: "migration/from-npm-scripts"
canonicalSha256: "47547b11547d092e"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
---

# Chuyển đổi từ npm Scripts sang Xec {#migrating-from-npm-scripts-to-xec}

## Tổng quan {#overview}

Một cửa hàng kiểm tra giá danh mục trước khi kiểm thử thanh toán. Một mức giá sai phải
làm dừng lượt chạy. Hãy chuyển quyết định này vào một tác vụ Xec và giữ cả hai quy tắc
nghiệp vụ trong các bài kiểm thử hiện có.

## Tại sao nên chuyển đổi? {#why-migrate-to-xec}

### Nơi npm scripts trở nên khó bảo trì {#limitations-of-npm-scripts}

Giả sử `package.json` chứa script này và cả hai tệp đều tồn tại.

```json
{
  "scripts": {
    "check": "node --test test/catalog.test.mjs && node --test test/checkout.test.mjs"
  }
}
```

Chuỗi lệnh này hoạt động được. Rắc rối bắt đầu khi CI lặp lại nó với các cờ khác nhau
hoặc một lập trình viên khác thêm lệnh dọn dẹp làm che khuất mã thoát (exit status).

### Xec mang lại điều gì {#xec-advantages}

Một tác vụ gán cho mỗi bước một tên gọi, một thứ tự và một chính sách lỗi. CI và
lập trình viên đều có thể kiểm tra và chạy tác vụ đó từ cùng thư mục gốc dự án.

## Chọn chiến lược chuyển đổi {#migration-strategies}

### Giữ nguyên các bên gọi hiện có {#strategy-1-gradual-migration}

[Cài đặt CLI ở cục bộ](../introduction/installation.md#project-installation)
và commit lockfile. So sánh lệnh cũ và mới trên cả đầu vào đạt chuẩn
lẫn đầu vào lỗi. Sau đó thay thế phần triển khai cũ bằng
[bí danh tương thích](#compatibility-bridge).

### Đổi toàn bộ bên gọi cùng lúc {#strategy-2-full-migration}

Nếu dự án sở hữu mọi bên gọi, hãy cập nhật đồng loạt CI, hướng dẫn cho lập trình viên và
tác vụ của trình soạn thảo. Xóa script cũ trong cùng một thay đổi.

## Chuyển đổi các mẫu phổ biến {#common-patterns-migration}

### Một lệnh đơn {#1-simple-commands}

Một tệp thực thi duy nhất vừa gọn vào trường `command` của tác vụ.
[Tự động hóa đầu tiên của bạn](../guides/automation/first-automation.md) có một
bài kiểm thử danh mục hoàn chỉnh mà bạn có thể chạy từ một dự án trống.

### Các lệnh theo thứ tự {#2-sequential-commands}

Với cửa hàng trên, hãy lưu cả hai bước vào `.xec/config.yaml`. Mặc định là
thực thi tuần tự và dừng các bước thông thường còn lại khi gặp lỗi.

```yaml
version: '1.0'
tasks:
  check:
    description: Check catalog and checkout
    steps:
      - name: Catalog prices
        command: node --test test/catalog.test.mjs
      - name: Checkout rules
        command: node --test test/checkout.test.mjs
```

Sử dụng CLI đã cài đặt cục bộ. Xem trước thứ tự các bước, sau đó chạy kiểm thử.

```bash
npm exec -- xec run check --dry-run
npm exec -- xec run check
```

Làm cho một giá danh mục không hợp lệ. Lệnh thứ hai phải thất bại trước khi
bước thanh toán bắt đầu. Khôi phục mức giá và xác nhận cả hai bài kiểm thử đều đạt.

### Các lệnh độc lập {#3-parallel-commands}

Với các bước độc lập, hãy đặt `parallel: true` và `maxConcurrent` trên
tác vụ. Giữ các bước kiểm tra của cửa hàng chạy tuần tự vì bước thanh toán phụ thuộc vào
giá hợp lệ.

### Biến môi trường {#4-environment-variables}

Chuyển các thiết lập dùng chung vào `env` của tác vụ. Dùng `env` của từng bước cho một lệnh đơn lẻ,
ví dụ `env: { NODE_ENV: test }`. Cung cấp các bí mật thông qua runner.

### Các hook vòng đời {#5-prepost-hooks}

Kiểm tra `precheck` và `postcheck` trước khi chuyển đổi bên gọi. Một lời gọi Xec
trực tiếp sẽ bỏ qua các lifecycle hook của npm. Chuyển phần thiết lập cần thiết vào một
bước đứng trước. Dùng `alwaysRun: true` cho bước dọn dẹp cũng phải chạy sau khi
gặp lỗi. Bước đó phải chịu được trạng thái thiết lập chưa hoàn chỉnh.

### Lệnh đa nền tảng {#6-cross-platform-commands}

Dùng cùng một tệp thực thi và các tham số trên mọi runner được hỗ trợ. Kiểm tra
riêng các lệnh phụ thuộc shell như `cp` hay `export`.

## Quy trình làm việc phức tạp {#complex-workflows}

### Build và triển khai {#build-and-deploy-pipeline}

Dùng [pipeline](../ops/pipeline.md) khi nhiều bước kiểm tra phụ thuộc vào một
bản build. Xác minh artifact kết quả trước khi triển khai. Với các gói phần mềm, hãy tuân theo
[quy trình phát hành](../ops/release.md) để tiếp tục xuất bản
chính xác các tệp lưu trữ đã vượt qua bước xác minh.

## Làm việc với monorepo {#working-with-monorepos}

Chạy tác vụ từ thư mục gốc workspace. Nếu Turbo đã xác định các gói nào
phải build trước, hãy gọi đồ thị của nó một lần. Giữ nguyên thứ tự phụ thuộc đó
trong `turbo.json`.

## Danh sách kiểm tra chuyển đổi {#migration-checklist}

### 1. Ghi lại mốc cơ sở {#phase-1-setup}

Ghi lại thư mục làm việc, công cụ, đầu vào, đầu ra và mã thoát.

### 2. Kiểm tra một lệnh {#phase-2-migrate-simple-scripts}

So sánh một trường hợp lỗi đã biết và một trường hợp thành công với npm script gốc.

### 3. Kiểm tra thứ tự thực thi {#phase-3-migrate-complex-workflows}

Cho một bước đầu tiên thất bại. Xác minh rằng công việc phụ thuộc dừng lại và bước dọn dẹp vẫn chạy.

### 4. Kiểm tra từng môi trường {#phase-4-migrate-environment-specific-scripts}

Kiểm thử từ một bản checkout sạch với `npm ci` và cùng phiên bản Node như trên CI.

### 5. Chuyển đổi các bên gọi {#phase-5-complete-migration}

Tìm kiếm các lời gọi `npm run check` còn sót lại. Chỉ giữ bí danh trong thời gian
một bên gọi vẫn còn cần đến nó.

## Cầu nối tương thích {#compatibility-bridge}

Nếu các dự án khác gọi `npm run check`, hãy thay thế script gốc
bằng bí danh này sau khi đã chuyển đổi mọi hook.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Giữ các lệnh kiểm thử nằm trong Xec. Gọi `npm run check` bên trong tác vụ
Xec sẽ gây ra đệ quy vô hạn.

## Bước tiếp theo {#advanced-features-after-migration}

### Nhiều đích thực thi {#1-multi-target-deployment}

Định nghĩa các [đích](../configuration/overview.md) có tên gọi. Xác minh nơi các
tệp đầu vào nằm trước khi chuyển một lệnh sang máy chủ khác.

### Thực thi có điều kiện {#2-conditional-execution}

Dùng `when` của từng bước cho công việc tùy chọn. Giữ các kiểm tra bắt buộc chạy vô điều kiện.

### Hộp thoại tương tác {#3-interactive-prompts}

Dùng [Kit](../kit/index.md) để thu thập lựa chọn ở cục bộ. Chấp nhận các đầu vào
tường minh trong CI, nơi không có ai trả lời hộp thoại.

### Theo dõi tiến độ {#4-progress-tracking}

Đặt tên mỗi bước theo kết quả quan sát được của nó. Một bước kiểm tra thất bại cần chỉ rõ cho
người vận hành biết bài kiểm thử nào cần chạy trực tiếp.

## Xử lý sự cố {#common-gotchas}

### Đường dẫn {#1-path-differences}

Nếu thiếu tệp, hãy so sánh thư mục gói ban đầu với
thư mục nơi bạn đã gọi Xec.

### Shell {#2-shell-differences}

Nếu việc trích dẫn (quoting) làm thay đổi tham số, hãy dùng
[API truyền tham số trực tiếp](../core/execution-engine/template-literals.md#direct-arguments-without-a-shell).

### Môi trường {#3-environment-variables}

Nếu một lệnh dựa vào `npm_package_*` hoặc `npm_lifecycle_event`, hãy truyền
giá trị cần thiết một cách tường minh. Kiểm tra tên biến mà không ghi nhật ký
nội dung của nó.

## Nhận trợ giúp {#getting-help}

Dùng `npm exec -- xec inspect tasks` để kiểm tra khả năng phát hiện tác vụ và
[tài liệu tham chiếu run](../commands/built-in/run.md) để kiểm tra các tùy chọn.

## Tóm tắt {#summary}

Quá trình chuyển đổi hoàn tất khi lượt chạy cục bộ và CI thống nhất về đầu vào,
kết quả và các bước bị bỏ qua sau khi lỗi. Cả hai đều dùng chung một tác vụ.
