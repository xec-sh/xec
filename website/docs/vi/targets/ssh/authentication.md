---
sidebar_position: 2
title: "Xác thực SSH"
description: "Cấu hình khóa, agent, mật khẩu và độ tin cậy máy chủ nghiêm ngặt thông qua hợp đồng kết nối SSH dùng chung của Xec."
slug: "/vi/docs/targets/ssh/authentication"
locale: "vi"
canonicalId: "targets/ssh/authentication"
canonicalSha256: "58ff14a24982d742"
---

# Xác thực SSH {#ssh-authentication}

## Tổng quan {#overview}

API 0.13.0 đã phát hành của Xec sử dụng duy nhất một `SSHConnectionConfig` từ `@xec-sh/ssh`. Core chấp nhận chính sách kết nối đó trong `$.ssh(...)`. Việc xác thực có thể dùng nội dung khóa riêng hoặc đường dẫn tệp, mật khẩu, agent, hoặc trình xử lý keyboard-interactive. Xác thực máy chủ (host authentication) là một yêu cầu tách biệt và mặc định áp dụng kiểm tra known-host nghiêm ngặt.

## Xác thực bằng khóa riêng {#private-key-authentication}

`privateKey` chứa nội dung khóa, trong khi `privateKeyPath` chỉ định một tệp. Chỉ cung cấp một trong hai trường đó, không cung cấp cả hai. Các API hệ thống tệp không mở rộng ký tự `~`; hãy tạo một đường dẫn tuyệt đối tương đối với thư mục home:

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
    passphrase: process.env.SSH_KEY_PASSPHRASE,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

Định dạng container OpenSSH và khóa PEM không mã hóa sử dụng cùng một bộ giải mã cho việc xác thực tính hợp lệ và xác thực kết nối. Khóa PEM/PKCS8 có mã hóa bị từ chối trước bước phân tích gốc (native parsing); thay vào đó hãy dùng khóa OpenSSH có mã hóa giới hạn hoặc SSH agent. Các thuật toán được hỗ trợ cùng giới hạn kích thước/công việc được ghi trong tài liệu [độ tin cậy và mật mã](../../ssh/security.md#keys-and-signing). Khóa PuTTY PPK và khóa DSA cũ đều bị từ chối.

### Xác thực tính hợp lệ của khóa trước khi sử dụng {#validating-a-key-before-use}

Hãy sử dụng gói SSH khi một biểu mẫu thiết lập hoặc công cụ cấp phát cần kiểm tra trước khi kết nối. Bước xác thực này không xác thực máy chủ hay cấp quyền sử dụng khóa.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SSHKeyValidator } from '@xec-sh/ssh';

const keyPath = join(homedir(), '.ssh', 'id_ed25519');
const result = await SSHKeyValidator.validateKeyFile(keyPath);
if (!result.isValid) throw new Error(result.issues.join('; '));

const access = await SSHKeyValidator.checkKeyFilePermissions(keyPath);
if (!access.isSecure) throw new Error(access.issues.join('; '));
```

`validatePrivateKey` và `validatePublicKey` hoạt động bất đồng bộ và giải mã vật liệu khóa thực sự. `validateSSHOptions` kiểm tra các đầu vào kết nối và sự hiện diện của một phương thức xác thực tường minh. Quá trình xác thực phân tích khóa một lần; pool kết nối không phân tích lại khóa một lần nữa trước khi bàn giao cho lớp truyền tải.

Kiểm tra quyền truy cập tệp độc lập với bước xác thực mật mã. Các kiểm tra POSIX từ chối quyền truy cập của nhóm/người khác và yêu cầu một tệp thông thường có thể đọc bởi chủ sở hữu. Bảo vệ ACL trên Windows cần một bước kiểm tra phù hợp với nền tảng và được trình hỗ trợ POSIX báo cáo là không hỗ trợ.

## Xác thực bằng mật khẩu {#password-authentication}

Yêu cầu thông tin xác thực trước khi khởi tạo target, đồng thời giữ chúng tách biệt khỏi các đối số lệnh và thông tin chẩn đoán:

```typescript
import { $ } from '@xec-sh/core';

