---
sidebar_position: 2
title: "Xử lý lỗi"
description: "Phân loại lỗi lệnh, bảo toàn kết quả và xác minh quá trình khôi phục"
slug: "/vi/docs/guides/advanced/error-handling"
locale: "vi"
canonicalId: "guides/advanced/error-handling"
canonicalSha256: "fda8736b6c025667"
---

# Xử lý lỗi {#error-handling}

## Vấn đề {#problem}

Một lệnh có thể thất bại trước khi khởi chạy, thoát với mã lỗi, hết thời gian chờ, hoặc mất kết nối sau khi đã làm thay đổi trạng thái từ xa. Hãy ghi nhận kết quả quan sát được và để ứng dụng quyết định thao tác nào có thể lặp lại một cách an toàn.

Thông tin chẩn đoán của CLI giữ lại các giải thích lồng nhau trong `Error.cause` và các lỗi song song từ `AggregateError`. Đầu ra dạng văn bản hiển thị chúng mà không cần bật chế độ verbose; JSON và YAML bao gồm mảng `causes`. Cả hai đều sử dụng cùng một cơ chế che giấu thông tin xác thực. Các tham chiếu vòng được khử trùng lặp; giới hạn 32 nguyên nhân sẽ được báo cáo tường minh khi có thêm các mục bị lược bỏ.

## Điều kiện tiên quyết {#prerequisites}

- Xec CLI và các gói công khai của nó
- JavaScript Promise và `async`/`await`
- Quy trình kiểm tra sức khỏe và khôi phục đặc thù theo ứng dụng cho các đợt triển khai

## Giải pháp {#solution}

### Bước 1: Xử lý lỗi cơ bản {#step-1-basic-error-handling}

Mặc định Xec reject đối với các mã thoát khác 0. `CommandError` cung cấp kết quả của lệnh thất bại. `ExecutionError.kind` cũng phân loại các lỗi truyền tải và vòng đời thực thi.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) {
    console.error(error.exitCode, error.stderr);
  } else if (error instanceof ExecutionError) {
    console.error(error.kind, error.message);
  }
  throw error;
}
```

Đối với mã thoát khác 0 nằm trong dự kiến, hãy kiểm tra kết quả một cách tường minh. `.nothrow()` vẫn cho phép các lỗi truyền tải gây reject.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) {
  console.log('Working tree contains changes');
} else if (!result.ok) {
  throw new Error(`Git inspection failed with exit ${result.exitCode}`);
}
```

### Bước 2: Ngữ cảnh lỗi và làm giàu thông tin {#step-2-error-context-and-enrichment}

Đính kèm lỗi gốc dưới dạng `cause`. Giữ ngữ cảnh có cấu trúc giới hạn ở những trường mà người vận hành cần, chẳng hạn như tên thao tác và mã định danh đích.

```typescript
import { $ } from '@xec-sh/core';

async function buildApplication(projectDirectory: string): Promise<void> {
  try {
    await $.cd(projectDirectory)`npm run build`;
  } catch (cause) {
    throw new Error(`Build failed in ${projectDirectory}`, { cause });
  }
}

await buildApplication(process.cwd());
```

Thuộc tính cause giữ nguyên kiểu lỗi của Xec và kết quả đã được phân loại. Tránh tuần tự hóa toàn bộ cấu hình hoặc biến môi trường vì chúng có thể chứa thông tin xác thực.

### Bước 3: Xử lý lỗi thực thi từ xa {#step-3-remote-execution-error-handling}

Sử dụng thời gian chờ riêng của lệnh và trình trợ giúp dùng chung `parallel`. Kết quả bảo toàn thứ tự đầu vào, bao gồm cả các lỗi trả về trước khi lệnh kịp hoàn tất.

```typescript
import { $, parallel, ExecutionError } from '@xec-sh/core';

const hosts = ['deploy@web-1', 'deploy@web-2'];
const result = await parallel(
  hosts.map(host => $.ssh(host)`systemctl is-active app`.timeout('10s').nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, observation] of result.results.entries()) {
  if (observation instanceof ExecutionError) {
    console.error(hosts[index], observation.kind, observation.message);
  } else if (observation instanceof Error) {
    console.error(hosts[index], observation.message);
  } else {
    console.log(hosts[index], observation.exitCode, observation.stdout.trim());
  }
}
if (result.failed.length > 0) process.exitCode = 1;
```

Lỗi `outcome-unknown` đòi hỏi phải đọc trạng thái bền vững của ứng dụng từ xa trước khi thử lại một thao tác thay đổi dữ liệu. Chỉ riêng lỗi kết nối không thể khẳng định liệu thao tác từ xa đã có hiệu lực hay chưa.

### Bước 4: Khôi phục lỗi theo kiểu giao dịch {#step-4-transaction-style-error-recovery}

Sử dụng cơ chế giao dịch của cơ sở dữ liệu cho các thao tác hỗ trợ nó. Các tệp di trú PostgreSQL sau đây phải chứa mã SQL tương thích với giao dịch. `ON_ERROR_STOP` khiến lỗi SQL làm thất bại cả lệnh và `--single-transaction` giữ cả hai tệp trong cùng một giao dịch.

```typescript
import { $ } from '@xec-sh/core';

await $`psql --dbname app --set ON_ERROR_STOP=1 --single-transaction \
  --file migrations/schema.sql --file migrations/data.sql`;
```

