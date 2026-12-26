---
title: "Xử lý lỗi"
description: "Các loại lỗi, giải thích mã thoát và phân loại sự cố"
slug: "/vi/docs/core/execution-engine/features/error-handling"
locale: "vi"
canonicalId: "core/execution-engine/features/error-handling"
canonicalSha256: "b9c5769ed497b830"
---

# Xử lý lỗi {#error-handling}

Hãy sử dụng kết quả lệnh đã hoàn tất cho các quyết định dựa trên mã thoát và các lỗi đã phân loại cho
những sự cố ngăn cản việc thu được kết quả đáng tin cậy. Việc thử lại một thao tác là một quyết định
riêng biệt: mất phản hồi không chứng minh rằng tác dụng từ xa của nó đã thất bại.

## Tổng quan {#overview}

Hệ thống xử lý lỗi (`packages/core/src/core/error.ts`) cung cấp:

- **Mẫu Result** để xử lý lỗi một cách tường minh
- **Phân loại lỗi ổn định** (`kind`) phục vụ rẽ nhánh theo chương trình, độc lập với câu chữ của thông báo
- **Logic thử lại tự động** với thời gian chờ tăng theo hàm mũ (exponential backoff)
- **Bảo toàn ngữ cảnh lỗi** xuyên suốt các adapter
- **Các chiến lược suy giảm duyên dáng (graceful degradation)**
- **Ghi nhật ký và khôi phục dựa trên sự kiện**

## Mẫu Result {#result-pattern}

### Sử dụng cơ bản {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow() to get a Result instead of throwing
const result = await $`command-that-might-fail`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.error('Exit code:', result.exitCode);
  console.error('Stderr:', result.stderr);
}
```

### Định nghĩa kiểu Result {#result-type-definition}

Import `ExecutionResult` từ `@xec-sh/core`. Các trường `ok`, `exitCode`, `signal` và `cause` mô tả trạng thái hoàn tất. `stdout`, `stderr`, `stdall` và `buffer()` cung cấp đầu ra đã thu thập. Siêu dữ liệu (metadata) bao gồm `command`, `duration`, `startedAt`, `finishedAt`, `adapter`, `host` và `container`. `throwIfFailed()` chuyển đổi một kết quả đã hoàn tất nhưng không thành công thành `CommandError`.

Trong Xec 0.13.0, `.nothrow()` chỉ thay đổi cách xử lý đối với
một kết quả đã hoàn tất nhưng không thành công. Các lỗi phân giải đầu vào, xác thực, khởi tạo tiến trình (spawn),
hủy bỏ và kết quả không xác định vẫn là các rejection, kể cả khi dùng qua `.text()` và
`.cache()`. Các lần thử bị từ chối hoặc chưa chắc chắn không được lưu đệm như kết quả đã hoàn tất;
các kết quả khác 0 đã hoàn tất có thể được lưu đệm khi `.nothrow()` được dùng tường minh. Một adapter
có thể báo cáo việc chấm dứt đã xác nhận sau khi hủy dưới dạng một kết quả kèm tín hiệu
hoặc bằng chứng `aborted` của nó. Nó phải xác lập được trạng thái kết thúc đó thay vì suy diễn
từ một lỗi bắt được.

Phiên bản 0.12.0 đã phát hành có một lỗi có thể chuyển đổi các sự cố đó thành một mã thoát
giả lập là 1 khi dùng `.nothrow()`. Đừng coi giá trị giả lập đó là bằng chứng của việc
hoàn tất từ xa hay là cơ sở để thử lại; hãy sử dụng luồng ném ngoại lệ cho đến khi
nâng cấp lên bản phát hành đã được sửa lỗi.

## Các lớp lỗi {#error-classes}

`CommandError`, `ConnectionError`, `TimeoutError`, `AdapterError`, `DockerError`, `KubernetesError` và `MaxBufferExceededError` đều kế thừa từ `ExecutionError`. Thuộc tính `code` xác định loại lỗi, `kind` phân loại sự cố và `details` chứa ngữ cảnh đặc thù của adapter.

`RetryError` kế thừa từ `Error` và ghi lại các kết quả đã thử. Hãy sử dụng các lớp công khai này cho các phép kiểm tra `instanceof`.

### Xử lý các lỗi cụ thể {#handling-specific-errors}

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $.ssh({ host: 'web-1', username: 'deploy' })`systemctl is-active api`;
} catch (error) {
  if (error instanceof CommandError) console.error('Service check exited', error.exitCode);
  else if (error instanceof ExecutionError) console.error('Transport failure', error.kind);
  throw error;
}
```

### Lý do khiến thao tác thất bại {#why-a-failure-failed}

