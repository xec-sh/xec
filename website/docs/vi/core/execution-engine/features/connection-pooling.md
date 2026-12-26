---
title: "Gộp kết nối (Connection Pooling)"
description: "Tái sử dụng kết nối SSH có giới hạn, cấp quyền đồng thời và khôi phục"
slug: "/vi/docs/core/execution-engine/features/connection-pooling"
locale: "vi"
canonicalId: "core/execution-engine/features/connection-pooling"
canonicalSha256: "1aab4f03ead03eef"
---

# Gộp kết nối (Connection Pooling) {#connection-pooling}

Xác thực SSH rất tốn tài nguyên. Hãy tái sử dụng một kết nối đã xác thực cho các lệnh
chia sẻ cùng thông tin xác thực và chính sách tin cậy, đồng thời giữ tách biệt
vòng đời và thao tác hủy của từng tác vụ.

> Các hợp đồng sở hữu và tin cậy nghiêm ngặt dưới đây mô tả bản triển khai 0.13
> sắp ra mắt. Phiên bản 0.12 đã phát hành chưa cung cấp gói `@xec-sh/ssh` độc lập
> cũng như chưa kiểm tra lại `known_hosts` trước mỗi lần mượn kết nối từ pool.

## Tổng quan {#overview}

`@xec-sh/ssh` sở hữu các kết nối, cơ chế tiếp nhận có giới hạn, các lease và các listener của tunnel.
Adapter SSH của Core sử dụng pool đó để thực thi lệnh và truyền tệp. Nó
đảm nhiệm việc trích dẫn shell (shell quoting), sudo và kết quả thực thi; nó không duy trì một pool thứ hai.

Một pool thuộc về một adapter. Việc tạo một ngữ cảnh đích (target context) khác trên cùng một engine
rất nhẹ và có thể tái sử dụng pool đó. Các engine khác nhau không chia sẻ kết nối với nhau.

## Gộp kết nối SSH {#ssh-connection-pooling}

### Sử dụng cơ bản {#basic-usage}

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

const remote = $.ssh({
  host: 'server.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
  hostKeyChecking: 'strict',
});

try {
  await remote`uptime`;
  await remote`df -h`;
} finally {
  await $.dispose();
}
```

Hãy tin cậy khóa đã được xác minh của máy chủ trong tệp `known_hosts` được chọn trước. Một đích (target)
phải khai báo phương thức xác thực; việc tạo ngữ cảnh không tự động thực hiện xác thực.

### Cấu hình Pool {#pool-configuration}

Hãy cấu hình quyền sở hữu kết nối trên adapter, thay vì trên từng đích riêng lẻ:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300_000,
        maxLifetime: 3_600_000,
        keepAlive: true,
        keepAliveInterval: 30_000,
        autoReconnect: true,
        maxReconnectAttempts: 3,
        reconnectDelay: 1_000,
      },
    },
  },
}));

try {
  // Use run.ssh(...) for this operation's remote work.
} finally {
  await run.dispose();
}
```

Đây là các giá trị mặc định. Thời lượng được tính bằng mili giây. `maxConnections` phải là một
số nguyên dương và bao gồm cả các kết nối đang bắt tay (handshake), kết nối đang hoạt động và kết nối
nhàn rỗi. Khi đạt giới hạn, pool có thể cho nghỉ một kết nối nhàn rỗi; nó sẽ từ chối
tiếp nhận với mã lỗi `ENOBUFS` nếu chỉ còn các kết nối đang hoạt động. Nó không ngắt một
lệnh đang chạy để nhường chỗ hay duy trì hàng đợi chờ vô hạn cho sức chứa.

`idleTimeout: 0` vô hiệu hóa việc loại bỏ khi nhàn rỗi. `maxLifetime: 0` vô hiệu hóa việc xoay vòng theo tuổi thọ.
Tác vụ dọn dẹp định kỳ chạy mỗi phút và không bao giờ loại bỏ một lease đang hoạt động. Một kết nối hết hạn
sẽ đóng lại khi lease cuối cùng của nó được giải phóng. `enabled: false` tạo một
kết nối riêng cho mỗi thao tác và đóng nó khi giải phóng; giới hạn sức chứa vẫn được áp dụng.

