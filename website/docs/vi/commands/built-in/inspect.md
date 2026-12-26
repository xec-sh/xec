---
title: "inspect"
description: "Kiểm tra các tác vụ, target, biến, script, lệnh và môi trường chạy cục bộ"
slug: "/vi/docs/commands/built-in/inspect"
locale: "vi"
canonicalId: "commands/built-in/inspect"
canonicalSha256: "a87b764d2b2a0d3b"
---

# inspect {#inspect}

`xec inspect` đọc các định nghĩa dự án thông qua trình quản lý cấu hình và tác vụ thông thường. Lệnh này hiển thị các tài nguyên được chọn, giá trị đã phân giải và kế hoạch thực thi.

```bash
xec inspect [type] [name] [options]
xec i [type] [name] [options]
```

## Các loại tài nguyên {#resource-types}

| Loại | Nội dung | Tên tùy chọn |
| --- | --- | --- |
| `tasks` | Định nghĩa tác vụ và siêu dữ liệu | Tên tác vụ |
| `targets` | Máy chủ, container, pod và target cục bộ đã cấu hình | Tên target đầy đủ hoặc tên ngắn |
| `vars` | Các biến cấu hình | Tên biến |
| `scripts` | Các tệp trong `.xec/scripts` | Tên script |
| `commands` | Các lệnh tích hợp sẵn và lệnh tùy chỉnh được phát hiện | Tên lệnh |
| `system` | Thông tin quan sát môi trường và runtime cục bộ | Danh mục hệ thống |
| `cache` | Thống kê bộ nhớ đệm module | `stats` hoặc `clear` |
| `all` | Tài nguyên dự án và thông tin quan sát hệ thống | Bộ lọc tên tài nguyên |

Chạy `xec inspect` không kèm đối số sẽ mở một menu Kit. Thao tác này yêu cầu một terminal tương tác. Thao tác hủy sẽ đóng lượt kiểm tra hiện tại. Đối với pipe và CI, hãy chọn loại tài nguyên một cách tường minh.

## Tác vụ và kế hoạch thực thi {#tasks-and-execution-plans}

```bash
xec inspect tasks
xec inspect tasks deploy --explain
xec inspect tasks deploy --explain --output json
xec inspect tasks deploy --resolve
```

`--explain` yêu cầu trình quản lý tác vụ cung cấp kế hoạch thực thi của tác vụ được chỉ định và đưa vào siêu dữ liệu kết quả. `--resolve` đính kèm các giá trị đã nội suy hoặc lỗi phân giải cùng với định nghĩa gốc.

## Target {#targets}

```bash
xec inspect targets
xec inspect targets hosts.staging
xec inspect targets hosts.staging --validate
```

Một định danh đầy đủ (qualified identifier) chọn phạm vi đã cấu hình của nó. Một tên ngắn (bare name) có thể hiển thị các mục từ nhiều nhóm target khác nhau. Đối với target được chỉ định tên, `--validate` phân giải định nghĩa của nó và báo cáo mọi lỗi phân giải nếu có. Hãy sử dụng lệnh thực thi hoặc kiểm tra trạng thái để đo lường khả năng kết nối từ xa.

## Biến {#variables}

```bash
xec inspect vars
xec inspect vars REGION
xec inspect vars --resolve --output json
```

Kết quả kiểm tra biến bao gồm giá trị được lưu trữ, kiểu dữ liệu của nó và thông tin cho biết biến có chứa biểu thức nội suy hay không. `--resolve` bổ sung giá trị đã phân giải hoặc lỗi của nó vào siêu dữ liệu.

## Script và lệnh {#scripts-and-commands}

```bash
xec inspect scripts
xec inspect commands
xec inspect commands deploy
```

Kiểm tra script báo cáo đường dẫn và siêu dữ liệu từ `.xec/scripts`. Kiểm tra lệnh sử dụng cơ chế khám phá lệnh của CLI và báo cáo cả các định nghĩa tích hợp sẵn lẫn tùy chỉnh, bao gồm cả các lỗi khám phá nếu có.

## Hệ thống cục bộ {#local-system}

```bash
xec inspect system
xec inspect system runtime --output json
xec inspect system hardware --explain
xec inspect system tools
```

Các danh mục hệ thống bao gồm `runtime`, `os`, `hardware`, `environment`, `network`, `tools` và `project`. Phiên bản công cụ được lấy từ các lệnh kiểm tra phiên bản thực tế trên máy cục bộ. Các công cụ bị thiếu được báo cáo là không khả dụng. Cùng một luồng kiểm tra sẽ chạy dưới các thiết lập môi trường development, test và production.

`--explain` hiển thị thông tin hệ thống chi tiết ở chế độ văn bản. Đầu ra dành cho máy giữ nguyên kết quả có cấu trúc.

## Bộ nhớ đệm module {#module-cache}

```bash
xec inspect cache
xec inspect cache stats --output json
xec inspect cache clear
```

`stats` báo cáo số mục trong bộ nhớ, số mục trên hệ thống tệp, dung lượng và thư mục bộ nhớ đệm. `clear` xóa tường minh các module đã lưu đệm thông qua trình nạp module.

## Lọc và đầu ra {#filtering-and-output}

```bash
xec inspect targets --filter 'staging|worker'
xec inspect tasks --format tree
xec inspect tasks --output json
xec inspect vars --output yaml
xec inspect targets --output csv
```

`--filter` áp dụng một biểu thức chính quy JavaScript không phân biệt chữ hoa chữ thường cho tên và dữ liệu của từng tài nguyên. `--format` chọn `table`, `tree`, `json` hoặc `yaml`. Cờ `--output` dùng chung chọn `text`, `json`, `yaml` hoặc `csv` phục vụ tự động hóa. Đầu ra JSON và YAML chứa bản ghi tài nguyên đầy đủ, bao gồm cả siêu dữ liệu.

| Tùy chọn | Tác dụng |
| --- | --- |
| `-c, --config <path>` | Nạp tệp cấu hình được chỉ định |
| `-p, --profile <name>` | Chọn một hồ sơ cấu hình |
| `-f, --filter <pattern>` | Lọc tên và dữ liệu |
| `-r, --resolve` | Bao gồm kết quả nội suy |
| `-e, --explain` | Bao gồm kế hoạch tác vụ được đặt tên hoặc chế độ xem hệ thống chi tiết |
| `--validate` | Xác thực định nghĩa của target được đặt tên |
| `-v, --verbose` | Bao gồm thông tin chẩn đoán văn bản bổ sung |

## Hướng dẫn liên quan {#related-guides}

- [Config](./config.md)
- [Cấu hình tác vụ](../../configuration/tasks/overview.md)
- [Lệnh tùy chỉnh](../custom/creating-commands.md)
