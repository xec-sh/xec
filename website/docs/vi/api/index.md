---
title: "Tham chiếu API"
description: "Tài liệu tham chiếu API đầy đủ cho các gói core và CLI của Xec"
slug: "/vi/docs/api"
locale: "vi"
canonicalId: "api/index"
canonicalSha256: "1abd7afa1e787d4b"
---

# Tham chiếu API {#api-reference}

## Tổng quan {#overview}

Tài liệu tham chiếu API đầy đủ cho hệ sinh thái Xec, bao gồm công cụ thực thi cốt lõi (@xec-sh/core) và các gói CLI (@xec-sh/cli).

## Cấu trúc gói {#package-structure}

### @xec-sh/core {#xec-shcore}
Công cụ thực thi cốt lõi cung cấp khả năng thực thi lệnh thống nhất trên nhiều môi trường.

- [API Execution Engine](./execution-engine.md) - Giao diện thực thi chính
- [API Process Promise](./process-promise.md) - Kết quả thực thi lệnh
- [Tham chiếu kiểu dữ liệu](./types.md) - Định nghĩa kiểu TypeScript

### @xec-sh/ssh {#xec-shssh}
Giao thức SSH, độ tin cậy khóa máy chủ (host-key trust), kết nối, kênh (channel), SFTP và tunnel. Core sử dụng gói này cho adapter SSH của mình; hãy import trực tiếp khi bạn cần một kết nối hoặc kênh thay vì điều phối lệnh.

- [Tổng quan về SSH](../ssh/overview.md) - quyền sở hữu kết nối và ví dụ
- [Bảo mật](../ssh/security.md) - độ tin cậy, mật mã và các giới hạn
- [So sánh với ssh2](../ssh/comparison.md) - phạm vi và sự khác biệt về API

### @xec-sh/ops {#xec-shops}
Thư viện vận hành mà CLI đóng vai trò như một lớp bọc mỏng phía trên — triển khai (deploy), pipeline, workflow, kiểm tra trạng thái (health check), khám phá target và bí mật (secrets).

- [Vận hành](../ops/index.md) - tổng quan và các điểm đầu vào
- [Triển khai](../ops/deploy.md), [Pipeline](../ops/pipeline.md), [Workflow](../ops/workflow.md)
- [Kiểm tra trạng thái](../ops/health.md), [Khám phá target](../ops/discovery.md), [Bí mật](../ops/secrets.md)

### @xec-sh/cli {#xec-shcli}
Giao diện dòng lệnh cho Xec.

- [Hệ thống lệnh](../commands/overview.md) - Tổng quan hệ thống lệnh
- [Tham chiếu CLI](../commands/cli-reference.md) - Tài liệu tham chiếu CLI đầy đủ
- [Cấu hình](../configuration/overview.md) - Quản lý cấu hình

### @xec-sh/loader {#xec-shloader}
Trình nạp script: bộ chuyển đổi TypeScript, bộ phân giải module, REPL và chế độ watch. Được sử dụng qua `xec run`; cũng có thể import trực tiếp.

- [Script đầu tiên](../scripting/basics/first-script.md) - chạy các script
- [Thiết lập TypeScript](../scripting/basics/typescript-setup.md) - định nghĩa kiểu cho các biến toàn cục

### @xec-sh/kit {#xec-shkit}
Giao diện dòng lệnh tương tác (Terminal UI): lời nhắc (prompt), spinner, bảng, thanh tiến trình và màu sắc. Khả dụng trong các script dưới dạng biến toàn cục `kit`.

- [Kit](../kit/index.md) - các thành phần và cách sử dụng

### @xec-sh/testing {#xec-shtesting}
Tiện ích kiểm thử — quản lý Docker fixture, cluster kind, trình hỗ trợ SSH. Không có phụ thuộc runtime; chỉ được dùng bởi các bộ test.

