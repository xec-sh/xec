---
sidebar_position: 3
sidebar_label: "Triết lý"
title: "Triết lý & Nguyên tắc thiết kế"
description: "Xác định phần nào thuộc về test, task hay command và cách xử lý các lỗi thực thi."
slug: "/vi/docs/introduction/philosophy"
locale: "vi"
canonicalId: "introduction/philosophy"
canonicalSha256: "37defeb11d789f73"
---

# Triết lý & Nguyên tắc thiết kế {#philosophy--design-principles}

Một cửa hàng chấp nhận hàng mẫu miễn phí nhưng từ chối giá lẻ dưới một xu. Quy tắc đó nên đặt ở đâu? Hãy đặt nó trong bài test của danh mục sản phẩm. Đặt cho bài test một cái tên ổn định bằng một Xec task. Giờ đây lập trình viên và CI đều có thể chạy `xec run check` mà không phải viết lại quy tắc đó ở nơi khác.

## Triết lý cốt lõi {#core-philosophy}

### Viết một lần, thực thi ở mọi nơi {#write-once-execute-anywhere}

Xec cung cấp một API thực thi chung cho các lệnh cục bộ, SSH, Docker và Kubernetes. Bản thân đích thực thi vẫn quyết định chương trình, tệp và quyền nào hiện có. Để tái tạo cùng một kết quả, hãy mang cùng dữ liệu đầu vào và công cụ tới từng điểm đến.

## Nguyên tắc thiết kế {#design-principles}

### 1. Bắt đầu từ quy mô nhỏ {#1-simplicity-without-sacrifice}

Một task có tên cùng một `command` là đủ để chạy một bài test. Chỉ đưa TypeScript vào khi hành động tiếp theo phụ thuộc vào kết quả của lệnh.

### 2. Tách biệt dữ liệu khỏi câu lệnh {#2-safety-by-default}

Dùng mảng đối số cho các giá trị như tên tệp. Kiểm tra xem người gọi được phép chọn những tệp nào trước khi truyền chúng cho một chương trình.

### 3. Kết hợp các công cụ sẵn có {#3-composability}

Hãy để test runner báo cáo các assertion và công cụ build sắp xếp thứ tự các gói. Xec điều phối các thao tác bắc cầu qua ranh giới giữa những công cụ đó.

### 4. Đảm bảo các lần chạy có thể tái lập {#4-predictable-behavior}

Commit task, bài test và lockfile cùng với nhau. Ghi rõ thư mục làm việc và runtime bắt buộc.

### 5. Làm rõ bước tiếp theo {#5-developer-ergonomics}

Chỉ rõ quy tắc bị vi phạm và mục dữ liệu liên quan. Thông báo “Invalid price for mug” cho người biên tập danh mục biết chính xác cần kiểm tra ở đâu.

### 6. Bổ sung năng lực khi cần {#6-progressive-enhancement}

Thêm tham số cho task khi cửa hàng có thêm danh mục thứ hai. Tạo một [lệnh tùy chỉnh](../commands/custom/creating-commands.md) khi người gọi cần bộ cờ và phần trợ giúp riêng.

### 7. Dừng lại khi các kiểm tra bắt buộc thất bại {#7-fail-fast-fail-clearly}

Một bước kiểm tra danh mục thất bại phải ngăn việc phát hành. Một báo cáo tùy chọn có thể áp dụng chính sách khác. Hãy thể hiện rõ lựa chọn đó ngay tại vị trí gọi.

### 8. Dọn dẹp tài nguyên thuộc sở hữu {#8-resource-management}

Đăng ký bước dọn dẹp ngay khi bạn cấp phát một tài nguyên. Đóng engine do bạn sở hữu sau khi mọi lệnh của nó đã hoàn tất. Để phần dọn dẹp engine dùng chung cho chủ sở hữu của nó.

### 9. Tái sử dụng giao diện công khai {#9-extensibility}

Dùng [Kit](../kit/index.md) cho bộ chọn trên terminal và [Ops](../ops/pipeline.md) cho các bước phụ thuộc lẫn nhau. Giữ các lựa chọn đặc thù của dự án ở trong chính dự án.

