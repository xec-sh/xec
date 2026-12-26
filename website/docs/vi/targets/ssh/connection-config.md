---
sidebar_position: 3
title: "Cấu hình Kết nối SSH"
description: "Tái sử dụng kết nối, thời gian chờ và cấu hình SSH toàn cục trên adapter"
slug: "/vi/docs/targets/ssh/connection-config"
locale: "vi"
canonicalId: "targets/ssh/connection-config"
canonicalSha256: "b7b5df76bd0e91da"
---

# Cấu hình Kết nối SSH {#ssh-connection-configuration}

## Tổng quan {#overview}

Có hai cấp độ cấu hình khác nhau. Các tùy chọn theo từng lệnh (`host`, `username`, `privateKey`, `hostKeyChecking`, ...) được trình bày trong [Xác thực](./authentication.md) và được truyền vào mỗi lời gọi `$.ssh({...})`. Trang này đề cập đến cấp độ còn lại: các thiết lập trên toàn adapter — kích thước pool kết nối, mức độ đồng thời SFTP, mặc định `sudo` — áp dụng cho mọi kết nối SSH mà tiến trình tạo ra và được cấu hình một lần, không cấu hình cho từng lời gọi.

## Pool kết nối {#connection-pooling}

Cơ chế pooling được bật theo mặc định. Các lời gọi tới cùng một máy chủ thông qua cùng ngữ cảnh `$.ssh(...)` sẽ tái sử dụng một kết nối nền duy nhất:

```typescript
const web = $.ssh('deploy@web-1');
await web`uptime`;   // opens a connection
await web`df -h`;    // reuses it
```

Các kết nối được gộp nhóm theo tên người dùng, máy chủ, cổng **và** dấu vân tay của thông tin xác thực (khóa/cụm mật khẩu/mật khẩu, được băm — không bao giờ lưu trữ hay ghi log ở dạng văn bản thuần). Hai lời gọi với thông tin xác thực khác nhau cho cùng một `user@host` sẽ nhận được các kết nối tách biệt thay vì âm thầm dùng chung một kết nối.

### Giá trị mặc định của Pool {#pool-defaults}

| Thiết lập | Mặc định | Ý nghĩa |
|---|---|---|
| `enabled` | `true` | Bật/tắt cơ chế pooling |
| `maxConnections` | `10` | Giới hạn số kết nối trên mỗi thực thể adapter |
| `idleTimeout` | `300000` (5 phút) | Các kết nối nhàn rỗi sẽ bị đóng sau khoảng thời gian này |
| `maxLifetime` | `3600000` (1 giờ) | Các kết nối nhàn rỗi đủ điều kiện tái tạo sau khoảng thời gian này; các kết nối đang được thuê vẫn được giữ lại |
| `keepAlive` | `true` | Gửi gói keep-alive theo chu kỳ |
| `keepAliveInterval` | `30000` (30 giây) | Tần suất gửi |
| `autoReconnect` | `true` | Kết nối lại một kết nối trong pool bị phát hiện đã chết khi lấy ra sử dụng |
| `maxReconnectAttempts` | `3` | Số lần thử lại trước khi từ bỏ và mở kết nối mới |
| `reconnectDelay` | `1000` | Độ trễ cơ sở giữa các lần thử kết nối lại (nhân với số lần thử) |

Keep-alive sử dụng các yêu cầu ở tầng truyền tải SSH. Nó không thực thi lệnh shell trên máy chủ từ xa.

### Áp dụng cấu hình toàn cục trên Adapter {#applying-adapter-wide-configuration}

Không có cấu hình pool theo từng target trong `.xec/config.yaml` — trình phân giải target của CLI (`apps/xec/src/utils/command-base.ts`) chỉ chuyển tiếp `host`, `username`, `port`, `privateKey`, `password`, `passphrase`, `hostKeyChecking`, `knownHostsPath` và `env` từ một target đã cấu hình vào `$.ssh(...)`. Các thiết lập pool, SFTP và `sudo` được cấu hình trong mã nguồn, một lần duy nhất, cho toàn bộ tiến trình:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 20,
        idleTimeout: 600_000,
      },
      sftp: { enabled: true, concurrency: 10 },
      hostKeyChecking: 'strict',
      sudo: { enabled: false, method: 'stdin' },
    },
  },
});
```

`configure()` thay thế thực thể `$` mặc định, vì vậy hãy gọi nó một lần lúc khởi động trước khi sử dụng bất kỳ `$.ssh(...)` nào. Để dùng nhiều cấu hình độc lập trong cùng một tiến trình, hãy khởi tạo và đăng ký trực tiếp các adapter:

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const highTraffic = new SSHAdapter({
  connectionPool: { enabled: true, maxConnections: 50, idleTimeout: 600_000 },
});
$.registerAdapter('ssh', highTraffic);
```

### Hành vi của Pool {#pool-behavior}

