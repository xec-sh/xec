---
title: "Các mẫu nối chuỗi"
description: "Kết hợp thiết lập thực thi, pipeline và biến đổi kết quả bằng các API công khai của Xec"
slug: "/vi/docs/scripting/patterns/chaining"
locale: "vi"
canonicalId: "scripting/patterns/chaining"
canonicalSha256: "6c9c56e2267498e4"
---

# Các mẫu nối chuỗi phương thức {#method-chaining-patterns}

Cấu hình một lệnh trước khi khởi chạy, chờ (`await`) kết quả của nó, sau đó biến đổi kết quả đó. Các engine dùng chung mang theo các giá trị mặc định qua nhiều lệnh. Pipeline và Workflow mô tả các phụ thuộc giữa các bước.

## Nối chuỗi phương thức cơ bản {#basic-method-chaining}

### Các phương thức chuỗi ProcessPromise {#processpromise-chain-methods}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`pnpm test`
  .cwd('./app')
  .env({ CI: 'true' })
  .timeout('2m')
  .quiet();
console.log(result.exitCode);
```

Mỗi lệnh chỉ thực thi một lần. Việc `await` lặp lại cùng một `ProcessPromise` sẽ quan sát cùng một lần thực thi đó. Áp dụng các bộ bổ trợ (modifiers) trước khi `await`, đọc `.spawned`, hoặc pipe kết quả của nó.

### Nối chuỗi có điều kiện {#conditional-chaining}

```typescript
import { $ } from '@xec-sh/core';

const command = $`pnpm test`.timeout(process.env.CI ? '5m' : '2m');
if (process.env.CI) command.env({ CI: 'true' });
await command;
```

## Chuỗi mẫu Builder {#builder-pattern-chains}

### Trình tạo lệnh {#command-builder}

Một engine được cấu hình với `.cd()`, `.env()`, và `.timeout()` cung cấp các giá trị mặc định có thể tái sử dụng. Các bộ bổ trợ theo từng lệnh có thể ghi đè chúng.

```typescript
import { $ } from '@xec-sh/core';

const app = $.cd('./app').env({ NODE_ENV: 'test' }).timeout('2m');
await app`pnpm lint`;
await app`pnpm test`.timeout('5m');
```

### Trình tạo Pipeline {#pipeline-builder}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('test', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'] })
  .run({}, { concurrency: 2 });

if (!result.success) throw new Error('Verification failed');
```

Pipeline xác thực các phụ thuộc trước khi thực thi. Kết quả của nó bao gồm các bước thất bại, bị bỏ qua và bị hủy. Bên gọi phải kiểm tra `success` khi quyết định có tiếp tục hay không.

## Nối chuỗi hàm {#functional-chaining}

### Kết hợp hàm Pipe {#pipe-function-composition}

Biến đổi đầu ra đã hoàn tất bằng các hàm định kiểu thông thường.

```typescript
import { $ } from '@xec-sh/core';

const branches = (await $`git branch --format=${'%(refname:short)'}`.lines())
  .map(branch => branch.trim())
  .filter(Boolean)
  .sort();
console.log(branches);
```

### Lớp bọc có thể nối chuỗi {#chainable-wrapper}

Sử dụng engine công khai để gắn kết thư mục ứng dụng một lần. Một hàm nghiệp vụ nhỏ có thể trả về `ProcessPromise` của nó, bảo toàn `.timeout()`, `.signal()`, và `.nothrow()` cho bên gọi.

```typescript
import { $ } from '@xec-sh/core';

function checkProject(directory: string) {
  return $.cd(directory)`pnpm typecheck`;
}
await checkProject('./app').timeout('2m');
```

## Các mẫu chuỗi phức tạp {#complex-chain-patterns}

### Chuỗi rẽ nhánh {#branching-chains}

```typescript
import { $ } from '@xec-sh/core';

const branch = await $`git branch --show-current`.text();
if (branch.trim() === 'main') {
  await $`pnpm test`;
} else {
  await $`pnpm typecheck`;
}
```

### Bộ định tuyến chuỗi {#chain-router}

Xác thực một lựa chọn từ bên ngoài đối chiếu với các lệnh mà ứng dụng của bạn cho phép. Giữ văn bản script thuộc quyền sở hữu của ứng dụng.

```typescript
import { $ } from '@xec-sh/core';

const commands = new Map([
  ['test', 'pnpm test'],
  ['build', 'pnpm build'],
]);
const command = commands.get(process.argv[2] ?? 'test');
if (!command) throw new Error('Choose test or build');
await $.exec(command).timeout('5m');
```

## Các mẫu chuỗi bất đồng bộ {#async-chain-patterns}

### Chuỗi tuần tự {#sequential-chain}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

Hành vi lệnh mặc định ném lỗi khi mã thoát thất bại. Do đó, một bước cài đặt bị lỗi sẽ ngăn câu lệnh tiếp theo chạy.

### Chuỗi song song {#parallel-chain}

Gửi các mô tả lệnh tới bộ lập lịch để nó kiểm soát thời điểm mỗi lệnh bắt đầu.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(
  ['pnpm typecheck', 'pnpm lint', 'pnpm test'],
  { maxConcurrent: 2, timeout: 300_000 },
);
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

Một promise đã bắt đầu chạy sẽ tiêu thụ tài nguyên trước khi bộ lập lịch nhận được nó. Hãy truyền chuỗi hoặc các đối tượng `Command` khi giới hạn đồng thời cần kiểm soát việc điều phối.

## Chuỗi biến đổi {#transformation-chains}

### Chuỗi biến đổi kết quả {#result-transformer-chain}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git status --porcelain`.quiet();
const paths = result.stdout.split(/\r?\n/).filter(Boolean).map(line => line.slice(3));
console.log({ changedFiles: paths.length, paths });
```

`ProcessPromise.pipe()` biến đổi đầu ra lệnh đã được đệm sau khi hoàn tất. Đầu ra trực tiếp sử dụng `.stdout()`, `.stderr()`, hoặc bộ lặp dòng bất đồng bộ. Xem [xử lý luồng](./streaming.md).

## Ví dụ nối chuỗi hoàn chỉnh {#complete-chaining-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('package')
  .env({ CI: 'true' })
  .step('install', { run: 'pnpm install --frozen-lockfile', timeout: 180_000 })
  .step('types', { run: 'pnpm typecheck', dependsOn: ['install'], timeout: 120_000 })
  .step('test', { run: 'pnpm test', dependsOn: ['install'], timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'], timeout: 180_000 })
  .run({}, {
    concurrency: 2,
    onEvent(event) {
      if (event.type === 'step-complete') console.log(event.step, event.result.success);
    },
  });

if (!result.success) process.exitCode = 1;
```
