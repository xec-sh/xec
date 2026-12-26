---
title: "Tổng hợp nhật ký (Log Aggregation)"
description: "Kiểm tra và đối chiếu nhật ký thông qua các target đã cấu hình của Xec"
slug: "/vi/docs/recipes/maintenance/log-aggregation"
locale: "vi"
canonicalId: "recipes/maintenance/log-aggregation"
canonicalSha256: "4000ad360e6f2b9f"
source_files:
  - apps/xec/src/commands/logs.ts
  - packages/ops/src/config/target-resolver.ts
---

# Tổng hợp nhật ký (Log Aggregation) {#log-aggregation}

## Vấn đề {#problem}

Một sự cố có thể trải rộng trên các tệp cục bộ, máy chủ SSH, container Docker và pod Kubernetes. Người vận hành cần lựa chọn nguồn tường minh và dấu thời gian hữu ích mà không phải xây dựng lại hệ thống ghi nhật ký của ứng dụng bên trong một script triển khai.

## Giải pháp {#solution}

Sử dụng lệnh `logs` của Xec để kiểm tra. Một dịch vụ thu thập (collector) và lưu trữ được cấu hình riêng sẽ chịu trách nhiệm về việc gửi dữ liệu bền vững, thời gian lưu giữ và cảnh báo. Việc xem một luồng dữ liệu không phải là bằng chứng cho thấy mọi bản ghi đều đã tới được nơi lưu trữ bền vững.

## Ví dụ nhanh {#quick-example}

```bash
xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps
xec logs containers.app --tail 100 --timestamps
xec logs pods.api --tail 100 --timestamps
```

## Công thức tổng hợp nhật ký hoàn chỉnh {#complete-log-aggregation-recipes}

### Cấu hình {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    web-1:
      type: ssh
      host: web-1.example.com
      user: observer
    web-2:
      type: ssh
      host: web-2.example.com
      user: observer
  containers:
    app:
      type: docker
      container: app-container
  pods:
    api:
      type: kubernetes
      pod: api-server
      namespace: production
      context: production-cluster
tasks:
  follow-logs:
    command: xec run scripts/follow-logs.ts
  setup-logging:
    command: xec run scripts/setup-logging.ts
```

Hãy cấp phát riêng thông tin xác thực target và quyền đọc. Các lệnh nhật ký Docker và Kubernetes chạy trên bộ điều khiển (controller) có client tương ứng; chúng không được thực thi bên trong container đích.

### Tổng hợp nhật ký đa nguồn {#multi-source-log-aggregation}

Để xem sự cố trong phạm vi giới hạn, hãy sử dụng mẫu target đặt trong dấu ngoặc kép:

```bash
xec logs 'hosts.web-*' /var/log/app.log --tail 100 --aggregate --prefix
```

Quá trình tổng hợp sắp xếp các dấu thời gian được nhận diện; nó không tự tạo ra sự đồng bộ đồng hồ. Các dòng không có dấu thời gian được nhận diện vẫn giữ gắn với nguồn của chúng. Việc kiểm tra đa target giữ lại các đầu ra thành công và báo lỗi cho lệnh nếu bất kỳ nguồn nào được chọn gặp sự cố. Hãy xem xét chẩn đoán của từng nguồn trước khi khẳng định phạm vi bao phủ đầy đủ.

Đối với một script chặt chẽ, hãy await một lệnh cho mỗi nguồn đã khai báo. Lỗi ở một target đơn lẻ sẽ từ chối lệnh:

```typescript
// scripts/collect-logs.ts
await $`xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps`;
await $`xec logs containers.app --tail 100 --timestamps`;
await $`xec logs pods.api --tail 100 --timestamps`;
```

Để theo dõi (follow) cùng các nguồn đó, hãy để vòng đời thực thi dùng chung quản lý cả ba tiến trình CLI:

```typescript
// scripts/follow-logs.ts
await $.parallel.all([
  $`xec logs hosts.web-1 /var/log/app.log --follow --prefix`,
  $`xec logs containers.app --follow --prefix`,
  $`xec logs pods.api --follow --prefix`
], { maxConcurrency: 3 });
```

### Thiết lập ngăn xếp ghi nhật ký tập trung {#setup-centralized-logging-stack}

Giữ một bản khai báo triển khai đã được rà soát trong ứng dụng. Ghim phiên bản các image của collector và storage, giới hạn địa chỉ lắng nghe, cấu hình xác thực và định nghĩa các healthcheck cùng volume bền vững tại đó. Xec khởi chạy và xác minh bản khai báo đó:

```typescript
// scripts/setup-logging.ts
await $`docker compose -f observability/compose.yaml config --quiet`;
await $`docker compose -f observability/compose.yaml up -d --wait --wait-timeout 120`;
// This project-owned command sends a unique probe and verifies it in the store.
await $`npm run verify:log-delivery`;
```

`up --wait` xác minh các healthcheck container đã khai báo. Chỉ có thăm dò phân phối (delivery probe) của chính ứng dụng mới có thể xác nhận quá trình tiếp nhận đầu-cuối (end-to-end); Xec không tự động sinh ngầm bất kỳ cấu hình ELK hay Loki nào.

### Phân tích nhật ký và cảnh báo {#log-analysis-and-alerting}

Đối với một tệp NDJSON ứng dụng đã được thu thập sẵn, hãy xác thực từng bản ghi trước khi đếm. Ví dụ này chỉ báo cáo số lượng; nó không chuyển tiếp các thông điệp nhật ký có khả năng chứa dữ liệu nhạy cảm sang dịch vụ khác.

```typescript
// scripts/analyze-logs.ts
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

