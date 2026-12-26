---
sidebar_position: 3
title: "Khắc phục sự cố Target Local"
description: "Các lỗi thường gặp và cách xử lý khi thực thi lệnh cục bộ"
slug: "/vi/docs/targets/local/troubleshooting"
locale: "vi"
canonicalId: "targets/local/troubleshooting"
canonicalSha256: "be030a803a13e634"
---

# Khắc phục sự cố Target Local {#local-target-troubleshooting}

## Không tìm thấy lệnh (Command not found) {#command-not-found}

Với shell mặc định (`shell: true`), một lệnh bị thiếu sẽ không ném ra ngoại lệ JavaScript ngay — shell vẫn chạy, không tìm thấy lệnh và thoát với mã 127:

```typescript
import { CommandError } from '@xec-sh/core';

try {
  await $`does-not-exist`;
} catch (error) {
  if (error instanceof CommandError) {
    error.exitCode; // 127
    error.stderr;   // "...: does-not-exist: command not found" (wording varies by shell)
    error.message;  // already includes "127 (command not found)"
  }
}
```

`CommandError` tra cứu các mã thoát phổ biến và gắn thêm ý nghĩa của chúng vào thông báo lỗi, nên bạn không cần tự tạo bảng tra cứu cho các mã thường gặp (127, 126, 137, 139, ...; danh sách đầy đủ nằm ở [bên dưới](#exit-codes)).

```typescript
const path = await $.which('command-name');       // null if not found
await $.env({ PATH: `/usr/local/bin:${process.env.PATH}` })`command-name`;
await $`/usr/local/bin/command-name`;              // full path
```

Trên macOS, các tệp nhị phân Homebrew dưới `/opt/homebrew/bin` là trường hợp thường gặp của vấn đề này nếu thư mục đó chưa nằm sẵn trong `PATH`. Một script tải về cũng có thể cần gỡ bỏ thuộc tính cách ly (quarantine) trước khi có thể thực thi: `` await $`xattr -d com.apple.quarantine ./script.sh` ``.

## Từ chối quyền truy cập (Permission denied) {#permission-denied}

Mã thoát 126 nghĩa là tệp có tồn tại nhưng không có quyền thực thi:

```typescript
await $`chmod +x ./script.sh`;
await $`./script.sh`;

// Or invoke the interpreter directly, which doesn't need +x
await $`bash script.sh`;
```

## Thư mục làm việc không tồn tại {#working-directory-does-not-exist}

```typescript
import { existsSync, mkdirSync } from 'node:fs';

if (!existsSync('/project')) mkdirSync('/project', { recursive: true });
await $.cd('/project')`npm install`;
```

Một `cwd` không tồn tại chỉ thất bại tại thời điểm tiến trình được khởi tạo (spawn), chứ không phải trước đó — lỗi hiển thị dưới dạng khởi tạo tiến trình thất bại thay vì một lỗi riêng biệt kiểu "thư mục không hợp lệ".

## Lỗi cú pháp Shell {#shell-syntax-errors}

Cú pháp riêng của Bash (`[[ ]]`, mảng) sẽ lỗi khi chạy dưới `/bin/sh`. Xem [Tính khả chuyển](./shell-config.md#portability) để biết các cách viết tương đương an toàn theo chuẩn POSIX.

## Biến môi trường {#environment-variables}

Các lệnh luôn kế thừa `process.env`; `env` phủ thêm các khóa bổ sung lên trên nó — không có cách nào để khởi chạy một lệnh với môi trường hoàn toàn trống rỗng.

```typescript
await $`echo $HOME`;                            // inherited
await $.env({ MY_VAR: 'value' })`echo $MY_VAR`;  // added
```

Nếu một biến bạn mong đợi không được thiết lập, hãy kiểm tra xem nó có bị ghi đè hay mất đi khi shell khởi động hay không — xem [Tệp khởi động](./shell-config.md#startup-files).

## Bộ đệm và bảng mã {#buffer-and-encoding}

Thiết lập `maxBuffer` ở phạm vi toàn tiến trình, hoặc trên một engine dẫn xuất cho các lệnh cần giới hạn dung lượng khác:

```typescript
import { $, configure } from '@xec-sh/core';

configure({ maxBuffer: 100 * 1024 * 1024 });   // every command after this

const generous = $.with({ maxBuffer: 500 * 1024 * 1024 });
await generous`pg_dump mydb`;                   // only this one
```

`encoding` vẫn ở cấp độ engine: hãy thiết lập nó thông qua `configure()`.

Vượt quá `maxBuffer` (mặc định 10MB) sẽ buộc dừng tiến trình và từ chối (reject) với `MaxBufferExceededError`, mang theo toàn bộ dữ liệu đã thu thập được trước thời điểm bị ngắt:

```typescript
import { MaxBufferExceededError } from '@xec-sh/core';

try {
  await $`cat huge-file`;
} catch (error) {
  if (error instanceof MaxBufferExceededError) {
    error.limit;          // bytes
    error.partialStdout;  // output collected before the kill
  }
}
```

`result.stdout` luôn là văn bản đã giải mã, điều này làm mất dữ liệu đối với các byte nhị phân tùy ý. Đối với đầu ra nhị phân, hãy đọc `.buffer()` trên kết quả đã await — nó trả về chính xác từng byte đã được ghi ra:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

## Thời gian chờ (Timeouts) {#timeouts}

Các lệnh mặc định hết hạn sau 30 giây:

```typescript
await $`slow-command`.timeout(0);      // disable
await $`slow-command`.timeout('5m');   // duration string
await $`slow-command`.timeout(300000); // same, in milliseconds

import { TimeoutError } from '@xec-sh/core';

try {
  await $`potentially-slow-command`.timeout(5000);
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
}
```

Khi hết thời gian chờ, toàn bộ cây tiến trình sẽ bị dừng (xem bên dưới) bằng `killSignal` của adapter — được cấu hình một lần khi khởi tạo engine (mặc định là `SIGTERM`), chứ không phải tham số thứ hai truyền vào `.timeout(duration, signal)`, vốn không được thực thi cục bộ tham chiếu tới.

## Dừng một lệnh và các tiến trình con của nó {#killing-a-command-and-its-children}

Theo mặc định, các lệnh cục bộ chạy trong nhóm tiến trình (process group) riêng của chúng. `.kill()` — dù được gọi trực tiếp, qua timeout, hay qua tràn `maxBuffer` — sẽ gửi tín hiệu tới toàn bộ nhóm đó cộng với mọi tiến trình con cháu đã thoát ra khỏi nhóm, nhờ vậy một lớp bọc shell (`sh -c 'node server.js'`) không thể để lại tiến trình mồ côi:

```typescript
const p = $`long-running-build`;
process.on('SIGINT', () => p.kill('SIGTERM'));
```

## Mã thoát {#exit-codes}

`CommandError.exitCode` là mã thoát thô; thông báo lỗi đã giải thích sẵn các mã phổ biến:

| Mã | Ý nghĩa |
|------|---------|
| 2 | dùng sai lệnh tích hợp của shell |
| 126 | tìm thấy nhưng không thể thực thi |
| 127 | không tìm thấy lệnh |
| 130 | SIGINT (Ctrl-C) |
| 134 | SIGABRT |
| 137 | SIGKILL, thường do bị OOM kill |
| 139 | lỗi phân đoạn bộ nhớ (segmentation fault) |
| 141 | SIGPIPE, bên đọc đã đóng sớm |
| 143 | SIGTERM |

## Các loại lỗi {#error-types}

| Lớp | Được ném ra khi |
|-------|-------------|
| `CommandError` | mã thoát khác 0 — có `.exitCode`, `.signal`, `.stdout`, `.stderr`, `.command`, `.duration` |
| `TimeoutError` | `.timeout()` đã hết hạn |
| `MaxBufferExceededError` | stdout/stderr vượt quá `maxBuffer` |
| `AdapterError` | hoàn toàn không thể khởi tạo tiến trình (`cwd` sai, đường dẫn shell sai, ...) |

Tất cả chúng đều kế thừa từ `ExecutionError`, mang một thuộc tính `.kind` ổn định (ví dụ `'command-failed'`, `'timeout'`) để rẽ nhánh xử lý mà không phụ thuộc vào câu chữ của thông báo lỗi, cùng một cờ `.recoverable`.

```typescript
import { CommandError, TimeoutError } from '@xec-sh/core';

try {
  await $`deploy.sh`;
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
  else if (error instanceof CommandError) { /* ... */ }
  else throw error;
}
```

Bỏ qua hoàn toàn việc ném ngoại lệ với `.nothrow()`:

```typescript
const result = await $`deploy.sh`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## Gỡ lỗi một lệnh {#debugging-a-command}

In lại từng lệnh khi nó chạy:

```typescript
$.verbose = true; // writes "$ <command>" to stderr, credentials masked
```

`result.stdall` trả về stdout và stderr được gộp lại theo đúng thứ tự chúng thực tế xuất hiện — hữu ích khi cần biết bước nào đã ghi ra dòng nào, điều mà các chuỗi `stdout`/`stderr` tách riêng bị mất đi:

```typescript
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

Lắng nghe các sự kiện vòng đời của lệnh, ví dụ để ghi log mọi thứ mà một script chạy:

```typescript
$.on('command:start', ({ command, cwd }) => console.log('>', command, cwd));
$.on('command:complete', ({ command, exitCode, duration }) =>
  console.log('<', command, exitCode, `${duration}ms`));
$.on('command:error', ({ command, error }) => console.error('!', command, error));
```

Thông báo lỗi của một lệnh thất bại đã ghi sẵn vị trí nó được gọi (`at file.ts:42`), nên không cần tự xây dựng bộ theo dõi call-stack riêng.

Đối với lệnh bạn cần theo dõi trong lúc nó đang chạy thay vì sau khi nó kết thúc, hãy xem [truy cập tiến trình trực tiếp](./overview.md#live-process-access) — `.spawned`, `.child` và `.pid` cung cấp luồng stdout/stderr thực và pid mà không cần chờ hoàn tất.

## Tài liệu liên quan {#related-documentation}

- [Tổng quan về Local](./overview.md) - kiến thức cơ bản về thực thi cục bộ
- [Cấu hình Shell](./shell-config.md) - thiết lập shell và quy tắc thoát ký tự
- [Xử lý lỗi](../../scripting/patterns/error-handling.md) - các mẫu xử lý lỗi
- [Hướng dẫn gỡ lỗi](../../guides/development/debugging.md) - gỡ lỗi nâng cao