### 10. Đo lường trước khi thêm xử lý đồng thời {#10-performance-consciousness}

Đo thời gian của từng bước kiểm tra riêng lẻ. Chỉ chạy song song các bước kiểm tra độc lập khi chúng có đủ bộ nhớ và đường dẫn đầu ra tách biệt.

## Cách làm của Xec {#the-xec-way}

### Chọn tệp thực thi {#think-in-commands-not-apis}

Tài liệu [tự động hóa đầu tiên](../guides/automation/first-automation.md) sử dụng một task. Khi một ứng dụng Node sẵn có cần chạy chính bài test đó, nó có thể gọi trực tiếp Core. Ví dụ độc lập này chạy từ thư mục gốc dự án khi đã cài đặt `@xec-sh/core`.

```typescript
import { $ } from '@xec-sh/core';

try {
  const result = await $.execute({
    command: process.execPath,
    args: ['--test', 'test/catalog.test.mjs'],
    shell: false,
  });
  process.stdout.write(result.stdout);
} finally {
  await $.dispose();
}
```

### Kết hợp từng thao tác một {#compose-dont-complicate}

Ví dụ sử dụng chính tệp thực thi Node hiện tại và cùng một tệp test. Quy tắc nghiệp vụ chỉ có một bản triển khai duy nhất.

### Nắm rõ hành vi mặc định {#trust-the-defaults}

Mã thoát khác 0 mặc định sẽ reject lệnh. Hãy để lỗi reject đó lan truyền tiếp khi bên gọi yêu cầu lệnh phải thành công.

### Xử lý các mã thoát được dự tính {#handle-errors-explicitly}

Nếu một công cụ quy định mã thoát khác 0 là một câu trả lời hợp lệ theo thiết kế, hãy dùng `.nothrow()` và kiểm tra kết quả. Xử lý tách biệt các lỗi khác. Xem [xử lý lỗi](../core/execution-engine/features/error-handling.md).

### Kiểm tra kiểu và hành vi {#leverage-type-safety}

TypeScript có thể kiểm tra các tùy chọn bạn truyền vào Core. Hãy chạy lệnh đối chiếu với một trường hợp thất bại đã biết trước để kiểm chứng chính sách bạn xây dựng quanh lệnh đó.

## Sai lầm phổ biến {#anti-patterns-to-avoid}

### Giao cùng một việc cho hai công cụ {#dont-fight-the-abstraction}

Nếu CI lặp lại các lệnh nằm trong một task, một bản sửa cục bộ có thể khiến CI bị tụt lại phía sau. Hãy để CI gọi trực tiếp task đó.

### Để sót lỗi {#dont-ignore-errors}

Một khối `catch` chỉ ghi log rồi trả về bình thường có thể khiến bản phát hành vẫn tiếp tục dù bước kiểm tra đã thất bại. Hãy giữ nguyên lỗi khi bổ sung ngữ cảnh.

### Bắt đầu dọn dẹp quá sớm {#dont-assume-synchronous-behavior}

Một promise bị reject có thể vẫn còn các tác vụ khác đang chạy dở. Hãy chờ mọi tác vụ ghi hoàn tất trước khi xóa không gian làm việc của chúng.

### Tin tưởng dữ liệu đầu vào tùy ý {#dont-bypass-security-features}

Một chương trình có thể coi tên tệp bắt đầu bằng `-` là một tùy chọn ngay cả khi không chạy qua shell. Hãy kiểm tra hợp lệ đầu vào và dùng dấu kết thúc tùy chọn ở những tệp thực thi có hỗ trợ.

## Kết luận {#conclusion}

Hãy bắt đầu bằng một [bước kiểm tra hoạt động được](../guides/automation/first-automation.md). Dùng [hướng dẫn thiết kế quy trình](../guides/automation/workflow-design.md) để quyết định khi nào cần thêm đích thực thi, đồ thị build hoặc bước triển khai.
