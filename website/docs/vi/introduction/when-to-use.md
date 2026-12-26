---
sidebar_position: 4
sidebar_label: "Khi nào nên dùng Xec"
title: "Khi nào nên dùng Xec"
description: "Lựa chọn giữa thực thi lệnh, script, tác vụ dự án và điều phối vận hành"
slug: "/vi/docs/introduction/when-to-use"
locale: "vi"
canonicalId: "introduction/when-to-use"
canonicalSha256: "de015752e06da9f2"
---

# Khi nào nên dùng Xec {#when-to-use-xec}

Hãy chọn Xec khi các lệnh vận hành cần một giao diện có thể tái sử dụng và kiểm tra được:
công cụ cục bộ cho lập trình viên, chẩn đoán từ xa, kiểm tra container, phân phối phát hành
hoặc kết hợp các yếu tố đó. Hãy bắt đầu từ tầng nhỏ nhất đảm nhiệm được nhu cầu của bạn.

## Chọn điểm khởi đầu phù hợp {#choose-your-entry-point}

| Nhu cầu | Bắt đầu tại đây | Ranh giới |
| --- | --- | --- |
| Chạy một lệnh quan sát từ xa | [`xec on` / `xec in`](../commands/overview.md) | Đích và lệnh phải đã có ý nghĩa sẵn. |
| Phân tích đầu ra và đưa ra quyết định | [TypeScript script](./quick-start.md) | Tự xác thực đầu vào và tự quản lý việc dọn dẹp một cách tường minh. |
| Thực thi lệnh bên trong một dịch vụ/công cụ | [`@xec-sh/core`](../core/execution-engine/overview.md) | Không yêu cầu biến toàn cục của CLI hoặc cấu hình tác vụ. |
| Đặt tên cho các hành động dự án có thể lặp lại | [Tác vụ YAML](../configuration/tasks/overview.md) | Thực thi đơn giản, không phải lập lịch bền vững hay tự động hoàn tác (rollback). |
| Cung cấp tùy chọn/trợ giúp có cấu trúc cho người và agent | [Lệnh động](../commands/custom/creating-commands.md) | Mã nguồn lệnh tự sở hữu chính sách và bước xác thực. |
| Điều phối phụ thuộc hoặc chạy ma trận | [Pipeline](../ops/pipeline.md) / [Workflow](../ops/workflow.md) | Xem xét hợp đồng lưu đệm, hủy bỏ và thử lại của API được chọn. |
| Xuất bản các tạo tác npm đã được chấp nhận | [Quy trình phát hành](../ops/release.md) | Chuẩn bị, chấp nhận và xuất bản vẫn tách biệt nhau. |
| Xây dựng giao diện dòng lệnh (terminal) | [Kit](../kit/index.md) | Giao diện người dùng đi kèm với cùng một API thao tác nền tảng. |

## Tự động hóa dự án cục bộ {#development-tooling}

Sử dụng CLI được ghim theo dự án để mọi lập trình viên và CI đều có cùng một tập lệnh.
Các tác vụ (task) có thể đặt tên cho một bước build hoặc kiểm tra; TypeScript có thể xử lý đường dẫn, phân tích JSON hoặc
kết hợp kết quả. Bạn không cần hạ tầng từ xa để tận dụng lợi ích này.

Nếu Turbo đã quản lý đồ thị gói và bộ nhớ đệm, hãy giữ nguyên nó ở đó. Một tác vụ Xec
có thể gọi Turbo; việc thêm một bộ lập lịch phụ thuộc gói thay thế sẽ
tạo ra các nguồn chân lý xung đột lẫn nhau.

## Chẩn đoán và bảo trì từ xa {#system-administration}

Sử dụng các đích tường minh, tài khoản có quyền tối thiểu và mức độ đồng thời có giới hạn. Một
bước kiểm tra chỉ đọc là quy trình khởi đầu hữu ích trước khi thêm các thao tác thay đổi trạng thái.

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function inspectServer(host: string) {
  const engine = createCallableEngine(new ExecutionEngine());
  const server = engine.ssh({ host, username: 'deploy' });
  try {
    return {
      host,
      node: await server`node --version`.text(),
      disk: await server`df -h`.text(),
    };
  } finally {
    await engine.dispose();
  }
}