Xem [Kiến trúc](../introduction/architecture.md) để biết các gói này phụ thuộc vào nhau như thế nào.

## Các export cốt lõi {#core-exports}

### Hàm chính (`$`) {#main-function-}

```typescript
import { $ } from '@xec-sh/core';

// Template literal syntax
const result = await $`ls -la`;

// With target — string shorthands
const sshResult = await $.ssh('deploy@host:2222')`uptime`;
const k8sResult = await $.k8s('prod/api-pod:sidecar')`ls /app`;
const dockerResult = await $.docker('my-app')`ps aux`;

// With target — full options
const dockerResult2 = await $.docker({ container: 'my-app' })`ps aux`;
```

`$.ssh()` chấp nhận chuỗi `[user@]host[:port]` hoặc đối tượng tùy chọn (`Omit<SSHAdapterOptions, 'type'>`). `$.k8s()` chấp nhận chuỗi `[namespace/]pod[:container]` hoặc đối tượng tùy chọn (`Omit<KubernetesAdapterOptions, 'type'>`). `$.docker()` chấp nhận chuỗi tên container, đối tượng tùy chọn, hoặc không có đối số nào để trả về API Docker dạng fluent thay vì một engine gắn với target.

### Thực thi lập trình {#programmatic-execution}

`$.run` và `$.raw` là các tagged template. Việc gọi chúng như các hàm thông thường (`$.run('echo hello')`) sẽ bị từ chối trước khi thực thi. Hãy dùng `$.exec()` cho chuỗi lệnh đáng tin cậy và đối tượng `Command` cho các đối số thực thi tường minh.

```typescript
import { $ } from '@xec-sh/core';

// Full control via a Command object
const result = await $.execute({
  command: 'npm install',
  cwd: '/project',
  timeout: 60000,
});

// Command already assembled in a variable
const cmd = 'echo hello';
await $.exec(cmd);

// Interpolated values represent arguments
const message = 'hello; this remains one argument';
await $`printf '%s\n' ${message}`;
```

### Định nghĩa kiểu {#type-definitions}

```typescript
import type {
  ProcessPromise,
  ExecutionResult,
  Command,
  AdapterType,
  SSHAdapterOptions,
  DockerAdapterOptions,
  KubernetesAdapterOptions,
  CallableExecutionEngine,
  SSHExecutionContext,
  K8sExecutionContext,
  K8sPod,
  DockerOptions,
  RetryOptions,
  PipeTarget,
} from '@xec-sh/core';
```

## Tham chiếu nhanh {#quick-reference}

### Các phương thức thực thi {#execution-methods}

| Phương thức | Mô tả | Giá trị trả về |
|--------|-------------|---------|
| `` $`command` `` | Thực thi bằng template literal | `ProcessPromise` |
| `$.execute(command)` | Thực thi một đối tượng `Command` | `Promise<ExecutionResult>` |
| `$.ssh(target)` | Ngữ cảnh thực thi SSH (chuỗi viết tắt hoặc tùy chọn) | `SSHExecutionContext` |
| `$.docker(container)` | Ngữ cảnh thực thi Docker (chuỗi tên container hoặc đối tượng tùy chọn) | `ExecutionEngine` |
| `$.docker()` | API Docker dạng fluent | `DockerFluentAPI` |
| `$.k8s(target?)` | Ngữ cảnh thực thi Kubernetes (chuỗi viết tắt, tùy chọn hoặc rỗng) | `K8sExecutionContext` |
| `$.local()` | Ngữ cảnh thực thi cục bộ | `ExecutionEngine` |
| `$.with(config)` | Engine dẫn xuất với cấu hình được gộp | `ExecutionEngine` |

### Các phương thức ProcessPromise {#processpromise-methods}

