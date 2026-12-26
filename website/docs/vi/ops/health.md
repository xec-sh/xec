---
sidebar_position: 5
sidebar_label: "Kiểm tra trạng thái"
title: "Framework kiểm tra trạng thái (Health Check)"
description: "Kiểm tra bất đồng bộ qua HTTP, TCP, lệnh và kiểm tra tùy chỉnh với cơ chế hủy rõ ràng"
slug: "/vi/docs/ops/health"
locale: "vi"
canonicalId: "ops/health"
canonicalSha256: "3c5364b479a33a79"
---

# Framework kiểm tra trạng thái (Health Check) {#health-check-framework}

`HealthChecker` đánh giá các quan sát đã khai báo và trả về kết quả cho từng phép kiểm tra. Các phép kiểm tra chạy đồng thời theo mặc định; `run({ sequential: true })` chạy chúng theo thứ tự khai báo.

## Cách sử dụng {#usage}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, timeout: 5000 })
  .tcp('db.example.com', 5432, { timeout: 3000 })
  .command({ command: 'docker', args: ['ps', '--format', '{{.Names}}'], shell: false }, { contains: 'api' })
  .run();
console.log(report.healthy, report.checks);
```

## Các loại kiểm tra {#check-types}

### HTTP {#http}

`http(url, options)` so sánh mã trạng thái phản hồi với `status` (mặc định là 200). Tùy chọn `contains` bổ sung sẽ kiểm tra phần thân phản hồi. `method`, `headers` và `body` được truyền tới fetch. Thời gian chờ (timeout) bao gồm cả việc đọc header và body của phản hồi; mặc định là mười giây.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, contains: '"ok":true', timeout: 5000 })
  .run();
console.log(report.summary);
```

### TCP {#tcp}

`tcp(host, port, { timeout })` báo cáo liệu có thể thiết lập kết nối TCP hay không. Phép kiểm tra này không xác thực hay kiểm tra giao thức của dịch vụ. Socket được đóng lại trước khi phép kiểm tra kết thúc. Thời gian chờ mặc định là năm giây.

### Lệnh {#command}

`command(source, options)` chấp nhận mã nguồn shell đáng tin cậy hoặc một `Command` cốt lõi với `args` dạng chuỗi ký tự tường minh. Lệnh sử dụng execution engine bất đồng bộ chung của Xec. Thời hạn mặc định của nó là mười giây.

Cả `exitCode` (mặc định bằng 0) và `contains` tùy chọn đều phải khớp. Có thể kỳ vọng một trạng thái khác 0, nhưng nó không bao giờ bỏ qua điều kiện kiểm tra đầu ra. Một lệnh bị hủy hoặc bị ngắt bởi tín hiệu không được coi là khỏe mạnh (healthy). Điều kiện kiểm tra đọc đúng đầu ra giao thức; các thông báo chẩn đoán vẫn được lọc bỏ thông tin nhạy cảm.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .command({ command: 'git', args: ['rev-parse', '--is-inside-work-tree'], shell: false }, {
    exitCode: 0, contains: 'true', timeout: 5000, cwd: process.cwd(),
  }).run();
console.log(report.healthy);
```

Các tùy chọn của lệnh cũng chấp nhận `env`, `cwd` và `signal`. Hãy ưu tiên mảng đối số hơn là nội suy chuỗi shell khi giá trị đến từ cấu hình hoặc người dùng.

### Tùy chỉnh {#custom}

Một phép kiểm tra tùy chỉnh trả về giá trị boolean, hoặc một chuỗi mang ý nghĩa kết quả khỏe mạnh kèm thông báo đó. Nó nhận tín hiệu hủy tùy chọn của lượt chạy. Tác vụ bất đồng bộ tùy chỉnh phải phối hợp xử lý với tín hiệu hủy.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .custom('version', async signal => {
    const response = await fetch('https://api.example.com/version', { signal });
    if (!response.ok) { await response.body?.cancel(); return false; }
    return (await response.text()).startsWith('1.');
  }).run({ signal: AbortSignal.timeout(5000) });
console.log(report.healthy);
```

## Chờ cho đến khi khỏe mạnh {#wait-until-healthy}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const checker = HealthChecker.create().tcp('127.0.0.1', 8080);
const report = await checker.waitUntilHealthy({ timeout: 60_000, interval: 1000 });
console.log(report.summary);
```

Cơ chế thăm dò (polling) sử dụng một thời hạn tổng thể duy nhất, bao gồm cả các phép kiểm tra đang chạy và khoảng thời gian chờ thử lại. Nó không thực hiện thêm phép kiểm tra không giới hạn nào sau thời hạn đó. `signal` của bên gọi sẽ hủy việc thăm dò và các lệnh đang chạy. Việc hủy sẽ từ chối lượt chạy thay vì ngụy trang thành một kết quả không khỏe mạnh thông thường.

## Cấu trúc báo cáo {#report-structure}

Báo cáo chứa `healthy`, `timestamp`, tổng `duration`, mảng `checks` theo thứ tự và phần tóm tắt số lượng kiểm tra khỏe mạnh/không khỏe mạnh. Mỗi mục kiểm tra có `name`, `healthy`, `duration` và `message` hoặc `error` tùy chọn. Một checker rỗng không có quan sát nào; hãy khai báo các phép kiểm tra bắt buộc theo chính sách sẵn sàng (readiness policy) của bạn trước khi coi báo cáo là bằng chứng sẵn sàng.
