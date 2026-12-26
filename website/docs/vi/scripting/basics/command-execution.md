---
title: "Thực thi lệnh"
description: "Thực thi lệnh bằng template literal trong các script Xec"
slug: "/vi/docs/scripting/basics/command-execution"
locale: "vi"
canonicalId: "scripting/basics/command-execution"
canonicalSha256: "1f18202d28104d00"
---

# Thực thi lệnh với Template Literal {#command-execution-with-template-literals}

Trái tim của Xec là cú pháp template literal dành cho việc thực thi lệnh. Hướng dẫn này đề cập đến cách thực thi lệnh bằng template literal `$`.

## Cú pháp cơ bản {#basic-syntax}

Hàm `$` sử dụng JavaScript template literal để thực thi các lệnh shell:

```javascript
import { $ } from '@xec-sh/core';

// Simple command
await $`echo "Hello, World!"`;

// With variables
const name = 'Alice';
await $`echo "Hello, ${name}!"`;

// Multi-line commands
await $`
  echo "Line 1"
  echo "Line 2"
  echo "Line 3"
`;
```

## API ProcessPromise {#processpromise-api}

Mỗi lệnh trả về một `ProcessPromise` với đầy đủ các tính năng phong phú:

```javascript
const promise = $`ls -la`;

// ProcessPromise methods (chainable)
promise
  .quiet()        // Suppress stdout/stderr
  .nothrow()      // Don't throw on non-zero exit
  .timeout(5000)  // Set timeout in milliseconds
  .cwd('/tmp')    // Set working directory
  .env({KEY: 'value'}) // Set environment variables
  .pipe(process.stdout)   // Pipe output to stream

// stdin is a property, not a method — write to it directly
promise.stdin.end('input');

// Await for result
const result = await promise;
```

## Làm việc với đầu ra {#working-with-output}

### Thu thập đầu ra {#capturing-output}

```javascript
// Get stdout as a trimmed string
const files = await $`ls`.text();
console.log(files);

// Access all properties
const result = await $`echo "test"`;
console.log(result.stdout);    // 'test\n'
console.log(result.stderr);    // ''
console.log(result.exitCode);  // 0
console.log(result.signal);    // undefined
console.log(result.duration);  // execution time in ms
```

### Truyền luồng đầu ra {#streaming-output}

```javascript
// Stream to stdout in real-time
await $`npm install`.pipe(process.stdout);

// Stream to file
import { createWriteStream } from 'fs';
const logFile = createWriteStream('output.log');
await $`npm test`.pipe(logFile);

// Stream stderr separately
await $`npm build`
  .pipe(process.stdout)
  .stderr(process.stderr);
```

### Chế độ im lặng và chi tiết {#quiet-and-verbose-modes}

```javascript
// Quiet mode - suppress all output
await $`npm install`.quiet();

// Verbose mode - show each command before it runs. Unlike `.quiet()`, this
// is a setting on the engine, not something chained onto one command.
$.verbose = true;
await $`rm -rf node_modules`;
// Output: $ rm -rf node_modules

// Combine with quiet to see the command but not its output
await $`npm test`.quiet();
```

## Xử lý lỗi {#error-handling}

### Hành vi mặc định {#default-behavior}

Theo mặc định, các lệnh sẽ ném ngoại lệ khi mã thoát khác 0:

```javascript
import { CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error('Command failed:', error.message);
  console.error('Exit code:', error.exitCode);
  console.error('Stderr:', error.stderr);
}
```

### Chế độ không ném ngoại lệ {#non-throwing-mode}

Sử dụng `.nothrow()` để tự xử lý lỗi theo cách thủ công:

```javascript
const result = await $`exit 1`.nothrow();

if (result.exitCode !== 0) {
  console.log('Command failed with exit code:', result.exitCode);
} else {
  console.log('Command succeeded');
}

// Or use the ok property (true only when exitCode is 0 and no signal fired)
if (!result.ok) {
  console.error('Failed:', result.cause);
}
```

### Logic thử lại {#retry-logic}