| Phương thức | Mô tả | Giá trị trả về |
|--------|-------------|---------|
| `.pipe(target)` | Chuyển tiếp đầu ra sang lệnh, stream hoặc hàm | `ProcessPromise` |
| `.nothrow()` | Không ném lỗi khi mã thoát khác 0 | `ProcessPromise` |
| `.quiet()` | Ẩn đầu ra | `ProcessPromise` |
| `.timeout(ms, signal?)` | Thiết lập thời gian chờ | `ProcessPromise` |
| `.signal(abortSignal)` | Gắn một AbortSignal | `ProcessPromise` |
| `.cwd(path)` | Thiết lập thư mục làm việc | `ProcessPromise` |
| `.env(vars)` | Thiết lập biến môi trường | `ProcessPromise` |
| `.shell(shell)` | Chọn shell (chuỗi hoặc boolean) | `ProcessPromise` |
| `.interactive()` | Kế thừa stdio cho các lệnh tương tác | `ProcessPromise` |
| `.stdout(stream)` / `.stderr(stream)` | Chuyển hướng các luồng đầu ra | `ProcessPromise` |
| `.cache(options?)` | Lưu bộ nhớ đệm kết quả | `ProcessPromise` |
| `.kill(signal?)` | Chấm dứt tiến trình | `void` |
| `.text()` | Lấy đầu ra dạng văn bản đã cắt khoảng trắng đầu/cuối | `Promise<string>` |
| `.json()` | Phân tích cú pháp đầu ra JSON | `Promise<T>` |
| `.lines()` | Lấy các dòng đầu ra | `Promise<string[]>` |
| `.buffer()` | Lấy đầu ra dưới dạng `Buffer`, mã hóa lại từ văn bản | `Promise<Buffer>` |

`stdin` là một thuộc tính (`NodeJS.WritableStream`), không phải phương thức. Một `ProcessPromise` cũng hỗ trợ lặp bất đồng bộ (async-iterable), truyền từng dòng ngay khi nhận được thay vì chờ lệnh hoàn tất: `for await (const line of $`cmd`)`. `ProcessPromise.buffer()` mã hóa lại chuỗi `stdout` đã được giải mã, nên không an toàn cho dữ liệu nhị phân; thay vào đó hãy gọi `.buffer()` trên `ExecutionResult` đã await (`(await $`cmd`).buffer()`) để lấy chính xác các byte mà lệnh đã ghi ra.

### Kiểu tùy chọn Adapter {#adapter-option-types}

```typescript
// SSH (programmatic API uses `username`; YAML target config uses `user`)
interface SSHAdapterOptions {
  type: 'ssh';
  host: string;
  username: string;
  port?: number;
  privateKey?: string | Buffer;
  passphrase?: string;
  password?: string;
  sudo?: {
    enabled: boolean;
    password?: string;
    user?: string;
    passwordMethod?: 'stdin' | 'askpass' | 'echo' | 'secure';
  };
}

// Docker
interface DockerAdapterOptions {
  type: 'docker';
  container: string;
  user?: string;
  workdir?: string;
  tty?: boolean;
  runMode?: 'exec' | 'run';
  image?: string;
  volumes?: string[];
  autoRemove?: boolean;
}

// Kubernetes
interface KubernetesAdapterOptions {
  type: 'kubernetes';
  pod: string;
  container?: string;
  namespace?: string;
  execFlags?: string[];
  tty?: boolean;
  stdin?: boolean;
}
```

### Đối tượng Command {#command-object}

`$.execute()` nhận một `Command`:

```typescript
import { $, type Command } from '@xec-sh/core';

const command = {
  command: process.execPath,
  args: ['--version'],
  shell: false,
  cwd: process.cwd(),
  timeout: '10s',
  maxBuffer: 1024 * 1024,
} satisfies Command;
console.log((await $.execute(command)).stdout);
```

## Xử lý lỗi {#error-handling}

### Các loại lỗi {#error-types}

Các lớp lỗi được export bởi `@xec-sh/core`:

