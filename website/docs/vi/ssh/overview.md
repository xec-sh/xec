---
title: "Thư viện SSH"
description: "Sử dụng @xec-sh/ssh cho kết nối có kiểu dữ liệu, channel, SFTP và chuyển tiếp cổng độc lập với tầng thực thi lệnh của Xec."
slug: "/vi/docs/ssh/overview"
locale: "vi"
canonicalId: "ssh/overview"
canonicalSha256: "0acf72fb7148b98e"
---

# Thư viện SSH {#ssh-library}

`@xec-sh/ssh` là tầng kết nối và giao thức được Xec Core sử dụng. Hãy dùng nó khi
xây dựng terminal, trình quản lý tệp, dịch vụ truyền tệp hoặc một ứng dụng khác cần
trực tiếp sở hữu các channel SSH. Dùng [đích SSH](../targets/ssh/overview.md)
cho tự động hóa lệnh: Core bổ sung thêm cơ chế escape tham số, thư mục làm việc,
biến môi trường, chính sách sudo và kết quả thực thi thống nhất.

**Phiên bản khả dụng:** `@xec-sh/ssh` được phát hành từ Xec 0.13.0. Hãy ghim phiên bản đó trở
lên khi áp dụng hướng dẫn này. Xec 0.12.0 không chứa gói SSH.

## Bắt đầu với một kết nối {#start-with-one-connection}

Ví dụ sau sử dụng một agent có socket đã được cấu hình sẵn. Trước tiên hãy cấp sẵn
một khóa máy chủ đã được xác minh độc lập vào `~/.ssh/known_hosts`.

```typescript
import { SSHClient } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const ssh = await new SSHClient().connect({
  host: 'build.example.net',
  username: 'builder',
  agent,
  hostKeyChecking: 'strict',
  readyTimeout: 10_000,
});

try {
  const result = await ssh.exec('uname -s', {
    signal: AbortSignal.timeout(10_000),
    maxBuffer: 64 * 1024,
  });
  if (result.code !== 0) throw new Error('The remote command did not exit successfully');
  process.stdout.write(result.stdout);
} finally {
  ssh.dispose();
}
```

`exec` nhận một chuỗi lệnh hoàn chỉnh do máy chủ từ xa thông dịch. Nó
không escape văn bản tùy ý được chèn vào chuỗi đó. Hãy ưu tiên dùng tagged template
của Core cho các tham số động. Đầu ra trả về giữ nguyên khoảng trắng. Mã thoát khác 0
từ xa là một kết quả; việc mất xác nhận hoàn tất sẽ reject với
lỗi unknown-outcome tường minh.

## Chọn API phù hợp {#choose-the-owning-api}

| Nhu cầu | Điểm truy cập công khai |
| --- | --- |
| Chạy lệnh với tham số được trích dẫn và kết quả thống nhất | `$` từ `@xec-sh/core` |
| Sở hữu một kết nối và các channel của nó | `SSHClient` từ `@xec-sh/ssh` |
| Chia sẻ kết nối đã xác thực với sức chứa giới hạn | `SSHConnectionPool` |
| Kiểm tra khóa mà không cần kết nối | `SSHKeyValidator` |
| Kiểm tra hoặc duy trì độ tin cậy host tường minh | `KnownHostsVerifier` và `sshHostFingerprint` |
| Triển khai việc ký do ứng dụng kiểm soát | `SSHAgent` |
| Điều phối triển khai và các luồng công việc có thể khôi phục | `@xec-sh/ops` |

Gói này sở hữu xác thực, độ tin cậy host, ghép kênh (multiplexing), giới hạn channel, SFTP,
chuyển tiếp cổng và dọn dẹp tầng truyền tải. Core sử dụng lại phần triển khai này thay vì
duy trì một pool hay wrapper giao thức thứ hai. Các thành phần nội bộ của giao thức không được xuất công khai
ở mức gói.

## Hợp đồng runtime {#runtime-contract}

Phiên bản Node.js tối thiểu là 20.19.0. Phần triển khai sử dụng ESM và các API chuẩn
`node:crypto`, `node:net`, `node:fs` và `node:stream`. Gói không chứa C++
addon, phụ thuộc NAN, WASM crypto hay bước biên dịch lúc cài đặt.

Bun và Deno dùng các API tương thích Node của chúng và cần được kiểm định tương tác
cho bản phát hành đang sử dụng. Khả năng hỗ trợ thuật toán được phát hiện từ năng lực thực tế của runtime, không suy diễn
từ số phiên bản. Một năng lực bị thiếu sẽ loại thuật toán đó khỏi
quá trình thương lượng; nó không chọn một thuật toán thay thế yếu hơn.

Đây là một thư viện client. Nó không cung cấp máy chủ SSH, không tái lập bộ thông dịch tệp
cấu hình của OpenSSH, và cũng không triển khai giao thức truyền tải SSH trên trình duyệt. Các bài kiểm thử
triển khai nội bộ không phải là chứng nhận cho mọi hệ điều hành hay mọi máy chủ.

## Xem thêm {#see-also}

- [Kết nối và lỗi](./connections.md)
- [Channel và tệp](./channels-and-files.md)
- [Độ tin cậy và mật mã học](./security.md)
- [So sánh và chuyển đổi từ ssh2](./comparison.md)
