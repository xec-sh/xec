---
sidebar_position: 6
title: "Xử lý mật khẩu Sudo an toàn"
description: "Cách SSH adapter truyền mật khẩu sudo và đặc tính bảo mật thực tế của từng phương thức"
slug: "/vi/docs/targets/ssh/sudo-security"
locale: "vi"
canonicalId: "targets/ssh/sudo-security"
canonicalSha256: "d11210b407d06d3a"
---

# Xử lý mật khẩu Sudo an toàn {#secure-sudo-password-handling}

## Tổng quan {#overview}

Thiết lập `sudo` trên một lệnh SSH sẽ bọc *toàn bộ* lệnh trong `sudo` (hoặc `sudo -u <user>`) — không tự viết `sudo` vào chuỗi lệnh, và không truyền lệnh như một đối số riêng cho `$.ssh()`: đích thực thi là đối số duy nhất mà `$.ssh()` nhận, còn lệnh đến từ tagged template.

```typescript
await $.ssh({
  host: 'server.example.com',
  username: 'user',
  sudo: {
    enabled: true,
    password: process.env['SUDO_PASSWORD'],
    passwordMethod: 'secure',
  },
})`apt-get update`;
```

`sudo` chỉ có thể được thiết lập trong lời gọi `$.ssh({...})` ban đầu (dạng đối tượng) — không có phương thức nối chuỗi `.sudo(...)` để thêm vào sau giống như cách `.env()` hay `.timeout()` hoạt động, và dạng viết tắt chuỗi (`$.ssh('user@host')`) không có chỗ để đặt nó.

## Các phương thức truyền mật khẩu {#password-methods}

`sudo.passwordMethod` chọn cách mật khẩu đi tới `sudo` trên máy chủ từ xa. Hành vi thực tế, đã được đối chiếu với `packages/core/src/adapters/ssh/index.ts`:

### `'secure'` (khuyến nghị) {#secure-recommended}

Ghi một script askpass dùng một lần vào `/tmp/.xec-askpass-<random>` trên máy chủ **từ xa** thông qua heredoc, đặt quyền `chmod 700` cho nó, chạy lệnh qua `SUDO_ASKPASS=<path> sudo -A`, rồi xóa script và bảo toàn mã thoát thực của lệnh — tất cả trong một lượt khứ hồi. Mật khẩu không bao giờ xuất hiện trong đầu ra danh sách tiến trình / `ps` trên máy chủ từ xa.

```typescript
await $.ssh({ host: 'server.example.com', username: 'deploy', sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' } })`systemctl restart nginx`;
```

### `'stdin'` (mặc định khi có đặt mật khẩu) {#stdin-default-when-a-password-is-set}

Đưa mật khẩu qua pipe vào `sudo -S` bằng `printf`: `printf '%s\n' <password> | sudo -S sh -c '<command>'`. Adapter sẽ ghi một cảnh báo `console.warn` khuyến nghị dùng `'secure'` thay thế. Mật khẩu bị nhúng trong lệnh shell từ xa. Hãy ưu tiên `secure` khi truyền mật khẩu.

### `'echo'` {#echo}

Trong bản triển khai hiện tại, tùy chọn này chạy chính xác cùng nhánh `printf ... | sudo -S` như `'stdin'` — không có sự khác biệt hành vi nào giữa chúng. Nó chỉ tồn tại như một giá trị được chấp nhận để tương thích ngược; hãy ưu tiên `'stdin'` hoặc tốt hơn là `'secure'`.

### `'askpass'` {#askpass}

Sử dụng cùng cơ chế script askpass riêng tư, ngẫu nhiên và luồng dọn dẹp như `'secure'`.

### Không đặt `password` {#no-password-set}

Nếu `sudo.enabled` là `true` nhưng không truyền `password`, lệnh sẽ chạy dưới dạng `sudo sh -c '<command>'` thuần túy mà không truyền mật khẩu nào cả. Cách này chỉ thành công nếu tài khoản có quyền sudo `NOPASSWD` trên máy đích, vì không có terminal tương tác trên kênh exec của SSH để `sudo` hỏi mật khẩu.

## Chạy dưới một người dùng cụ thể {#running-as-a-specific-user}

```typescript
await $.ssh({
  host: 'db.example.com', username: 'deploy',
  sudo: { enabled: true, user: 'postgres', password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' },
})`psql --version`;
```

sẽ tạo ra `sudo -u postgres sh -c '<command>'`. Tên người dùng được kiểm tra hợp lệ theo `[A-Za-z0-9._][A-Za-z0-9._-]*` (tối đa 32 ký tự) trước khi đưa vào dòng lệnh từ xa — một giá trị như `root; rm -rf /` sẽ bị từ chối thẳng thay vì được trích dẫn rồi thất bại âm thầm.

