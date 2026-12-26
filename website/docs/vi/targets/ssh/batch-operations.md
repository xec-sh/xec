---
sidebar_position: 5
title: "Thao tác hàng loạt qua SSH"
description: "Chạy lệnh trên nhiều máy chủ SSH"
slug: "/vi/docs/targets/ssh/batch-operations"
locale: "vi"
canonicalId: "targets/ssh/batch-operations"
canonicalSha256: "5a3da9f5184f7339"
---

# Thao tác hàng loạt qua SSH {#ssh-batch-operations}

## Tổng quan {#overview}

Không có một API riêng biệt kiểu "chạy lệnh này trên N máy chủ". Việc thực thi trên nhiều máy chủ chỉ đơn giản là dùng `Promise.all`/`Promise.allSettled` trên một danh sách các ngữ cảnh `$.ssh(host)`, hoặc dùng `xec on` của CLI với một mẫu target. (Thực tế có `$.batch()`, nhưng nó dùng cho mục đích khác: nó chạy song song một mảng các chuỗi lệnh hoặc đối tượng `Command` trên một target duy nhất, và trả về trực tiếp một `Promise` chứ không gọi được dưới dạng tagged template — `$.batch(hosts)\`cmd\`` sẽ không hoạt động.)

## Chạy trên mọi máy chủ {#running-on-every-host}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com', 'web3.example.com'];

// Fails fast: rejects as soon as any host fails
const uptimes = await Promise.all(
  hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.text())
);
uptimes.forEach((up, i) => console.log(`${hosts[i]}: ${up}`));
```

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

// Resilient: every host runs regardless of others failing
const settled = await Promise.allSettled(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl status nginx`.text())
);

for (const [i, result] of settled.entries()) {
  if (result.status === 'fulfilled') {
    console.log(`${hosts[i]}: ${result.value}`);
  } else {
    console.error(`${hosts[i]} failed:`, result.reason.message);
  }
}
```

`.nothrow()` thường phù hợp hơn `Promise.allSettled` khi bạn chỉ muốn thu về kết quả của mọi máy chủ mà không cần phải mở gói từng promise bị reject:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

const results = await Promise.all(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.nothrow()));
const failed = results.filter(r => !r.ok);
```

## Giới hạn mức độ đồng thời {#limiting-concurrency}

Chạy `Promise.all` trên hàng trăm máy chủ sẽ mở đồng thời bấy nhiêu kết nối SSH cùng một lúc. Thay vào đó, hãy chia nhỏ công việc thành từng đợt:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

async function runWithConcurrency<T>(items: string[], limit: number, fn: (item: string) => Promise<T>): Promise<T[]> {
  const results: T[] = [];
  for (let i = 0; i < items.length; i += limit) {
    const chunk = items.slice(i, i + limit);
    results.push(...await Promise.all(chunk.map(fn)));
  }
  return results;
}

await runWithConcurrency(hosts, 5, host => $.ssh(`deploy@${host}`)`apt-get update`);
```

## Thử lại các máy chủ thất bại {#retrying-failed-hosts}

`$.ssh(target).retry({ maxRetries, initialDelay, maxDelay })` thử lại lệnh trên một máy chủ đơn lẻ khi gặp lỗi (xem [Tổng quan SSH](./overview.md)). Chỉ dùng cơ chế thử lại cho các thao tác có tác động có thể lặp lại một cách an toàn. Ở đây `command` là một shell script do ứng dụng sở hữu. Để chỉ thử lại các máy chủ đã thất bại trong một đợt chạy hàng loạt, hãy kiểm tra từng kết quả đã settled.

```typescript
async function withHostRetry(hosts: string[], command: string, maxAttempts = 3) {
  let remaining = hosts;
  const succeeded: string[] = [];

  for (let attempt = 1; attempt <= maxAttempts && remaining.length > 0; attempt++) {
    const results = await Promise.allSettled(
      remaining.map(host => $.ssh(`deploy@${host}`)`sh -c ${command}`)
    );

    const stillFailing: string[] = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') succeeded.push(remaining[i]!);
      else stillFailing.push(remaining[i]!);
    });

    remaining = stillFailing;
    if (remaining.length > 0 && attempt < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }

  return { succeeded, failed: remaining };
}
```

## Thực thi cuốn chiếu / tuần tự {#rolling--sequential-execution}

Đối với những thay đổi không được phép tác động vào mọi máy chủ cùng lúc, hãy thực thi theo thứ tự và dừng ngay khi gặp lỗi đầu tiên:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

for (const host of hosts) {
  console.log(`Deploying to ${host}...`);
  await $.ssh(`deploy@${host}`)`
    cd /app &&
    git pull &&
    npm ci &&
    npm run build &&
    pm2 reload app
  `;
}
```

Hãy bọc thân vòng lặp trong `try`/`catch` nếu các máy chủ phía sau vẫn cần tiếp tục chạy sau khi một máy chủ thất bại.

## Từ giao diện dòng lệnh CLI {#from-the-cli}

`xec on` thực thi một lệnh trên một hoặc nhiều máy chủ đã cấu hình. Một mẫu target chứa `*` hoặc `{...}` sẽ được mở rộng đối chiếu với mục `targets.hosts` trong `.xec/config.yaml`:

```bash
xec on hosts.web-1 "uptime"
xec on "hosts.web-*" "systemctl status nginx" --parallel
xec on "hosts.*" --task deploy --parallel --max-concurrent 5 --fail-fast
```

`--parallel` chạy đồng thời trên các máy chủ khớp mẫu (mặc định tối đa 10 kết nối đồng thời, chỉnh bằng `--max-concurrent`); nếu không có cờ này, các máy chủ sẽ chạy tuần tự từng máy một. `--fail-fast` dừng việc khởi chạy trên các máy chủ mới ngay khi có một máy thất bại (các máy chủ đang chạy sẵn sẽ không bị hủy). Mẫu target chỉ khớp theo tên máy chủ — không hỗ trợ chọn theo thẻ (tag).

## Tài liệu liên quan {#related-documentation}

- [Tổng quan SSH](./overview.md) - `.retry()` và các phương thức nối chuỗi theo từng lệnh khác
- [Cấu hình kết nối](./connection-config.md) - định cỡ pool khi phân nhánh tới nhiều máy chủ
- [Xác thực](./authentication.md) - thông tin xác thực riêng cho từng máy chủ
