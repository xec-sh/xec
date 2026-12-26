---
title: "API Execution Engine"
description: "Tài liệu tham chiếu API cốt lõi của execution engine"
slug: "/vi/docs/api/execution-engine"
locale: "vi"
canonicalId: "api/execution-engine"
canonicalSha256: "582ba6f24a78bca2"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/core/process-context.ts
  - packages/core/src/adapters/base-adapter.ts
---

# API Execution Engine {#execution-engine-api}

## Tài liệu tham chiếu triển khai {#implementation-reference}

**Tệp nguồn:**
- `packages/core/src/core/execution-engine.ts` - Triển khai engine chính
- `packages/core/src/core/process-context.ts` - Khởi tạo và trạng thái ProcessPromise
- `packages/core/src/adapters/base-adapter.ts` - Giao diện adapter cơ sở (nội bộ — không xuất ra ngoài)

## Lớp: ExecutionEngine {#class-executionengine}

Execution engine chạy các lệnh thông qua các adapter local, SSH, Docker và Kubernetes. `$` là một engine có thể gọi trực tiếp. `new ExecutionEngine(config)` cung cấp `.run` dưới dạng template tag và `.execute()` cho các đối tượng lệnh. `createCallableEngine()` cung cấp cùng thực thể đó dưới dạng một tag có thể gọi được.

### Hàm tạo {#constructor}

```typescript
import { createCallableEngine, ExecutionEngine, type ExecutionEngineConfig } from '@xec-sh/core';

const config = {
  defaultCwd: process.cwd(),
  defaultTimeout: '30s',
  defaultEnv: { NODE_ENV: 'development' },
  captureCallSite: true,
  maxBuffer: 4 * 1024 * 1024,
} satisfies ExecutionEngineConfig;

const engine = createCallableEngine(new ExecutionEngine(config));
try {
  console.log(await engine`node --version`.text());
} finally {
  await engine.dispose();
}
```

Tham số thứ hai của hàm tạo cho phép một engine dẫn xuất tái sử dụng bản đồ adapter hiện có (và các pool kết nối đang hoạt động của chúng) thay vì tạo mới — đây là cách `.with()`, `.cd()`, `.env()` và các phương thức tương tự duy trì chi phí thấp và giữ kết nối SSH luôn mở xuyên suốt một chuỗi gọi.

### Cập nhật cấu hình {#configuration-updates}

Hàm tạo và `engine.config.set()` chấp nhận cùng các tên bí danh: `env` / `defaultEnv`, `cwd` / `defaultCwd`, `shell` / `defaultShell`, và `timeout` / `defaultTimeout`. Thời lượng được chuẩn hóa về mili giây. Khi cả hai cách viết cùng được cung cấp, giá trị `default*` sẽ được ưu tiên; các bản đồ biến môi trường được kết hợp với `defaultEnv` thắng khi trùng khóa.

