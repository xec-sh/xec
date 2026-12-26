---
sidebar_label: "Tổng quan"
title: "Công cụ Thực thi Phổ quát"
description: "Kiến trúc và nguyên lý của công cụ thực thi lệnh phổ quát trong Xec"
slug: "/vi/docs/core/execution-engine/overview"
locale: "vi"
canonicalId: "core/execution-engine/overview"
canonicalSha256: "838ffb2270b8891d"
---

# Công cụ Thực thi Phổ quát {#universal-execution-engine}

Công cụ Thực thi (`ExecutionEngine`) là cốt lõi của hệ thống Xec, cung cấp khả năng thực thi lệnh hợp nhất trên các môi trường đa dạng. Nó mang lại một API phổ quát để làm việc với tiến trình cục bộ, kết nối SSH, container Docker và pod Kubernetes.

## Khái niệm cốt lõi {#core-concepts}

### Thực thi phổ quát {#universal-execution}

Công cụ trừu tượng hóa các chi tiết đặc thù của từng môi trường, cho phép cùng một đoạn mã hoạt động trên các hệ thống đích khác nhau:

```typescript
import { $ } from '@xec-sh/core';

// Local execution
await $`ls -la`;

// SSH execution — string shorthand or options object
const remote = $.ssh('user@server.com');           // [user@]host[:port]
// const remote = $.ssh({ host: 'server.com', username: 'user' });
await remote`ls -la`;

// Docker execution
const container = $.docker({ container: 'my-app' });
await container`ls -la`;

// Kubernetes execution — string shorthand or options object
const pod = $.k8s('my-pod');                       // [namespace/]pod[:container]
// const pod = $.k8s({ pod: 'my-pod', namespace: 'default' });
await pod`ls -la`;

// The pod object API: $.k8s().pod(name) returns a K8sPod whose
// commands run via .exec (the pod object itself is not callable)
await $.k8s().pod('my-pod').exec`ls -la`;
```

### Kiến trúc công cụ {#engine-architecture}

Công cụ phân tích chuỗi template literal, xây dựng và thoát ký tự cho lệnh, sau đó định tuyến lệnh tới bộ điều hợp của môi trường đích:

```mermaid
flowchart TD
    Engine["ExecutionEngine<br/>template literal API · escaping ·<br/>configuration · events"]

    subgraph Adapters["Adapters"]
        Local["Local"]
        SSH["SSH"]
        Docker["Docker"]
        K8s["Kubernetes"]
    end

    Engine --> Local
    Engine --> SSH
    Engine --> Docker
    Engine --> K8s
```

## Vòng đời lệnh {#command-lifecycle}

### 1. Xây dựng lệnh {#1-command-building}

Các lệnh được xây dựng thông qua template literal với cơ chế thoát ký tự tự động:

```typescript
const file = "file with spaces.txt";
const dangerous = "'; rm -rf /";

// Safe escaping — each value becomes one POSIX-quoted argument
await $`cat ${file}`;        // cat 'file with spaces.txt'
await $`echo ${dangerous}`;  // echo ''\''; rm -rf /'
```

### 2. Cấu hình ngữ cảnh {#2-context-configuration}

Các lệnh được làm giàu thêm với ngữ cảnh thực thi:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  defaultTimeout: 30_000,
  defaultCwd: '/app',
  defaultEnv: { NODE_ENV: 'production' },
}));
await run`pnpm build`.cwd('/projects/app').env({ DEBUG: 'true' }).timeout(60_000);
```

### 3. Lựa chọn bộ điều hợp {#3-adapter-selection}

Công cụ tự động lựa chọn bộ điều hợp phù hợp:

```typescript
// Explicit selection via method
const ssh = $.ssh({ host: 'server', username: 'deploy' });

// Automatic selection via options — adapterOptions.type must match adapter
await $.execute({
  command: 'ls',
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' }
});
```

### 4. Thực thi và xử lý kết quả {#4-execution-and-result-processing}

```typescript
const result = await $`ls -la`;

// Result contains:
result.stdout;      // Standard output
result.stderr;      // Error output
result.exitCode;    // Exit code
result.ok;          // true when exitCode === 0
result.duration;    // Execution time (ms)
result.startedAt;   // Start time
result.finishedAt;  // Finish time
```

## API ProcessPromise {#processpromise-api}

`ProcessPromise` là một Promise mở rộng với các phương thức bổ sung để điều khiển quá trình thực thi:

### Quản lý luồng {#stream-management}

```typescript
// Output redirection
await $`ls -la`
  .stdout(process.stdout)
  .stderr(process.stderr);

