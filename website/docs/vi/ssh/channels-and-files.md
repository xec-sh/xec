---
title: "Kênh và tệp"
description: "Sử dụng PTY định kiểu, luồng SFTP và chuyển tiếp cổng với quyền sở hữu tường minh và dọn dẹp có giới hạn."
slug: "/vi/docs/ssh/channels-and-files"
locale: "vi"
canonicalId: "ssh/channels-and-files"
canonicalSha256: "df41c98cd07f508a"
---

# Kênh và tệp {#channels-and-files}

Các lệnh, terminal tương tác, truyền tệp và chuyển tiếp cổng dùng chung một bản triển khai
kết nối SSH. Hãy giữ vòng đời của tài nguyên bên trong callback sở hữu
nó, hoặc giải phóng tường minh handle được trả về.

## Kênh tương tác {#interactive-channels}

`withShell` sở hữu một PTY trong suốt vòng đời của callback. Hãy đợi kênh từ xa
đóng lại trước khi trả về. Thời gian chờ yêu cầu giới hạn quá trình mở kênh; ứng dụng
sẽ tự giới hạn việc sử dụng kênh được trả về một cách riêng biệt:

```typescript
import { once } from 'node:events';
import { SSHClient } from '@xec-sh/ssh';

async function terminalProbe(ssh: SSHClient): Promise<void> {
  const signal = AbortSignal.timeout(10_000);
  await ssh.withShell(async channel => {
    channel.setWindow(40, 120, 0, 0);
    const closed = once(channel, 'close', { signal });
    channel.end('exit\n');
    await closed;
  }, { term: 'xterm-256color' }, { timeoutMs: 5_000, signal });
}
```

Sử dụng `requestShell` khi một chủ sở hữu khác cần giữ kênh vượt ra ngoài phạm vi của một callback.
Kênh này là một duplex stream định kiểu với các thao tác stdout, stderr, resize và signal.
Việc gửi một tín hiệu chỉ là yêu cầu hành động ở phía từ xa; nó không chứng minh tín hiệu đã được chuyển tới nơi
hay tiến trình đã kết thúc. Hãy gắn các trình lắng nghe lỗi và kết thúc trước khi ghi dữ liệu. Tín hiệu yêu cầu sẽ dừng
quá trình mở; sau khi bàn giao, chủ sở hữu kênh phải xử lý vòng đời tiếp theo của nó. Trong
ví dụ trên, chính tín hiệu đó giới hạn thời gian chờ đóng kênh, và `withShell` sẽ hủy
kênh khi callback hoàn tất.

Để xem ví dụ đầy đủ về kết nối và ghim khóa cho một ứng dụng terminal, hãy tham khảo
[SSH tương tác](../targets/ssh/interactive-shell.md).

## Luồng SFTP {#sftp-streams}

Sử dụng kết hợp stream của Node để lỗi đọc, lỗi ghi và áp lực ngược (backpressure) đi về
cùng một chủ sở hữu:

```typescript
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { SSHClient } from '@xec-sh/ssh';

async function download(ssh: SSHClient, destination: string): Promise<void> {
  await ssh.withSFTP(async sftp => {
    await pipeline(
      sftp.createReadStream('/srv/export/data.csv'),
      createWriteStream(destination, { flags: 'wx', mode: 0o600 }),
    );
  }, {
    signal: AbortSignal.timeout(60_000),
    operationTimeoutMs: 15_000,
    maxPendingRequests: 32,
  });
}
```

Thời hạn (deadline) giới hạn tổng thời gian; giới hạn không hoạt động SFTP giới hạn các yêu cầu
bị treo. Áp lực ngược thông thường ở phía hạ lưu không bị tính là treo mạng.
Một lượt tải xuống bị gián đoạn có thể để lại một tệp cục bộ không hoàn chỉnh. Để xuất bản, hãy ghi vào
một tệp tạm do ứng dụng sở hữu, xác minh nó, rồi mới thực hiện thao tác
xác nhận dự kiến của ứng dụng.

`requestSFTP` cung cấp giao diện callback/stream định kiểu khi quyền sở hữu theo callback
không thuận tiện. Bên gọi phải kết thúc hoặc hủy hệ thống con đó. Việc đóng phiên
sẽ kết thúc các thao tác đang chờ; các callback đến muộn không thể khôi phục quyền sở hữu.

Đối với các tệp nhỏ, `sftp.readFile(path, options, callback)` thu thập tối đa 64 MiB
theo mặc định. Tùy chọn `maxBytes` của nó chấp nhận số nguyên từ 0 đến 1 GiB và được kiểm tra
trước khi mở tệp; việc vượt quá giới hạn sẽ làm lượt đọc thất bại và đóng handle
đang sở hữu. Giới hạn này áp dụng cho số byte thực tế nhận được, không phải kích thước tệp do máy chủ khai báo.
Hãy dùng stream cho các tệp lớn hơn. Số lượng worker truyền tải và kích thước chunk đều có giới hạn;
một thao tác handle bị lỗi sẽ không âm thầm thử lại theo đường dẫn.