`config.set()` xác thực toàn bộ bản cập nhật trước khi thay đổi trạng thái, gộp các khóa môi trường và giữ nguyên đối tượng của bên gọi. `config.get()` trả về bản chụp dữ liệu cấu hình thuần túy. Các lệnh tiếp theo nhận các giá trị mặc định đã phân giải riêng của chúng, bao gồm `encoding`, `maxBuffer` và chính sách mã thoát khác không. Một lệnh đang chạy vẫn giữ nguyên bản chụp ban đầu, và các engine dẫn xuất giữ lại các giá trị mặc định riêng trong khi vẫn dùng chung kết nối.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ timeout: '30s', env: { APP_ENV: 'development' } });
try {
  engine.config.set({ timeout: '10s', encoding: 'utf8', maxBuffer: 1024 * 1024 });
  const result = await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

Cấu hình adapter được cố định khi engine được khởi tạo. `config.set({ adapters: ... })` sẽ từ chối trước khi áp dụng bất kỳ phần nào của bản cập nhật. Hãy tạo một engine với các thiết lập adapter cần thiết để thay đổi pool kết nối, danh tính cụm hoặc chính sách truyền tải; `config.set()` không âm thầm cấu hình lại các kết nối dùng chung. Các thiết lập cho từng lệnh vẫn khả dụng thông qua `.with()` và `execute()`.

### Tải trọng API chính xác {#exact-api-payloads}

Đầu ra được thu thập mặc định bị che giấu thông tin nhạy cảm (redacted). Đối với dữ liệu API có cấu trúc, hãy sử dụng bản chụp `redactOutput: false` cho từng lệnh. Điều này bảo toàn chính xác `stdout`, `stderr`, `stdall` và JSON đã giải mã. Các đối tượng lỗi, sự kiện chẩn đoán và thông báo tiến trình vẫn giữ việc che giấu thông tin xác thực. Engine cha giữ nguyên các giá trị mặc định hiện có của nó. Các luồng tiến trình gốc và các đích có thể ghi do bên gọi cung cấp vẫn mang nguyên các byte gốc của chúng.

```typescript
import { $ } from '@xec-sh/core';

const response = await $.with({ redactOutput: false })`docker inspect my-app`;
const containers = response.json<unknown[]>();
console.log(containers.length);
```

Việc che giấu là một phép biến đổi phục vụ chẩn đoán, không phải trình xác thực lược đồ. Ví dụ, một trường JSON có tên `token` có thể là thông tin xác thực hoặc dữ liệu ứng dụng; Xec không thể suy luận ý nghĩa của nó. Hãy dùng chế độ tải trọng chính xác cho các quyết định máy móc, xác thực giá trị đã giải mã tại ranh giới API của bạn, và chỉ ghi nhật ký những trường cần thiết cho việc chẩn đoán. Không in toàn bộ kết quả kiểm tra Docker chưa che giấu: nó có thể chứa thông tin xác thực trong biến môi trường.

### Phương thức {#methods}

#### execute() {#execute}

Chạy trực tiếp một đối tượng `Command` đã được chỉ định đầy đủ — điểm vào cấp thấp nhất, và là phương thức mà mọi phương thức thực thi khác cuối cùng đều gọi đến.

`execute(command: Command): Promise<ExecutionResult>`

**Tham số:**
- `command` - Một đối tượng `Command` (xem [Types](./types.md)). Tối thiểu cần có `command: string`.

**Giá trị trả về:** `Promise<ExecutionResult>` — một promise thuần túy, không phải `ProcessPromise`. Ở đây không có chuỗi `.nothrow()`/`.pipe()`/`.timeout()`; những phương thức đó thuộc về dạng tagged-template và `.exec()` bên dưới.

**Ví dụ:**
```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
const result = await engine.execute({ command: 'ls -la' });
console.log(result.stdout);
```

Truyền một chuỗi trần thay vì đối tượng `Command` sẽ không hoạt động — adapter đọc `command.command`, giá trị này là `undefined` đối với chuỗi, và lệnh gọi sẽ thất bại. Đối với lệnh bạn đã có sẵn dưới dạng chuỗi, hãy dùng `$.exec(command, options)` để thay thế, phương thức này trả về một `ProcessPromise` đầy đủ:

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec('ls -la').nothrow();
```

#### ssh() {#ssh}

Nhắm tới một máy chủ SSH. Trả về một `SSHExecutionContext`, chứ không phải một `ExecutionEngine` thuần túy — ngoài toàn bộ bề mặt engine bên dưới, nó còn mang các thành viên chỉ dành riêng cho SSH (`.tunnel()`, `.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()`).

`ssh(target: string | Omit<SSHAdapterOptions, 'type'>): SSHExecutionContext`

**Tham số:**
- `target` - Cú pháp rút gọn `[user@]host[:port]`, hoặc một đối tượng tùy chọn (lưu ý trường là `username`, không phải `user`)

**Giá trị trả về:** `SSHExecutionContext`

**Ví dụ:**
```typescript
import { $ as engine } from '@xec-sh/core';

const sshEngine = engine.ssh('deploy@server.example.com');
await sshEngine`uptime`;

// With detailed target
const sshEngine2 = engine.ssh({
  host: 'server.example.com',
  username: 'deploy',
  port: 2222,
  privateKey: '/path/to/key'
});
```

#### docker() {#docker}

Nhắm tới một container Docker, hoặc thao tác qua fluent API.

`docker(container: string): ExecutionEngine;`

`docker(options: Omit<DockerAdapterOptions, 'type'>): ExecutionEngine;`

`docker(): DockerFluentAPI;`

**Tham số:**
- `container` - Tên/ID container, hoặc một đối tượng tùy chọn. Bỏ qua hoàn toàn để dùng fluent API (`.compose()`, `.network()`, `.volume()`, `.swarm()`, `.pull()`, `.ps()`, …).

**Giá trị trả về:** `ExecutionEngine` khi chỉ định container; `DockerFluentAPI` khi gọi không có đối số.

**Ví dụ:**
```typescript
import { $ as engine } from '@xec-sh/core';

const dockerEngine = engine.docker('my-app');
await dockerEngine`npm test`;

// With detailed target (field is `workdir`, not `workingDir`)
const dockerEngine2 = engine.docker({
  container: 'my-app',
  user: 'node',
  workdir: '/app'
});
```

#### k8s() {#k8s}

Nhắm tới một pod Kubernetes, hoặc chỉ định qua `.pod(name)`. Không có bí danh `kubernetes()` — `k8s()` là cách viết duy nhất.

`k8s(target?: string | Omit<KubernetesAdapterOptions, 'type'>): K8sExecutionContext`

**Tham số:**
- `target` - Cú pháp rút gọn `[namespace/]pod[:container]`, một đối tượng tùy chọn, hoặc bỏ qua để dựng mục tiêu theo dạng fluent qua `.pod(name)`

**Giá trị trả về:** `K8sExecutionContext`

**Ví dụ:**
```typescript
import { $ as engine } from '@xec-sh/core';

const k8sEngine = engine.k8s('app-pod');
await k8sEngine`ls /app`;

// With detailed target
const k8sEngine2 = engine.k8s({
  pod: 'app-pod',
  container: 'main',
  namespace: 'production',
  context: 'prod-cluster'
});

// Or reach a pod's extras (portForward, logs, copyTo/copyFrom) explicitly:
const pod = engine.k8s({ pod: 'app-pod', namespace: 'production', context: 'prod-cluster' }).pod('app-pod');
```

#### local() {#local}

Tạo một ngữ cảnh thực thi cục bộ.

`local(): ExecutionEngine`

**Giá trị trả về:** `ExecutionEngine` - Engine mới với ngữ cảnh cục bộ

**Ví dụ:**
```typescript
import { $ as engine } from '@xec-sh/core';

const localEngine = engine.local();
await localEngine`npm install`;
```

#### cd() {#cd}

Dẫn xuất một engine với thư mục làm việc mới. Phân giải `~` và các đường dẫn tương đối dựa trên đường dẫn hiện tại; không làm biến đổi `engine`.

`cd(path: string): ExecutionEngine`

**Tham số:**
- `path` - Đường dẫn thư mục: tuyệt đối, tương đối, hoặc bắt đầu bằng `~`

**Giá trị trả về:** `ExecutionEngine` - Engine mới với thư mục làm việc đã phân giải

**Ví dụ:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine.cd('/project')`npm run build`;
```

#### env() {#env}

Thiết lập các biến môi trường.

`env(variables: Record<string, string>): ExecutionEngine`

**Tham số:**
- `variables` - Đối tượng chứa các biến môi trường

**Giá trị trả về:** `ExecutionEngine` - Engine kèm các biến môi trường

**Ví dụ:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .env({ NODE_ENV: 'production' })`npm start`;
```

#### timeout() {#timeout}

Thiết lập thời gian chờ thực thi.

`timeout(duration: number | string): ExecutionEngine`

**Tham số:**
- `duration` - Số mili giây, hoặc chuỗi thời lượng như `'30s'`, `'5m'`

**Giá trị trả về:** `ExecutionEngine` - Engine kèm thời gian chờ

**Ví dụ:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .timeout('60s')`long-running-task`;
```

#### parallel {#parallel}

Chạy nhiều lệnh với giới hạn đồng thời. Đây là một **thuộc tính**, không phải phương thức gọi trực tiếp — `engine.parallel(...)` sẽ ném lỗi; thay vào đó hãy gọi một trong các phương thức của nó.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
type ParallelOptions = Parameters<typeof engine.parallel.settled>[1];
const options = { maxConcurrent: 2 } satisfies ParallelOptions;
const results = await engine.parallel.settled(['npm test', 'npm run lint'], options);
console.log(results.succeeded.length, results.failed.length);
```

| Phương thức | Kết quả |
| --- | --- |
| `all(commands, options?)` | Các kết quả thành công, từ chối nếu có lệnh thất bại |
| `settled(commands, options?)` | Kết quả được nhóm vào `succeeded` và `failed` |
| `race(commands)` | Lệnh hoàn tất đầu tiên |
| `map(items, fn, options?)` | Kết quả được nhóm từ các lệnh đã ánh xạ |
| `filter(items, fn, options?)` | Các phần tử có lệnh thực thi thành công |
| `some(commands, options?)` | Liệu có ít nhất một lệnh thành công hay không |
| `every(commands, options?)` | Liệu mọi lệnh đều thành công hay không |

`ParallelOptions.maxConcurrent` giới hạn số lượng lệnh chạy cùng lúc (không đặt nghĩa là không giới hạn). `ParallelResult` phân loại các lệnh vào `succeeded` và `failed` theo mã thoát — một lệnh dùng `.nothrow()` thoát với mã khác không sẽ nằm trong `failed` kèm theo một `ExecutionResult`, chứ không bị ném lỗi.

**Ví dụ:**
```typescript
import { $ as engine } from '@xec-sh/core';

const { succeeded, failed } = await engine.parallel.settled(
  ['npm test', 'npm run lint', 'npm run type-check'],
  { maxConcurrent: 2 }
);
```

Đối với trường hợp phổ biến là chạy một loạt lệnh trên engine `$` mặc định, hàm `parallel()` xuất độc lập sẽ ngắn gọn hơn:

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel(['npm test', 'npm run lint'], { maxConcurrent: 2 });
```

### Tra cứu tệp thực thi {#executable-lookup}

`await $.which(name)` trả về đường dẫn tệp thực thi đầu tiên trên mục tiêu đã chọn, hoặc `null` khi quá trình tra cứu xác nhận không tồn tại. `await $.isCommandAvailable(name)` sử dụng cùng quan sát đó và trả về giá trị boolean. Cả hai đều truyền tiếp việc hủy bỏ, hết thời gian chờ, lỗi xác thực và tình trạng truyền tải không khả dụng; một mục tiêu không khả dụng không phải là bằng chứng cho thấy lệnh của nó bị thiếu. Windows cục bộ dùng `where.exe`; các mục tiêu POSIX ghi nhận kết quả của `which` thông qua shell của chúng. Tên được truyền vào dưới dạng đối số nguyên văn trong cả hai trường hợp; một kết nối truyền tải từ xa bị lỗi không thể biến thành một tệp thực thi bị thiếu.

## API ProcessPromise {#processpromise-api}

Promise lười (lazy), có thể nối chuỗi được trả về bởi `` $`cmd` `` và `.exec()`. Không có gì chạy cho đến khi nó được await, lặp qua, hoặc một trong các thuộc tính/phương thức `.start()`/`.spawned`/`.child`/`.pid` được đọc.

### Thuộc tính {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
type ProcessHandle = Awaited<ProcessPromise['spawned']>;
```

`stdout`/`stderr` **không** phải là thuộc tính ở đây — chúng là các phương thức cấu hình (`.stdout(stream)`, xem bên dưới) để thiết lập nơi đầu ra đi tới. Để đọc các luồng trực tiếp của một lệnh đang chạy, hãy dùng `.child.stdout` / `.child.stderr`, hoặc await `.spawned` trước.

### Tải trọng API chính xác {#exact-api-payloads-1}

Sử dụng cùng [chính sách tải trọng theo từng lệnh](#exact-api-payloads) khi await một `ProcessPromise`. Kết quả đã phân giải của nó sở hữu các byte thu được; promise lười cấu hình việc thực thi và các đích luồng.

### Phương thức {#methods-1}

#### pipe() {#pipe}

Chuyển hướng đầu ra của lệnh sang nơi khác — một lệnh khác, một luồng, hoặc một hàm.

`pipe(target: PipeTarget, ...args: unknown[]): ProcessPromise`

`PipeTarget` chấp nhận template literal, chuỗi lệnh, đối tượng `Command`, một `ProcessPromise` khác, luồng `Transform` hoặc `Writable`, hàm xử lý từng dòng `(line: string) => void`, hoặc hàm có điều kiện `(result: ExecutionResult) => Command | string | null`.

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

await $`cat file.txt`.pipe($`grep pattern`);
await $`cat file.txt`.pipe(fs.createWriteStream('out.txt'));
```

#### nothrow() {#nothrow}

Không ném lỗi khi mã thoát khác không.

`nothrow(): ProcessPromise`

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.log('File does not exist');
}
```

#### quiet() {#quiet}

Ẩn đầu ra.

`quiet(): ProcessPromise`

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

#### timeout() {#timeout-1}

Đánh dấu lệnh thất bại sau một khoảng thời gian.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

await $`slow-command`.timeout('5s');
```