console.log(await inspectServer('build.example.com'));
```

Ví dụ này giả định có Node và tiện ích POSIX `df` trên máy chủ đó. Việc chọn SSH thay đổi
vị trí thực thi; nó không làm cho các đường dẫn hay chương trình cục bộ trở nên khả dụng ở đó.

## Container và môi trường kiểm thử {#container-management}

Core hữu ích khi một bài kiểm thử sở hữu một container tạm thời hoặc cần thực thi bên trong
một container đang có sẵn. Hãy dùng [Kiểm thử](../guides/automation/testing.md) cho các fixture dùng một lần
nơi các hàm trợ giúp của nó phù hợp. Hãy phân biệt hệ thống tệp của container với hệ thống tệp của máy chủ host,
và đừng nhầm lẫn giữa các lệnh ứng dụng với việc quản lý Docker daemon.

Một triển khai ứng dụng thực tế vẫn cần một bên quản lý vòng đời, tiêu chí sẵn sàng
và chính sách khôi phục. Một lệnh `docker exec` thành công chỉ là một lần quan sát.

## Quy trình CI, phát hành và agent {#cicd-pipelines}

Hãy cung cấp cùng một lệnh dự án cho cả con người, CI và agent. Giữ việc xác thực và
kiểm tra trạng thái trong chính thao tác đó, với đầu vào có cấu trúc và kết quả có thể kiểm tra được.
Một agent không nên tự dựng lại một chuỗi lệnh shell chưa được công bố để thực hiện một đợt phát hành thông thường.

Một quy trình sản xuất (production) cần phân biệt giữa chuẩn bị và kích hoạt, xác định
chính xác tạo tác, giữ lại dữ liệu hoàn tác và đối soát các tác dụng từ xa chưa chắc chắn
trước khi thử lại. Những đảm bảo đó đến từ bản thân phần triển khai của quy trình,
chứ không phải từ việc bọc các lệnh tùy ý vào một tác vụ mang tên `deploy`.

## Khi cần một công cụ sở hữu khác {#when-not-to-use-xec}

- **Trạng thái mong muốn của hạ tầng:** sử dụng hệ thống cấp phát/cấu hình (provisioning/configuration);
  điều phối giao diện công khai của nó từ Xec khi cần thiết.
- **Giám sát ứng dụng chạy lâu:** sử dụng Omnitron hoặc trình quản lý dịch vụ của nền tảng
  để có chính sách khởi động lại và quyền sở hữu vòng đời bền vững.
- **Tác vụ phân tán bền vững:** sử dụng trình lập lịch có khả năng ghi nhận và khôi phục tác vụ
  xuyên qua lỗi tiến trình/máy móc. `schedule:` trong YAML không cung cấp tính năng này ở bản 0.12.0.
- **Tính toán thời gian thực nghiêm ngặt hoặc xử lý trong tiến trình:** giữ các công việc nhạy cảm về thời gian hoặc nặng về dữ liệu
  trong runtime phù hợp của nó. Xec có thể điều phối nó ở ranh giới tiến trình.
- **Một lệnh shell đơn lẻ tầm thường:** nó có thể không cần thêm công cụ nào cả.

Những ranh giới này không loại trừ Xec khỏi các script cục bộ hay từ backend của một
ứng dụng. Việc import Core độc lập với việc lựa chọn framework giao diện hay trình giám sát.

## Hiệu năng và bảo mật {#performance-considerations}

Đo lường riêng thời gian khởi động, thiết lập kết nối, thời gian chạy lệnh và bước dọn dẹp. Tái sử dụng
kết nối trong phạm vi chủ sở hữu của nó, giới hạn mức độ đồng thời và tránh lặp lại các bản build
khi đầu vào và đầu ra đã được chấp nhận không thay đổi. Không có một con số độ trễ hay bộ nhớ
phổ quát nào đúng cho mọi máy chủ và đích.

Phép thoát ký tự theo tagged-template bảo vệ việc cấu tạo tham số, không bảo vệ việc phân quyền.
Hãy coi các module lệnh của dự án và văn bản shell trong YAML là mã nguồn. Giữ thông tin xác thực
nằm ngoài tham số và thông tin chẩn đoán, xác minh khóa máy chủ SSH và hạn chế tài khoản đích.
Không sử dụng việc thực thi script hoặc `--dry-run` làm hộp cát (sandbox) bảo mật.

## Xem thêm {#see-also}

- [Thiết kế quy trình dự án](../guides/automation/workflow-design.md).
- [Khái niệm cốt lõi](./core-concepts.md).
- [So sánh với các công cụ khác](./comparison.md).
- [Khả năng của tác vụ và các giới hạn đã công bố](../configuration/tasks/overview.md).