const password = process.env.SSH_PASSWORD;
if (!password) throw new Error('Provide SSH_PASSWORD through the credential provider');
try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    password,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

Đối với agent, hãy cung cấp đường dẫn socket của nó hoặc một cài đặt `SSHAgent` có định kiểu. Việc chuyển tiếp agent (agent forwarding) cấp cho phía từ xa quyền truy cập vào khả năng ký của agent; chỉ bật `agentForward` cho một target có chủ đích. `authHandler` điều khiển một chuỗi xác thực tường minh; `tryKeyboard` và `onKeyboardInteractive` xử lý các thử thách tương tác.

## Xác minh khóa máy chủ {#host-key-verification}

| Cấu hình | Tác dụng |
| --- | --- |
| `hostKeyChecking: 'strict'` | Mặc định: từ chối khóa chưa biết, khóa đã thay đổi hoặc khóa bị thu hồi |
| `hostKeyChecking: 'accept-new'` | Ghi nhận tường minh khóa chưa biết; từ chối các khóa thay đổi và bị thu hồi |
| `hostKeyChecking: 'off'` | Tắt tường minh việc xác thực máy chủ |
| `expectedHostFingerprint` | Yêu cầu một dấu vân tay SHA256 đã được xác minh độc lập |
| `hostVerifier` | Áp dụng trình xác minh boolean/Promise trên khóa thô do ứng dụng cung cấp |

Thiết lập `knownHostsPath` cho một tệp tin cậy tường minh; nếu không, client sẽ sử dụng `~/.ssh/known_hosts`. Không kết hợp ghim khóa (pin) với trình xác minh tùy chỉnh. Tùy chọn cũ `hostHash` bị từ chối. Các ràng buộc thuật toán được hỗ trợ nhưng không thể bật các thuật toán mà runtime hoặc chính sách của gói không hỗ trợ.

Lỗi từ chối xác thực hoặc từ chối khóa máy chủ không được tự động thử lại. Một khóa mới quan sát được thông qua `probeHostKey` vẫn chưa đáng tin cậy cho đến khi được xác minh độc lập. Để biết hành vi khôi phục ghi lần đầu và thu hồi khóa, hãy xem [độ tin cậy máy chủ](../../ssh/security.md#host-trust).

## Thực hành bảo mật tốt nhất {#security-best-practices}

Hãy cấp phát độ tin cậy máy chủ trước khi thực hiện các kết nối production. Lưu giữ khóa riêng và mật khẩu trong một nhà cung cấp thông tin xác thực phù hợp. Ưu tiên dùng agent hoặc khóa với quyền hạn tối thiểu cần thiết. Tránh chuyển tiếp agent khi thao tác từ xa có thể sử dụng một thông tin xác thực riêng biệt.

Việc xoay vòng khóa (key rotation) thay đổi danh tính xác thực của pool. Độ tin cậy máy chủ được kiểm tra lại trước khi một kết nối trong bộ nhớ đệm được cho mượn lại, nhưng các phiên đang hoạt động không bị thu hồi từ xa chỉ bằng thao tác chỉnh sửa tệp. Hãy thu hồi các phiên đó theo chính sách phân quyền của ứng dụng.

Đăng nhập SSH và sudo là các ranh giới tách biệt: việc truyền thông tin xác thực sudo được mô tả trong [bảo mật sudo](./sudo-security.md).

## Tài liệu liên quan {#related-documentation}

- [Thư viện SSH](../../ssh/overview.md)
- [Cấu hình kết nối](./connection-config.md)
- [Shell tương tác và ghim máy chủ](./interactive-shell.md)
- [Độ tin cậy và mật mã](../../ssh/security.md)