const file = args[0];
if (!file) throw new Error('Pass an application NDJSON log file');
const input = createReadStream(file, { encoding: 'utf8' });
const lines = createInterface({ input, crlfDelay: Infinity });
const counts = new Map<string, number>();
let records = 0;
try {
  for await (const line of lines) {
    if (!line.trim()) continue;
    const record: unknown = JSON.parse(line);
    if (!record || typeof record !== 'object' || !('level' in record) || typeof record.level !== 'string') {
      throw new Error(`Invalid structured record after ${records} accepted records`);
    }
    counts.set(record.level, (counts.get(record.level) ?? 0) + 1);
    records++;
  }
} finally {
  lines.close();
  input.destroy();
}
console.log(JSON.stringify({ records, counts: Object.fromEntries(counts) }));
```

Ngưỡng cảnh báo, thông tin xác thực thông báo và khử trùng lặp thuộc về hệ thống giám sát. Một tệp bị sai định dạng sẽ làm phép phân tích này thất bại thay vì âm thầm làm giảm số lượng lỗi quan sát được.

## Ví dụ sử dụng {#usage-examples}

```bash
xec logs hosts.web-1 /var/log/app.log --grep ERROR --context 3
xec logs pods.api --previous --tail 100
xec follow-logs
xec run scripts/analyze-logs.ts .observations/app.ndjson
```

## Thực hành tốt nhất {#best-practices}

- Sử dụng các bản ghi ứng dụng có cấu trúc gồm nguồn, dấu thời gian và correlation ID.
- Phân biệt dấu thời gian của sự kiện với thời điểm tiếp nhận và ghi nhận độ lệch đồng hồ.
- Giữ chính sách lưu giữ và ẩn thông tin nhạy cảm trong collector/store, không dọn dẹp bằng shell tùy tiện.
- Xác minh việc gửi dữ liệu bằng một probe duy nhất trước khi nghiệm thu một triển khai ghi nhật ký.
- Giới hạn phạm vi các truy vấn sự cố và hạn chế quyền đọc nhật ký.

## Xử lý sự cố {#troubleshooting}

### Khối lượng nhật ký lớn {#high-log-volume}

Kiểm tra áp lực ngược (backpressure) của collector, độ trễ tiếp nhận và mức sử dụng đĩa. Thay đổi mức log của ứng dụng thông qua cấu hình được hỗ trợ của nó. Không nén hoặc xóa các tệp vẫn đang thuộc quyền sở hữu của một tiến trình ghi đang chạy.

```bash
docker compose -f observability/compose.yaml ps
docker compose -f observability/compose.yaml logs --tail 100
```

### Thiếu nhật ký {#missing-logs}

Kiểm tra một nguồn được chỉ định trước, sau đó đến collector và cuối cùng là truy vấn lưu trữ. Một nguồn bị lỗi, một dấu thời gian không hợp lệ và một truy vấn thành công nhưng rỗng là những quan sát khác nhau. Hãy giữ nguyên sự phân biệt đó trong báo cáo sự cố.

## Chủ đề liên quan {#related-topics}

- [Kiểm tra trạng thái](health-checks.md)
- [Sao lưu và khôi phục](backup-restore.md)
- [Tích hợp GitHub Actions](../integration/github-actions.md)
