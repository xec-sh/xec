---
title: "Bộ điều hợp SSH"
description: "API SSH của Xec, các quy tắc sở hữu và liên kết tới các hướng dẫn sử dụng đầy đủ."
slug: "/vi/docs/core/execution-engine/adapters/ssh-adapter"
locale: "vi"
canonicalId: "core/execution-engine/adapters/ssh-adapter"
canonicalSha256: "ca5af09f43ea8d07"
---

# Bộ điều hợp SSH {#ssh-adapter}

Sử dụng target SSH cho các lệnh, truyền tải tệp và đường hầm (tunnel). Bộ điều hợp đảm nhận việc cấu thành lệnh, truyền tải đầu ra và kết quả thực thi; `@xec-sh/ssh` đảm nhận độ tin cậy của máy chủ, kết nối dùng chung (pool) và vòng đời kênh. Ranh giới phát hành 0.13.0 loại bỏ các cơ chế cấp thấp trùng lặp khỏi Core.

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'app.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote.cd('/srv/app').timeout('30s')`./check-health`;
await remote.uploadDirectory('./dist', '/srv/app/candidate', { concurrency: 4 });
await remote.downloadDirectory('/srv/app/reports', './reports', { operationTimeoutMs: 30_000 });
```

| API | Quyền sở hữu và kết quả |
| --- | --- |
| `$.ssh(target)` | Ngữ cảnh target có thể gọi được; các phương thức cấu hình giữ nguyên target và các hàm trợ giúp SSH. |
| `uploadFile`, `downloadFile` | Truyền tải SFTP hỗ trợ hủy bỏ, giới hạn thời gian không hoạt động và giữ quyền thuê kết nối trong pool. |
| `uploadDirectory`, `downloadDirectory` | Sao chép đồng thời có giới hạn, bao gồm tệp ẩn và thư mục rỗng; từ chối các bản truyền tải chưa hoàn tất. |
| `tunnel`, `reverseTunnel` | Target tường minh, xác nhận đóng kết nối, promise `closed` và giữ quyền thuê kết nối. |
| `SSHClient` từ `@xec-sh/ssh` | Client nâng cao cho kênh, SFTP, xác thực tùy chỉnh, subsystem và chuyển tiếp cổng. |
| `SSHAgent`, `SSHChannel`, `SFTPClient` | Các hợp đồng công khai của Xec; không phụ thuộc thêm kiểu truyền tải nào khác. |

Một lệnh bị gián đoạn có thể dẫn đến kết quả không xác định. Xec báo cáo tình trạng đó và không tự động chạy lại lệnh. Một quá trình truyền tải có thể để lại tệp đích chưa hoàn chỉnh. Hãy xem [Độ tin cậy và quyền sở hữu](../../../targets/ssh/reliability.md) trước khi thiết kế cơ chế khôi phục.

- [Tổng quan về target](../../../targets/ssh/overview.md): lệnh, thao tác tệp và sự kiện.
- [Cấu hình kết nối](../../../targets/ssh/connection-config.md): vòng đời pool và thời gian chờ.
- [Xác thực](../../../targets/ssh/authentication.md): khóa, agent và xác minh máy chủ.
- [Shell tương tác](../../../targets/ssh/interactive-shell.md): PTY, thay đổi kích thước và hủy bỏ.
- [Đường hầm](../../../targets/ssh/tunneling.md): chuyển tiếp cục bộ và đảo ngược.
- [Thao tác hàng loạt](../../../targets/ssh/batch-operations.md): nhiều target và xử lý đồng thời.
- [Bảo mật sudo](../../../targets/ssh/sudo-security.md): leo thang đặc quyền và truyền thông tin xác thực.
