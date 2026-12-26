---
sidebar_position: 4
title: "Đường hầm SSH"
description: "Chuyển tiếp cổng SSH cục bộ và đảo ngược"
slug: "/vi/docs/targets/ssh/tunneling"
locale: "vi"
canonicalId: "targets/ssh/tunneling"
canonicalSha256: "5f30f99e6cf32c35"
---

# Đường hầm SSH {#ssh-tunneling}

## Tổng quan {#overview}

Ngữ cảnh SSH cung cấp hai loại đường hầm (tunnel): chuyển tiếp cục bộ (`ssh -L`) và chuyển tiếp đảo ngược (`ssh -R`), cả hai đều do `@xec-sh/ssh` sở hữu và được cung cấp thông qua adapter Core trong bản phát hành 0.13 sắp tới. Không có chuyển tiếp động/SOCKS và không có chuỗi máy chủ trung gian (jump-host chaining) tích hợp sẵn — cả hai đều không tồn tại ở bất kỳ đâu trong adapter.

Các ví dụ yêu cầu một SSH agent đang chạy kèm khóa phù hợp và một mục đã xác minh trong `known_hosts`; việc thiếu agent không phải là cơ chế xác thực ngầm. Cả hai phương thức đều tự thiết lập kết nối khi cần. Cả hai kiểu chuyển tiếp đều gắn trực tiếp với mục tiêu của ngữ cảnh SSH, kể cả khi các mục tiêu khác nhau mở đường hầm đồng thời; không cần chạy lệnh chuẩn bị nào trước.

## Chuyển tiếp cục bộ {#local-forwarding}

Chuyển tiếp một cổng cục bộ tới một đích có thể tiếp cận được từ máy chủ từ xa:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 5432,           // 0 picks a free port — read back tunnel.localPort
  localHost: '127.0.0.1',    // default; the bind address for the local listener
  remoteHost: 'db.internal', // reachable from bastion, not necessarily from you
  remotePort: 5432,
});

console.log(`listening on localhost:${tunnel.localPort}`);
// connect to localhost:5432 locally — it reaches db.internal:5432 via bastion

await tunnel.close();
```

`tunnel.isOpen` phản ánh trạng thái hiện tại. Đường hầm đã ở trạng thái lắng nghe ngay khi `tunnel()` phân giải xong. Phương thức `open()` vô tác dụng cũ đã bị loại bỏ trong bản 0.13; hãy mở một đường hầm mới để tạo một trình lắng nghe khác.

Có thể mở đồng thời nhiều đường hầm, bao gồm nhiều đường hầm đi qua cùng một máy chủ:

```typescript
const [http, db] = await Promise.all([
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 8080, remoteHost: 'localhost', remotePort: 80 }),
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 5432, remoteHost: 'localhost', remotePort: 5432 }),
]);
```

## Vòng đời và khôi phục {#lifetime-and-recovery}

Mỗi đường hầm cục bộ hoặc đảo ngược giữ một quyền thuê (lease) trên kết nối SSH nằm trong pool cho đến khi nó đóng lại. Cơ chế dọn dẹp theo thời gian rảnh và tuổi thọ tối đa không thể thu hồi kết nối đó trong khi đường hầm vẫn đang mở. `connectionPool.maxLifetime` mặc định là một giờ; đặt thành `0` để tắt việc xoay vòng theo tuổi thọ. Việc xoay vòng chỉ áp dụng khi kết nối không còn được sử dụng.

`await tunnel.close()` mang tính lũy đẳng (idempotent). Nó ngừng chấp nhận client mới, hủy các yêu cầu chuyển tiếp đang chờ và hủy các socket chuyển tiếp hiện có; nó không đợi một client đang đóng nửa chừng tự gửi gói FIN của nó. Hãy đóng tường minh khi từ bỏ một đường hầm. Promise `closed` cũng sẽ phân giải nếu lớp truyền tải SSH bên dưới bị lỗi, và `isOpen` chuyển thành `false`:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 0, remoteHost: 'db.internal', remotePort: 5432,
});
await tunnel.closed;
// Stop using the old endpoint. Open and authenticate a new connection if needed.
```

