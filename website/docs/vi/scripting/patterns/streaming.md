---
title: "Các mẫu xử lý luồng (Streaming)"
description: "Đầu ra trực tiếp, điều tiết luồng, hủy bỏ và xử lý có giới hạn thông qua Xec"
slug: "/vi/docs/scripting/patterns/streaming"
locale: "vi"
canonicalId: "scripting/patterns/streaming"
canonicalSha256: "3ff4e95adc5648bd"
---

# Các mẫu xử lý luồng {#stream-processing-patterns}

Xec quản lý việc thực thi và hủy bỏ lệnh. Đầu ra của nó kết nối với các luồng Node và trình lặp bất đồng bộ (async iterator) để xử lý từng phần tăng dần.

## Cách `.pipe()` thực sự hoạt động {#how-pipe-actually-behaves}

`ProcessPromise.pipe()` chờ một lệnh hoàn tất rồi chuyển tiếp đầu ra đã thu thập của nó. Hãy cấu hình lệnh trước khi gọi phương thức này.

```typescript
import { $ } from '@xec-sh/core';

await $`git status --short`.timeout('10s').pipe(process.stdout);
```

Để nhận đầu ra trực tiếp, hãy cấu hình `.stdout()` và `.stderr()`, tiêu thụ trình lặp bất đồng bộ của lệnh, hoặc truy cập các luồng có thể đọc thông qua `await command.spawned`. Sử dụng thời hạn thực thi hoặc `AbortSignal` cho các lệnh theo dõi nhật ký vô thời hạn.

## Truyền luồng đầu ra cơ bản {#basic-output-streaming}

### Truyền luồng ra Console {#streaming-to-console}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(process.stdout)
  .stderr(process.stderr)
  .timeout('5m');
```

Lệnh hoàn thành sau khi tiến trình kết thúc và đầu ra đã được truyền xong. Mã thoát khác 0 sẽ làm lệnh bị reject. Các luồng đầu ra toàn cục vẫn được giữ mở.

### Truyền luồng ra tệp tin {#streaming-to-files}

```typescript
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(createWriteStream('build.log', { flags: 'a' }))
  .stderr(process.stderr)
  .timeout('5m');
```

Bộ điều hợp cục bộ kết thúc đích ghi tệp đã cung cấp và chờ quá trình ghi hoàn tất. Hãy cấp cho các lệnh chạy đồng thời những đích ghi riêng biệt hoặc dùng một chủ thể điều phối tường minh để tuần tự hóa lượt ghi của chúng.

## Xử lý nhật ký theo thời gian thực {#real-time-log-processing}

### Phân tích và lọc nhật ký {#log-parsing-and-filtering}

```typescript
import { $ } from '@xec-sh/core';

const command = $`journalctl --user -u worker -o json -f`
  .signal(AbortSignal.timeout(60_000));
for await (const line of command) {
  const event: unknown = JSON.parse(line);
  if (typeof event === 'object' && event !== null && 'MESSAGE' in event) {
    console.log(event.MESSAGE);
  }
}
```

Trình lặp bảo toàn các ký tự UTF-8 và ranh giới dòng hoàn chỉnh xuyên suốt các đoạn dữ liệu. Lỗi phân tích JSON sẽ được lan truyền ra ngoài. Việc thoát khỏi vòng lặp sẽ hủy lệnh và chờ tiến trình đó kết thúc hoàn toàn.

### Tổng hợp nhật ký từ nhiều nguồn {#multi-source-log-aggregation}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const signal = AbortSignal.timeout(30_000);
const readers = hosts.map(async host => {
  for await (const line of $.ssh(`deploy@${host}`)`journalctl --user -n 100`.signal(signal)) {
    console.log(JSON.stringify({ host, receivedAt: new Date().toISOString(), line }));
  }
});
const outcomes = await Promise.allSettled(readers);
const failures = outcomes.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
if (failures.length) throw new AggregateError(failures, 'Log collection failed');
```

Mỗi nguồn vẫn giữ nguyên thứ tự của riêng mình. Hãy ghi nhận dấu thời gian tại nguồn song song với dấu thời gian lúc tiếp nhận khi tái dựng lại các sự kiện trên nhiều máy khác nhau.

## Chuyển đổi luồng {#stream-transformation}

### Đường ống chuyển đổi dữ liệu {#data-transformation-pipeline}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

const command = $`git log --format=%s -100`.timeout('10s');
await pipeline(
  Readable.from(command),
  async function* (lines) {
    for await (const line of lines) yield `[commit] ${String(line)}\n`;
  },
  createWriteStream('commits.log'),
);
```

Hàm `pipeline` của Node lan truyền lỗi từ đích ghi và đóng các đầu vào của nó. Trình lặp của Xec giữ vòng đời tiến trình liên kết gắn chặt với đường ống đó.

### Xử lý luồng JSON {#json-stream-processing}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await pipeline(
  Readable.from($`journalctl --user -o json -n 100`.timeout('10s')),
  async function* (lines) {
    for await (const line of lines) {
      const event: unknown = JSON.parse(String(line));
      yield JSON.stringify({ receivedAt: new Date().toISOString(), event }) + '\n';
    }
  },
  createWriteStream('events.ndjson'),
);
```