## Truyền tải tiện ích {#convenience-transfers}

```typescript
import { SSHClient } from '@xec-sh/ssh';

async function transferAssets(ssh: SSHClient): Promise<void> {
  await ssh.putFile('./dist/app.js', '/srv/assets/app.js');
  await ssh.getFile('./downloaded.log', '/srv/log/app.log');
  await ssh.putFiles([
    { local: './dist/index.html', remote: '/srv/assets/index.html' },
    { local: './dist/app.css', remote: '/srv/assets/app.css' },
  ], { concurrency: 2 });
}
```

Cả `putFile` và `getFile` đều nhận **đường dẫn cục bộ trước**. Để kiểm soát
thời hạn của một lượt truyền tải riêng lẻ hoặc giới hạn tiếp nhận SFTP, hãy gọi nó bên trong
`withSFTP` và truyền hệ thống con đó làm đối số thứ ba. Đối số thứ tư
chứa các tùy chọn truyền tải, không phải tùy chọn vòng đời của hệ thống con. Các lệnh truyền tải không
cung cấp giao dịch triển khai, xác minh nội dung hay khôi phục ngược lại. Một xác nhận
ghi thành công không phải là sự đảm bảo về tính bền vững cho hệ thống tệp từ xa.
Hãy sử dụng phần mở rộng fsync của SFTP được hỗ trợ khi máy chủ và ứng dụng yêu cầu,
và kiểm tra kết quả thực tế của nó.

Các phương thức truyền tải thư mục bảo toàn các thư mục rỗng, không đi xuyên qua liên kết tượng trưng (symlink)
hay tệp đặc biệt, và từ chối các tên mục từ xa không an toàn trước khi nối đường dẫn.
Quá trình duyệt mặc định có độ sâu tối đa là 64 và 10.000 mục, tính cả các mục
đã bị lọc; có thể cấu hình các giá trị này qua tùy chọn thư mục. Các lượt tải xuống chuẩn bị riêng từng
tệp trước khi thay thế, từ chối đích là symlink hiện có và
kiểm tra danh tính thư mục quan sát được. Đích đến phải thuộc quyền sở hữu độc quyền
của bên gọi trong suốt thao tác. Các API hệ thống tệp khả chuyển không bảo đảm được điều này
an toàn trước việc một trình ghi cục bộ khác thay thế đồng thời thư mục cha một cách tùy ý;
toàn bộ thư mục không phải là một giao dịch nguyên tử.
`mkdir` sử dụng SFTP; nó không dựng lệnh shell làm phương án dự phòng.

## Chuyển tiếp cổng {#forwarding}

| API | Quyền sở hữu |
| --- | --- |
| `forwardOut` | Kênh TCP đi ra, thuộc sở hữu của bên gọi |
| `forwardOutStreamLocal` | Kênh Unix-socket đi ra |
| `forwardIn` / `forwardInStreamLocal` | Trình lắng nghe từ xa đã được xác nhận kèm `dispose()` và `closed` |
| `SSHConnectionPool.tunnel` | Trình lắng nghe cục bộ và lượt thuê kết nối của nó |
| `SSHConnectionPool.reverseTunnel` | Một kết nối chuyên biệt và quyền sở hữu trình lắng nghe từ xa |

Cả hai phương thức StreamLocal đều yêu cầu máy chủ ngang hàng tương thích OpenSSH. Với kiểm tra
nhà cung cấp mặc định, máy chủ ngang hàng phải quảng bá OpenSSH 5 trở lên. Máy chủ cũng phải
hỗ trợ chuyển tiếp Unix-socket và cho phép điều đó trong cấu hình máy chủ.

Hãy ưu tiên [API tạo đường hầm gắn với đích của Core](../targets/ssh/tunneling.md) cho việc
tự động hóa lệnh. Các phương thức chuyển tiếp trực tiếp của pool đòi hỏi một
cấu hình kết nối tường minh.

Các yêu cầu trình lắng nghe từ xa không có ID yêu cầu ứng dụng trong hàng đợi phản hồi FIFO của SSH.
Việc mất xác nhận cấp phát sẽ làm mất hiệu lực kết nối đó và
báo cáo kết quả không xác định; hệ thống không được phép âm thầm cấp phát lần thứ hai.
Việc đóng một trình lắng nghe từ xa sẽ đợi xác nhận hủy liên kết. Một thao tác hủy liên kết bị từ chối hoặc quá thời gian chờ
vẫn giữ quyền sở hữu để đối soát hoặc thử lại có chủ đích.

## Xem thêm {#see-also}

- [Kết nối và lỗi](./connections.md)
- [Tin cậy và mật mã học](./security.md)
- [Thao tác tệp trong Core](../core/execution-engine/features/file-operations.md)
