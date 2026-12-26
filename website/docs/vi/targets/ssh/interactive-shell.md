---
sidebar_position: 8
title: "Shell SSH tương tác"
description: "Sử dụng kết nối SSHClient hiện có của Xec cho PTY tương tác được ghim host với cơ chế hủy và yêu cầu shell có giới hạn."
slug: "/vi/docs/targets/ssh/interactive-shell"
locale: "vi"
canonicalId: "targets/ssh/interactive-shell"
canonicalSha256: "452cbfc9c8cd3203"
---

# Shell SSH tương tác {#interactive-ssh-shells}

Import trực tiếp phần triển khai SSH hiện có khi xây dựng một terminal tương tác:

```typescript
import { SSHClient, sshHostFingerprint } from '@xec-sh/ssh';
```

Gói 0.13.0 đã phát hành này sở hữu cùng client và pool mà adapter SSH của Core đang dùng. Xem [hướng dẫn thư viện](../../ssh/overview.md) để biết ranh giới API công khai của nó.

## Ghim host trước khi gửi thông tin xác thực {#pin-the-host-before-sending-credentials}

`SSHClient.probeHostKey({ host, port?, timeoutMs?, signal? })` quan sát dấu vân tay (fingerprint) SHA256 của host mà không cần xác thực. Giá trị quan sát được chưa đáng tin cậy cho đến khi được đối chiếu với một nguồn độc lập. `sshHostFingerprint(rawPublicKey)` tính toán cùng dấu vân tay định dạng OpenSSH từ khóa công khai dạng nhị phân; một dòng văn bản authorized key phải được giải mã từ base64 trước.

Cung cấp dấu vân tay đã xác minh trước đó vào `connect`:

```typescript
import { SSHClient } from '@xec-sh/ssh';

const privateKey = process.env.SSH_PRIVATE_KEY;
const fingerprint = process.env.SSH_HOST_FINGERPRINT;
if (!privateKey || !fingerprint) throw new Error('Provide a private key and independently verified fingerprint');
const ssh = new SSHClient();
try {
  await ssh.connect({
    host: 'edge-1.example.com',
    username: 'operator',
    privateKey,
    expectedHostFingerprint: fingerprint,
    readyTimeout: 20_000,
    signal: AbortSignal.timeout(20_000),
  });
  const shell = await ssh.requestShell(
    { term: 'xterm-256color', cols: 100, rows: 30 },
    { timeoutMs: 15_000 },
  );
  shell.on('data', (bytes: Buffer) => process.stdout.write(bytes));
  shell.stderr.on('data', (bytes: Buffer) => process.stderr.write(bytes));
  shell.setWindow(40, 120, 0, 0); // rows, columns, pixel height, pixel width
  shell.write("printf 'connected\\n'\n");
  await new Promise<void>((resolve, reject) => {
    shell.once('close', () => resolve());
    shell.once('error', reject);
    shell.end('exit\n');
  });
} finally {
  ssh.dispose(true);
}
```

Hãy bắt buộc có đủ cả hai giá trị cấu hình trước khi dùng ví dụ này. Khi không ghim dấu vân tay, client mặc định dùng cơ chế kiểm tra known-host nghiêm ngặt. Không gán trực tiếp kết quả của `probeHostKey()` làm mã ghim tin cậy nếu chưa xác minh độc lập.

Mã ghim không khớp sẽ thất bại trước bước xác thực với lỗi `EHOSTKEY`. `expectedHostFingerprint` không thể kết hợp với một `hostVerifier` tùy chỉnh; nó băm khóa thô (raw key). Tùy chọn `hostHash` cũ bị từ chối. Người dùng adapter hiện tại có thể giữ lại `hostKeyChecking` và `knownHostsPath`: chính sách tin cậy tham gia vào khóa của pool và được bảo toàn khi kết nối lại.

## Vòng đời và xử lý byte {#lifecycle-and-byte-handling}

`connect` nhận một abort signal cho quá trình thiết lập kết nối. `requestShell` nhận `{ timeoutMs, signal }` riêng; timeout mặc định của nó là 15 giây. Timeout, abort hoặc kết nối bị đóng sẽ reject yêu cầu, gỡ bỏ các listener và hủy channel nếu nó đến muộn. Các tùy chọn này giới hạn giai đoạn thiết lập; bên gọi sở hữu vòng đời của một shell đã được thiết lập xong.

`dispose()` yêu cầu ngắt kết nối nhẹ nhàng (graceful disconnect) và có cơ chế dự phòng sau một giây. `dispose(true)` hủy kết nối ngay lập tức. Luôn gọi dispose khi chủ sở hữu rời đi hoặc mất quyền truy cập. Không được tự động phát lại các lệnh tương tác sau khi kết nối gặp sự cố.

Hãy giữ đầu ra terminal ở dạng byte cho đến khi tới bộ giải mã luồng (streaming decoder) hoặc trình giả lập terminal. Sử dụng backpressure của channel khi nhận dữ liệu đầu vào. Các ứng dụng mở API này ra bên ngoài từ xa cũng phải tự triển khai phân quyền, lưu trữ độ tin cậy host, giới hạn phiên theo từng chủ sở hữu, giới hạn đầu ra, timeout ngắt kết nối và ghi vết kiểm toán (audit). Dịch vụ terminal của Omnitron là một bên sử dụng như vậy; những mối quan tâm ở tầng điều khiển (control-plane) này không thuộc về tầng truyền tải của Xec.
