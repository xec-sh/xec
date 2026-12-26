---
sidebar_position: 1
title: "Tổng quan về SSH Target"
description: "Thực thi lệnh từ xa qua SSH với connection pooling, sudo và tunneling"
slug: "/vi/docs/targets/ssh/overview"
locale: "vi"
canonicalId: "targets/ssh/overview"
canonicalSha256: "cb68d800bb592637"
---

# Tổng quan về SSH Target {#ssh-target-overview}

## Tổng quan {#overview}

Các target SSH chạy lệnh trên các máy chủ từ xa thông qua bể kết nối (connection pool), xác minh máy chủ, vòng đời lệnh, SFTP và các API chuyển tiếp cổng của Xec. Bộ điều hợp 0.13.0 đã phát hành ủy thác kết nối và vòng đời giao thức cho [thư viện SSH](../../ssh/overview.md). Lỗi kết nối trước khi gửi lệnh có thể được thử lại; một phản hồi lệnh bị mất không thể phát lại một cách an toàn. Xem [độ tin cậy và quyền sở hữu SSH](./reliability.md).

```typescript
import { $ } from '@xec-sh/core';
import path from 'node:path';
import os from 'node:os';

// Shorthand: user@host[:port] — omitted user defaults to the local OS user
await $.ssh('deploy@web-1')`systemctl status nginx`;

// Object form — username is required here
await $.ssh({ host: 'web-1', username: 'deploy', privateKeyPath: path.join(os.homedir(), '.ssh/id_ed25519') })`uptime`;
```

## Cấu hình Target {#target-configuration}

Các target định nghĩa trong `.xec/config.yaml` được CLI (`xec on`, `xec in`, `$target` trong script) phân giải thành chính xác các trường sau — bất kỳ thứ gì khác trong YAML của một target đều không được chuyển tiếp tới kết nối:

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      port: 22                    # optional, default 22
      privateKey: ~/.ssh/id_ed25519
      passphrase: ${SSH_KEY_PASSPHRASE}
      hostKeyChecking: strict     # strict (default) | accept-new | off
      knownHostsPath: ~/.ssh/known_hosts
      env:
        NODE_ENV: production
```

```bash
xec on hosts.production "systemctl status nginx"
xec on "hosts.web-*" "uptime" --parallel
```

Connection pooling, sudo và mức đồng thời SFTP không phải là thiết lập YAML theo từng target — chúng là cấu hình bộ điều hợp trên toàn tiến trình. Xem [Cấu hình kết nối](./connection-config.md).

## Thực thi lệnh {#command-execution}

`$.ssh(target)` trả về một ngữ cảnh có thể gọi được. Gọi nó với một template literal để thực thi qua SSH; nối chuỗi các phương thức trước khi gọi để cấu hình lệnh:

```typescript
const web = $.ssh('deploy@web-1');

await web`ls -la`;
await web.env({ NODE_ENV: 'production' })`npm run build`;
await web.cd('/app')`git pull`;
await web.timeout(60_000)`./long-script.sh`;

// sudo prepends `sudo` to the command — do not write `sudo` yourself
await web`sudo systemctl restart nginx`.nothrow(); // fails without NOPASSWD; see sudo-security.md
```

Mỗi phương thức này trả về một ngữ cảnh mới, nên chúng kết hợp được với nhau: `$.ssh(target).cd('/app').timeout('30s')`. Thời gian chờ nhận giá trị mili giây hoặc một chuỗi thời lượng.

Các ngữ cảnh target dùng chung cách thực thi lệnh dạng tagged template và cấu hình lệnh linh hoạt. Hãy nhận hàm lệnh khi một bước chỉ cần thực thi một lệnh:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

const restart = (target: CallableExecutionEngine['run'], service: string) =>
  target`systemctl restart ${service}`;

await restart($.ssh('deploy@web-1'), 'api');
await restart($.docker('api'), 'nginx');
```

Ngoài ra, một ngữ cảnh SSH bổ sung những tính năng chỉ SSH mới có thể cung cấp: `.tunnel()`, `.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()` và `.downloadDirectory()`. Các phương thức đó vẫn tồn tại qua `.with()`, nên việc cấu hình một target không làm mất đi lý do bạn chọn nó.

### Truyền phát luồng (Streaming) {#streaming}

Đối tượng trả về khi gọi ngữ cảnh là một `ProcessPromise` thông thường:

```typescript
await $.ssh('deploy@web-1')`tail -f /var/log/app.log`.stdout(process.stdout);

for await (const line of $.ssh('deploy@web-1')`cat large-file.txt`) {
  console.log(line);
}

// Pipe between two hosts
await $.ssh('deploy@host1')`cat data.csv`
  .pipe($.ssh('deploy@host2')`import-data`);
```

## Truyền tệp {#file-transfer}

Các thao tác SFTP là các phương thức trên ngữ cảnh SSH, không phải một client riêng biệt:

