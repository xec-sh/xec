---
title: "Chuyển tiếp cổng (Port Forwarding)"
description: "Truy cập các dịch vụ từ xa thông qua chuyển tiếp SSH và Kubernetes do ứng dụng sở hữu"
slug: "/vi/docs/core/execution-engine/features/port-forwarding"
locale: "vi"
canonicalId: "core/execution-engine/features/port-forwarding"
canonicalSha256: "1cd23a91a5313b68"
---

# Chuyển tiếp cổng (Port Forwarding) {#port-forwarding}

Một kết nối chuyển tiếp (forward) mở ra một dịch vụ từ xa thông qua một listener cục bộ. Chuyển tiếp ngược (reverse forward) SSH
mở ra một dịch vụ cục bộ thông qua một listener trên máy chủ SSH. Hãy giữ lại
handle trong suốt toàn bộ thao tác và đóng nó trong khối `finally`.

## Tổng quan {#overview}

- Đường hầm cục bộ SSH chuyển tiếp tới một host và cổng từ xa.
- Đường hầm ngược SSH chuyển tiếp một listener từ xa tới một host và cổng cục bộ.
- Chuyển tiếp Kubernetes mở ra một cổng cụ thể của pod thông qua kubectl.

Hãy dùng cổng do hệ điều hành tự cấp khi bên gọi có thể sử dụng địa chỉ trả về. Ứng dụng
dùng kết nối chuyển tiếp vẫn chịu trách nhiệm về xác thực dịch vụ và trạng thái sẵn sàng (readiness).

## Chuyển tiếp cổng SSH {#ssh-port-forwarding}

### Chuyển tiếp cổng cục bộ {#local-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({
  localHost: '127.0.0.1',
  remoteHost: 'api.internal',
  remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
  await dispose();
}
```

Handle trả về cung cấp `localPort`, `localHost`, `remoteHost`,
`remotePort`, `isOpen` và `closed`. `open()` mở lại một đường hầm cục bộ đã đóng.

### Chuyển tiếp cổng ngược {#reverse-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.reverseTunnel({
  remoteHost: '127.0.0.1', remotePort: 8080,
  localHost: '127.0.0.1', localPort: 3000,
});
try {
  await remote`curl --fail --silent --show-error --max-time 5 http://127.0.0.1:${tunnel.remotePort}/health`;
} finally {
  await tunnel.close();
  await dispose();
}
```

Dịch vụ cục bộ phải đang chạy sẵn. Listener từ xa mặc định gắn vào
loopback. Chỉ bind địa chỉ khác khi chính sách truy cập của môi trường triển khai yêu cầu
mức phơi bày đó.

## Chuyển tiếp cổng Kubernetes {#kubernetes-port-forwarding}

API của pod sẽ đợi kubectl báo sẵn sàng trước khi trả về handle.
Hãy sử dụng cổng được trả về, kể cả khi chọn cổng động.

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const forward = await pod.portForwardDynamic(3000, { timeout: 10_000 });
try {
  const response = await fetch(`http://127.0.0.1:${forward.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await forward.close();
}
```

Để dùng cổng cục bộ cố định, hãy gọi `pod.portForward(8080, 3000, options)`. Kết nối chuyển tiếp
cung cấp `localPort`, `remotePort`, `isOpen`, `open()` và `close()`.

## Nhiều kết nối chuyển tiếp {#multiple-forwards}

Khi mở theo lô (batch), hãy giữ lại các handle thành công ngay cả khi một kết nối khác mở thất bại.
Hãy await toàn bộ kết quả mở trước khi dọn dẹp để những kết nối thành công muộn cũng được đóng lại.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const opened = await Promise.allSettled([
  remote.tunnel({ remoteHost: 'api.internal', remotePort: 8080 }),
  remote.tunnel({ remoteHost: 'metrics.internal', remotePort: 9090 }),
]);
const handles = opened.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
try {
  const failures = opened.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward setup failed');
  console.log(handles.map(handle => handle.localPort));
} finally {
  const closed = await Promise.allSettled(handles.map(handle => handle.close()));
  await dispose();
  const failures = closed.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward cleanup failed');
}
```

Quy tắc sở hữu tương tự cũng áp dụng khi mở nhiều chuyển tiếp pod.

## Lưu ý bảo mật {#security-considerations}

Hãy bind các listener vào loopback, xác minh danh tính host SSH và ghim cố định context
cùng namespace của Kubernetes. Chuyển tiếp cấp quyền truy cập dựa trên thẩm quyền của
tài khoản SSH hoặc Kubernetes. Hãy áp dụng thêm chính sách xác thực và
phân quyền riêng của dịch vụ đích.