#### signal() {#signal}

Gắn một `AbortSignal`. Việc hủy bỏ sẽ kết thúc tiến trình; lệnh gọi đang await bị từ chối với một `CommandError` (thoát do tín hiệu), chứ không phải `AbortError` chung chung.

`signal(signal: AbortSignal): ProcessPromise`

**Ví dụ:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

#### cwd() {#cwd}

Thiết lập thư mục làm việc cho lần thực thi này.

`cwd(path: string): ProcessPromise`

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm build`.cwd('/project');
```

#### env() {#env-1}

Thiết lập các biến môi trường cho lần thực thi này.

`env(variables: Record<string, string>): ProcessPromise`

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm start`.env({ PORT: '3000' });
```

#### start() {#start}

Bắt đầu thực thi mà không await. Hữu ích khi bạn cần `.child`/`.spawned`/`.pid` trước khi lệnh kết thúc.

`start(): ProcessPromise`

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
```

#### cache() {#cache}

Lưu vào bộ nhớ đệm kết quả của lệnh đơn lẻ này. Khóa được tạo theo lệnh + cwd + env + target, nên cùng một lệnh chạy trên các máy chủ hoặc container khác nhau không bao giờ đụng độ nhau.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

#### kill() {#kill}

Chấm dứt tiến trình và mọi thứ mà nó đã sinh ra (toàn bộ cây tiến trình, không chỉ tiến trình con trực tiếp).

`kill(signal?: NodeJS.Signals): void`

#### stdin {#stdin}

Không phải phương thức — mà là một thuộc tính luồng có thể ghi. Các thao tác ghi được đệm lại và chuyển tiếp ngay khi tiến trình được sinh ra, nên không cần gọi `.start()` trước.

`readonly stdin: NodeJS.WritableStream`

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
const result = await p;
```