// Interactive mode
await $`npm init`.interactive();

// Quiet mode (no output)
await $`npm install`.quiet();
```

### Xử lý lỗi {#error-handling}

```typescript
// Don't throw on error
const result = await $`may-fail`.nothrow();
if (result.exitCode !== 0) {
  console.log('Command failed:', result.stderr);
}

// Retry on failure (engine-level: $.retry() returns a derived engine)
await $.retry({
  maxRetries: 3,
  initialDelay: 1000
})`flaky-command`;
```

### Điều khiển thực thi {#execution-control}

```typescript
// Timeout
await $`long-running`.timeout(5000);

// Cancellation via AbortSignal
const controller = new AbortController();
const promise = $`sleep 100`.signal(controller.signal);
setTimeout(() => controller.abort(), 1000);

// Force termination
const proc = $`server`;
setTimeout(() => proc.kill(), 5000);
```

### Biến đổi kết quả {#result-transformation}

```typescript
// Get trimmed text
const text = await $`cat file.txt`.text();

// Parse JSON
const data = await $`cat config.json`.json();

// Array of lines
const lines = await $`ls`.lines();

// Buffer
const buffer = await $`cat binary.dat`.buffer();
```

## Đường ống {#piping}

Công cụ hỗ trợ cơ chế đường ống (pipe) giống Unix:

```typescript
import { $ } from '@xec-sh/core';

await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`ls -la`.pipe((line: string) => {
  if (line.includes('.txt')) console.log(line);
});
```

## Thực thi song song {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const commands = ['pnpm test:unit', 'pnpm test:integration', 'pnpm test:e2e'];
const outcomes = await $.batch(commands, {
  concurrency: 2,
  onProgress: (completed, total) => console.log(`${completed}/${total}`),
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test batch failed');
```

## Sự kiện và giám sát {#events-and-monitoring}

Công cụ cung cấp một hệ thống sự kiện để giám sát:

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