```typescript
import { $, classifyFailure } from '@xec-sh/core';

try {
  await $.docker('api')`./migrate.sh`;
} catch (error) {
  const kind = classifyFailure(error);
  if (kind === 'outcome-unknown' || kind === 'connection-lost') {
    console.error('Inspect migration state before deciding whether to repeat it');
  }
  throw new Error(`Migration failed (${kind})`, { cause: error });
}
```

Các phân loại bao gồm `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`, `connection-refused`, `authentication`, `not-found`, `permission-denied`, `invalid-usage`, `host-key-mismatch` và `unknown`. `recoverable` xác định các lỗi kết nối mà một kênh truyền tải mới có thể thành công. Ứng dụng phải tự xác định riêng xem việc lặp lại một thao tác có an toàn hay không.

## Logic thử lại {#retry-logic}

### Thử lại tự động {#automatic-retries}

```typescript
import { $, retry } from '@xec-sh/core';

// retry() takes a function returning a command, not a chained call.
// It retries when the command throws a CommandError (the default for a
// command that isn't .nothrow()'d) — other failures propagate immediately.
const result = await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 5,
  initialDelay: 1000,      // ms before the first retry
  maxDelay: 10000,         // cap on the delay between retries
  backoffMultiplier: 2,    // exponential backoff
  onRetry: (attempt, result, nextDelay) => {
    console.log(`Retry ${attempt} after exit code ${result.exitCode}, waiting ${nextDelay}ms`);
  }
});
```

Khi dùng hết mọi lần thử sẽ ném ra `RetryError`, đối tượng này mang theo `attempts`,
`lastResult` và toàn bộ các `results` trung gian:

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

try {
  await retry(() => $`curl --fail --silent https://api.example.com/health`, { maxRetries: 3 });
} catch (error) {
  if (error instanceof RetryError) {
    console.log(`Failed after ${error.attempts} attempts`);
    console.log('Last exit code:', error.lastResult.exitCode);
  }
}
```

Các tùy chọn tương tự cũng có sẵn dưới dạng nối chuỗi, áp dụng cho mọi lệnh chạy
thông qua engine dẫn xuất — rất hữu ích khi bạn không muốn bọc từng lệnh trong
`retry(() => ...)` một cách riêng lẻ:

```typescript
await $.retry({ maxRetries: 3 })`unstable-service`;
```

### Thử lại có điều kiện {#conditional-retries}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent --show-error https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  jitter: true,
  isRetryable: result => [7, 28, 52, 56].includes(result.exitCode),
});
```

Ví dụ này thử lại một phép kiểm tra trạng thái chỉ đọc (read-only health probe) đối với một số lỗi kết nối curl được chọn. Một lỗi truyền tải nằm ngoài `CommandError` sẽ lan truyền ngay lập tức.

### Thời gian chờ lùi (Backoff) {#backoff}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  maxDelay: 5000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => [7, 28].includes(result.exitCode),
});
```

`backoffMultiplier: 1` tạo ra độ trễ cố định. `maxRetries` không tính lần thử ban đầu. Các tùy chọn core tương tự đều có sẵn thông qua `$.retry(options)`.

## Ngữ cảnh lỗi {#error-context}

### Đọc ngữ cảnh từ một Result hoặc Error {#reading-context-from-a-result-or-error}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

const result = await remote`failing-command`.nothrow();
if (!result.ok) {
  console.log('Context:', {
    adapter: result.adapter,
    host: result.host,
    command: result.command,
    duration: result.duration,
  });
}
```

Mọi thông tin mà một `ExecutionError` biết về sự cố đều nằm trong `.details` —
cấu trúc của nó phụ thuộc vào từng lớp. `CommandError.details` chứa `exitCode`,
`signal`, `stdout`, `stderr`, `duration` và `callSite`;
`ConnectionError.details` chứa `host` và `originalError`.