#### lines() {#lines}

Lấy đầu ra dưới dạng mảng các dòng.

`lines(): Promise<string[]>`

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

#### json() {#json}

Phân tích cú pháp đầu ra đã cắt khoảng trắng hai đầu dưới dạng JSON.

`json<T = any>(): Promise<T>`

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

const data = await $`cat package.json`.json();
console.log(data.name, data.version);
```

#### text() {#text}

Lấy đầu ra đã cắt khoảng trắng hai đầu dưới dạng chuỗi.

`text(): Promise<string>`

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
```

#### buffer() {#buffer}

Lấy đầu ra dưới dạng `Buffer`. Khi gọi theo cách này — trực tiếp trên `ProcessPromise` chưa await — nó mã hóa lại chuỗi `stdout` đã được giải mã trước đó, nên **không** an toàn cho dữ liệu nhị phân. Để lấy chính xác các byte mà lệnh đã ghi, hãy gọi `.buffer()` trên `ExecutionResult` đã await thay thế:

`buffer(): Promise<Buffer>`

**Ví dụ:**
```typescript
import { $ } from '@xec-sh/core';

const lossyBuffer = await $`cat image.png`.buffer();       // not binary-safe
const exactBuffer = (await $`cat image.png`).buffer();     // binary-safe
```

