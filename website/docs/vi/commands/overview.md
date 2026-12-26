---
title: "Tổng quan hệ thống lệnh"
description: "Lựa chọn giữa lệnh tích hợp sẵn, script, tác vụ hoặc lệnh gốc của dự án"
slug: "/vi/docs/commands/overview"
locale: "vi"
canonicalId: "commands/overview"
canonicalSha256: "84c795c58d2bbd4b"
---

# Tổng quan hệ thống lệnh {#command-system-overview}

Xec cung cấp cho dự án một giao diện vận hành thống nhất để thực thi cục bộ và từ xa.
Hãy bắt đầu với một lệnh tích hợp sẵn cho các thao tác đơn lẻ. Lưu giữ logic điều phối
có thể tái sử dụng trong TypeScript hoặc tệp cấu hình, và tạo lệnh gốc của dự án khi
lệnh đó cần đối số, tùy chọn và phần trợ giúp riêng.

## Chọn một giao diện {#command-types}

| Nhu cầu | Giao diện | Ví dụ |
| --- | --- | --- |
| Kiểm tra một SSH host đã cấu hình | Lệnh tích hợp sẵn | `xec on hosts.staging node --version` |
| Tái sử dụng một chuỗi thao tác có tên | Tác vụ cấu hình | `xec run check` |
| Rẽ nhánh theo kết quả có kiểu hoặc triển khai khôi phục | Script TypeScript | `xec run .xec/scripts/check.ts` |
| Cung cấp một thao tác dự án có xác thực | Lệnh gốc của dự án | `xec deploy --help`, sau khi đã định nghĩa |
| Nhúng khả năng thực thi vào ứng dụng khác | Thư viện Core/Ops | Import API vào ứng dụng đó |

