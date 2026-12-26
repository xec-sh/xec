---
title: "Kết nối và lỗi"
description: "Quản lý quyền thuê kết nối SSH, hủy bỏ và kết quả từ xa mà không phát lại các thao tác chưa rõ trạng thái."
slug: "/vi/docs/ssh/connections"
locale: "vi"
canonicalId: "ssh/connections"
canonicalSha256: "95d4e8940bfb879f"
---

# Kết nối và lỗi {#connections-and-failures}

Một kết nối thành công sẽ thiết lập được một kênh truyền tải đã xác thực. Nó không biến
các lệnh về sau thành giao dịch (transactional). Hãy phân biệt rõ lỗi kết nối, lỗi từ xa
tường minh và trường hợp không bao giờ nhận được phản hồi.

## Quyền sở hữu kết nối {#connection-ownership}

Mỗi `SSHClient` sở hữu một kênh truyền tải. Các lệnh gọi `connect` đồng thời và hành động thay thế một
kết nối đang sống đều bị từ chối. Gọi `dispose()` khi hoàn tất; thao tác này bắt đầu quá trình đóng
cục bộ nhẹ nhàng kèm dọn dẹp cưỡng bức có giới hạn thời gian. Việc giải phóng kết nối không phải bằng chứng cho thấy tiến trình
từ xa đã dừng.

Sử dụng pool khi các thao tác độc lập cần tái sử dụng các kết nối đã xác thực:

```typescript
import { SSHConnectionPool } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const pool = new SSHConnectionPool({ maxConnections: 4 });
try {
  const lease = await pool.acquire({
    host: 'build.example.net',
    username: 'builder',
    agent,
    hostKeyChecking: 'strict',
  }, { signal: AbortSignal.timeout(10_000) });
  try {
    const result = await lease.client.exec('uname -s');
    if (result.code !== 0) throw new Error('Remote inspection failed');
    process.stdout.write(result.stdout);
  } catch (error) {
    lease.markFailed();
    throw error;
  } finally {
    lease.release();
  }
} finally {
  await pool.dispose();
}
```

Một quyền thuê (lease) có phương thức `release()` mang tính lũy đẳng (idempotent): gọi hai lần không thể giải phóng quyền sở hữu của
bên mượn khác. Dung lượng bao gồm cả các kết nối đang trong quá trình thiết lập. Việc loại bỏ kết nối cũ
chờ các bên đang mượn hoàn tất; dọn dẹp nhàn rỗi không làm gián đoạn công việc của họ. Khi
toàn bộ dung lượng đều đang bận hoặc đã được đặt chỗ và không có kết nối phù hợp nào có thể tái sử dụng,
`acquire` sẽ reject với `ENOBUFS`; nó không đuổi các quyền thuê đang hoạt động hay chờ trong một
hàng đợi toàn cục không giới hạn. Lệnh `pool.dispose()` tường minh sẽ kết thúc các kết nối và tunnel còn lại
của pool, vì vậy hãy đợi các thao tác đang chạy hoàn tất trước khi giải phóng nó.

Danh tính của pool bao gồm chính sách xác thực và tin cậy, kể cả danh tính callback,
thuật toán và byte khóa riêng tư. Do đó, việc xoay vòng tệp khóa không thể mượn lại một
kết nối đã xác thực bằng nội dung cũ của tệp. Các socket được truyền trực tiếp là độc quyền.
Trước khi cho mượn lại một kết nối đã lưu cache, pool kiểm tra lại chính sách tin cậy máy chủ
hiện tại. Các thao tác đang chạy từ trước không bị thu hồi ngược.

## Hạn chót và hủy bỏ {#deadlines-and-cancellation}

| Ranh giới | Điều khiển | Ý nghĩa |
| --- | --- | --- |
| Kết nối và xác minh máy chủ | `readyTimeout`, `signal` kết nối | Giới hạn thời gian thiết lập và chờ trình xác minh |
| Lệnh đang xếp hàng hoặc đang chạy | `exec(..., { signal })` | Hủy việc tiếp nhận hoặc kênh thuộc quyền sở hữu |
| Xác nhận yêu cầu lệnh | `channelOpenTimeoutMs` | Giới hạn thời gian máy chủ chấp nhận yêu cầu |
| Yêu cầu shell, subsystem hoặc chuyển tiếp | `timeoutMs`, `signal` | Giới hạn quá trình mở và xử lý an toàn phản hồi muộn |
| Hoạt động SFTP | `operationTimeoutMs` | Giới hạn thời gian không hoạt động; có tiến triển sẽ gia hạn hạn chót |
| Tiếp nhận SFTP | `maxPendingRequests` | Giới hạn số yêu cầu và luồng đang chờ xử lý |