### Lặp bất đồng bộ {#async-iteration}

Quá trình lặp áp dụng cơ chế điều tiết áp suất ngược (backpressure) trong khi bên tiêu thụ xử lý một dòng. Đầu ra lệnh thu thập được vẫn chịu giới hạn của `maxBuffer`. Một mã thoát khác không thông thường được báo cáo sau khi tất cả các dòng đầu ra đã được phân phối, trừ khi `.nothrow()` được yêu cầu. Việc ngắt (break) vòng lặp sẽ dừng lệnh đó và đợi nó hoàn tất; nếu không xác nhận được việc dọn dẹp, lệnh vẫn sẽ bị từ chối thay vì báo dừng thành công. Việc hủy bỏ cục bộ được ghi nhận là `aborted: true` trên kết quả và `CommandError` sau khi tiến trình đã thoát và việc dọn dẹp đầu ra được xác nhận. Điều này vẫn tách biệt với một lỗi thông thường trên Windows, nơi việc dừng cây tiến trình có thể tạo ra mã thoát 1 mà không có tín hiệu POSIX. Mã thoát và tín hiệu gốc vẫn giữ nguyên; `ok` là `false` đối với lệnh bị hủy, ngay cả khi trình xử lý tắt của nó thoát với mã 0.

`ProcessPromise` hỗ trợ lặp bất đồng bộ (async-iterable), truyền từng dòng khi chúng xuất hiện thay vì đợi lệnh kết thúc — công cụ phù hợp cho các lệnh theo dõi luồng như `tail -f`:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Line:', line);
}
```

## Execution Result {#execution-result}

Đối tượng kết quả mà một `ProcessPromise` (hoặc `execute()`) khi await sẽ phân giải thành.

```typescript
import type { ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return {
    succeeded: result.ok,
    exitCode: result.exitCode,
    signal: result.signal,
    output: result.stdall,
    durationMs: result.duration,
    metadata: result.toMetadata(),
  };
}
```

## Xử lý lỗi {#error-handling}

### ExecutionError và CommandError {#executionerror-and-commanderror}

`ExecutionError` là lớp cơ sở cho các lỗi thực thi và lỗi adapter. Nó mang trường ổn định `kind: FailureKind` và thuộc tính getter `recoverable`, phục vụ việc rẽ nhánh dựa trên *lý do* thất bại thay vì dựa vào văn bản thông báo.

```typescript
import type { ExecutionError } from '@xec-sh/core';