Các dự án định nghĩa `deploy`, `build`, `test` và `release`. Tái sử dụng
[`workspaceRelease`](../ops/release.md#use-the-library-in-another-workspace)
cho quy trình phát hành pnpm với các tùy chọn gốc và cơ chế khôi phục. Các công cụ
build hiện có vẫn có thể giữ nguyên đồ thị gói và bộ nhớ đệm của chúng.

## Các lệnh tích hợp sẵn {#1-built-in-commands}

| Lệnh | Mục đích |
| --- | --- |
| [run](built-in/run.md) | Chạy script, tác vụ, chương trình nội tuyến hoặc REPL |
| [on](built-in/on.md) | Thực thi trên các SSH host |
| [in](built-in/in.md) | Thực thi trong container hoặc Kubernetes pod |
| [copy](built-in/copy.md) | Truyền tệp giữa đường dẫn nguồn và đích |
| [forward](built-in/forward.md) | Chuyển tiếp cổng |
| [logs](built-in/logs.md) | Đọc hoặc theo dõi nhật ký của đích thực thi |
| [watch](built-in/watch.md) | Chạy hành động đã khai báo sau khi tệp thay đổi |
| `docker` | Vận hành tài nguyên Docker thông qua API Docker dùng chung |
| [config](built-in/config.md) | Kiểm tra và chỉnh sửa cấu hình |
| [inspect](built-in/inspect.md) | Kiểm tra đích thực thi, tác vụ và siêu dữ liệu dự án |
| [secrets](built-in/secrets.md) | Quản lý giá trị thông qua nhà cung cấp bí mật |
| [new](built-in/new.md) | Tạo khung dự án, script, lệnh, tác vụ hoặc hồ sơ |
| [doctor](built-in/doctor.md) | Kiểm tra môi trường thực thi cục bộ |
| [completion](built-in/completion.md) | Tạo mã tự động hoàn thành cho shell |

Hãy sử dụng bản cài đặt đã ghim phiên bản, ví dụ `pnpm exec xec`, để terminal cục bộ,
CI và các AI agent dùng cùng một phiên bản. Tùy chọn `--help` của lệnh đã cài đặt
là tài liệu tham chiếu tùy chọn chính xác cho phiên bản đó.

## Cấu trúc lệnh {#command-structure}

```bash
pnpm exec xec [global-options] <command> [command-options] [arguments]
pnpm exec xec --cwd ./project config validate
pnpm exec xec run .xec/scripts/check.ts -- --format json
```

Các cờ gốc được đặt trước tên lệnh. `--config`, `--profile` và `--dry-run` là các
tùy chọn riêng theo từng lệnh, không phải cờ điều khiển gốc dùng chung cho mọi lệnh.
`--` tách biệt các đối số riêng của script khỏi các tùy chọn của Xec.

### Phân giải lệnh {#command-resolution}

Một tác vụ cũng có thể được gọi bằng tên của nó (`xec check`) khi không có lệnh
đã đăng ký nào sở hữu tên đó. `xec run check` giúp thể hiện rõ ý định chạy tác vụ.
Các lệnh tích hợp sẵn và lệnh động được ưu tiên hơn dạng viết tắt của tác vụ. Để
chạy một tệp thực thi cục bộ một cách rõ ràng không nhập nhằng, hãy dùng
`xec -- <executable> [arguments]`. Mã nguồn hiện tại giữ nguyên từng tham số
`argv` nguyên văn và bỏ qua bước khám phá dự án cho dạng này; thực thi từ xa
yêu cầu chỉ định rõ `on`, `in` hoặc đích của tác vụ.

## Lệnh gốc của dự án {#command-development}

Đặt các tệp JavaScript hoặc TypeScript dưới thư mục `.xec/commands/`. Export
`command(program)`, `setup(program)` hoặc một hàm đăng ký mặc định (`default`).
Đăng ký các đối số, tùy chọn, lệnh con và hành động với đối tượng Commander
`program` được truyền vào. Lược đồ đó đảm nhận việc phân tích cú pháp và tạo
nội dung trợ giúp; không thêm một lệnh chuyển tiếp cùng bộ phân tích thứ hai
phía sau nó.

Mã dự án có thể sử dụng các biến toàn cục cho script của Xec và các API Core/Ops
công khai. Không import các lớp cơ sở CLI nội bộ (private) của Xec. Xem
[lệnh tùy chỉnh](custom/creating-commands.md) để biết cách đăng ký và cơ chế khám phá.

## Đích thực thi và tính đồng thời {#target-selection}

```bash
pnpm exec xec on "hosts.*" node --version
pnpm exec xec on "hosts.*" node --version --parallel --max-concurrent 4
pnpm exec xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### Thực thi song song {#parallel-execution}

`on` chạy tuần tự theo mặc định; hãy yêu cầu mức độ song song có giới hạn cho các
thao tác độc lập. Bọc các mẫu đích trong dấu ngoặc kép để shell gọi lệnh không tự
mở rộng chúng. Các tên định danh đầy đủ như `hosts.staging`, `containers.worker`
và `pods.api` giúp tránh sự nhập nhằng. Lệnh `copy` nhận hai đầu cuối, chứ không
nhận nguồn, đích thực thi và đường dẫn đích như ba đối số tách biệt.

## Kế hoạch, đầu ra và lỗi {#error-handling}

### Xem trước {#dry-run-mode}

Sử dụng tùy chọn `--dry-run` được lệnh hỗ trợ trước khi tạo hiệu ứng thực tế khi
cần thiết. Đây là một cam kết xem trước do chính lệnh đó sở hữu, không phải
sandbox cho mã tùy ý. Mã nguồn hiện tại từ chối việc đánh giá lệnh tại thời điểm
tải trong các lần chạy thử được hỗ trợ; bản phát hành 0.12.0 chưa bao gồm toàn bộ
các cơ chế bảo vệ đó.

### Đầu ra và mã thoát {#exit-codes}

Đầu ra có thể đọc bằng máy cũng tùy thuộc vào từng lệnh. Ví dụ,
`xec config --output json validate` trả về một tài liệu xác thực duy nhất. Một cờ
đầu ra chung không thể biến stdout tùy ý của một script thành biên nhận có cấu trúc.

Việc mất phản hồi SSH hoặc hết thời gian chờ cục bộ không chứng minh rằng hiệu ứng
từ xa chưa từng xảy ra. Hãy kiểm tra chính thao tác đó và trạng thái của đích thực
thi trước khi thử lại. Với các lỗi đã xử lý và thao tác hủy bỏ, xem
[mã thoát](cli-reference.md#exit-codes).

## Xem thêm {#see-also}

- [Tham chiếu CLI](./cli-reference.md)
- [Cấu hình](../configuration/overview.md)
- [Tạo lệnh tùy chỉnh](./custom/creating-commands.md)
- [Script đa nền tảng](../introduction/portable-scripts.md)
