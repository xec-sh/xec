---
sidebar_label: "Khái niệm"
title: "Khái niệm Adapter"
description: "Thực thi, vòng đời và kết quả thống nhất trên các môi trường của Xec"
slug: "/vi/docs/core/execution-engine/adapters/concept"
locale: "vi"
canonicalId: "core/execution-engine/adapters/concept"
canonicalSha256: "087d05bf81a3238c"
---

# Khái niệm Adapter {#adapter-concept}

Adapter kết nối engine thực thi với một môi trường cụ thể. Các lệnh vẫn giữ nguyên giao ước chung về kết quả, hủy bỏ và chẩn đoán, trong khi mỗi adapter tự quản lý lớp truyền tải và vòng đời tiến trình theo yêu cầu của đích thực thi tương ứng.

## Kiến trúc hệ thống Adapter {#adapter-system-architecture}

```mermaid
flowchart TD
    Engine["ExecutionEngine"] --> Base["Shared adapter contract"]
    Base --> Local["Local processes"]
    Base --> SSH["SSH sessions"]
    Base --> Docker["Docker workloads"]
    Base --> Kubernetes["Kubernetes workloads"]
```

## Lớp Base Adapter {#base-adapter-class}

`BaseAdapter` là phần triển khai nội bộ được dùng chung bởi các adapter cụ thể. Lớp này hợp nhất giá trị mặc định của lệnh, tạo kết quả, che dữ liệu nhạy cảm trong thông tin chẩn đoán và cung cấp cơ chế xử lý stream. Gói công khai chỉ export engine và các lớp adapter cụ thể. Hãy cấu hình engine cho việc thực thi lệnh thông thường.

### Cấu hình Adapter {#adapter-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  defaultTimeout: '30s',
  defaultCwd: process.cwd(),
  maxBuffer: 4 * 1024 * 1024,
});
const run = createCallableEngine(engine);
try {
  console.log(await run`node --version`.text());
} finally {
  await engine.dispose();
}
```

## Vòng đời thực thi {#execution-lifecycle}

### 1. Chọn Adapter {#1-adapter-selection}

Chọn môi trường thông qua API target của nó hoặc tùy chọn adapter có kiểu tĩnh trên lệnh. Một lệnh `$` thông thường sẽ sử dụng local adapter.

```typescript
import { $ } from '@xec-sh/core';

await $.ssh({ host: 'server', username: 'deploy' })`uname -s`;
await $.with({
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' },
})`uname -s`;
await $`node --version`;
```

### 2. Chuẩn bị lệnh {#2-command-preparation}

Các giá trị thiết lập trên từng lệnh sẽ ghi đè cấu hình mặc định. Các phương thức cấu hình trả về một target mang các thiết lập được yêu cầu và vẫn giữ lại tài nguyên dùng chung của adapter.

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd(process.cwd()).env({ NODE_ENV: 'production' }).timeout('5m');
await build`npm run build`;
```

### 3. Thực thi {#3-execution}

Engine gọi adapter đã chọn cùng lệnh, các đối số và tùy chọn thực thi. Đối với tệp thực thi cục bộ, `shell: false` bảo toàn các đối số thành từng giá trị tách biệt.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec(process.execPath, {
  args: ['--version'],
  shell: false,
  timeout: '5s',
});
console.log(result.text());
```

### 4. Xử lý kết quả {#4-result-processing}

Mỗi lệnh hoàn tất đều trả về `ExecutionResult`. Thuộc tính `ok` của kết quả xem xét cả mã thoát và tín hiệu kết thúc tiến trình.

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return { ok: result.ok, exitCode: result.exitCode, signal: result.signal, duration: result.duration };
}
console.log(summarize(await $`node --version`));
```

## Các loại Adapter {#adapter-types}

### LocalAdapter {#localadapter}

Local adapter quản lý trực tiếp tiến trình của hệ điều hành và các stream chuẩn của nó.

```typescript
import { $ } from '@xec-sh/core';
await $.local()`node --version`;
```

### SSHAdapter {#sshadapter}