```javascript
import { retry } from '@xec-sh/ops';

// A fresh command is created for each attempt. Re-awaiting one ProcessPromise
// returns its existing result and does not execute the command again.
const result = await retry(
  () => $`curl --fail https://api.example.com/health`,
  { maxAttempts: 3, initialDelay: 1000 },
);
```

Chỉ thử lại những thao tác an toàn để lặp lại. Một kết quả từ xa không xác định không phải là bằng chứng cho thấy lệnh đã không gây ra tác dụng nào.

## Môi trường và Thư mục làm việc {#environment-and-working-directory}

### Thiết lập biến môi trường {#setting-environment-variables}

```javascript
// Set single variable
await $`echo $MY_VAR`.env({ MY_VAR: 'test' });

// Merge with existing environment
await $`node script.js`.env({
  ...process.env,
  NODE_ENV: 'production',
  API_KEY: 'secret'
});

// Using environment in template
const apiKey = 'secret123';
await $`curl -H "Authorization: ${apiKey}" https://api.example.com`;
```

### Thư mục làm việc {#working-directory}

```javascript
// Change working directory
await $`npm install`.cwd('/path/to/project');

// Chain multiple operations
await $`pwd`.cwd('/tmp');  // Outputs: /tmp

// Use with relative paths
const projectDir = './my-project';
await $`npm test`.cwd(projectDir);
```

## Chuyển hướng Đầu vào/Đầu ra {#inputoutput-redirection}

### Cung cấp đầu vào {#providing-input}

`stdin` là một thuộc tính — một luồng có thể ghi (writable stream) — chứ không phải một phương thức. Có thể ghi
vào nó trước khi lệnh bắt đầu: dữ liệu ghi sẽ được đệm lại và chuyển tiếp ngay khi
tiến trình được khởi tạo.

```javascript
// Provide stdin as a string
const cat = $`cat`;
cat.stdin.end('Hello from stdin\n');
await cat;

// Pipe from a file
import { createReadStream } from 'fs';
const sort = $`sort`;
createReadStream('input.txt').pipe(sort.stdin);
await sort;

// Interactive input — inherit the parent's stdio wholesale
await $`npm init`.interactive();
```

### Chuyển hướng đầu ra {#output-redirection}

```javascript
// Redirect to file (shell style)
await $`echo "test" > output.txt`;

// Programmatic redirection
import { createWriteStream } from 'fs';
const outFile = createWriteStream('output.txt');
await $`ls -la`.pipe(outFile);

// Append to file
await $`echo "append" >> output.txt`;
```

## Pipe và Chuỗi lệnh {#pipes-and-chains}

### Pipe của Shell {#shell-pipes}

```javascript
// Using shell pipe operator
await $`cat file.txt | grep "pattern" | wc -l`;

// Multiple pipes
await $`ps aux | grep node | awk '{print $2}'`;
```

### Pipe theo chương trình {#programmatic-pipes}

```javascript
// Pipe between commands
await $`ls`.pipe($`grep ".js"`);

// Process output before piping
const processed = await $`cat data.json`.json();
await $`echo ${JSON.stringify(processed)} | jq '.'`;
```

## Xử lý quá thời gian chờ {#timeout-handling}

```javascript
// Set timeout in milliseconds
try {
  await $`sleep 10`.timeout(5000);
} catch (error) {
  console.error('Command timed out after 5 seconds');
}

// With custom timeout error handling
const result = await $`long-running-command`
  .timeout(30000)
  .nothrow();

if (!result.ok) {
  console.log(`Command did not finish: ${result.cause}`);
}
```

Một tiến trình nhận tín hiệu kết thúc sẽ không bao giờ có `ok` là đúng, và `exitCode` của nó là 128+n với
số hiệu tín hiệu n. `result.signal` được gán khi tín hiệu chạm trực tiếp tới tiến trình con
(ví dụ sau khi gọi `.kill('SIGTERM')`); khi một shell bọc bên ngoài hấp thụ
tín hiệu đó, `signal` có thể bị thiếu và chỉ có mã thoát cùng `cause`
cho bạn biết chuyện gì đã xảy ra — vì vậy hãy rẽ nhánh dựa trên `.ok`/`.cause`, đừng dựa vào `signal`.

## Tính năng của Shell {#shell-features}

### Mở rộng biến {#variable-expansion}

```javascript
// Shell variable expansion — $HOME passes through to the shell untouched.
// ${...} inside the template is JavaScript interpolation, not shell syntax,
// so `echo ${HOME}` would be a ReferenceError unless HOME is a JS variable.
await $`echo $HOME`;
await $`echo $HOME/Documents`;

