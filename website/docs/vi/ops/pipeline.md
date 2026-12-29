---
sidebar_position: 3
sidebar_label: "Pipeline"
title: "Bộ thực thi Pipeline CI/CD"
description: "Thực thi các bước tuần tự và song song với lớp Pipeline"
slug: "/vi/docs/ops/pipeline"
locale: "vi"
canonicalId: "ops/pipeline"
canonicalSha256: "5a4ca4271de47010"
---

# Bộ thực thi Pipeline {#pipeline-engine}

Định nghĩa các pipeline CI/CD nhiều bước với DAG phụ thuộc, build ma trận, thực thi có điều kiện và thử lại.

## Pipeline cơ bản {#basic-pipeline}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .env({ NODE_ENV: 'test' })
  .step('install', { run: 'pnpm install' })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['lint', 'test'] })
  .run();

console.log(result.summary); // { total: 4, passed: 4, failed: 0, skipped: 0 }
```

## Tính năng {#features}

### Phụ thuộc {#dependencies}
Các bước chỉ chạy khi các bước phụ thuộc của chúng hoàn tất:

```typescript
import { Pipeline } from '@xec-sh/ops';

await Pipeline.create('build')
  .step('a', { run: 'echo a' })
  .step('b', { run: 'echo b', dependsOn: ['a'] })
  .step('c', { run: 'echo c', dependsOn: ['a'] })  // b and c can run in parallel
  .step('d', { run: 'echo d', dependsOn: ['b', 'c'] }) // waits for both
  .run({}, { concurrency: 2 });
```

### Build ma trận {#matrix-builds}
Chạy cùng một bước cho từng tổ hợp tham số. Các giá trị ma trận trở thành biến môi trường. Hãy chọn tường minh runtime hoặc target từ xa phù hợp trong lệnh khi một biến thể cần phiên bản Node hoặc hệ điều hành khác.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('test', {
    run: 'pnpm test',
    matrix: {
      node: ['22', '24'],
      os: ['linux', 'macos'],
    },
  })
  // Creates four parameter combinations on the current executor.
  .run();
```

### Môi trường lệnh {#command-environment}

Theo mặc định, các lệnh nhận các biến được khai báo trên pipeline, lần chạy (run), biến thể ma trận, bước và lệnh, theo đúng thứ tự đó. Dùng trường `env` của một bước để truyền giá trị tới target SSH. Các lệnh cục bộ cũng kế thừa môi trường tiến trình cục bộ. Điều kiện và bước hàm thực thi cục bộ và có thể đọc biến của máy chủ qua `ctx.env`.

**API 0.13.0** bổ sung `envMode: 'replace'` cho một đối tượng `Command` cục bộ. Chỉ `env` của riêng lệnh đó được truyền vào tiến trình con; việc bỏ qua `env` đồng nghĩa với một tập rỗng. Các biến của pipeline/run/ma trận/bước, mặc định của engine, biến môi trường xung quanh và các bổ sung PATH của `preferLocal` đều bị loại trừ. Hãy cung cấp `PATH` tường minh khi phân giải tệp thực thi theo tên. Một shell hoặc công cụ được khởi chạy vẫn có thể tự tạo biến riêng; tùy chọn này kiểm soát đầu vào tiến trình, không phải sandbox của hệ điều hành. Các bộ điều hợp từ xa từ chối chế độ thay thế thay vì tuyên bố xóa được môi trường của một phiên SSH, container hoặc pod. Đây là tùy chọn lệnh ở cấp thư viện, không phải trường của tác vụ YAML. Hành vi gộp mặc định không thay đổi.

### Thực thi có điều kiện {#conditional-execution}
Bỏ qua các bước dựa trên điều kiện tại thời điểm chạy:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('deploy', {
    run: 'pnpm deploy',
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'feature' }); // skipped
```

### Thử lại {#retry}

Mã nguồn hiện tại kiểm tra tất cả các bước trước khi thực thi. Số lần thử phải là số nguyên dương trong phạm vi số nguyên an toàn của JavaScript. Thời hạn của bước phải là số nguyên dương tính bằng mili giây, còn thời gian chờ trước khi thử lại phải không âm. Trường `run.timeout` của lệnh được ưu tiên hơn thời hạn của bước và chấp nhận thời lượng theo định dạng Core, chẳng hạn như `'1.5s'`. Giá trị 0 tắt giới hạn thời gian của lệnh. Thời hạn và thời gian chờ đều không được vượt quá 2.147.483.647 ms.

Chỉ thử lại những bước mà tác động của chúng an toàn khi lặp lại. Chính sách này lặp lại một bước thất bại; nó không đối chiếu một tác động từ xa trước đó vốn chưa rõ kết quả:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('e2e', {
    run: 'pnpm test:e2e',
    retry: { maxAttempts: 3, delay: 5000 },
  })
  .run();
```