## Đặt mặc định cho mọi lệnh {#setting-a-default-for-every-command}

Để tránh phải lặp lại `sudo` ở mỗi lần gọi, hãy cấu hình nó một lần trên adapter thay vì cho từng lệnh:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      sudo: { enabled: false, method: 'secure-askpass' }, // per-command sudo.enabled still overrides this
    },
  },
});
```

Ở cấp cấu hình adapter này, tên trường là `method` (không phải `passwordMethod`), và nó còn chấp nhận thêm `'secure-askpass'` như bí danh của `'secure'` — cả hai đều đi cùng nhánh mã mô tả ở trên. Kiểu dữ liệu `sudo.passwordMethod` ở mức từng lệnh chỉ công khai `'secure'`.

## `SecurePasswordHandler` {#securepasswordhandler}

`SecurePasswordHandler` (`packages/core/src/adapters/ssh/secure-password.ts`) là một bộ giữ thông tin xác thực đa dụng trong bộ nhớ: nó mã hóa bằng AES-256-GCM các giá trị bạn đưa vào, có thể ghi một script askpass *cục bộ* và xóa trắng (zero) các bộ đệm của nó khi gọi `dispose()`. Nó **không** phải thành phần tạo script askpass từ xa cho phương thức sudo SSH `'secure'` mô tả ở trên — phương thức đó tự dựng script trực tiếp trên máy chủ từ xa thông qua shell heredoc. `sudo.secureHandler` nhận một thể hiện `SecurePasswordHandler` để tương thích cho tương lai, nhưng việc truyền vào hiện tại không có tác dụng gì lên hành vi sudo SSH.

API thực tế, đang hoạt động của nó:

```typescript
import { SecurePasswordHandler } from '@xec-sh/core';

const handler = new SecurePasswordHandler();
handler.storePassword('id', 'secret');
const value = handler.retrievePassword('id'); // 'secret'
await handler.cleanup(); // wipes memory and any local temp files it created
```

Ngoài ra còn có các hàm tĩnh `SecurePasswordHandler.maskPassword(command, password)` để xóa dấu mật khẩu khỏi chuỗi trước khi ghi nhật ký, cùng các hàm trợ giúp tĩnh `generatePassword(length?)` / `validatePassword(password)`. Không có `getPassword(service)`, `promptPassword()`, hay tích hợp keychain — nó không đọc từ hay nhắc nhập trong một phiên tương tác.

## Cân nhắc bảo mật {#security-considerations}

1. Lộ qua danh sách tiến trình: `'stdin'`/`'echo'` làm lộ ngắn hạn mật khẩu với bất kỳ tiến trình nào có thể đọc bảng tiến trình từ xa trong lúc pipe chạy; `'secure'` thì không.
2. Lịch sử shell: không có phương thức nào trong số này ghi mật khẩu vào tệp lịch sử shell từ xa, vì mật khẩu được truyền qua pipe hoặc đọc từ script chứ không gõ như đối số lệnh.
3. Dọn dẹp: `'secure'` xóa script tạm của nó một cách vô điều kiện, kể cả khi lệnh được bọc thất bại.
4. Hãy ưu tiên khóa SSH kết hợp cấu hình `NOPASSWD` trong sudoers cho các kịch bản tự động hoàn toàn thay vì phải truyền mật khẩu sudo.

## Xử lý sự cố {#troubleshooting}

- **"sudo: no askpass program specified"** — hãy xác minh tài khoản từ xa có quyền tạo và thực thi script askpass tạm riêng tư của nó.
- **Lệnh có vẻ thành công nhưng không làm gì cả** — hãy kiểm tra xem chính lệnh đó có bắt đầu bằng `sudo` hay không; việc bọc một lệnh vốn đã có tiền tố `sudo` sẽ chạy `sudo sh -c 'sudo …'`, thường vẫn chạy được nhưng không đúng ý định và nhân đôi luồng hỏi mật khẩu.
- **Chạy được khi tương tác qua `ssh` nhưng thất bại qua Xec** — các lệnh sudo ở đây chạy qua kênh exec không tương tác; bất cứ thứ gì phụ thuộc vào TTY (nhắc nhập mật khẩu tương tác, các chính sách `sudo` đòi hỏi TTY) đều cần `passwordMethod: 'secure'` hoặc cấu hình `NOPASSWD`, không thể dùng mật khẩu thuần.

## Xem thêm {#see-also}

- [Tổng quan SSH](./overview.md) - trường `sudo` trong ngữ cảnh tổng thể
- [Xác thực](./authentication.md) - thông tin xác thực ở cấp kết nối (một vấn đề khác với mật khẩu sudo)
- [Cấu hình kết nối](./connection-config.md) - cấu hình toàn adapter thông qua `configure()`