```typescript
const web = $.ssh('deploy@web-1');

await web.uploadFile('./dist/app.js', '/var/www/app.js');
await web.downloadFile('/var/log/app.log', './app.log');
await web.uploadDirectory('./dist', '/var/www/html');
await web.downloadDirectory('/var/log/app', './logs');
```

Việc truyền thư mục bảo toàn các thư mục rỗng và bao gồm các tệp ẩn trừ khi một callback `validate` loại trừ chúng. Liên kết tượng trưng (symbolic links) và các tệp đặc biệt không bị duyệt qua hay sao chép. SFTP có thể bị tắt trên toàn bộ điều hợp (`sftp: { enabled: false }`); xem [Cấu hình kết nối](./connection-config.md).

## Sudo {#sudo}

```typescript
await $.ssh({
  host: 'web-1',
  username: 'deploy',
  sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' }
})`apt-get update`;
```

Thiết lập `sudo.enabled` bọc toàn bộ lệnh trong `sudo` (hoặc `sudo -u <user>`) — lệnh bạn viết bản thân nó không nên bắt đầu bằng `sudo`. Xem [Xử lý mật khẩu Sudo an toàn](./sudo-security.md) để biết các phương thức truyền mật khẩu và thuộc tính bảo mật thực tế của chúng.

## Chuyển tiếp cổng {#port-forwarding}

```typescript
const tunnel = await $.ssh('deploy@bastion').tunnel({
  localPort: 5432,
  remoteHost: 'db.internal',
  remotePort: 5432,
});
// localhost:5432 now reaches db.internal:5432 through bastion
await tunnel.close();
```

Không có chuyển tiếp động (SOCKS) và không có nối chuỗi jump-host — xem [Tunneling](./tunneling.md) để biết hai loại tunnel được hỗ trợ thực sự làm gì.

## Xử lý lỗi {#error-handling}

```typescript
import { ConnectionError, TimeoutError, CommandError } from '@xec-sh/core';

try {
  await $.ssh('deploy@web-1')`command`;
} catch (error) {
  if (error instanceof ConnectionError) {
    console.error(`Could not reach ${error.host}:`, error.originalError.message);
  } else if (error instanceof TimeoutError) {
    console.error(`Timed out after ${error.timeout}ms`);
  } else if (error instanceof CommandError) {
    console.error(`Exit ${error.exitCode}:`, error.stderr);
  }
}
```

Mọi lỗi do bộ điều hợp ném ra đều kế thừa `ExecutionError`, mang một thuộc tính `.kind` ổn định (`'connection-lost' | 'connection-refused' | 'timeout' | 'authentication' | 'host-key-mismatch' | 'command-failed' | ...`) và một getter `.recoverable` — hãy rẽ nhánh dựa trên `.kind`, không dựa trên `.message` vốn thay đổi giữa các phiên bản. `error.code` là một chuỗi cố định như `'CONNECTION_FAILED'`, không phải mã errno của hệ điều hành; mã errno (`ECONNREFUSED`, v.v.) nằm trên `error.originalError` đối với `ConnectionError`.

Một lệnh không thể xác nhận hoàn tất sẽ thất bại với `kind: 'outcome-unknown'` và `recoverable: false`. Xec không phát lại nó, kể cả thông qua `.retry()`. Hãy xác minh hiệu ứng từ xa trước khi thử lại tường minh. Việc hủy bỏ và đóng kênh không chứng minh được rằng các tiến trình từ xa đã tách rời (detached) đã kết thúc.

## Sự kiện {#events}

```typescript
$.on('ssh:connect', ({ host, port }) => console.log(`connected to ${host}:${port}`));
$.on('ssh:reconnect', ({ host, attempts }) => console.log(`reconnecting to ${host}, attempt ${attempts}`));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
```

Các sự kiện thực tế khác: `ssh:disconnect`, `ssh:execute`, `ssh:key-validated`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed`, cộng thêm `connection:open` / `connection:close` không phụ thuộc bộ điều hợp.

## Terminal tương tác {#interactive-terminals}

Sử dụng lớp `SSHClient` hiện có thông qua `@xec-sh/ssh` cho [shell PTY tương tác](./interactive-shell.md), ghim máy chủ được xác minh độc lập, thiết lập có thể hủy bỏ và các yêu cầu shell có giới hạn thời gian.

## Tài liệu liên quan {#related-documentation}

- [Xác thực](./authentication.md) - xác thực bằng mật khẩu và khóa riêng, xác minh khóa máy chủ
- [Cấu hình kết nối](./connection-config.md) - pooling, thời gian chờ và các thiết lập toàn bộ điều hợp
- [Tunneling](./tunneling.md) - chuyển tiếp cổng cục bộ và ngược chiều
- [Thao tác hàng loạt](./batch-operations.md) - chạy lệnh trên nhiều máy chủ
- [Xử lý mật khẩu Sudo an toàn](./sudo-security.md) - các phương thức truyền mật khẩu sudo
- [API bộ điều hợp SSH](../../core/execution-engine/adapters/ssh-adapter.md) - tài liệu tham chiếu API