### Tiếp tục khi có lỗi {#continue-on-error}
Chỉ sử dụng `continueOnError` khi thất bại là điều có thể chấp nhận được. Một bước có tùy chọn này vẫn có thể chạy sau một bước phụ thuộc bị lỗi. Nếu các lần thử của chính nó thất bại, pipeline ghi nhận `continued: true` kèm theo lỗi và coi bước đó là thành công đối với các bước kiểm tra phụ thuộc. Việc hủy bỏ vẫn dừng quá trình thực thi.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('lint', {
    run: 'pnpm lint',
    continueOnError: true,
  })
  .run();
```

### Bước hàm {#function-steps}
Sử dụng các hàm TypeScript thay cho lệnh shell:

```typescript
import * as fs from 'node:fs/promises';
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('validate', {
    run: async (ctx) => {
      const config = JSON.parse(await fs.readFile('config.json', { encoding: 'utf8', signal: ctx.signal }));
      if (!config.version) throw new Error('Missing version');
    },
  })
  .run();
```

## Ngữ cảnh {#context}

Ngữ cảnh pipeline khả dụng trong các điều kiện và bước hàm:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('release')
  .env({ CI: 'true' })
  .step('deploy', {
    run: async (ctx) => {
      console.log(ctx.env['CI']);        // 'true'
      console.log(ctx.branch);        // from run() options
      console.log(ctx.outputs);       // step outputs
    },
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'main', commit: 'abc123' });
```

## Thực thi có thể quan sát và hủy bỏ {#observable-cancellable-execution}

Các lệnh sử dụng Xec engine bất đồng bộ. Thiết lập `concurrency` tường minh để chạy song song các nhóm bước độc lập; giá trị mặc định là 1. Các biến thể ma trận dùng chung khe (slot) của nhóm và chạy tuần tự. Toàn bộ đồ thị được kiểm tra hợp lệ trước khi thực thi: trùng tên, phụ thuộc không xác định và chu trình đều là lỗi.

```typescript
import { Pipeline } from '@xec-sh/ops';

const controller = new AbortController();
const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck' })
  .step('tests', { run: 'pnpm test' })
  .run({}, {
    concurrency: 2,
    signal: controller.signal,
    outputLimit: 64 * 1024,
    onEvent: async (event) => {
      // step-start, step-output and step-complete, with timestamps and attempts.
      // Await your journal here: observer failures cancel and reject the run.
      console.log(event);
    },
  });
console.log(result.status); // success | failed | cancelled
```

Mỗi bước giữ lại một phần đuôi đầu ra UTF-8 có giới hạn kích thước cho mỗi luồng; `outputTruncated` cho biết nội dung có bị lược bớt hay không. Các trình quan sát luồng (stream observer) nhận tất cả các đoạn dữ liệu kèm cơ chế điều tiết áp lực (backpressure). Một lệnh xuất nhiều dữ liệu không bị đánh fail chỉ vì nhật ký lưu giữ của nó bị đầy. Hãy lưu trữ hoặc che bớt thông tin nhạy cảm ở phía máy chủ theo chính sách riêng của nó.

**Trong mã nguồn hiện tại**, một bước thất bại lan truyền trạng thái bỏ qua qua các bước phụ thuộc được khai báo trước nó. Phần đuôi được giữ lại chỉ chứa các ký tự hoàn chỉnh và có thể rỗng khi ký tự cuối cùng vượt quá giới hạn byte. Hai luồng đầu ra có thể thông báo cho trình quan sát đồng thời. Việc hoàn tất bước chờ cả hai luồng và các callback còn tồn đọng của chúng, ngay cả khi một luồng đóng sớm. Lỗi đầu tiên từ trình quan sát sẽ hủy bỏ (reject) lần chạy đó.