```typescript
import { $ } from '@xec-sh/core';

import {
  ExecutionError,
  CommandError,
  ConnectionError,
  TimeoutError,
  AdapterError,
  DockerError,
  KubernetesError,
  RetryError,
} from '@xec-sh/core';

try {
  await $`command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Stderr:', error.stderr);
  }
}
```

### Nguyên nhân thất bại {#why-a-failure-failed}

Mọi `ExecutionError` đều mang một trường `kind` — phân loại ổn định, đọc được bằng máy — và một cờ `recoverable`. Hãy rẽ nhánh dựa trên các trường đó thay vì nội dung thông báo, vốn có thể thay đổi giữa các phiên bản và công cụ.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

import { classifyFailure, isRecoverable, type FailureKind } from '@xec-sh/core';

try {
  await $.docker({ container: 'api' })`./migrate.sh`;
} catch (error) {
  if (error instanceof ExecutionError && error.recoverable) {
    // The daemon went away mid-flight; a fresh connection may succeed.
    console.error('Transport recovery is available:', error.kind);
    // Reconcile the migration outcome before deciding whether to run it again.
  }
}
```

`kind` là một trong các giá trị `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`, `connection-refused`, `authentication`, `not-found`, `permission-denied`, `invalid-usage`, `host-key-mismatch` hoặc `unknown`. Chỉ `connection-lost` và `connection-refused` được báo cáo là `recoverable` — việc thử lại thông tin xác thực bị từ chối hoặc container bị thiếu chỉ làm nhân lên lỗi, và một host key không còn khớp với khóa đã ghi nhận tuyệt đối không được tự động thử lại vì bên kia có thể là kẻ giả mạo.

`classifyFailure(error)` áp dụng các quy tắc tương tự cho bất kỳ giá trị nào bị ném ra, bao gồm cả chuỗi stderr thô từ một công cụ mà bạn tự gọi qua shell.

### Mẫu Result {#result-pattern}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow for Result pattern
const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr);
}
```

## Sử dụng nâng cao {#advanced-usage}

### Tái sử dụng kết nối SSH {#ssh-connection-reuse}

Adapter SSH tự động gom nhóm (pool) các kết nối — các lệnh lặp lại trên cùng một máy chủ sẽ tái sử dụng một kết nối. Không có đối tượng pool riêng biệt nào cần phải quản lý:

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh('deploy@server.example.com');

// All of these share a pooled connection
await server`uptime`;
await server`df -h`;
await server`systemctl status app`;
```

### Xử lý luồng dữ liệu {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

// Stream output line by line
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

### Thực thi song song {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];

const results = await Promise.all(
  targets.map(host =>
    $.ssh(host)`uptime`.nothrow()
  )
);

results.forEach((result, i) => {
  console.log(`${targets[i]}: ${result.stdout}`);
});
```

`Promise.all` chạy mọi lệnh cùng một lúc. `parallel()` bổ sung giới hạn đồng thời (concurrency cap) và phân loại các lệnh vào `succeeded` và `failed` theo mã thoát, nhờ đó một lệnh thất bại có dùng `.nothrow()` sẽ nằm trong `failed` dưới dạng `ExecutionResult` thay vì làm reject toàn bộ lô:

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];
const { succeeded, failed } = await parallel(
  targets.map(host => $.ssh(host)`uptime`.nothrow()),
  { maxConcurrent: 5 }
);
```

## Tài liệu liên quan {#related-documentation}

- [Execution Engine](./execution-engine.md) - API engine chi tiết
- [Process Promise](./process-promise.md) - API chuỗi Promise
- [Types](./types.md) - Định nghĩa kiểu TypeScript
- [Cấu hình](../configuration/overview.md) - Hệ thống cấu hình
- [Lệnh](../commands/overview.md) - Tài liệu tham chiếu lệnh
- [Ví dụ](../scripting/basics/first-script.md) - Ví dụ sử dụng