Các thao tác xuyên suốt nhiều dịch vụ cần cơ chế khôi phục tường minh. Hãy định nghĩa phiên bản trước đó, quy trình khôi phục nó và một bước xác minh trong hợp đồng triển khai của ứng dụng. Bảo toàn lỗi từ cả thao tác đã thử lẫn quá trình khôi phục. Hàm bọc này tiếp nhận các quy trình đó từ phía gọi.

```typescript
export async function withRecovery(
  apply: () => Promise<void>,
  restore: () => Promise<void>,
  verifyRestored: () => Promise<void>
): Promise<void> {
  try {
    await apply();
  } catch (failure) {
    try {
      await restore();
      await verifyRestored();
    } catch (recoveryFailure) {
      throw new AggregateError([failure, recoveryFailure], 'Operation and recovery failed');
    }
    throw new Error('Operation failed and the previous state was verified', { cause: failure });
  }
}
```

Chỉ sử dụng hàm bọc này khi ứng dụng có thể xác định kết quả của thao tác thất bại và hỗ trợ quy trình khôi phục đã khai báo. Lưu giữ bản ghi triển khai bền vững và mọi bản sao lưu cần thiết cho quy trình đó. Đối với chiến lược đa đích, hãy dùng API triển khai dùng chung. [Thao tác triển khai](../../ops/deploy.md)

### Bước 5: Tổng hợp và báo cáo lỗi {#step-5-error-aggregation-and-reporting}

Engine vốn đã phát ra các sự kiện lệnh có cấu trúc. Hãy đăng ký lắng nghe một lần và chỉ chuyển tiếp những trường mà hệ thống ghi nhật ký của bạn yêu cầu.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '30s' });
engine.on('command:error', event => {
  console.error(JSON.stringify({
    type: 'command:error',
    at: event.timestamp,
    adapter: event.adapter,
    error: event.error,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    type: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

## Thực hành tốt nhất {#best-practices}

- Await từng thao tác và phần dọn dẹp của nó trước khi kết thúc kịch bản.
- Sử dụng mã thoát, tín hiệu và `FailureKind` khi quyết định cách khôi phục.
- Chỉ thử lại các lệnh chỉ đọc hoặc bất biến (idempotent) với chính sách có giới hạn.
- Xác minh trạng thái đã khôi phục trước khi ghi nhận quá trình khôi phục hoàn tất.
- Giữ bí mật tách biệt khỏi các trường ngữ cảnh và dùng ranh giới che giấu dùng chung.

## Sai lầm phổ biến {#common-pitfalls}

Một chuỗi lệnh nằm trong biến thuộc về `$.exec(command)`. Một phép nội suy trong tagged template đại diện cho một đối số. Hãy xây dựng các lệnh động từ một tệp thực thi đáng tin cậy và tách riêng đối số bất cứ khi nào có thể.

```typescript
import { $ } from '@xec-sh/core';

const script = 'build';
await $.exec('npm', { args: ['run', script], shell: false });
```

## Khắc phục sự cố {#troubleshooting}

### Vấn đề: Nhắc lại những gì lỗi đã nói {#issue-restating-what-the-error-already-says}

Thông báo lỗi đã bao gồm nguyên nhân lệnh thất bại và vị trí gọi. Hãy kiểm tra từng trường riêng lẻ để ra quyết định và in thông báo lỗi cho mục đích chẩn đoán.

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.message);
  throw error;
}
```

### Vấn đề: Tự viết xử lý đồng thời cho fan-out đơn giản {#issue-hand-rolled-concurrency-for-simple-fan-out}

`parallel()` giới hạn mức độ đồng thời và thu thập cả kết quả thành công lẫn thất bại.

```typescript
import { parallel } from '@xec-sh/core';

const result = await parallel(['npm run lint', 'npm test'], { maxConcurrent: 2 });
if (result.failed.length > 0) throw new AggregateError(result.failed, 'Checks failed');
```

### Vấn đề: Lỗi thiếu ngữ cảnh {#issue-errors-without-context}

Bắt lỗi tại điểm đầu vào được await. Một thao tác cấp cao nhất bị reject phải trả về mã thoát thất bại sau khi đã await quá trình dọn dẹp.

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### Vấn đề: Mất chi tiết lỗi {#issue-lost-error-details}

Sử dụng trường `cause` tiêu chuẩn khi bổ sung thông báo ở cấp độ thao tác.

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`npm test`;
} catch (cause) {
  throw new Error('Release qualification failed', { cause });
}
```

### Vấn đề: Xử lý hết thời gian chờ {#issue-timeout-handling}

Gắn thời hạn vào chính lệnh đó để bộ điều hợp làm chủ quá trình kết thúc tiến trình và xác nhận nó. Một bộ đếm hết giờ nằm trong một Promise không liên quan sẽ bỏ mặc tiến trình tiếp tục chạy.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Vấn đề: Rò rỉ tài nguyên {#issue-resource-leaks}

Giải phóng engine sở hữu trong khối `finally`. Đóng các tài nguyên lấy từ API đích của nó, chẳng hạn như tunnel, ngay tại phạm vi nơi chúng được tạo.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

## Hướng dẫn liên quan {#related-guides}

- [Gỡ lỗi](../development/debugging.md)
- [Kiểm thử](../automation/testing.md)
- [Bảo mật](./security.md)