Khi bước hoàn tất, trình quan sát nhận được bản chụp trạng thái. Chỉnh sửa bản chụp này không ảnh hưởng đến đầu ra đã ghi hay việc kiểm tra các phụ thuộc. Nếu có yêu cầu hủy qua ngữ cảnh hoặc tùy chọn chạy trong khi chờ trình quan sát `step-start`, lần thử đó sẽ không bắt đầu.

Lệnh dạng chuỗi sử dụng shell. Một đối tượng `Command` mặc định thực thi trực tiếp, vì vậy hãy dùng `{ command: process.execPath, args: ['script.mjs', userInput] }` khi các giá trị phải giữ nguyên vai trò là dữ liệu. `execute` có thể cung cấp Xec engine hiện có của máy chủ.

Khi hệ thống chủ trả về kết quả Core đầy đủ, mã nguồn hiện tại kiểm tra cả mã thoát lẫn các trường `ok`, `signal` và `aborted`. Bước vẫn lưu tín hiệu kết thúc ngay cả khi luồng đầu ra đóng sớm. Lệnh báo đã hủy sẽ không được thử lại và cũng không được tính là một bước thành công. Trường `signal` riêng của đối tượng `Command` có hiệu lực trước khi chạy, trong khi chạy và trong thời gian chờ giữa các lần thử. Việc hủy qua tín hiệu này sẽ dừng bước đó. Các bước độc lập vẫn có thể chạy.

Việc hủy bỏ dừng tiếp nhận thêm bước mới và chờ các bộ thực thi đang hoạt động. Các bước hàm phải hợp tác với `ctx.signal`; một hàm JavaScript không thể bị chấm dứt cưỡng bức một cách an toàn bên trong tiến trình chủ của nó. Đối với script do người dùng viết, hãy sử dụng API tiến trình riêng biệt bên dưới. Việc hủy bỏ từ xa gửi tín hiệu tới kênh SSH; nó không thể đảm bảo một tác vụ từ xa đã chạy nền (daemonize) hoặc phớt lờ tín hiệu đã dừng lại. Hãy xác minh trạng thái của nó trước khi thử lại các tác động. Việc thử lại đòi hỏi các bước có tính lũy đẳng (idempotent). `cache` vẫn là trường dự phòng và không lưu đệm việc thực thi.

## Script TypeScript trong tiến trình riêng biệt {#typescript-scripts-in-a-separate-process}

```typescript
import { Pipeline, prepareScript } from '@xec-sh/ops';

const script = await prepareScript(
  'const result = await $target`uname -s`; console.log(result.stdout);',
  { cwd: process.cwd(), params: { environment: 'staging' } },
);
try {
  const result = await Pipeline.create('inspect')
    .step('script', { run: script.command, timeout: 30_000 })
    .run();
  if (!result.success) throw new Error(result.steps[0]?.stderr);
} finally {
  await script.dispose();
}
```

`prepareScript` biên dịch TypeScript thông qua bộ nạp hiện có và cung cấp một lệnh cho Xec mà không đánh giá mã nguồn bên trong bên gọi. Script nhận được `$`, `$target`, `params`, `args`, `argv`, `__filename` và `__dirname`.
`$` trỏ tới máy cục bộ. Với `target: { type: 'ssh', host, username, hostKeyChecking: 'strict' }`, `$target` trỏ tới máy chủ SSH đó, trong khi việc điều phối script và các thao tác hệ thống tệp JavaScript vẫn diễn ra cục bộ.

Mã nguồn được giữ trong một thư mục tạm riêng tư bên dưới `cwd`, cho phép phân giải module thông thường của dự án. Các dependency phải được cài đặt sẵn. Luôn gọi `dispose()` sau khi lệnh hoàn tất, bao gồm cả trường hợp hủy bỏ; sự cố sập tiến trình chủ có thể để lại thư mục tạm để quản trị viên dọn dẹp. Tham số và thông tin xác thực SSH đi qua stdin, không qua đối số lệnh. Không có tệp thông tin xác thực nào được tạo ra. Đây là cơ chế cô lập tiến trình, **không phải sandbox bảo mật**: script có quyền hạn của người dùng hệ điều hành đang gọi nó. Mã do tác nhân viết hoặc mã không đáng tin cậy đòi hỏi một sandbox bên ngoài và ranh giới thực thi được cấp quyền riêng biệt.