### Chỉ số của Pool {#pool-metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('ssh') as SSHAdapter;
const metrics = adapter.getConnectionPoolMetrics();
console.log(metrics.activeConnections, metrics.idleConnections, metrics.reuseCount);
```

`activeConnections` đếm các kết nối có một hoặc nhiều lease, chứ không phải
số lượng lệnh. `totalConnections` đếm các mục đã được thiết lập trong pool; các handshake đang chờ
vẫn tiêu tốn sức chứa nhưng chưa được tính là mục đã thiết lập. Ảnh chụp nhanh (snapshot) cũng
chứa `connectionsCreated`, `connectionsDestroyed`, `connectionsFailed`,
`averageIdleTime`, `averageUseCount` và `lastCleanup`.

Hãy giải phóng (dispose) engine sở hữu để đóng toàn bộ tài nguyên. Một ngữ cảnh đích không có thao tác
`disconnect`, `warmPool` hay `drainPool` riêng biệt.

## Sự kiện vòng đời kết nối {#connection-lifecycle-events}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:connect', ({ host, port }) => console.log('connected', host, port));
$.on('ssh:disconnect', ({ host, reason }) => console.log('disconnected', host, reason));
$.on('ssh:reconnect', ({ host, attempts }) => console.log('retrying handshake', host, attempts));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
$.on('ssh:pool-cleanup', ({ cleaned, remaining }) => console.log('cleanup', cleaned, remaining));
```

Sự kiện reconnect thông báo lần thử bắt tay tiếp theo; nó không phải là xác nhận kết nối
thành công. Hãy giữ cho các observer không ném ra ngoại lệ. Lỗi ở một observer tiếp nhận
sẽ giải phóng lần tiếp nhận đó và báo lỗi `SSH_OBSERVER_ERROR`. Các lỗi quan sát chạy nền
được báo cáo trong quá trình giải phóng (disposal) mà không làm gián đoạn các công việc đang hoạt động không liên quan.

### Kiểm tra sức khỏe {#health-checks}

Keepalive của giao thức phát hiện các kết nối truyền tải bị hỏng. Trước khi tái sử dụng một kết nối đang sống,
client kiểm tra khóa máy chủ đã lưu của nó so với `known_hosts` hiện tại, mã ghim (pin) tường minh
hoặc trình xác minh (verifier). Một khóa bị thu hồi hoặc bị từ chối sẽ dừng việc tiếp nhận mà không kết nối lại
và cho nghỉ kết nối đó sau khi các lease hiện có hoàn tất. Công việc từ xa đang hoạt động sẽ
không bị ngắt âm thầm bởi một chỉnh sửa sau đó đối với tệp tin cậy.

## Gộp kết nối đa máy chủ {#multi-host-pooling}

Định danh bao gồm cấu hình kết nối hiệu lực: host, port, account,
tài liệu xác thực, định danh agent, các thuật toán và chính sách xác minh.
Thông tin xác thực được băm trong khóa nội bộ và không bị lộ trong các chỉ số.
Các mật khẩu, byte khóa hoặc chính sách tin cậy khác nhau không thể chia sẻ cùng một kết nối.
Tệp khóa riêng tư được đọc với giới hạn kích thước trong mỗi lần cấp phát; các byte chính xác đó
được dùng cho cả định danh và xác thực, nên việc xoay vòng tệp sẽ làm thay đổi
định danh kết nối. Tín hiệu hủy thuộc về một thao tác, không thuộc về định danh.

Các tác vụ đồng thời đến cùng một đích sẽ chia sẻ kết nối của nó thông qua các lease độc lập.
Các đích không liên quan sẽ được cấp phát độc lập tối đa theo sức chứa của pool.

## Tối ưu hóa hiệu năng {#performance-optimization}

### Mẫu tái sử dụng kết nối {#connection-reuse-patterns}

Hãy giữ một engine tồn tại cho một chuỗi thao tác có liên quan. Việc tạo lại engine
cho mỗi lệnh sẽ làm mất lợi ích tiết kiệm chi phí xác thực. Ngược lại, hãy giới hạn phạm vi của
engine trong một đối tượng sở hữu với bước dọn dẹp `finally` đáng tin cậy; đừng để các socket toàn cục
tồn tại sau khi công việc của tác vụ đã kết thúc.