## Các trường hợp sử dụng {#use-cases}

### Truy cập cơ sở dữ liệu {#database-access}

Kết nối client cơ sở dữ liệu thông qua listener được trả về. Ví dụ này giả định
xác thực PostgreSQL đã được cấu hình cho `psql` thông qua tệp mật khẩu được phê duyệt
hoặc biến môi trường thông tin xác thực.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({ remoteHost: 'postgres.internal', remotePort: 5432 });
try {
  await $.exec('psql', {
    args: ['--host', '127.0.0.1', '--port', String(tunnel.localPort),
      '--dbname', 'app', '--set', 'ON_ERROR_STOP=1', '--command', 'SELECT 1'],
    shell: false,
    timeout: '10s',
  });
} finally {
  await tunnel.close();
  await dispose();
}
```

### Gỡ lỗi một Pod từ xa {#debugging-a-remote-pod}

Mở cổng inspector của pod trên một cổng cục bộ động và giữ mở cho tới khi
người vận hành hoàn tất. Ứng dụng bên trong phải bật sẵn inspector trước đó.

```typescript
import { $ } from '@xec-sh/core';
import { confirm } from '@xec-sh/kit';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const inspector = await pod.portForwardDynamic(9229, { timeout: 10_000 });
try {
  console.log(`Inspector is available at 127.0.0.1:${inspector.localPort}`);
  await confirm({ message: 'Close the inspector forward?' });
} finally {
  await inspector.close();
}
```

## Những gì không được hỗ trợ {#what-isnt-supported}

Các API này mô tả từng kết nối chuyển tiếp đơn lẻ tới đích cố định. Proxy SOCKS,
chọn Kubernetes Service và tự động kết nối lại cần các hợp đồng bổ sung.
Việc kết nối lại sẽ thay đổi tầng truyền tải (transport) và có thể làm mất hiệu lực các phiên client
đang hoạt động, vì vậy ứng dụng phải kiểm tra kết quả của các yêu cầu đang chạy (in-flight) trước khi
tiếp tục công việc.

## Xử lý lỗi {#error-handling}

Lỗi khi thiết lập sẽ reject lời gọi mở kết nối. Sau khi thiết lập xong, lỗi có thể phát sinh qua
yêu cầu từ client hoặc một transport bị đóng. Hãy đặt thao tác dịch vụ và phần dọn dẹp
trong cùng một phạm vi await và lưu giữ lỗi của chúng trong chẩn đoán ứng dụng.

### Tự động chọn cổng {#automatic-port-selection}

Bỏ qua `localPort` của SSH hoặc gọi `pod.portForwardDynamic(remotePort)` để
hệ điều hành tự chọn listener. Đọc giá trị cổng thực tế được trả về sau khi
promise mở kết nối resolve. Một cổng cố định được yêu cầu có thể thất bại nếu đã bị chiếm dụng.

## Thực hành tốt nhất {#best-practices}

### Nên làm ✅ {#dos-}

- Giữ lại từng handle và await `close()` trong `finally`.
- Xác minh dịch vụ đích sau khi mở listener.
- Dùng các cổng trả về trong cấu hình client.
- Giới hạn thời gian thiết lập và yêu cầu của client bằng deadline tường minh.
- Theo dõi các handle thành công khi mở đồng thời nhiều chuyển tiếp.

### Không nên làm ❌ {#donts-}

- Listener sẵn sàng không chứng minh cơ sở dữ liệu hay ứng dụng khỏe mạnh.
- Lỗi tầng truyền tải không chứng minh một thay đổi dữ liệu đang chạy đã bị từ chối.
- Việc mở theo lô bị lỗi không tự động đóng các handle đã mở thành công trước đó.

## Chi tiết triển khai {#implementation-details}

Context SSH sử dụng adapter SSH dùng chung. Kubernetes sử dụng vòng đời tiến trình cục bộ
chung cho kubectl và xác nhận trạng thái sẵn sàng chuyển tiếp từ đầu ra của nó.
Mỗi handle sở hữu listener hoặc tiến trình mà nó tạo ra.

## Xem thêm {#see-also}

- [Adapter SSH](/vi/docs/core/execution-engine/adapters/ssh-adapter)
- [Adapter Kubernetes](/vi/docs/core/execution-engine/adapters/k8s-adapter)
- [Gộp kết nối (Connection Pooling)](/vi/docs/core/execution-engine/features/connection-pooling)