// JavaScript variable in command
const dir = '/tmp';
await $`cd ${dir} && ls`;
```

### Khớp mẫu tệp (Globbing) {#globbing}

```javascript
// Shell globbing
await $`rm *.tmp`;
await $`ls **/*.js`;

// Escape globbing when needed
const filename = 'file[1].txt';
await $`cat ${filename}`;  // May not work as expected
await $`cat "${filename}"`; // Properly escaped
```

### Thay thế lệnh (Command Substitution) {#command-substitution}

```javascript
// Using command substitution
await $`echo "Current date: $(date)"`;

// JavaScript alternative
const date = await $`date`.text();
await $`echo "Current date: ${date}"`;
```

## Các mẫu nâng cao {#advanced-patterns}

### Thực thi có điều kiện {#conditional-execution}

```javascript
// Shell conditional operators
await $`test -f file.txt && echo "File exists"`;
await $`test -d dir || mkdir dir`;

// JavaScript conditionals
const fileExists = await $`test -f file.txt`.nothrow();
if (fileExists.exitCode === 0) {
  await $`cat file.txt`;
} else {
  await $`touch file.txt`;
}
```

### Tiến trình chạy nền {#background-processes}

```javascript
// Start background process (returns immediately)
const server = $`npm run server`;

// Do other work
await $`npm test`;

// Wait for background process
await server;

// Or kill it
server.kill('SIGTERM');
```

### Nhóm tiến trình {#process-groups}

```javascript
// Execute multiple commands in sequence, echoing each one first
$.verbose = true;

async function buildProject() {
  const steps = [
    $`npm install`,
    $`npm run lint`,
    $`npm run test`,
    $`npm run build`
  ];
  
  for (const step of steps) {
    await step;
  }
}

// Execute in parallel
async function parallelTasks() {
  const results = await Promise.all([
    $`npm run test:unit`,
    $`npm run test:integration`,
    $`npm run test:e2e`
  ]);
  
  results.forEach((result, i) => {
    console.log(`Task ${i}: Exit code ${result.exitCode}`);
  });
}
```

## Khác biệt giữa các nền tảng {#platform-differences}

### Lệnh đa nền tảng {#cross-platform-commands}

```javascript
import { platform } from 'os';

// Platform-specific commands
if (platform() === 'win32') {
  await $`dir`;
} else {
  await $`ls`;
}

// Use cross-platform alternatives
await $`node -e "console.log(process.cwd())"`;  // Instead of pwd
await $`node -e "console.log(os.homedir())"`; // Instead of echo $HOME
```

### Lựa chọn Shell {#shell-selection}

```javascript
// Xec defaults to /bin/sh on Unix and cmd.exe on Windows — the same default
// Node's child_process.spawn({ shell: true }) uses. Setting process.env.SHELL
// has no effect on which shell actually runs the command.

// Force a specific shell (advanced)
await $`echo $BASH_VERSION`.shell('/bin/bash');
```

## Tối ưu hóa hiệu năng {#performance-optimization}

### Gom nhóm lệnh (Command Batching) {#command-batching}

```javascript
// Inefficient - multiple shell invocations
await $`mkdir -p dir1`;
await $`mkdir -p dir2`;
await $`mkdir -p dir3`;

// Efficient - single shell invocation
await $`mkdir -p dir1 dir2 dir3`;

// Or use shell features
await $`
  mkdir -p dir1
  mkdir -p dir2
  mkdir -p dir3
`;
```

### Đệm đầu ra {#output-buffering}

```javascript
// For large outputs, stream instead of buffering
// Bad for large files
const hugeFile = await $`cat very-large-file.txt`;

// Good - stream processing
await $`cat very-large-file.txt`.pipe(process.stdout);

