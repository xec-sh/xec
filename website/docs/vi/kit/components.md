---
title: "Thành phần giao diện"
description: "Đầu ra nhật ký, ghi chú, khung hộp, vòng xoay, thanh tiến trình và trình chạy tác vụ"
slug: "/vi/docs/kit/components"
locale: "vi"
canonicalId: "kit/components"
canonicalSha256: "705830610748e213"
---

# Thành phần giao diện {#components}

Các thành phần đầu ra chia sẻ chung phong cách thẩm mỹ của prompt: thanh dẫn hướng bên trái, biểu tượng theo chủ đề, dùng Unicode kèm phương án dự phòng ASCII.

## log {#log}

Đầu ra một dòng được phân cấp độ.

```typescript
import { log } from '@xec-sh/kit';

log.info('Processing...');
log.success('Complete');
log.warn('Caution');
log.error('Failed');
log.step('Step 1');
log.message('Plain line');
```

Mỗi cấp độ lấy biểu tượng từ chủ đề tương ứng (các vai trò `info`, `success`, `warning`, `error`).

## intro / outro / cancel {#intro--outro--cancel}

Mở và đóng một luồng prompt:

```typescript
import { intro, outro, cancel } from '@xec-sh/kit';

intro('create-app');       // title at the top of the flow
// ... prompts ...
outro('Done');             // closing line
// or, on cancellation:
cancel('Operation cancelled.');
```

## note / box {#note--box}

Các khối thông báo có viền. Cả hai đều nhận `(message, title?, opts?)`:

```typescript
import { note, box } from '@xec-sh/kit';

note('Remember to commit', 'Reminder');   // rounded, fits content
box('Boxed content', 'Title');            // full-width box
```

## spinner {#spinner}

```typescript
import { spinner } from '@xec-sh/kit';

const s = spinner();
s.start('Loading...');
// ... work ...
s.stop('Done');
```

Đối tượng kết quả gồm: `start(msg)`, `stop(msg)`, `error(msg)`, `cancel(msg)`, `message(msg)` để cập nhật văn bản giữa chừng, `clear()`, và `isCancelled`.

Tùy chọn:

```typescript
import { spinner } from '@xec-sh/kit';

const controller = new AbortController();
spinner({
  signal: controller.signal,
  enabled: !process.argv.includes('--json'),
  output: process.stderr,
  style: 'circle',        // braille (default) | circle | dots | line | arrow | binary | moon
  indicator: 'timer',     // 'dots' (default) animates dots; 'timer' shows elapsed time
  cancelMessage: 'Stopped',
  errorMessage: 'Failed',
  onCancel: () => controller.abort(),
});
```

`enabled: false` vô hiệu hóa việc kết xuất, bộ hẹn giờ, luồng nhập và trình lắng nghe tiến trình trong khi vẫn giữ nguyên các phương thức của bộ chỉ báo. Dùng tùy chọn này cho các lệnh ở chế độ im lặng hoặc xuất dữ liệu máy.

Hoạt ảnh tùy chỉnh truyền trực tiếp `frames: string[]` và `delay: number`. Đầu ra dạng pipe và CI sử dụng kiểu tiến trình chỉ nối thêm (append-only) kèm nhịp báo định kỳ. `accessible: true` cũng chọn văn bản thuần chỉ nối thêm cho terminal. Truyền `input`, `output` và `signal` để kết nối bộ chỉ báo với thao tác sở hữu nó. `stop` báo thành công, `error` báo thất bại, và `cancel` báo hủy bỏ. Mỗi trạng thái hoàn tất sẽ khôi phục terminal và gỡ bỏ các trình lắng nghe của nó.

## progress {#progress}

Một thanh tiến trình có vòng đời giống spinner cộng thêm `advance`:

```typescript
import { progress } from '@xec-sh/kit';

const bar = progress({ max: 100, size: 40, style: 'heavy' });  // light | heavy | block
bar.start('Downloading');
bar.advance(30);                  // +30 of max
bar.advance(20, 'Still going');   // step and new message
bar.stop('Downloaded');
```