```typescript
import { $, CommandError } from '@xec-sh/core';
const remote = $.ssh({ host: 'web-1', username: 'deploy' });
try {
  await remote`failing-command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Failed at:', error.callSite);
    console.log('Stderr:', error.stderr);
  }
}
```

### Thêm ngữ cảnh tùy chỉnh {#adding-custom-context}

Không có cách tích hợp sẵn để gắn ngữ cảnh tùy chỉnh bất kỳ (như tên triển khai,
phiên bản dịch vụ) vào một lỗi được ném ra. Thay vào đó, hãy sử dụng chuỗi `cause` tiêu chuẩn:

```typescript
try {
  await $`command`;
} catch (error) {
  throw new Error('deployment failed for web-api@1.2.3', { cause: error });
}
```

## Khôi phục lỗi {#error-recovery}

### Chuỗi dự phòng {#fallback-chains}

Chỉ định nghĩa các đích thay thế cho các thao tác đọc mà tính nhất quán dữ liệu cho phép thay thế. Một lần triển khai hoặc di chuyển dữ liệu (migration) thất bại đòi hỏi phải kiểm tra đích ban đầu. Hãy bảo toàn lỗi gốc khi báo cáo thao tác không khả dụng. Xec công khai phân loại lỗi để ứng dụng có thể đưa ra quyết định này.

### Mẫu ngắt mạch (Circuit Breaker) {#circuit-breaker-pattern}

Một bộ ngắt mạch thuộc về chính sách dịch vụ của bên gọi. Hãy định nghĩa ngưỡng lỗi, thời gian hạ nhiệt (cooldown), phép kiểm tra khôi phục chỉ đọc và trạng thái dùng chung một cách tường minh khi một quy trình cần đến nó. Xec cung cấp các lỗi đã phân loại và các sự kiện thực thi cho chính sách đó. Pool kết nối SSH của nó tự quản lý việc tái sử dụng kênh truyền tải một cách độc lập.

## Xử lý quá thời gian chờ (Timeout) {#timeout-handling}

### Giới hạn thời gian lệnh {#command-timeouts}

```typescript
import { ExecutionError } from '@xec-sh/core';

// Simple timeout
try {
  await $`long-running-command`.timeout(5000);  // 5 seconds
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out:', error.message);
  }
}

// Timeout with a custom signal
await $`server-process`.timeout(10000, 'SIGTERM');

// A duration string reads better than a bare number of milliseconds
await $`graceful-shutdown`.timeout('10s', 'SIGTERM');
```

`.timeout()` nhận một khoảng thời gian và một tín hiệu tùy chọn — không có tùy chọn
thời gian ân hạn (grace-period) riêng để buộc dừng sau khi tín hiệu đó không dừng được
tiến trình.

Một lần quá giờ cục bộ đã được xác nhận có thể sinh ra `TimeoutError`. Sau khi gửi lệnh từ xa,
một hạn chót hết giờ thay vào đó có thể sinh ra `ExecutionOutcomeUnknownError` vì không có
xác nhận hoàn tất nào được ghi nhận. Hãy xử lý cả `timeout` và `outcome-unknown`
theo bằng chứng của chúng; việc chỉ kiểm tra `timeout` sẽ bỏ sót các thao tác từ xa chưa chắc chắn.
Chỉ riêng việc hết giờ hoặc đóng kênh chưa đủ chứng minh tiến trình từ xa đã chấm dứt.

### Thời gian chờ phân tầng {#cascading-timeouts}

```typescript
// Different timeouts for different stages
async function deployWithTimeouts() {
  const remote = $.ssh({ host: 'server.com', username: 'deploy' });
  
  // Quick commands with short timeout
  await remote`git pull`.timeout(10000);
  
  // Build with longer timeout
  await remote`npm run build`.timeout(60000);
  
  // Deployment with very long timeout
  await remote`npm run deploy`.timeout(300000);
}
```

## Xác thực dữ liệu và Khẳng định {#validation-and-assertions}

### Xác thực đầu vào {#input-validation}

```typescript
import { $ } from '@xec-sh/core';

async function checkService(service: string) {
  const allowed = new Set(['api', 'worker']);
  if (!allowed.has(service)) throw new Error('Unknown managed service');
  return $`systemctl is-active ${service}`;
}

console.log(await checkService('api'));
```

Hãy xác thực thao tác và các tham số của nó trước khi thực thi. Phép nội suy template sẽ thoát ký tự (escape) cho các giá trị tham số. Việc kiểm tra chuỗi lệnh để tìm vài chuỗi con bị cấm không thể chứng minh rằng toàn bộ chương trình shell là an toàn.

### Khẳng định đầu ra {#output-assertions}

Không có phương thức `.assert()` tích hợp sẵn trên `ProcessPromise` — hãy kiểm tra trực tiếp kết quả:

```typescript
const result = await $`echo "test"`;
if (result.exitCode !== 0 || !/test/.test(result.stdout)) {
  throw new Error(`Unexpected output: ${result.stdout}`);
}

// Or against a health check's parsed output
const status = await $`health-check`.json();
if (status.status !== 'healthy') {
  throw new Error('Health check failed');
}
```

## Tổng hợp lỗi {#error-aggregation}

### Xử lý lỗi song song {#parallel-error-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

// parallel() sorts commands into succeeded/failed by exit code, so a
// .nothrow()'d failure lands in `failed` as an ExecutionResult rather than
// rejecting the whole batch
async function deployToAllServers(servers: string[]) {
  const { failed } = await parallel(
    servers.map(server => $.ssh(server)`deploy.sh`.nothrow())
  );
  
  if (failed.length > 0) {
    console.error('Deployment failures:', failed);
    throw new Error(`${failed.length} of ${servers.length} servers failed`);
  }
}
```

