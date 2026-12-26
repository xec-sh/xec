---
sidebar_position: 1
title: "Tổng quan mục tiêu cục bộ"
description: "Thực thi lệnh cục bộ và quản lý môi trường shell"
slug: "/vi/docs/targets/local/overview"
locale: "vi"
canonicalId: "targets/local/overview"
canonicalSha256: "5dce1d8c754fe0a2"
---

# Tổng quan mục tiêu cục bộ {#local-target-overview}

Mục tiêu cục bộ (local target) chạy lệnh trực tiếp trên máy đang thực thi script, thông qua API `node:child_process` được hỗ trợ bởi Node, Bun và Deno. Đây là mục tiêu mặc định — không cần cấu hình nào để sử dụng nó.

```typescript
import { $ } from '@xec-sh/core';

const greeting = await $`echo "Hello, World!"`.text();
console.log(greeting); // "Hello, World!"
```

## Cấu hình mục tiêu {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash   # optional: path to a shell binary, or false to skip the shell
    env:
      NODE_ENV: development
    cwd: /project
```

Mọi trường đều là tùy chọn; `local` cũng chấp nhận `timeout`, `encoding`, `maxBuffer` và `throwOnNonZeroExit`. `shell` nhận giá trị boolean hoặc đường dẫn tới một tệp thực thi duy nhất — nó không thể mang thêm đối số phụ (xem [Cấu hình Shell](./shell-config.md)).

## Mô hình thực thi {#execution-model}

`LocalAdapter` sử dụng một bản triển khai tiến trình duy nhất trên Node, Bun và Deno. Chọn runtime bằng cách khởi chạy script với tệp thực thi tương ứng. Xec 0.12 loại bỏ `preferBun` và `forceImplementation`; nhánh triển khai riêng cho Bun trước đây không thực hiện đầy đủ quy ước về hủy bỏ và đầu ra.

Các tùy chọn cấp hệ điều hành được cấu hình khi tạo engine:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,
      gid: 1000,
      killSignal: 'SIGTERM',
      forceKillAfterDelay: 1000,
    },
  },
});
```

`uid` và `gid` áp dụng trên Unix. Việc hủy bỏ, chấm dứt cây tiến trình, giới hạn đầu ra và hoàn tất sử dụng cùng một vòng đời trên mọi runtime được hỗ trợ. Một thao tác hủy cục bộ hoàn tất sẽ báo cáo `aborted: true`, độc lập với mã thoát hoặc tín hiệu gốc.

## Biến môi trường {#environment-variables}

Các lệnh kế thừa `process.env`; bất cứ thứ gì được truyền qua `env` sẽ được phủ lên trên theo từng khóa — không có cách nào chạy một lệnh với môi trường hoàn toàn trống.

```typescript
await $`echo $HOME`; // current HOME

await $.env({ NODE_ENV: 'production' })`npm run build`; // persists on the returned engine

await $.with({ env: { DEBUG: 'app:*' } })`node app.js`; // this command only
```

## Thư mục làm việc {#working-directory}

```typescript
$.pwd();                       // directory the engine currently uses
const proj = $.cd('/project'); // returns a new engine rooted there
await proj`npm install`;

await $`pwd`.cwd('/tmp'); // override for a single command -> /tmp

import { within } from '@xec-sh/core';
await within('/project', async () => {
  await $`npm install`;
  await $`npm test`;
}); // reverts afterward
```

## Đọc đầu ra {#reading-output}

```typescript
const result = await $`ls -la`;
result.stdout;  // string
result.stderr;  // string
result.stdall;  // stdout and stderr merged in the order they arrived
result.exitCode;
result.ok;      // exitCode === 0 && no signal
```

Các trình đọc tiện lợi có sẵn trực tiếp trên lệnh đang chờ xử lý:

```typescript
await $`echo hi`.text();          // trimmed stdout
await $`echo '{"a":1}'`.json();
await $`printf 'a\nb\n'`.lines(); // ['a', 'b']
```

Đầu ra nhị phân cần gọi `.buffer()` trên kết quả đã await, phương thức này trả về chính xác các byte đã ghi thay vì một chuỗi được mã hóa lại:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

Truyền luồng một lệnh chạy dài từng dòng ngay khi nó đang chạy:

```typescript
for await (const line of $`tail -f app.log`) {
  console.log(line);
}
```

Chuyển hướng ống dẫn tới một lệnh khác hoặc tới một luồng:

```typescript
await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`npm install`.pipe(process.stdout);

import { createWriteStream } from 'node:fs';
await $`echo content`.pipe(createWriteStream('output.txt'));
```

Cung cấp đầu vào:

```typescript
await $.with({ stdin: 'hello\n' })`cat`;

import { createReadStream } from 'node:fs';
await $.with({ stdin: createReadStream('input.txt') })`wc -l`;
```

## Truy cập tiến trình trực tiếp {#live-process-access}

`` $`cmd` `` mang tính lười (lazy) — không có gì chạy cho đến khi nó được await, khởi chạy, hoặc một trong các trình truy cập trực tiếp bên dưới được đọc.

```typescript
const p = $`sleep 100`;
p.start(); // begins running, without awaiting

const handle = await p.spawned; // resolves once the process exists
p.pid;     // process id (starts the command if it hasn't already)
p.child;   // ProcessHandle: pid, stdin, stdout, stderr, kill()

p.stdin.write('input\n'); // writable immediately; buffered until the process exists
p.stdin.end();

p.kill('SIGTERM'); // signals the whole process tree, not just the direct child
await p.nothrow();
```

Trên POSIX, mặc định một lệnh chạy trong nhóm tiến trình riêng của nó (`detached: true` trừ khi bị ghi đè), và `.kill()` gửi tín hiệu tới nhóm đó cùng mọi tiến trình hậu duệ đã thoát ra ngoài nhóm — một lớp bọc shell như `sh -c 'node server.js'` không thể để lại tiến trình mồ côi cho những gì nó đã khởi chạy.

## Thời gian chờ {#timeouts}

```typescript
await $`npm install`.timeout(60000);
await $`npm install`.timeout('60s');
```

Các lệnh hết thời gian chờ sau 30 giây theo mặc định. Khi hết thời gian chờ, lệnh từ chối với `TimeoutError` và kết thúc cây tiến trình bằng `killSignal` của adapter (mặc định là `SIGTERM`, được thiết lập khi khởi tạo như minh họa ở trên).

## Lỗi {#errors}

Mã thoát khác không sẽ mặc định ném `CommandError` (`exitCode`, `signal`, `stdout`, `stderr`, `command`, `duration`). Tắt hành vi này cho từng lệnh với `.nothrow()`:

```typescript
const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

Xem [Xử lý sự cố](./troubleshooting.md) để biết ý nghĩa mã thoát và các lỗi phổ biến.

## Tài liệu liên quan {#related-documentation}

- [Cấu hình Shell](./shell-config.md) - chọn shell, thoát ký tự, phương ngữ shell
- [Xử lý sự cố cục bộ](./troubleshooting.md) - các vấn đề thường gặp và giải pháp
- [Execution Engine](../../core/execution-engine/overview.md) - kiến trúc thực thi cốt lõi
- [API Local Adapter](../../core/execution-engine/adapters/local-adapter.md) - tài liệu tham chiếu API