Hãy chọn sức chứa dựa trên số lượng định danh kết nối đồng thời riêng biệt,
chứ không chỉ đơn thuần theo số lượng lệnh. Một kết nối SSH có thể mang
nhiều kênh lệnh. Các giới hạn kênh của máy chủ SSH vẫn được áp dụng.

## Ghép kênh kết nối (Connection Multiplexing) {#connection-multiplexing}

Các kênh SSH ghép kênh các lệnh và truyền tải tệp qua các kết nối được gộp trong pool. Cơ chế này không
sử dụng socket `ControlMaster` của OpenSSH. Cấu hình `multiplexing` cũ không có
phần triển khai khi chạy; phiên bản 0.13 loại bỏ nó và từ chối các giá trị được truyền vào. Hãy cấu hình
`connectionPool` để tái sử dụng kết nối thực sự.

## Xử lý lỗi {#error-handling}

`autoReconnect` chỉ thử lại một lần bắt tay bị lỗi với `ECONNRESET` hoặc `EPIPE` xác thực
trước khi bất kỳ lệnh nào được gửi đi. `maxReconnectAttempts`
là số lần thử bổ sung; giá trị `3` cho phép tối đa bốn lần bắt tay. Hủy bỏ,
từ chối xác thực và từ chối khóa máy chủ sẽ không bao giờ được thử lại.

Pool không bao giờ phát lại một lệnh đã được gửi đi. Việc mất xác nhận phản hồi, hủy
một lệnh đang thực thi hoặc chạm ngưỡng thời gian chờ có thể khiến kết quả từ xa rơi vào trạng thái
không xác định. Core báo cáo `ExecutionOutcomeUnknownError`; `.nothrow()` không biến
sự không chắc chắn đó thành một kết quả lệnh đã hoàn tất. Hãy đối soát các tác dụng từ xa trước khi
cân nhắc thử lại lần nữa. Xem [Độ tin cậy SSH](/vi/docs/targets/ssh/reliability).

## Thực hành tốt nhất {#best-practices}

### Nên làm ✅ {#dos-}

- Khai báo xác thực và độ tin cậy đã xác minh một cách tường minh.
- Tái sử dụng một engine được sở hữu cho các thao tác liên quan và await quá trình giải phóng của nó.
- Định cỡ sức chứa phù hợp cho các định danh đồng thời riêng biệt và các tunnel tồn tại lâu.
- Sử dụng các chỉ số và kết quả thực tế để phân biệt giữa áp lực tài nguyên và lỗi thực sự.

### Không nên ❌ {#donts-}

- Không coi thời gian chờ (timeout) hoặc mất phản hồi là bằng chứng cho thấy một thay đổi từ xa đã thất bại.
- Không tắt xác minh máy chủ để làm cho một kết nối trong pool có thể tái sử dụng được.
- Không tăng sức chứa để che giấu các lease bị rò rỉ hoặc các handle tunnel chưa đóng.
- Không thoát tiến trình trước khi engine sở hữu hoàn tất việc dọn dẹp.

## Chi tiết triển khai {#implementation-details}

- `packages/ssh/src/connection-pool.ts`: tiếp nhận, lease, cho nghỉ và tunnel.
- `packages/ssh/src/connection-identity.ts`: định danh xác thực/tin cậy hiệu lực.
- `packages/ssh/src/connection-pool-metrics.ts`: ảnh chụp nhanh chỉ số pool.
- `packages/core/src/adapters/ssh/index.ts`: điều phối lệnh và kết quả.

## Xem thêm {#see-also}

- [SSH Adapter](/vi/docs/core/execution-engine/adapters/ssh-adapter)
- [Tái sử dụng kết nối](/vi/docs/core/execution-engine/performance/connection-reuse)
- [Đường hầm SSH (Tunneling)](/vi/docs/targets/ssh/tunneling)
- [Xử lý lỗi](/vi/docs/core/execution-engine/features/error-handling)