type FailureDetails = Pick<ExecutionError, 'kind' | 'code' | 'details' | 'recoverable'>;
```

`CommandError` là lớp thực sự được ném ra khi một lệnh thoát với mã khác không — nó kế thừa `ExecutionError` và bổ sung các trường mà phần lớn bên gọi hay sử dụng:

```typescript
import type { CommandError } from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
```

**Ví dụ:**
```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Stderr:', error.stderr);
  }
}
```

Xem [Types](./types.md) để biết danh sách `FailureKind` đầy đủ và các lớp lỗi khác (`TimeoutError`, `MaxBufferExceededError`, `RetryError`, `AdapterError`, `ConnectionError`, `DockerError`, `KubernetesError`).

## Tính năng nâng cao {#advanced-features}

### Gộp kết nối {#connection-pooling}

Các kết nối SSH được gộp (pool) theo từng adapter và tái sử dụng tự động. Để tinh chỉnh pool, hãy cấu hình trực tiếp SSH adapter:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300000,     // 5 minutes
        keepAlive: true,
        autoReconnect: true
      }
    }
  }
});

// Connections are reused automatically
for (let i = 0; i < 100; i++) {
  await engine.ssh('server')`echo test`;
}
```

### Xử lý luồng {#stream-processing}

Xử lý đầu ra ngay khi nó xuất hiện thông qua bộ lặp bất đồng bộ — không phải `.lines()`, vốn đợi lệnh kết thúc mới trả về một mảng:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

Để truy cập ở mức thấp hơn vào các luồng trực tiếp, hãy dùng `.child` sau khi lệnh đã bắt đầu:

```typescript
import { $ } from '@xec-sh/core';

const p = $`tail -f /var/log/app.log`.start();
const handle = await p.spawned;
handle.stdout?.on('data', chunk => console.log('Log:', chunk.toString()));
```

### Tín hiệu hủy bỏ {#abort-signal}

Hủy các tác vụ chạy dài. Lệnh bị chấm dứt bởi tín hiệu sinh ra, vì vậy lỗi bị từ chối là `CommandError`, không phải `AbortError` thông thường:

```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after 5 seconds
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

## Đặc tính hiệu năng {#performance-characteristics}

Việc khởi tạo lệnh mang tính lười (lazy). Các engine dẫn xuất dùng chung các thực thể adapter và pool kết nối SSH. `maxBuffer` giới hạn đầu ra thu thập được, và `parallel` cung cấp giới hạn đồng thời. Hãy đo lường chi phí thực thi với gói đã build, shell mục tiêu và phương thức truyền tải được ứng dụng của bạn sử dụng. Độ trễ kết nối và bộ nhớ tiến trình con phụ thuộc vào môi trường đó.

## Tài liệu liên quan {#related-documentation}

- [Process Promise](./process-promise.md) - Chi tiết API ProcessPromise
- [Types](./types.md) - Định nghĩa kiểu TypeScript
- [Configuration](../configuration/overview.md) - Hệ thống cấu hình
- [Commands](../commands/overview.md) - Tham chiếu lệnh
- [Examples](../scripting/basics/command-execution.md) - Ví dụ sử dụng
