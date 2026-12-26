---
title: "Khái niệm cốt lõi"
description: "Hiểu về lệnh, đích thực thi, kết quả và ranh giới điều phối"
slug: "/vi/docs/introduction/core-concepts"
locale: "vi"
canonicalId: "introduction/core-concepts"
canonicalSha256: "ddb9962158af8204"
---

# Khái niệm cốt lõi {#core-concepts}

Bốn khái niệm kết nối các tầng của Xec: ngữ cảnh thực thi (execution context) chọn một đích, một
lệnh mô tả công việc, một kết quả mô tả đầu ra quan sát được, và một luồng công việc
quyết định bước tiếp theo.

## Ngữ cảnh thực thi và lệnh {#execution-engine}

`$` từ `@xec-sh/core` là ngữ cảnh thực thi mặc định. Gọi nó dưới dạng tagged
template sẽ trả về một `ProcessPromise`; await nó sẽ chạy lệnh và tạo ra
một kết quả thực thi.

```typescript
import { $ } from '@xec-sh/core';

const file = 'report with spaces.txt';
const pending = $`git status --short -- ${file}`.timeout(5_000);
const result = await pending;
console.log(result.stdout, result.exitCode);
```

Các giá trị được nội suy sẽ được escape phù hợp với shell đã chọn. Hãy giữ phần lệnh viết tĩnh
đáng tin cậy. Việc escape không thể cấp quyền cho thao tác, xác thực đường dẫn hay ngăn một giá trị
trở thành tùy chọn của chương trình đích; hãy dùng dấu phân tách `--` của chương trình khi
cần thiết.

Các phương thức như `.cd()`, `.env()` và `.timeout()` dùng để cấu hình việc thực thi. Chúng không
cài đặt công cụ hay sao chép tệp sang máy từ xa.

## Đích và adapter {#targets}

Một adapter triển khai việc thực thi cho một môi trường:

| Đích | Nơi lệnh chạy | Điều kiện tiên quyết |
| --- | --- | --- |
| Cục bộ (Local) | Máy chạy CLI/ứng dụng | Tệp thực thi và quyền cục bộ phù hợp |
| SSH | Máy chủ từ xa | Kết nối, thông tin xác thực và xác minh host-key |
| Docker | Bên trong container đang có hoặc container tạm được yêu cầu tường minh | Docker daemon/CLI và container hoặc image |
| Kubernetes | Bên trong một pod | `kubectl`, context của cluster và quyền trên pod |

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await server`node --version`.text());
} finally {
  await $.dispose();
}
```

SSH dùng `username` trong API lập trình. Định nghĩa host trong YAML dùng `user`.
Tên container Docker không phải là Docker host, và tên pod Kubernetes không phải là
context của cluster. Lệnh và đường dẫn hệ thống tệp thuộc về đích đã chọn.

## Cấu hình dự án {#configuration-system}

Cấu hình gán cho các đích và tác vụ những tên gọi ổn định trong dự án:

```yaml
version: "1.0"
name: example

targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      hostKeyChecking: strict

tasks:
  runtime-version:
    description: Inspect Node.js on the build host
    target: hosts.build
    command: node --version

profiles:
  staging:
    targets:
      hosts:
        build:
          host: staging-build.example.com
```

Chạy `xec run runtime-version`, hoặc chọn profile bằng
`XEC_PROFILE=staging xec run runtime-version` trong shell POSIX. Profile dùng để hợp nhất
cấu hình; chúng không phải là các phạm vi phân quyền tách biệt.

Các thiết lập thực thi mặc định nằm dưới `targets.defaults`, không phải khóa `defaults` ở cấp
cao nhất. Xem [tài liệu tham chiếu cấu hình](../configuration/config-file.md) để biết
thứ tự ưu tiên và [tài liệu tham chiếu tác vụ](../configuration/tasks/overview.md) để biết
các giới hạn của trình thực thi đã công bố.

## Kết quả và lỗi {#error-handling}

Một lệnh thành công cung cấp `stdout`, `stderr`, `exitCode` và `ok`. Các lệnh
thông thường sẽ reject khi thất bại. Để kiểm tra một mã thoát khác 0 được dự kiến trước:

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node -e "process.exit(3)"`.nothrow();
console.log({ ok: result.ok, exitCode: result.exitCode });
```

`.text()` trả về stdout đã cắt khoảng trắng hai đầu; `.json()` phân tích stdout thành JSON. Hãy dùng toàn bộ
đối tượng kết quả khi khoảng trắng hoặc stderr tách biệt có ý nghĩa quan trọng.

Timeout ở cục bộ hoặc kết nối mạng bị đóng không chứng minh rằng một
tác động từ xa chưa hoàn tất. Hãy xử lý sự không chắc chắn đó tách biệt khỏi lỗi lệnh đã biết.
Thử lại một thao tác đọc chỉ đọc và thử lại một lần migration cơ sở dữ liệu là
hai chính sách khác nhau.

API tác vụ cũng trả về giá trị thành công tường minh:

```typescript
import { tasks } from '@xec-sh/ops';

