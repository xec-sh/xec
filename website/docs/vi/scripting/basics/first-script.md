---
title: "Script đầu tiên"
description: "Viết và chạy script Xec đầu tiên của bạn"
slug: "/vi/docs/scripting/basics/first-script"
locale: "vi"
canonicalId: "scripting/basics/first-script"
canonicalSha256: "38def13edfa44453"
---

# Viết script Xec đầu tiên của bạn {#writing-your-first-xec-script}

Một script Xec là một tệp JavaScript hoặc TypeScript thực thi các lệnh trên các môi trường cục bộ và từ xa. Hướng dẫn này sẽ đưa bạn qua từng bước để tạo script đầu tiên của mình.

## Cấu trúc script cơ bản {#basic-script-structure}

Một script Xec tối giản chỉ là một tệp JavaScript hoặc TypeScript sử dụng template literal `$` để thực thi lệnh:

```javascript
// hello.js
import { $ } from '@xec-sh/core';

// Execute a simple command
await $`echo "Hello from Xec!"`;

// Get the current directory
const pwd = await $`pwd`.text();
console.log(`Current directory: ${pwd}`);
```

## Chạy script của bạn {#running-your-script}

Thực thi script của bạn bằng lệnh `xec run`:

```bash
xec run hello.js
```

## Tham số của script {#script-arguments}

Các script nhận các đối số dòng lệnh của chúng thông qua biến toàn cục `args`:

```javascript
// greet.js
import { $ } from '@xec-sh/core';

// `args` holds exactly what the script was invoked with.
const name = args[0] || 'World';
await $`echo "Hello, ${name}!"`;

// Access all arguments
console.log('All arguments:', args);
console.log('Script path:', import.meta.url);
```

Chạy kèm các đối số:
```bash
xec greet.js Alice
# Output: Hello, Alice!
```

## Hỗ trợ TypeScript {#typescript-support}

Xec nạp các script TypeScript mà không cần bước biên dịch riêng biệt. Việc biên dịch chuyển đổi tại thời điểm chạy không thay thế bước kiểm tra `tsc --noEmit`:

```typescript
// deploy.ts
import { $ } from '@xec-sh/core';
import type { ProcessPromise } from '@xec-sh/core';

interface DeployOptions {
  environment: 'dev' | 'staging' | 'prod';
  version: string;
}

async function deploy(options: DeployOptions): Promise<void> {
  const { environment, version } = options;
  
  // Type-safe command execution
  const result: ProcessPromise = $`npm run ${`deploy:${environment}`} -- ${version}`;
  await result;
  
  console.log(`Deployed version ${version} to ${environment}`);
}

// The project must define deploy:dev, deploy:staging and deploy:prod scripts.
const environment = args[0] || 'dev';
if (environment !== 'dev' && environment !== 'staging' && environment !== 'prod') {
  throw new Error('Expected dev, staging or prod');
}
const options: DeployOptions = { environment, version: args[1] || '1.0.0' };

await deploy(options);
```

## Mẫu Async/Await {#asyncawait-patterns}

Tất cả các lượt thực thi lệnh đều bất đồng bộ và trả về promise:

```javascript
// async-example.js
import { $ } from '@xec-sh/core';

// Sequential execution
async function sequentialCommands() {
  await $`echo "Step 1"`;
  await $`echo "Step 2"`;
  await $`echo "Step 3"`;
}

// Parallel execution
async function parallelCommands() {
  const outputs = await Promise.all([
    $`echo "Task 1"`.text(),
    $`echo "Task 2"`.text(),
    $`echo "Task 3"`.text()
  ]);
  
  outputs.forEach((output, i) => {
    console.log(`Task ${i + 1}: ${output}`);
  });
}

// Error handling
async function safeExecution() {
  try {
    await $`ls /nonexistent`;
  } catch (error) {
    console.error('Command failed:', error instanceof Error ? error.message : String(error));
  }
}

await sequentialCommands();
await parallelCommands();
await safeExecution();
```

## Làm việc với đầu ra {#working-with-output}

Các lệnh trả về đối tượng chứa stdout, stderr và mã thoát (exit code):

```javascript
// output.js
import { $ } from '@xec-sh/core';

// Capture output
const result = await $`ls -la`;
console.log('Files:', result.stdout);
console.log('Exit code:', result.exitCode);

// Check if command succeeded
if (result.exitCode === 0) {
  console.log('Command succeeded');
}

// Stream output in real-time
await $`echo "Line 1"; sleep 1; echo "Line 2"`.pipe(process.stdout);

// Quiet execution (suppress output)
await $`echo "This won't be displayed"`.quiet();

// Verbose mode (show command being executed)
const previousVerbose = $.verbose;
try {
  $.verbose = true;
  await $`echo "Verbose output"`;
} finally {
  $.verbose = previousVerbose;
}
```

## Biến ngữ cảnh của script {#script-context-variables}

Ngoài `$` và các biến toàn cục tiện ích, các script gắn với target nhận thêm `$target` và
`$targetInfo` (xem
[Ngữ cảnh thực thi script](./execution-context.md)):

```javascript
// context.js
import { $ } from '@xec-sh/core';

// Standard module facilities work as usual
console.log('Script arguments:', args);
console.log('Script URL:', import.meta.url);

// When running via xec run / xec on / xec in
if (typeof $target !== 'undefined') {
  console.log('Target info:', $targetInfo);
  
  // Execute on target
  await $target`ls -la`;
  
  // Execute locally (always available)
  await $`ls -la`;
}
```

## Script tương tác {#interactive-scripts}