### Tóm tắt lỗi {#error-summaries}

```typescript
import { ExecutionError } from '@xec-sh/core';
// Summarize multiple errors
class ErrorSummary {
  private errors: ExecutionError[] = [];
  
  add(error: ExecutionError) {
    this.errors.push(error);
  }
  
  getSummary() {
    const byCode = this.errors.reduce((acc, err) => {
      acc[err.code] = (acc[err.code] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    return {
      total: this.errors.length,
      byCode,
      mostCommon: Object.entries(byCode)
        .sort(([,a], [,b]) => b - a)[0],
      samples: this.errors.slice(0, 3)
    };
  }
}
```

## Ghi nhật ký và Gỡ lỗi {#logging-and-debugging}

### Ghi nhật ký lỗi {#error-logging}

`command:complete` báo cáo các kết quả do adapter trả về. Do đó, một lệnh thoát khác 0
đã hoàn tất kèm `.nothrow()` sẽ đi tới sự kiện đó. Với chính sách ném lỗi mặc định,
cùng mã thoát đó sẽ trở thành `CommandError` và đi tới `command:error`,
cùng với các lỗi truyền tải và thực thi. Hãy giữ cho các observer kết quả và rejection
nhất quán với chính sách mà lệnh sử dụng:

```typescript
$.on('command:complete', ({ command, exitCode, duration }) => {
  if (exitCode !== 0) {
    console.error({ level: 'ERROR', command, exitCode, duration });
  }
});

$.on('command:error', ({ command, error, duration, timestamp }) => {
  console.error({
    timestamp: timestamp.toISOString(),
    level: 'ERROR',
    command,
    error,      // the error message, as a string
    duration,
  });
});

// $.verbose echoes every command (with secrets masked) to stderr before it
// runs — the closest built-in equivalent to a debug mode. It only exists on
// the top-level global $; a derived engine needs .config.set({ verbose: true }).
$.verbose = true;
await $`failing-command`;
```

### Đo lường lỗi (Telemetry) {#error-telemetry}

```typescript
// Event listeners do not turn background I/O into awaited execution work.
// Handle delivery failure locally; do not let telemetry hide command failure.
$.on('command:error', ({ command, error, duration }) => {
  void fetch('https://telemetry.example.com/errors', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(5_000),
    body: JSON.stringify({
      service: 'xec-automation',
      command,
      error,
      duration,
      timestamp: Date.now()
    })
  }).then(response => {
    if (!response.ok) console.error('Error telemetry was rejected', response.status);
  }).catch(() => console.error('Error telemetry could not be delivered'));
});
```

## Thực hành tốt nhất {#best-practices}

### Nên làm ✅ {#dos-}

Phân loại sự cố thực tế, bảo toàn nguyên nhân (`cause`), giới hạn số lần thử lại và thời gian chờ, đồng thời kiểm tra trạng thái sau khi kết quả từ xa không xác định. Giữ cho lỗi xác thực, lỗi phân quyền và các lần thoát khác 0 đã hoàn tất phân biệt rõ ràng với nhau trong thông tin chẩn đoán.

### Không nên ❌ {#donts-}

Tránh thử lại các thao tác có tác dụng phụ chỉ vì kết nối có thể khôi phục, tránh nuốt mất các kết quả thất bại, hoặc đổi đích sau một thay đổi chưa chắc chắn. Hãy báo cáo thao tác và đích cùng với lỗi gốc.

## Chi tiết triển khai {#implementation-details}

Hệ thống xử lý lỗi được triển khai tại:
- `packages/core/src/types/result.ts` - Định nghĩa kiểu `ExecutionResult`
- `packages/core/src/core/result.ts` - Triển khai `ExecutionResult`
- `packages/core/src/core/error.ts` - Các lớp lỗi và `explainExitCode`
- `packages/core/src/core/failure-kind.ts` - Phân loại `FailureKind`
- `packages/core/src/utils/retry-adapter.ts` - Triển khai logic thử lại

## Xem thêm {#see-also}

- [API Thực thi](/vi/docs/core/execution-engine/api/execution-api)
- [Gộp kết nối](/vi/docs/core/execution-engine/features/connection-pooling)
- [Tối ưu hóa hiệu năng](/vi/docs/core/execution-engine/performance/optimization)
- [Hướng dẫn gỡ lỗi](/vi/docs/guides/development/debugging)