Việc mở mỗi kênh được chuyển tiếp có thời hạn 15 giây. API cấp thấp `SSHClient.forwardOut` chấp nhận đối số tùy chọn `{ timeoutMs, signal }`; việc hủy bỏ, hết thời gian chờ hoặc đóng kết nối truyền tải sẽ từ chối yêu cầu và giải phóng mọi kênh được trả về sau khi hủy. Một đường hầm đã đóng không bị âm thầm tạo lại: bên gọi sở hữu chính sách kết nối lại/lùi thời gian chờ và quyết định những thao tác nào có thể thử lại một cách an toàn.

## Chuyển tiếp đảo ngược {#reverse-forwarding}

Giúp một dịch vụ cục bộ có thể tiếp cận được từ máy chủ từ xa:

```typescript
const tunnel = await $.ssh({ host: 'public-host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).reverseTunnel({
  remotePort: 8080,        // 0 asks the server to pick a free port — read tunnel.remotePort
  remoteHost: '127.0.0.1', // default; binds loopback-only on the remote side
  localHost: 'localhost',  // default; where the remote's connections are forwarded to
  localPort: 3000,
});

console.log(`remote :${tunnel.remotePort} now reaches local :3000`);

await tunnel.close();
```

`remoteHost` mặc định là `127.0.0.1`, không phải `0.0.0.0` — trình lắng nghe ở phía xa mặc định chỉ mở trên loopback trừ khi bạn chủ động gắn địa chỉ rộng hơn. Việc phơi bày một dịch vụ cục bộ ra toàn bộ mạng từ xa là điều bạn phải chủ động lựa chọn, chứ không phải mặc định.

Các đường hầm đảo ngược được gắn với mục tiêu của ngữ cảnh SSH tương ứng. Các cổng từ xa giống hệt nhau trên các máy chủ khác nhau vẫn là các tài nguyên tách biệt, ngay cả khi được mở đồng thời. Không cần chạy lệnh nào trước đó. Một đường hầm đảo ngược sở hữu quyền thuê kết nối độc quyền, nhờ vậy việc cấp phát toàn cục không chắc chắn không thể làm mất hiệu lực lớp truyền tải của một lệnh khác. Nó cung cấp `closed`, giống như chuyển tiếp cục bộ.

Đối với chuyển tiếp đảo ngược, `close()` phân giải sau khi máy chủ xác nhận đã gỡ bỏ trình lắng nghe. Nó cũng hủy các socket bắc cầu cục bộ. Nếu xác nhận thất bại, `isOpen` vẫn giữ nguyên là `true` và giữ lại quyền thuê kết nối; hãy thử lại trên chính handle đó. Một thao tác đóng không nhận được hồi đáp sẽ từ chối sau 15 giây với `ETIMEDOUT`, vì kết quả chưa được xác nhận. Một xác nhận thành công đến muộn vẫn sẽ hoàn tất `closed`. Việc mất kết nối truyền tải SSH sẽ giải phóng tài nguyên cục bộ và phân giải `closed`; đây là bằng chứng cho thấy đường hầm cục bộ không thể dùng được nữa, chứ không phải bằng chứng về thời điểm máy chủ bị ngắt kết nối nhận ra sự cố đó. Xec không bao giờ âm thầm kết nối lại một trình lắng nghe đảo ngược.

Các phương thức chuyển tiếp từ xa TCP và Unix cấp thấp (`SSHClient.forwardIn` và `forwardInStreamLocal`) sử dụng cùng quy ước `dispose()`/`closed`. Việc đóng chuyển tiếp cục bộ được xác nhận bằng cách đóng trình lắng nghe cục bộ của nó; một lần đóng thất bại tương tự vẫn giữ quyền thuê cho đến khi thử lại thành công hoặc đóng kết nối truyền tải.

## Tài liệu liên quan {#related-documentation}

- [Tổng quan SSH](./overview.md) - kiến thức cơ bản và thực thi lệnh
- [Cấu hình kết nối](./connection-config.md) - kết nối trong pool mà đường hầm chạy qua
- [Xác thực](./authentication.md) - kết nối tới máy chủ mà đường hầm đi qua