Hãy xác thực từng bản ghi đã giải mã dựa trên lược đồ của ứng dụng trước khi sử dụng các trường của nó. Báo cáo dữ liệu đầu vào sai định dạng kèm theo nguồn và vị trí của nó.

## Giám sát tiến độ {#progress-monitoring}

### Luồng tiến độ {#progress-stream}

```typescript
import { $ } from '@xec-sh/core';
import { spinner } from '@xec-sh/kit';

const activity = spinner();
let bytes = 0;
activity.start('Building');
try {
  await $`pnpm build`.timeout('5m').stdout(chunk => {
    bytes += Buffer.byteLength(chunk);
    activity.message(`Building · ${bytes} output bytes`);
  });
  activity.stop('Build complete');
} catch (error) {
  activity.error('Build failed');
  throw error;
}
```

Chỉ hiển thị phần trăm khi phía sản xuất cung cấp một giá trị tổng có ý nghĩa. Số byte đầu ra phản ánh hoạt động thực tế quan sát được.

## Xử lý luồng song song {#parallel-stream-processing}

### Bộ xử lý đa luồng {#multi-stream-processor}

Đối với các lệnh độc lập, `$.parallel.settled()` cung cấp giới hạn đồng thời, khả năng hủy bỏ và kết quả cho từng lệnh được tiếp nhận. Đối với các phép biến đổi trên cùng một luồng, hãy await từng nhóm có giới hạn trước khi tiêu thụ nhóm tiếp theo. Bảo toàn thứ tự một cách tường minh khi thời điểm hoàn thành phép biến đổi có thể khác với thứ tự đầu vào.

## Đệm và gom lô {#buffering-and-batching}

### Bộ xử lý luồng theo lô {#batch-stream-processor}

```typescript
import { appendFile } from 'node:fs/promises';
import { $ } from '@xec-sh/core';

let batch: string[] = [];
for await (const line of $`git log --format=%H -1000`.timeout('30s')) {
  batch.push(line);
  if (batch.length === 100) {
    await appendFile('commits.txt', batch.join('\n') + '\n');
    batch = [];
  }
}
if (batch.length) await appendFile('commits.txt', batch.join('\n') + '\n');
```

Phía tiêu thụ chỉ giữ tối đa 100 dòng. Đối với các nguồn sản xuất không giới hạn, hãy giới hạn thêm độ dài dòng và lượng đầu ra lưu giữ. Tùy chọn `maxBuffer` của engine thực thi giới hạn lượng đầu ra lệnh được thu thập và báo lỗi khi tràn bộ đệm. Các đích ghi trực tiếp phù hợp cho các luồng byte vượt quá ngân sách lưu giữ đó.

## Xử lý lỗi trong luồng {#error-handling-in-streams}

### Đường ống luồng bền bỉ {#resilient-stream-pipeline}

Giữ lại cả kết quả của tiến trình lẫn mọi lỗi biến đổi. Thử lại một lượt đọc bằng một lệnh và đích ghi mới. Chỉ công bố tệp đã hoàn tất bằng thao tác đổi tên nguyên tử (atomic rename) sau khi cả phía sản xuất và phía ghi đều đã thành công. Một tệp đầu ra mới ghi dở cần giữ nguyên trạng thái chưa hoàn tất của nó.

## Ví dụ truyền luồng hoàn chỉnh {#complete-streaming-example}

Quá trình xuất dữ liệu hữu hạn này xác thực từng bản ghi nhật ký và chỉ công bố đầu ra sau khi toàn bộ luồng thành công.

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { $ } from '@xec-sh/core';

const directory = await mkdtemp(resolve('.log-export-'));
const temporary = join(directory, 'events.ndjson');
let lineNumber = 0;
try {
  await pipeline(
    Readable.from($`journalctl --user -o json -n 1000`.timeout('30s')),
    async function* (lines) {
      for await (const line of lines) {
        lineNumber++;
        const event: unknown = JSON.parse(String(line));
        if (typeof event !== 'object' || event === null || !('MESSAGE' in event)) {
          throw new Error(`Invalid journal event at line ${lineNumber}`);
        }
        yield JSON.stringify(event) + '\n';
      }
    },
    createWriteStream(temporary, { flags: 'wx', mode: 0o600 }),
  );
  await rename(temporary, resolve('events.ndjson'));
} finally {
  await rm(directory, { recursive: true, force: true });
}
```