1. Một kết nối được lấy ra khỏi pool sẽ được kiểm tra bằng `.isConnected()`; nếu đã chết và `autoReconnect` đang bật, adapter sẽ thử kết nối lại (tối đa `maxReconnectAttempts` lần, độ trễ tăng dần theo từng lần thử) trước khi chuyển sang mở một kết nối mới.
2. Lỗi kết nối trước khi gửi lệnh đi có thể được thử lại. Một khi lệnh có thể đã tới máy chủ, phản hồi bị gián đoạn sẽ được báo về cho bên gọi để có thể đối soát các tác động trước khi thử lại.
3. Một tiến trình quét nền chạy mỗi 60 giây, đóng các kết nối nhàn rỗi quá `idleTimeout`, cũ hơn `maxLifetime` hoặc bị phát hiện đã chết — các kết nối đang có lệnh chạy dở không bao giờ bị thu hồi giữa chừng.
4. Nếu pool đang đạt ngưỡng `maxConnections` khi cần một kết nối mới, kết nối nhàn rỗi ít được sử dụng gần đây nhất sẽ bị đẩy ra để nhường chỗ.

### Chỉ số đo lường {#metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ connectionPool: { enabled: true } });
$.registerAdapter('ssh', adapter);

await $.ssh('deploy@web-1')`uptime`;

const metrics = adapter.getConnectionPoolMetrics();
// { activeConnections, idleConnections, totalConnections, connectionsCreated,
//   connectionsDestroyed, connectionsFailed, reuseCount, averageIdleTime,
//   averageUseCount, lastCleanup }
```

## Thời gian chờ {#timeouts}

Có hai thời gian chờ độc lập nhau:

- **Thời gian chờ thực thi lệnh** — thời gian tối đa một lệnh đơn lẻ được phép chạy trước khi bị kết thúc. Thiết lập theo từng lời gọi bằng `.timeout(ms)` trên ngữ cảnh SSH, hoặc toàn cục thông qua `configure({ defaultTimeout: 30_000 })` (30 giây là mặc định tích hợp sẵn, dùng chung cho mọi adapter, không riêng gì SSH).

  ```typescript
  await $.ssh('deploy@web-1').timeout(300_000)`long-running-backup.sh`;
  ```

- **Thời gian chờ kết nối/bắt tay** — thời gian tối đa để thiết lập quá trình bắt tay TCP+SSH. Thiết lập `readyTimeout` trên target SSH hoặc dùng `defaultConnectOptions` trên adapter cho một giá trị mặc định dùng chung.

  ```typescript
  import { SSHAdapter } from '@xec-sh/core';

  const adapter = new SSHAdapter({ defaultConnectOptions: { readyTimeout: 30_000 } });
  $.registerAdapter('ssh', adapter);
  ```

Một lệnh bị hết thời gian chờ sẽ loại bỏ kết nối của nó khỏi pool (vì nó có thể đang ghi dở trên một kênh mà bên gọi không còn sở hữu nữa) thay vì trả lại để tái sử dụng.

## Mức độ đồng thời SFTP {#sftp-concurrency}

Việc truyền tệp (`uploadFile`, `downloadFile`, `uploadDirectory`) sử dụng SFTP, vốn có thể được tắt hoặc tinh chỉnh:

```typescript
import { SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ sftp: { enabled: true, concurrency: 5 } }); // 5 is the default
$.registerAdapter('ssh', adapter);
```

Với `sftp.enabled: false`, các hàm `uploadFile`/`downloadFile`/`uploadDirectory` sẽ ném ra `AdapterError` thay vì kết nối.

## Khắc phục sự cố {#troubleshooting}

| Triệu chứng | Nguyên nhân có thể | Cần thay đổi gì |
|---|---|---|
| Kết nối bị treo, rồi hết thời gian chờ | Tường lửa hoặc sai cổng | `defaultConnectOptions.readyTimeout`, kiểm tra lại cổng |
| `HOST KEY VERIFICATION FAILED` | Máy chủ vừa được dựng lại, hoặc có thứ gì đó đang chặn nghe lén kết nối | Xác minh dấu vân tay mới qua một kênh tin cậy, sau đó thay thế khóa đã ghim |
| Cạn kiệt pool / các lệnh phải xếp hàng | `maxConnections` quá thấp so với số lượng gọi đồng thời | Tăng `connectionPool.maxConnections` |
| Mọi lệnh đều mở kết nối mới | Pooling bị tắt, các thiết lập kết nối khác nhau hoặc kết nối không khỏe mạnh | Kiểm tra cấu hình pool và giữ ổn định các tùy chọn xác thực cũng như điểm cuối |

## Tài liệu liên quan {#related-documentation}

- [Tổng quan SSH](./overview.md) - kiến thức nền tảng và thực thi lệnh
- [Xác thực](./authentication.md) - các tùy chọn kết nối và xác thực theo từng lệnh
- [Tạo đường hầm (Tunneling)](./tunneling.md) - chuyển tiếp cổng qua kết nối dùng chung trong pool
- [Thao tác hàng loạt](./batch-operations.md) - chạy đồng thời trên nhiều máy chủ cùng lúc
