---
sidebar_position: 6
sidebar_label: "Khám phá"
title: "Khám phá hạ tầng"
description: "Khám phá bất đồng bộ có giới hạn đối với container Docker, pod Kubernetes và các đích TCP"
slug: "/vi/docs/ops/discovery"
locale: "vi"
canonicalId: "ops/discovery"
canonicalSha256: "c6dcf5c0891e3233"
---

# Khám phá hạ tầng {#infrastructure-discovery}

`Discovery` đọc các nguồn đã cấu hình và trả về các mô tả đích thực thi đã định kiểu. Nó chạy các lệnh Docker và kubectl cục bộ thông qua bộ thực thi dùng chung của Xec, sử dụng các vector tham số nguyên văn. Nó không tự động triển khai tài nguyên hay tự chọn đích cho các lệnh tiếp theo.

## Cách sử dụng {#usage}

```typescript
import { Discovery } from '@xec-sh/ops';

const targets = await Discovery.create()
  .docker({ label: 'env=prod', status: 'running' })
  .kubernetes({ namespace: 'production', label: 'app=web', context: 'production' })
  .scan({ timeout: 30_000 });
console.log(targets);
```

## Nguồn khám phá {#sources}

### Docker {#docker}

Các tùy chọn gồm `label`, `name`, `status` (`running`, `exited` hoặc `all`) và `network`. Chúng trở thành từng tham số lọc riêng lẻ cho Docker. Yêu cầu trạng thái `exited` hoặc `all` sẽ bao gồm cả các container đã dừng trong truy vấn.

```typescript
import { Discovery } from '@xec-sh/ops';

const containers = await Discovery.create()
  .docker({ status: 'exited', label: 'managed-by=xec' })
  .scan();
console.log(containers.map(target => target.container));
```

### Kubernetes {#kubernetes}

Các tùy chọn gồm `namespace`, `label`, `fieldSelector` và `context`. Discovery phân tích cú pháp phản hồi danh sách pod và bảo toàn namespace, định danh pod, nhãn, pha (phase), node và tên các container. Một phản hồi sai định dạng được coi là lỗi, không phải một cụm rỗng.

```typescript
import { Discovery } from '@xec-sh/ops';

const pods = await Discovery.create().kubernetes({
  namespace: 'production', context: 'prod-cluster',
  label: 'app=api', fieldSelector: 'status.phase=Running',
}).scan();
console.log(pods);
```

### SSH {#ssh}

`ssh({ hosts, port, timeout })` thăm dò kết nối TCP tới từng máy chủ được chỉ định tường minh. Cổng mặc định là 22 và thời gian chờ cho mỗi máy chủ là hai giây. Nó không mở rộng dải CIDR, không thực hiện bắt tay SSH, không xác thực và không kiểm tra khóa máy chủ (host key). Do đó, việc khám phá thành công không chứng minh rằng một lệnh SSH sẽ được cấp quyền chạy.

```typescript
import { Discovery } from '@xec-sh/ops';

const hosts = await Discovery.create()
  .ssh({ hosts: ['10.0.1.1', '10.0.1.2'], port: 22, timeout: 2000 })
  .scan({ timeout: 10_000 });
console.log(hosts);
```

### Tùy chỉnh {#custom}

Một nguồn tùy chỉnh nhận vào tín hiệu hủy của thao tác và trả về `DiscoveredTarget[]`. Nó phải hoàn tất công việc và dọn dẹp trước khi trả về.

```typescript
import { Discovery, type DiscoveredTarget } from '@xec-sh/ops';

const discovery = Discovery.create().custom('inventory', async signal => {
  const response = await fetch('https://inventory.example.com/targets', { signal });
  if (!response.ok) { await response.body?.cancel(); throw new Error(`Inventory HTTP ${response.status}`); }
  const records = await response.json() as Array<{ id: string; host: string }>;
  return records.map((record): DiscoveredTarget => ({ id: record.id, type: 'custom', host: record.host }));
});
console.log(await discovery.scan());
```

## Kết quả theo nhóm {#grouped-results}

```typescript
import { Discovery } from '@xec-sh/ops';

const grouped = await Discovery.create().docker({ status: 'running' }).scanGrouped();
console.log(grouped.docker ?? []);
```

## Hủy bỏ và lỗi {#cancellation-and-failures}

`scan` và `scanGrouped` chấp nhận `timeout` (mặc định 30 giây), `signal`, `env` và `cwd`. Biến môi trường có thể chọn một bản cài đặt công cụ cụ thể; `context` của Kubernetes chọn cụm (cluster) một cách tường minh. Các lệnh và socket đều hoàn tất trạng thái trước khi thao tác trả về.

Các nguồn chạy đồng thời. Nếu bất kỳ nguồn nào thất bại, quá trình khám phá sẽ chờ tất cả các nguồn đã khởi chạy kết thúc rồi mới từ chối (reject); hãy kiểm tra các nguyên nhân trong đối tượng lỗi. Một kết quả thành công nhưng rỗng có nghĩa là các nguồn được truy vấn không trả về đích nào khớp. Nó không còn che giấu các lỗi thiếu tệp nhị phân, lỗi phân quyền, lệnh thoát với mã khác 0 hay JSON sai định dạng. Các nguồn tùy chỉnh phải phối hợp xử lý với tín hiệu được cung cấp.

## Cấu trúc đích thực thi {#target-structure}

Mỗi đích thực thi đều chứa `id` và `type` (`docker`, `kubernetes`, `ssh` hoặc `custom`). Tùy theo nguồn, nó cũng có thể chứa `host`, `port`, `container`, `pod`, `namespace`, `labels` và `meta`. Các giá trị giao thức được giữ nguyên chính xác, bao gồm cả các nhãn; lỗi và sự kiện chẩn đoán được làm sạch riêng biệt.