$.on('command:start', ({ command, cwd }) => {
  console.log(`Starting: ${command} in ${cwd}`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed: ${command} (${exitCode}) in ${duration}ms`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

## Bộ nhớ đệm kết quả {#result-caching}

```typescript
// Cache command results
const data = await $`expensive-operation`.cache({
  ttl: 60000,  // 1 minute
  key: 'operation-result'
});

// Subsequent calls return cached result
const cached = await $`expensive-operation`.cache({
  key: 'operation-result'
});
```

## Thực thi theo ngữ cảnh {#contextual-execution}

```typescript
// Create context with settings
const context = $.with({
  cwd: '/app',
  env: { NODE_ENV: 'production' },
  timeout: 30000
});

// All commands in context inherit settings
await context`npm install`;
await context`npm build`;
await context`npm test`;

// Nested contexts — within() is a standalone import, not a $ method
import { within } from '@xec-sh/core';

await within(async () => {
  // $.defaults() inside a within() scope writes to the scope instead of
  // the process-wide engine, so this cwd change doesn't leak outside the
  // callback. $.cd('/project') would not do this — it returns a new
  // engine rather than mutating $, so a bare $.cd(...) statement with a
  // discarded return value has no effect.
  $.defaults({ cwd: '/project' });
  await $`npm install`;
  await $`npm test`;
});
```

## Mẫu lệnh {#command-templates}

```typescript
// Create a template
const gitClone = $.template('git clone {{repo}} {{dir}}', {
  defaults: { dir: '.' },
  validate: (params) => {
    if (!params.repo?.startsWith('http')) {
      throw new Error('Invalid repo URL');
    }
  }
});

// Use the template
await gitClone.execute($, {
  repo: 'https://github.com/user/repo.git',
  dir: '/projects/repo'
});
```

## Tiện ích và hàm hỗ trợ {#utilities-and-helpers}

### Tệp tạm thời {#temporary-files}

`$.withTempDir` tạo một thư mục riêng tư mới (chế độ `0700` trên POSIX)
và dọn dẹp nó khi callback kết thúc, kể cả khi callback ném ra lỗi.
Sử dụng tùy chọn `dir` để chọn thư mục cha và `prefix` để đặt tên cho thư mục.

```typescript
import { $ } from '@xec-sh/core';

await $.withTempFile(async path => {
  await $.writeFile(path, 'temporary data');
  console.log(await $`wc -c ${path}`.text());
});

const repository = 'https://github.com/xec-sh/xec.git';
await $.withTempDir(async directory => {
  await $`git clone --depth 1 ${repository} ${directory}`;
});
```

### Hàm hỗ trợ {#helper-functions}

Các hàm hỗ trợ độc lập được export từ gói:

```typescript
import { echo, glob, sleep, parseDuration } from '@xec-sh/core';

const files = await glob('src/**/*.ts');
echo`Found ${files.length} TypeScript sources`;
await sleep('100ms');
console.log(parseDuration('30s'));
```

### Truyền tệp {#file-transfer}

```typescript
// Between environments: ssh://user@host/path, docker://container:/path
await $.transfer.copy(
  '/local/file.txt',
  'ssh://deploy@server/app/file.txt'
);

// With progress
await $.transfer.sync('/source', 'docker://app:/dest', {
  onProgress: (progress) => {
    console.log(`${progress.transferredBytes}/${progress.totalBytes} bytes`);
  }
});
```

### Nhắc lệnh tương tác {#interactive-prompts}

Các lời nhắc tương tác không thuộc `@xec-sh/core` — chúng nằm trong `@xec-sh/kit`,
gói thành phần TUI/CLI tách biệt:

```typescript
import { text, confirm, select, password } from '@xec-sh/kit';

const name = await text({ message: 'Enter name:' });
const proceed = await confirm({ message: 'Continue?' });
const option = await select({
  message: 'Choose:',
  options: [{ value: 'dev' }, { value: 'staging' }, { value: 'prod' }],
});
const secret = await password({ message: 'Password:' });
```

## Xử lý lỗi {#error-handling-1}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error({ exitCode: error.exitCode, stderr: error.stderr });
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.log('Configuration check failed', result.exitCode);
```

## Hỗ trợ môi trường thực thi {#runtime-support}

`@xec-sh/core` chạy trên Node.js 20+, Bun và Deno với cùng một API. Bộ điều hợp cục bộ sử dụng API `node:child_process` dùng chung của các runtime, với một bản triển khai duy nhất cho việc hủy, truyền luồng và dọn dẹp. Việc import gói chỉ kéo vào các mô-đun tích hợp sẵn của Node — các bộ điều hợp SSH, Docker và Kubernetes được tải trễ ở lần sử dụng đầu tiên.

```typescript
import { RuntimeDetector } from '@xec-sh/core';

RuntimeDetector.detect(); // 'node' | 'bun' | 'deno'
```

## Hiệu năng và tối ưu hóa {#performance-and-optimizations}

### Quản lý nhóm kết nối {#connection-pooling}

SSH và các bộ điều hợp khác tự động quản lý nhóm kết nối:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'server.example.com', username: 'deploy' });
for (const file of ['/srv/app/config.json', '/srv/app/package.json']) {
  await remote`test -r ${file}`;
}
```

### Khởi tạo trễ {#lazy-initialization}

Các bộ điều hợp chỉ được tạo ở lần sử dụng đầu tiên:

```typescript
// Docker adapter created only here
await $.docker({ container: 'app' })`ls`;
```

### Xử lý luồng {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

await $`generate-report`.stdout(process.stdout);
```

## Bảo mật {#security}

### Thoát ký tự tự động {#automatic-escaping}

Mọi giá trị trong template literal đều được tự động thoát ký tự — mỗi giá trị được nội suy
trở thành chính xác một đối số shell:

```typescript
const userInput = "'; DROP TABLE users; --";
const sql = `SELECT * FROM data WHERE name = ${userInput}`; // plain JS string
await $`mysql -e ${sql}`;
// Safe: the whole -e argument is one escaped token
```

Không tự bọc giá trị nội suy bằng dấu ngoặc kép của riêng bạn bên trong template
(`` $`mysql -e "... ${userInput} ..."` ``). Xec thoát ký tự cho từng giá trị ở
vị trí không có dấu ngoặc kép bao quanh; việc ghép giá trị đã thoát đó vào bên trong
dấu ngoặc kép do bạn tự viết không còn đúng với ngữ cảnh mà nó được thoát ký tự nữa, và
một giá trị chứa `"` có thể đóng sớm dấu ngoặc kép của bạn và lọt ra shell —
thay vào đó, hãy xây dựng toàn bộ đối số thành một giá trị nội suy duy nhất như ví dụ trên.

### Che giấu dữ liệu nhạy cảm {#sensitive-data-masking}

Cơ chế che giấu được bật mặc định ở mọi bộ điều hợp: mật khẩu, token và khóa
khớp với các mẫu tích hợp sẵn sẽ được thay bằng `[REDACTED]` trong các sự kiện và
thông báo lỗi. Nó được cấu hình theo từng bộ điều hợp:

Mỗi quy tắc tích hợp sẵn khai báo phần cần giữ lại sau khi che giấu, nhờ đó cấu trúc
xung quanh thông tin xác thực vẫn còn nguyên vẹn — `PGPASSWORD=[REDACTED]` và
`postgres://user:[REDACTED]@host/db` thay vì chỉ `[REDACTED]` trơ trọi hay như trước đây là
`postgres://user[REDACTED]host` làm mất cả dấu `:` và `@`.
Các mẫu do bạn tự cung cấp ở đây không có cấu trúc khai báo sẵn, nên phần giữ lại
sẽ được suy ra từ phần khớp.

Việc một cái tên có được coi là bí mật hay không được quyết định dựa trên kiểu chữ hoa/thường. Một định danh **chữ hoa**
chứa `PASSWORD`, `TOKEN`, `KEY`, `SECRET`, `PWD` hoặc
`APIKEY` ở bất kỳ đâu đều bị che giấu — `PGPASSWORD`, `APIKEY`, `DB_PASSWORD`,
`GOOGLE_API_KEY` — vì định danh chữ hoa là biến môi trường. Một tên **chữ thường**
phải là từ ghép: `db_password` và
`stripe_api_key` bị che giấu, còn `monkey=banana` và `whiskey=irish` thì
không, vì một từ chữ thường chứa "key" thường chỉ là từ thông thường.

Cái giá của nửa quy tắc chữ hoa là `MONKEY=`, thứ mà không ai viết cả. Nhưng
cái giá của việc làm sai một trong hai nửa đều rất thực tế theo cả hai hướng: quá rộng
sẽ viết lại đầu ra thông thường trên mọi lệnh in ra nó, còn quá hẹp
sẽ bỏ sót những tên phổ biến nhất cho một bí mật.

Cấu hình được đọc lại mỗi lần sử dụng, nên việc thay đổi `sensitiveDataMasking`
qua `updateConfig` sẽ có hiệu lực từ chuỗi được che giấu tiếp theo.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine({
  adapters: {
    local: {
      sensitiveDataMasking: {
        enabled: true,
        patterns: [/password=\w+/gi],
        replacement: '[REDACTED]'
      }
    }
  }
});
```

#### Giá trị bạn đã biết {#values-you-already-know}

Một mẫu nhận diện thông tin xác thực dựa trên hình dạng của nó. Đó là phỏng đoán
tốt nhất khả dĩ khi chưa biết gì về văn bản, và giống như mọi phỏng đoán khác,
nó có thể bỏ sót: một mật khẩu nằm trên một dòng riêng, không có khóa nào bên cạnh, trông
hệt như đầu ra thông thường.

Khi bạn đã có sẵn chính giá trị đó — đọc từ kho lưu trữ bí mật, hỏi người dùng,
hay giải mã — `registerSecret` sẽ ghi nhận nó, và mọi bộ che giấu trong tiến trình
sẽ che giấu nó theo đúng giá trị nhận dạng kể từ thời điểm đó:

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops/secrets/index';

const secrets = new SecretManager();
const password = await secrets.getRequired('pg');
if (!registerSecret(password)) throw new Error('Database credential cannot be safely redacted');
await $`psql -c '\dt'`.env({ PGPASSWORD: password });
```

Sổ đăng ký này có phạm vi toàn tiến trình và chỉ hỗ trợ thêm mới. Đảm bảo đặt ra là
chuỗi đó sẽ không xuất hiện trong bất cứ thứ gì tiến trình này phát ra — kể cả một
thông báo bị ném ra sâu bên trong bộ điều hợp chưa từng nghe đến kho lưu trữ bí mật —
và không có gì bị gỡ bỏ, bởi vì khoảng thời gian một giá trị ngừng bị che giấu
chính là khoảng thời gian nó bị rò rỉ.

Các giá trị dưới bốn ký tự bị từ chối, và `registerSecret` trả về
`false` để bạn biết: việc che giấu là thay thế theo nghĩa đen, và
việc đăng ký `"ok"` sẽ viết lại mọi chữ `ok` trong mọi luồng. Khi không có
bí mật nào được đăng ký, bước kiểm tra chỉ tốn đúng một lần đọc thuộc tính.

## Tích hợp với async/await {#integration-with-asyncawait}

Công cụ tương thích hoàn toàn với async/await và các API Promise:

```typescript
// Promise chaining
$`npm test`
  .then(result => console.log('Tests passed'))
  .catch(error => console.error('Tests failed'));

// Promise.all
const [test, lint, build] = await Promise.all([
  $`npm test`,
  $`npm run lint`,
  $`npm run build`
]);

// Promise.race
const fastest = await Promise.race([
  $`fetch-from-cache`,
  $`fetch-from-api`
]);
```

## Khả năng mở rộng {#extensibility}

### Đăng ký bộ điều hợp {#registering-adapters}

`$.registerAdapter(name, adapter)` có tồn tại thật, nhưng việc tự viết bộ điều hợp
hiện tại thì không khả dụng: mọi bộ điều hợp đều kế thừa lớp trừu tượng `BaseAdapter`,
vốn không được export từ `@xec-sh/core` và phụ thuộc vào nhiều lớp
chỉ dùng nội bộ khác (`StreamHandler`, `ProgressReporter`, bộ lọc luồng
che giấu dữ liệu). Hiện chưa có cách được hỗ trợ để triển khai bộ điều hợp tùy chỉnh
bên ngoài gói — `registerAdapter` tồn tại để bốn bộ điều hợp tích hợp sẵn
tự đăng ký, chứ không phải một điểm mở rộng công khai.

### Trình lắng nghe sự kiện {#event-listeners}

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => console.log({ command: event.command }));
$.on('command:complete', event => console.log({ duration: event.duration, exitCode: event.exitCode }));
await $`node --version`;
```

## Ví dụ sử dụng {#usage-examples}

### Quy trình CI/CD {#cicd-pipeline}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function build(projectDirectory: string) {
  const run = createCallableEngine(new ExecutionEngine({ defaultCwd: projectDirectory }));
  try {
    await run`pnpm install --frozen-lockfile`;
    await run`pnpm build`;
    await run`pnpm test`;
  } finally {
    await run.dispose();
  }
}
```