Các target SSH hỗ trợ tái sử dụng kết nối, xác minh danh tính máy chủ, truyền tệp và tạo tunnel. Ứng dụng nên gắn thông tin xác thực và chính sách xác minh máy chủ vào target đã cấu hình của mình.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh({ host: 'server.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote`uname -s`;
```

### DockerAdapter {#dockeradapter}

Một container target thực thi lệnh bên trong một container đang tồn tại. Fluent Docker API cũng cung cấp các thao tác quản lý vòng đời dịch vụ và dựng image.

```typescript
import { $ } from '@xec-sh/core';
await $.docker('app')`node --version`;
console.log(await $.docker().container('app').status());
```

### KubernetesAdapter {#kubernetesadapter}

Gắn cố định cluster context và namespace cùng với pod. Các thao tác trên pod dùng chung target đó cho việc chạy lệnh, xem log, sao chép tệp và port forwarding.

```typescript
import { $ } from '@xec-sh/core';
const target = $.k8s({ pod: 'app-0', namespace: 'staging', context: 'staging' });
await target`node --version`;
console.log(await target.pod('app-0').logs({ tail: 20 }));
```

### Docker từ xa (qua kết hợp với SSH) {#remote-docker-via-ssh-composition}

Thực thi các lệnh Docker trên máy chủ từ xa thông qua target SSH của máy chủ đó.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh('deploy@server.example.com');
await remote`docker exec app node --version`;
```

## Khả năng chung của Adapter {#common-adapter-capabilities}

### Xử lý stream {#stream-processing}

Gắn các callback xử lý đầu ra trước khi khởi chạy lệnh. Promise vẫn có thể `await` bình thường và giữ nguyên kết quả thực thi cuối cùng.

```typescript
import { $ } from '@xec-sh/core';
await $`npm run build`.stdout(chunk => { process.stdout.write(chunk); });
```

### Che dữ liệu nhạy cảm {#sensitive-data-masking}

Đăng ký các thông tin xác thực có thể xuất hiện trong đầu ra không gắn nhãn. Lớp ranh giới dùng chung sử dụng các giá trị đã đăng ký và các mẫu thông tin xác thực được nhận diện trong dữ liệu chẩn đoán.

```typescript
import { registerSecret } from '@xec-sh/core';
const secret = process.env.SERVICE_TOKEN;
if (!secret || !registerSecret(secret)) throw new Error('A valid SERVICE_TOKEN is required');
```

### Xử lý thời gian chờ {#timeout-handling}

Adapter quản lý hạn mức thời gian của lệnh, việc hủy bỏ và báo cáo trạng thái kết thúc tiến trình.

```typescript
import { $, ExecutionError } from '@xec-sh/core';
try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Sự kiện của Adapter {#adapter-events}

Đăng ký lắng nghe các sự kiện có kiểu tĩnh trên engine.

```typescript
import { $ } from '@xec-sh/core';
$.on('command:complete', event => {
  console.log(event.adapter, event.exitCode, event.duration);
});
$.on('ssh:disconnect', event => {
  console.error(event.host, event.reason);
});
await $`node --version`;
```

## Tạo Adapter của riêng bạn {#creating-your-own-adapter}

Phương thức công khai `registerAdapter` nhận vào giao ước adapter của engine. `BaseAdapter` hiện vẫn giữ ở phạm vi nội bộ, nên các bản triển khai của bên thứ ba cần một giao ước mở rộng công khai trước khi có thể kế thừa các hành vi `protected` của nó. Với một target có sẵn công cụ dòng lệnh, hãy dùng đường dẫn thực thi local hoặc SSH hiện có. Các adapter mới nằm trong gói phải bảo toàn cơ chế hủy bỏ, kết quả lệnh chính xác, che thông tin xác thực và dọn dẹp tài nguyên thuộc sở hữu thông qua phần triển khai dùng chung.

## Quản lý tài nguyên {#resource-management}

### Pool kết nối {#connection-pools}

Một SSH adapter quản lý pool kết nối của riêng nó. Các lệnh hướng tới cấu hình máy chủ, tài khoản và thông tin xác thực tương thích sẽ tái sử dụng pool đó. Hãy cấu hình các giới hạn của pool khi khởi tạo engine.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const engine = new ExecutionEngine({
  adapters: { ssh: { connectionPool: {
    enabled: true, maxConnections: 10, idleTimeout: 60_000, keepAlive: true,
  } } },
});
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

### Khởi tạo lười {#lazy-initialization}

Việc tạo một ngữ cảnh target chỉ mô tả điểm đến của thao tác. Kết nối của nó chỉ được cấp phát khi một lệnh hoặc thao tác trên target bắt đầu chạy. Hãy `await` toàn bộ công việc rồi giải phóng (dispose) engine sở hữu để các tài nguyên truyền tải của nó có thể đóng lại.

## Xử lý lỗi {#error-handling}

### Các loại lỗi {#error-types}

Sử dụng các lớp lỗi được export và `ExecutionError.kind` khi đưa ra quyết định phục hồi. Một thao tác từ xa có thể rơi vào trạng thái kết quả không xác định nếu kết nối bị mất sau khi quá trình thực thi đã bắt đầu.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';
try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode, error.stderr);
  else if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Chiến lược xử lý {#handling-strategies}

Các lệnh kiểm tra mức sẵn sàng chỉ đọc có thể dùng API thử lại có giới hạn dùng chung. Hãy kiểm chứng kết quả bền vững của một thao tác có thay đổi trạng thái trước khi quyết định thử lại lần nữa.

```typescript
import { $, retry } from '@xec-sh/core';
await retry(() => $`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`, {
  maxRetries: 3,
  isRetryable: result => [7, 22, 28].includes(result.exitCode),
});
```

## Hiệu năng {#performance}

### Chỉ số Adapter {#adapter-metrics}

Thu thập số liệu đo lường lệnh từ các sự kiện của engine và số liệu của pool từ sự kiện metrics của SSH.

```typescript
import { $ } from '@xec-sh/core';
let completed = 0;
let totalDuration = 0;
$.on('command:complete', event => {
  completed++;
  totalDuration += event.duration;
  console.log({ completed, meanDuration: totalDuration / completed });
});
$.on('ssh:pool-metrics', event => { console.log(event.metrics); });
await $`node --version`;
```

### Tối ưu hóa {#optimizations}

Tái sử dụng engine, giới hạn mức độ song song theo tài nguyên hiện có và giữ đầu ra trong giới hạn bộ đệm đã khai báo. Chỉ lưu cache các kết quả quan sát mà việc tái sử dụng còn hợp lệ đối với yêu cầu về trạng thái và độ mới dữ liệu của ứng dụng.

## Kết luận {#conclusion}

Giao ước thực thi chung cho phép ứng dụng lựa chọn môi trường chạy trong khi vẫn giữ nguyên kết quả có kiểu tĩnh, quyền sở hữu vòng đời và khả năng chẩn đoán. Hãy kết hợp các thao tác thông qua giao ước đó và đặt logic phục hồi đặc thù của ứng dụng ở ranh giới ứng dụng.