// Or process line by line as the command runs
for await (const line of $`cat very-large-file.txt`) {
  // Process each line
}
```

## Lưu ý về bảo mật {#security-considerations}

### Phòng chống chèn lệnh (Command Injection) {#command-injection-prevention}

Phép nội suy template tự động thoát ký tự cho mọi giá trị được truyền vào, nên nó là mặc định
an toàn — không cần thêm thư viện thoát ký tự nào khác:

```javascript
// SAFE - interpolated values are quoted as a single argument, not parsed
// by the shell. This prints the literal string "; rm -rf /"; it does not
// run it.
const userInput = '; rm -rf /';
await $`echo ${userInput}`;
```

Một mảng truyền vào `` $`...` `` hoặc `$.run(...)` là cách để cung cấp toàn bộ
lệnh dưới dạng các phân đoạn đã dựng sẵn, chứ không phải cơ chế thoát ký tự — các phần tử của nó được
ghép thẳng vào dòng lệnh mà không thoát ký tự. Việc nội suy đầu vào không đáng tin cậy vào
một mảng như vậy cũng nguy hiểm hệt như việc tự ghép chuỗi bằng tay:

```javascript
const userInput = '; printf injected';
// Unsafe: $.exec('echo ' + userInput) would execute injected shell syntax.
// Use tagged interpolation below instead:
await $`echo ${userInput}`;
```

Đối với argv được lắp ghép hoàn toàn từ các phần không đáng tin cậy, hãy bỏ qua shell hoàn toàn
thay vì dựa vào việc trích dẫn (quoting):

```javascript
const userInput = '; printf injected';
// SAFE - no shell is involved, so there is nothing to inject into
await $.execute({ command: 'echo', args: [userInput], shell: false });
```

### Dữ liệu nhạy cảm {#sensitive-data}

```javascript
// quiet controls output, not authorization or visibility in the process table
const password = 'secret123';
await $`mysql -u root -p${password}`.quiet();  // Avoid passing real secrets as CLI arguments

// Use environment variables for secrets
await $`mysql -u root`.env({ MYSQL_PWD: password });
```

## Ví dụ hoàn chỉnh {#complete-example}

Dưới đây là một ví dụ toàn diện minh họa nhiều mẫu thực thi lệnh khác nhau:

```javascript
// deploy.js - Complete deployment script
import { $ } from '@xec-sh/core';
import { prism } from '@xec-sh/kit';

async function deploy() {
  console.log(prism.blue('Starting deployment...'));
  
  // Check prerequisites
  const gitStatus = await $`git status --porcelain`.text();
  if (gitStatus) {
    throw new Error('Working directory not clean');
  }
  
  // Build the project
  console.log(prism.yellow('Building project...'));
  await $`npm run build`
    .timeout(60000)
    .pipe(process.stdout);
  
  // Run tests
  console.log(prism.yellow('Running tests...'));
  const testResult = await $`npm test`.nothrow();
  if (testResult.exitCode !== 0) {
    console.error(prism.red('Tests failed!'));
    console.error(testResult.stderr);
    throw new Error('Command did not meet deployment acceptance');
  }
  
  // Create deployment directory
  const deployDir = '/var/www/app';
  await $`sudo mkdir -p ${deployDir}`.quiet();
  
  // Copy files
  console.log(prism.yellow('Copying files...'));
  $.verbose = true;
  await $`sudo rsync -av --delete dist/ ${deployDir}/`;
  
  // Restart service
  console.log(prism.yellow('Restarting service...'));
  await $`sudo systemctl restart app.service`;
  
  // Verify deployment
  const healthCheck = await $`curl -f http://localhost:3000/health`
    .timeout(5000)
    .nothrow();
  
  if (healthCheck.exitCode === 0) {
    console.log(prism.green('✅ Deployment successful!'));
  } else {
    console.error(prism.red('❌ Health check failed'));
    await $`sudo systemctl status app.service`;
    throw new Error('Command did not meet deployment acceptance');
  }
}

// Execute with error handling
await deploy().catch(error => {
  console.error(prism.red('Deployment failed:'), error.message);
  process.exitCode = 1;
});
```

Ví dụ này minh họa:
- Kiểm tra lỗi với `.nothrow()`
- Xử lý quá thời gian chờ
- Truyền luồng đầu ra
- Thực thi có điều kiện
- Quản lý dịch vụ
- Kiểm tra sức khỏe dịch vụ (health checks)
- Xử lý lỗi và mã thoát đúng chuẩn