### Xử lý dữ liệu {#data-processing}

```typescript
async function processLogs() {
  // Get logs from different sources
  const [app1, app2, db] = await $.parallel.all([
    $.docker({ container: 'app1' })`tail -n 1000 /logs/app.log`,
    $.docker({ container: 'app2' })`tail -n 1000 /logs/app.log`,
    $.ssh({ host: 'db-server', username: 'deploy' })`tail -n 1000 /var/log/mysql/error.log`
  ]);
  
  // Process and aggregate
  const errors = [app1.stdout, app2.stdout, db.stdout]
    .flatMap(output => output.split('\n'))
    .filter(line => line.includes('ERROR'));
  
  // Save results
  await $`echo ${errors.join('\n')} > errors-report.txt`;
}
```

### Giám sát hệ thống {#system-monitoring}

`$.parallel.map()` tạo một lệnh cho mỗi phần tử và chạy chúng với một
giới hạn đồng thời — callback của nó phải trả về `string`, `Command` hoặc
`ProcessPromise`, chứ không phải một giá trị tính toán tùy ý, và bản thân phương thức
trả về `ParallelResult` thay vì một mảng các giá trị trả về từ callback của bạn.
Do đó, việc thu thập nhiều chỉ số riêng biệt trên mỗi máy chủ rồi gộp chúng
thành một đối tượng cho mỗi máy chủ là bài toán map đồng thời thông thường:

```typescript
async function monitorSystem() {
  const servers = ['web1', 'web2', 'db1'];

  while (true) {
    const metrics = await Promise.all(
      servers.map(async (server) => {
        const ssh = $.ssh({ host: `${server}.local`, username: 'monitor' });

        const cpu = await ssh`top -bn1 | grep "Cpu(s)"`.text();
        const memory = await ssh`free -m | grep "Mem:"`.text();
        const disk = await ssh`df -h | grep "/dev/sda1"`.text();

        return { server, cpu, memory, disk };
      })
    );

    console.table(metrics);
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
}
```

## Kết luận {#conclusion}

ExecutionEngine cung cấp một API mạnh mẽ và linh hoạt để thực thi lệnh trên nhiều môi trường khác nhau. Các ưu điểm chính của nó gồm:

- **Tính phổ quát**: Một API duy nhất cho mọi môi trường
- **Bảo mật**: Thoát ký tự tự động và che giấu dữ liệu
- **Hiệu năng**: Quản lý nhóm kết nối và bộ nhớ đệm
- **Tiện lợi**: API trực quan với sự hỗ trợ JavaScript hiện đại
- **Khả năng mở rộng**: Hệ thống bộ điều hợp và sự kiện

Công cụ này đóng vai trò nền tảng để xây dựng các hệ thống tự động hóa phức tạp, quy trình CI/CD và các công cụ quản lý hạ tầng.