Hạn chót xác nhận (acknowledgement deadline) không phải là thời gian chờ tối đa cho thời lượng chạy lệnh. Hãy dùng một
`AbortSignal` với hạn chót lệnh mong muốn. Hủy bỏ trước khi phát lệnh
sẽ báo `ABORT_ERR`. Sau khi đã phát lệnh, việc mất bằng chứng hoàn tất sẽ báo
`SSHOutcomeUnknownError`. Đóng kênh cục bộ không thể chứng minh rằng một
thao tác ghi hay tiến trình từ xa đã được hoàn tác.

## Xử lý kết quả một cách tường minh {#handle-outcomes-explicitly}

```typescript
import { SSHClient, SSHOutcomeUnknownError, SSHOutputLimitError } from '@xec-sh/ssh';

async function inspectHost(ssh: SSHClient): Promise<string> {
  try {
    const result = await ssh.exec('uname -s', {
      signal: AbortSignal.timeout(10_000),
      maxBuffer: 64 * 1024,
    });
    if (result.code !== 0) throw new Error('Remote inspection failed');
    return result.stdout;
  } catch (error) {
    if (error instanceof SSHOutcomeUnknownError || error instanceof SSHOutputLimitError) {
      // Reconcile the operation with its application before deciding to retry.
      console.error('Remote completion is unconfirmed', { code: error.code });
    }
    throw error;
  }
}
```

`SSHError.code` có thể đọc được bằng máy. `SSHOutcomeUnknownError` mang
`outcome: 'unknown'` và bảo toàn nguyên nhân gốc. `SSHOutputLimitError` cũng mang
trạng thái kết quả không xác định, tên luồng và giới hạn byte, cùng phần `stdout`/`stderr` bị cắt giới hạn.
Hãy coi đầu ra một phần là dữ liệu ứng dụng: nó có thể chứa bí mật và không
thuộc về nhật ký chẩn đoán công khai.

Pool có thể thử lại các lỗi `ECONNRESET` và `EPIPE` khi thiết lập kết nối.
Mặc định là thêm ba lần thử với độ trễ một giây; dùng
`autoReconnect`, `maxReconnectAttempts` và `reconnectDelay` để cấu hình chúng.
Nó không bao giờ phát lại một lệnh đã được gửi đi. Từ chối xác thực, từ chối khóa máy chủ và
hủy bỏ không phải là các lỗi tạm thời về thẩm quyền để tự động thử lại.

## Giới hạn tài nguyên {#resource-limits}

Theo mặc định, một client tiếp nhận tối đa tám kênh lệnh đồng thời và nhiều nhất 256
yêu cầu đang chờ. Các giới hạn tiếp nhận lệnh này là cố định trong phiên bản hiện tại;
các loại kênh khác cũng tiêu tốn dung lượng phiên của máy chủ. Mức lưu giữ đầu ra lệnh
mặc định là 10 MiB cho mỗi luồng. Hạn chót mở yêu cầu mặc định
là 15 giây; thời gian không hoạt động SFTP mặc định là 30 giây, với tối đa 256 yêu cầu
và luồng đang chờ cho mỗi subsystem.
Hãy dùng streaming kèm tắt lưu giữ (retention) đối với đầu ra lớn, và giữ nguyên cơ chế
điều tiết ngược (backpressure) ở phía nhận.

Giá trị mặc định của pool là mười kết nối, thời gian sống nhàn rỗi năm phút và thời gian sống
tối đa một giờ. Đây là các chính sách tiếp nhận và tái sử dụng, không phải hạn chót cho tiến trình
từ xa. Thời gian sống bằng 0 sẽ tắt riêng loại hết hạn đó; nó không tắt
giới hạn dung lượng.

## Xem thêm {#see-also}

- [Tin cậy và mật mã học](./security.md)
- [Kênh và tệp tin](./channels-and-files.md)
- [Xử lý lỗi Core](../core/execution-engine/features/error-handling.md)
- [Độ tin cậy đích SSH](../targets/ssh/reliability.md)