## tasks {#tasks}

Chạy một danh sách các hàm, mỗi hàm hiển thị sau một spinner riêng:

```typescript
import { tasks } from '@xec-sh/kit';

await tasks([
  {
    title: 'Installing dependencies',
    task: async (message) => {
      // message('...') updates the spinner line
      await $`pnpm install --frozen-lockfile`.quiet();
      return 'Installed';          // becomes the completion message
    },
  },
  {
    title: 'Optional verification',
    enabled: false,
    task: async () => { await $`pnpm typecheck`.quiet(); },
  },
]);
```

## taskLog {#tasklog}

Một khối nhật ký trực tiếp bên dưới tiêu đề và tự thu gọn khi tác vụ hoàn tất — đầu ra được hiển thị trong lúc chạy, phần tóm tắt được giữ lại khi xong:

```typescript
import { taskLog } from '@xec-sh/kit';

const t = taskLog({ title: 'Running tests', limit: 10 });  // show last 10 lines
t.message('test one passed');
t.message('test two passed');
t.success('Tests passed');       // collapses the log; pass { showLog: true } to keep it
// t.error('Tests failed');      // failure keeps the log visible by default
```

Trong môi trường CI, pipe hoặc chế độ trợ năng, từng thông báo được phát ra ngay lập tức và khi hoàn tất sẽ thêm kết quả một lần. `limit` giới hạn vùng hiển thị (viewport) trực tiếp trên terminal. `retainLog` giữ lại các dòng viewport cũ hơn cho báo cáo terminal cuối cùng.

```typescript
import { taskLog } from '@xec-sh/kit';

const task = taskLog({ title: 'Build', output: process.stderr });
const compile = task.group('TypeScript');
compile.message('Compil', { raw: true });
compile.message('ed 12 modules\n', { raw: true });
compile.success('Types checked');
task.success('Build complete');
```

Các mảnh dữ liệu thô được nối lại trong nhóm của chúng. Các lệnh điều khiển terminal trong tiêu đề và dữ liệu bị loại bỏ trong khi định dạng hiển thị vẫn được giữ lại. Đầu ra ở chế độ trợ năng sẽ lược bỏ luôn cả định dạng màu sắc/kiểu chữ.

## stream {#stream}

Ghi một async iterable ra terminal dưới dạng đầu ra mang phong cách prompt — hữu ích để dẫn đầu ra của tiến trình đi qua giao diện của kit:

```typescript
import { stream } from '@xec-sh/kit';

async function* lines() {
  yield 'Build started\n';
  yield 'Build finished\n';
}

await stream.info(lines(), { output: process.stderr, withGuide: false, spacing: 0 });
```

`stream.message`, `info`, `success`, `step`, `warn`/`warning` và `error` chấp nhận cùng các tùy chọn về đầu ra, thanh dẫn hướng, giãn cách và trợ năng như `log`. Mỗi chunk là một đoạn văn bản, vì vậy hãy tự kèm ký tự xuống dòng ở nơi muốn ngắt dòng mới. Đầu ra cũng tự động ngắt dòng theo chiều rộng của đích xuất trong khi vẫn bảo toàn các ký tự cụm Unicode (grapheme) và định dạng bị chia cắt qua các chunk.

Promise trả về sẽ chờ các thao tác ghi ra đích hoàn tất và từ chối (reject) khi nguồn hoặc đích gặp lỗi. Thoát sớm sẽ đóng iterator nguồn. Trạng thái hủy được kiểm tra giữa các chunk đầu vào, vì vậy hãy truyền cùng `AbortSignal` cho các bộ sinh dữ liệu có thể phải chờ I/O. Các chuỗi điều khiển (control-string) trong payload được loại bỏ tăng dần với bộ nhớ có giới hạn.

## Xem thêm {#see-also}

- [Prompts](./prompts.md)
- [Bảng](./table.md)
- [Màu sắc & Chủ đề](./theming.md)
