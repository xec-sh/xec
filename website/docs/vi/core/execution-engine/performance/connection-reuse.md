---
title: "Tái sử dụng kết nối"
description: "Tránh lặp lại quá trình bắt tay SSH mà không dùng chung vòng đời thao tác"
slug: "/vi/docs/core/execution-engine/performance/connection-reuse"
locale: "vi"
canonicalId: "core/execution-engine/performance/connection-reuse"
canonicalSha256: "8c7a48b1eb5a822a"
---

# Tái sử dụng kết nối {#connection-reuse}

Tái sử dụng các kết nối SSH đã xác thực cho các thao tác liên quan. Giữ cho việc hủy, đầu ra và bằng chứng hoàn tất được tách biệt cho từng lệnh.

## Tổng quan {#overview}

Việc tái sử dụng kết nối phụ thuộc vào từng bộ điều hợp:

- **SSH** gom nhóm các kết nối đang hoạt động theo toàn bộ danh tính xác thực và độ tin cậy của chúng.
- **Docker** và **Kubernetes** gọi CLI gốc của chúng cho mỗi lệnh. Mọi sự tái sử dụng kết nối daemon đều thuộc về các công cụ đó, không phải nhóm kết nối của Xec.
- Thực thi **cục bộ** khởi tạo một tiến trình và không có kết nối truyền tải nào để tái sử dụng.

Bản triển khai 0.13 sắp tới chuyển việc gom nhóm SSH vào `@xec-sh/ssh`. Core sử dụng chủ sở hữu duy nhất đó thay vì giữ nhóm trùng lặp của riêng mình. Xem [Gom nhóm kết nối](/vi/docs/core/execution-engine/features/connection-pooling) để biết giới hạn phiên bản, giá trị mặc định và hành vi khi gặp lỗi.

## Gom nhóm kết nối SSH {#ssh-connection-pooling}

### Tái sử dụng tự động {#automatic-reuse}

```typescript
import { $ } from '@xec-sh/core';

const target = {
  host: 'server.example.com', username: 'deploy',
  agent: process.env.SSH_AUTH_SOCK,
  hostKeyChecking: 'strict' as const,
};
if (!target.agent) throw new Error('Start an SSH agent and load the deployment key');

try {
  await $.ssh(target)`uptime`;
  await $.ssh(target)`df -h`;
} finally {
  await $.dispose();
}
```

Cả hai ngữ cảnh đều dùng chung cùng một engine và danh tính kết nối hiệu lực. Việc tạo ngữ cảnh không kết nối ngay; lệnh đầu tiên mới mở và xác thực kết nối truyền tải. Một mật khẩu, khóa, tác nhân (agent) hoặc chính sách tin cậy khác nhau sẽ nhận một kết nối khác nhau.

### Cấu hình nhóm kết nối {#pool-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        maxConnections: 10,
        idleTimeout: 60_000,
        maxLifetime: 3_600_000,
        keepAliveInterval: 30_000,
      },
    },
  },
}));

try {
  // A bounded operation owns run and any target contexts derived from it.
} finally {
  await run.dispose();
}
```

Dung lượng bao gồm cả quá trình xác thực đang chờ xử lý và các quyền thuê đường hầm (tunnel lease) tồn tại lâu dài. Một nhóm đang bận sẽ từ chối danh tính mới thay vì đẩy một thao tác đang hoạt động ra ngoài. Việc dọn dẹp theo thời gian tồn tại tối đa (max-age) và trạng thái nhàn rỗi (idle) chỉ áp dụng khi kết nối không còn được sử dụng. Các thiết lập `multiplexing` cũ không triển khai socket điều khiển OpenSSH và bị từ chối trong phiên bản 0.13.

### Quan sát nhóm kết nối {#observing-the-pool}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:pool-metrics', ({ metrics }) => {
  console.log({ active: metrics.activeConnections, idle: metrics.idleConnections,
    reused: metrics.reuseCount });
});
$.on('ssh:reconnect', ({ host, attempts }) => {
  console.log('retrying handshake', host, attempts);
});
```

`activeConnections` đếm số lượng kết nối, không phải số lệnh. Sự kiện kết nối lại thông báo một nỗ lực thử kết nối, không phải sự thành công của nó. Không sự kiện nào là bằng chứng cho thấy một thay đổi từ xa đã hoàn tất; hãy sử dụng kết quả của lệnh và đối chiếu các kết quả chưa xác định.

## Docker và Kubernetes {#docker-and-kubernetes}

Mỗi lệnh là một lần gọi `docker exec`/`docker run` hoặc `kubectl exec` riêng biệt. Hãy giữ các ngữ cảnh mục tiêu để dễ đọc và dùng chung cấu hình; đừng kỳ vọng một kết nối truyền tải bền vững kiểu SSH hoặc cấu hình một nhóm kết nối không tồn tại cho các bộ điều hợp này.

## Các thực hành tốt nhất {#best-practices}

Tái sử dụng một engine cho các công việc liên quan, giải phóng nó sau khi công việc kết thúc và giới hạn mức độ đồng thời theo năng lực thực tế của máy chủ. Quan sát các lần bắt tay thất bại tách biệt với độ trễ của lệnh. Không đo hiệu năng một kết nối đã được làm nóng như một lần đăng nhập nguội, và không bỏ qua xác minh máy chủ để giảm độ trễ. Trong phiên bản 0.13, mỗi lần mượn từ nhóm đều kiểm tra lại khóa máy chủ đã lưu dựa trên chính sách tin cậy hiện tại.

## Triển khai {#implementation}

- `packages/ssh/src/connection-pool.ts`: quyền sở hữu kết nối và trình lắng nghe.
- `packages/core/src/adapters/ssh/index.ts`: điều hợp lệnh/luồng/kết quả của Core.

## Xem thêm {#see-also}

- [Gom nhóm kết nối](/vi/docs/core/execution-engine/features/connection-pooling)
- [Tối ưu hóa hiệu năng](/vi/docs/core/execution-engine/performance/optimization)
- [Bộ điều hợp SSH](/vi/docs/core/execution-engine/adapters/ssh-adapter)
- [Thực thi song song](/vi/docs/core/execution-engine/performance/parallel-execution)