Các script có thể dùng hộp thoại nhắc (prompt) để tương tác với người dùng:

```javascript
// interactive.js
import { $ } from '@xec-sh/core';
import * as kit from '@xec-sh/kit';

// Ask for user input
const name = await kit.text({
  message: 'What is your name?',
  placeholder: 'John Doe'
});

const shouldContinue = await kit.confirm({
  message: 'Do you want to continue?'
});

if (kit.isCancel(name) || kit.isCancel(shouldContinue)) throw new Error('Cancelled');

if (shouldContinue) {
  await $`echo "Hello, ${name}!"`;
}

// Select from options
const environment = await kit.select({
  message: 'Choose environment:',
  options: [
    { value: 'dev', label: 'Development' },
    { value: 'staging', label: 'Staging' },
    { value: 'prod', label: 'Production' }
  ]
});

if (kit.isCancel(environment)) throw new Error('Cancelled');
console.log(`Selected ${environment}`);
```

## Chế độ theo dõi {#watch-mode}

Chạy script ở chế độ theo dõi (watch mode) để tự động thực thi lại khi tệp thay đổi:

```bash
xec run script.js --watch
```

Script của bạn sẽ chạy lại bất cứ khi nào bạn lưu thay đổi, giúp vòng lặp phát triển nhanh hơn.

## Kiểu spinner {#spinner-styles}

Xec cung cấp nhiều kiểu spinner tích hợp sẵn với cơ chế tự động dự phòng cho các môi trường terminal khác nhau:

```javascript
import * as kit from '@xec-sh/kit';

// Available spinner styles
const styles = [
  'braille', // Default: smooth Braille pattern (⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏)
  'circle',  // Traditional circle (◐◓◑◒)
  'dots',    // Pulsing dots (⠄⠆⠇⠋⠙⠸⠰⠠⠰⠸⠙⠋⠇⠆)
  'line',    // Minimal line (-\\|/)
  'arrow',   // Arrow rotation (←↖↑↗→↘↓↙)
  'binary',  // Binary style (01)
  'moon'     // Moon phases (🌑🌒🌓🌔🌕🌖🌗🌘)
];

// Use different styles
const spinner1 = kit.spinner({ style: 'braille' });
const spinner2 = kit.spinner({ style: 'arrow' });
const spinner3 = kit.spinner({ style: 'moon' });

// Custom frames
const customSpinner = kit.spinner({
  frames: ['🌟', '⭐', '✨', '💫'],
  delay: 150
});
```

Mỗi kiểu tự động hạ cấp mượt mà trong các terminal không hỗ trợ Unicode:

- **Terminal Unicode**: Đầy đủ khung hình động với thời gian tối ưu
- **Terminal ASCII**: Khung hình dự phòng đơn giản hóa với độ trễ đã điều chỉnh
- **Môi trường CI**: Tối ưu hóa cho khả năng đọc nhật ký

## Bước tiếp theo {#next-steps}

- Tìm hiểu về [ngữ cảnh thực thi](./execution-context.md) và làm việc với các target
- Khám phá [các mẫu thực thi lệnh](./command-execution.md) để sử dụng nâng cao
- Thiết lập [cấu hình TypeScript](./typescript-setup.md) để tăng độ an toàn kiểu dữ liệu
- Khám phá [các mẫu xử lý lỗi](../patterns/error-handling.md) để viết script bền vững

## Ví dụ hoàn chỉnh {#complete-example}

Đây là một ví dụ hoàn chỉnh kết hợp nhiều khái niệm:

```javascript
// build-and-deploy.js
import { $ } from '@xec-sh/core';
import * as kit from '@xec-sh/kit';

async function main() {
  // Show intro
  kit.intro(kit.prism.cyan('Build and Deploy Script'));
  
  // Get deployment target
  const target = await kit.select({
    message: 'Select deployment target:',
    options: [
      { value: 'local', label: 'Local Development' },
      { value: 'staging', label: 'Staging Server' },
      { value: 'production', label: 'Production Server' }
    ]
  });
  
  if (kit.isCancel(target)) { kit.cancel('Cancelled'); return; }

  // Build the project with different spinner styles
  const buildSpinner = kit.spinner({ style: 'braille' });
  const testSpinner = kit.spinner({ style: 'arrow' });
  buildSpinner.start('Building project...');

  try {
    await $`npm run build`;
    buildSpinner.stop('Build complete');

    // Run tests with arrow style
    testSpinner.start('Running tests...');
    await $`npm test`;
    testSpinner.stop('Tests passed');
    
    // Deploy based on target
    if (target === 'production') {
      const confirm = await kit.confirm({
        message: 'Are you sure you want to deploy to production?'
      });
      
      if (kit.isCancel(confirm) || !confirm) {
        kit.cancel('Deployment cancelled');
        return;
      }
    }
    
    buildSpinner.start(`Deploying to ${target}...`);
    await $`npm run deploy:${target}`;
    buildSpinner.stop(`Deployed to ${target}`);
    
    // Show success
    kit.outro(kit.prism.green('✨ Deployment complete!'));
    
  } catch (error) {
    buildSpinner.stop('Failed');
    testSpinner.stop('Failed');
    kit.log.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

await main();
```

Ví dụ này minh họa:
- Hộp thoại tương tác cho đầu vào người dùng
- Chỉ báo tiến trình với spinner
- Logic điều kiện dựa trên lựa chọn của người dùng
- Xử lý lỗi với mã thoát phù hợp
- Đầu ra có màu sắc để dễ đọc hơn