const result = await tasks.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project check failed');
}
```

Ở đây `check` phải được dự án định nghĩa. Chỉ await `tasks.run()` thôi thì không
khẳng định lệnh đã thành công: lỗi thực thi có thể được trả về bên trong đối tượng kết quả.

## Tuần tự, luồng dữ liệu và đồng thời {#parallel-execution}

Các biểu thức `await` tách biệt thiết lập thứ tự thực thi:

```typescript
import { $ } from '@xec-sh/core';

await $`npm run build`;
await $`npm test`;
```

Pipe kết nối đầu ra của lệnh này với đầu vào của lệnh khác; nó không phải là cạnh phụ thuộc
cho các lệnh build không liên quan. Hãy dùng mức độ đồng thời có giới hạn cho công việc độc lập:

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.stdout.trim()));
```

Về streaming, giới hạn bộ đệm và backpressure, hãy xem
[hướng dẫn execution-engine](../core/execution-engine/overview.md). Đầu ra dạng stream
không có nghĩa là mọi giới hạn bộ đệm đều bị tắt.

## Quyền sở hữu tài nguyên {#connection-pooling}

Hãy tái sử dụng một engine đã cấu hình trong suốt thao tác mà nó sở hữu. Đóng các kết nối
và tài nguyên của nó trong `finally` khi thao tác kết thúc. Đừng hủy (dispose) một engine dùng chung
từ một hàm trợ giúp trong khi các bên gọi khác vẫn đang sử dụng nó.

Việc hủy (cancellation) cần thu hồi sạch phần dọn dẹp của chính thao tác đó. Hãy giữ nguyên lỗi hoặc
trạng thái không xác định khi không thể xác nhận việc dọn dẹp; một client đã bị hủy không phải là
bằng chứng cho thấy lệnh từ xa đã dừng.

## Chọn tầng quy trình công việc {#architecture-overview}

- **Core** nhúng khả năng thực thi lệnh vào một ứng dụng có sẵn.
- **Scripts** diễn đạt luồng dữ liệu, xác thực và dọn dẹp bằng TypeScript.
- **YAML tasks** đặt tên cho các lệnh dự án gọn gàng cùng các bước tuần tự/song song.
- **Dynamic commands** cung cấp CLI cho dự án với tham số, tùy chọn và trợ giúp.
- **Ops pipelines/workflows/releases** sở hữu các hợp đồng điều phối tương ứng của chúng.
- **Kit** cung cấp giao diện terminal dùng chung.

Các biến toàn cục được CLI tiêm vào chỉ là tiện ích dành cho script chạy qua Xec. Chúng không phải là
biến toàn cục có sẵn mặc nhiên trong một chương trình chỉ import Core. Cơ chế nội suy của YAML task
cũng tách biệt với cơ chế escape tham số của tagged-template.

## Xem thêm {#see-also}

- [Kiến trúc](./architecture.md): phần triển khai và trách nhiệm của từng gói.
- [Khi nào dùng Xec](./when-to-use.md): chọn điểm khởi đầu phù hợp.
- [Script khả chuyển](./portable-scripts.md): ranh giới giữa runtime và shell.
- [Tác vụ](../configuration/tasks/overview.md): hành vi được hỗ trợ trong phiên bản 0.13.0.
