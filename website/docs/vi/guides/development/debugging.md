---
sidebar_position: 4
title: "Kỹ thuật gỡ lỗi"
description: "Các kỹ thuật gỡ lỗi nâng cao cho script và tự động hóa Xec"
slug: "/vi/docs/guides/development/debugging"
locale: "vi"
canonicalId: "guides/development/debugging"
canonicalSha256: "91942e624e2ebc0c"
---

# Kỹ thuật gỡ lỗi {#debugging-techniques}

## Vấn đề {#problem}

Việc gỡ lỗi các script phân tán chạy qua nhiều môi trường (cục bộ, SSH, Docker, Kubernetes) rất khó khăn. Các trình gỡ lỗi truyền thống không hoạt động hiệu quả với việc thực thi từ xa, và để hiểu rõ nguyên nhân sự cố đòi hỏi khả năng quan sát vào quá trình chạy lệnh, trạng thái môi trường và sự lan truyền lỗi.

## Điều kiện tiên quyết {#prerequisites}

- Đã cài đặt Xec CLI cùng các phụ thuộc phát triển
- Công cụ gỡ lỗi của Node.js (`node --inspect`)
- Hiểu mô hình thực thi của Xec
- Chrome DevTools hoặc VS Code để gỡ lỗi

## Giải pháp {#solution}

### Bước 1: Bật chế độ gỡ lỗi {#step-1-enable-debug-mode}

Bật chẩn đoán chi tiết của CLI cho script bạn đang kiểm tra.

```bash
xec --verbose run scripts/check.ts
```

Để xem đầu ra ở mức từng lệnh bên trong script, hãy đặt `$.verbose = true`. Để gỡ lỗi tiến trình Node đang chạy Xec, hãy dùng trình inspector của Node trên điểm vào CLI đã cài đặt.

```bash
node --inspect-brk=127.0.0.1:9229 "$(command -v xec)" run scripts/check.ts
```

Gắn trình gỡ lỗi vào endpoint inspector loopback và đặt breakpoint trong script. Dùng SSH tunnel khi cần truy cập inspector ở máy từ xa.

### Bước 2: Gỡ lỗi ở mức từng lệnh {#step-2-command-level-debugging}

Gỡ lỗi từng lệnh riêng lẻ với đầu ra chi tiết:

```javascript
#!/usr/bin/env xec

import { $, quoteForShell, dialectFor } from '@xec-sh/core';

// Enable verbose mode for specific commands
$.verbose = true;

// The result already carries the command, timing and output — no separate
// trace call needed
const result = await $`ls -la`;
console.log('Command:', result.command);
console.log('Exit code:', result.exitCode);
console.log('Duration:', result.duration, 'ms');
console.log('Output:', result.stdout);

// stdout and stderr interleaved in the order they actually arrived
console.log('Interleaved:', result.stdall);

// The exact bytes written, for output that isn't text
const raw = result.buffer();

// Debug command construction
const cmd = 'git';
const args = ['status', '--short'];
const dialect = dialectFor(true);
console.log('Executing:', [cmd, ...args].map(part => quoteForShell(part, dialect)).join(' '));
await $.exec(cmd, { args, shell: false });

// Build a command pipeline
const pipeline = $`cat file.txt`
  .pipe('grep pattern')
  .pipe('wc -l');

const lineCount = await pipeline.text();
console.log('Line count:', lineCount);
```

### Bước 3: Gỡ lỗi từ xa {#step-3-remote-debugging}

Gỡ lỗi các script đang chạy trên những đích thực thi từ xa:

```javascript
#!/usr/bin/env xec

import { $ } from '@xec-sh/core';

// Debug SSH execution
$.verbose = true; // echo each command as it runs, on this host or any other

const ssh = $.ssh({
  host: 'server.example.com',
  username: 'deploy'
});

// Add debugging commands
await ssh`echo "Current directory: $(pwd)"`;
await ssh`node --version`;
await ssh`echo "User: $(whoami)"`;

// Debug with breakpoints
debugger;  // Breakpoint for Node inspector
const result = await ssh`./deploy.sh`;

// Preserve the original error and report its standard message.
try {
  await ssh`./might-fail.sh`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  throw error;
}

// Debug Docker execution
const docker = $.docker({
  container: 'myapp'
});

// Inspect container state
await docker`ps aux`;
await docker`df -h`;
await docker`cat /proc/meminfo`;
```

### Bước 4: Gỡ lỗi tương tác {#step-4-interactive-debugging}

Với dự án đã cài đặt `tsx` làm dev dependency, VS Code có thể khởi chạy trực tiếp một script độc lập có import các gói công khai của Xec. Hãy dùng lệnh inspector CLI ở trên cho các script cần các biến toàn cục được CLI tiêm vào.

```json
// .vscode/launch.json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "node",
      "request": "launch",
      "name": "Debug Xec Script",
      "program": "${workspaceFolder}/.xec/scripts/debug-me.js",
      "runtimeExecutable": "node",
      "runtimeArgs": ["--import", "tsx"],
      "console": "integratedTerminal",
      "skipFiles": ["<node_internals>/**"]
    }
  ]
}
```

Gỡ lỗi script với các breakpoint:

```javascript
#!/usr/bin/env xec
// .xec/scripts/debug-me.js

import { $ } from '@xec-sh/core';

/** @param {string} env */
async function deployStep(env) {
  debugger;  // VS Code will break here
  
  const config = await loadConfig(env);
  console.log('Configuration loaded for', env);
  
  debugger;  // Another breakpoint
  
  await $`npm run build`;
  await $`npm test`;
  
  return config;
}

/** @param {string} env */
async function loadConfig(env) {
  // Set conditional breakpoints
  if (env === 'production') {
    debugger;
  }
  
  return JSON.parse(
    await $.readFile(`.xec/config.${env}.json`)
  );
}

// Main execution
const env = process.argv[2] || 'development';
await deployStep(env);
```

### Bước 5: Ghi log và truy vết {#step-5-logging-and-tracing}

Đăng ký lắng nghe các sự kiện có cấu trúc của engine. Cách này giữ nguyên API vừa gọi được trực tiếp vừa nối chuỗi được, đồng thời tận dụng sẵn cơ chế che dữ liệu nhạy cảm khi chẩn đoán.

```typescript
import { $, dispose } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(JSON.stringify({ type: 'start', command: event.command, adapter: event.adapter }));
});
$.on('command:complete', event => {
  console.log(JSON.stringify({ type: 'complete', exitCode: event.exitCode, duration: event.duration }));
});
$.on('command:error', event => {
  console.error(JSON.stringify({ type: 'error', error: event.error, duration: event.duration }));
});

try {
  await $`node --version`;
} finally {
  await dispose();
}
```

### Bước 6: Phân tích lỗi {#step-6-error-analysis}

Giữ lại lỗi đã phân loại cùng một ngữ cảnh thao tác nhỏ gọn. Thành phần gọi ở cấp cao nhất có thể chuyển bản ghi này tới logger sẵn có của nó và thiết lập mã thoát tương ứng.

```typescript
import { $, CommandError, ExecutionError, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(JSON.stringify({
    operation: 'build',
    target: 'local',
    kind: error instanceof ExecutionError ? error.kind : 'application-error',
    exitCode: error instanceof CommandError ? error.exitCode : undefined,
    message: error instanceof Error ? error.message : String(error),
  }));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

## Thực hành tốt nhất {#best-practices}

1. **Sử dụng log có cấu trúc**
   - Định dạng JSON để máy dễ phân tích
   - Mức log nhất quán
   - Đầy đủ thông tin ngữ cảnh

2. **Gỡ lỗi tăng dần**
   - Bắt đầu bằng đầu ra chi tiết
   - Bổ sung gỡ lỗi có trọng tâm
   - Dùng trình gỡ lỗi tương tác ở bước cuối

3. **Lưu giữ thông tin gỡ lỗi**
   - Lưu lại đầu ra của lệnh
   - Ghi nhận trạng thái môi trường
   - Ghi log thông tin thời gian thực thi

4. **Kiểm thử các script gỡ lỗi**
   - Có các test case riêng cho kịch bản gỡ lỗi
   - Xác minh cơ chế xử lý lỗi
   - Kiểm tra định dạng đầu ra của log

5. **Tài liệu hóa các cờ gỡ lỗi**
   - Liệt kê tất cả tùy chọn gỡ lỗi
   - Cung cấp ví dụ minh họa
   - Giải thích định dạng đầu ra

## Những sai lầm thường gặp {#common-pitfalls}

1. **Gỡ lỗi trên môi trường Production**
   - ❌ Để chế độ gỡ lỗi luôn bật
   - ✅ Dùng cấu hình gỡ lỗi theo từng môi trường

2. **Dữ liệu nhạy cảm trong log**
   - ❌ Ghi log mật khẩu hoặc token
   - ✅ Che lọc thông tin nhạy cảm

3. **Ảnh hưởng tới hiệu năng**
   - ❌ Ghi log quá nhiều bên trong vòng lặp
   - ✅ Dùng cơ chế ghi log có điều kiện

4. **Mất đầu ra gỡ lỗi**
   - ❌ Không thu thập `stderr`
   - ✅ Chuyển hướng đầy đủ và phù hợp tất cả các stream

## Khắc phục sự cố {#troubleshooting}

### Sự cố: Trình gỡ lỗi không gắn được vào tiến trình {#issue-debugger-not-attaching}
```bash
# Check if port is available
lsof -i :9229

# Use different port
node --inspect=127.0.0.1:9230 "$(command -v xec)" run script.js

# For remote debugging
ssh -L 9229:localhost:9229 user@server
```

### Sự cố: Thiếu stack trace {#issue-missing-stack-traces}
```javascript
// Enable long stack traces
Error.stackTraceLimit = Infinity;

// Or use
process.env.NODE_OPTIONS = '--stack-trace-limit=1000';
```

### Sự cố: Lỗi bất đồng bộ không được bắt {#issue-async-errors-not-caught}
Hãy `await` điểm vào của script để mọi lỗi đều đi tới một trình xử lý cuối cùng duy nhất.

```typescript
import { $, dispose } from '@xec-sh/core';

async function check(): Promise<void> {
  await $`npm test`;
}
try {
  await check();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### Sự cố: Lệnh bị treo hoặc chạy quá lâu không dừng {#issue-hung-or-runaway-commands}

Đặt giới hạn thời gian cho lệnh và kiểm tra lỗi đã phân loại. Mã thoát khác 0 và hết thời gian chờ là hai kết quả khác nhau.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('2m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind, error.message);
  throw error;
}
```

### Sự cố: Kết nối gỡ lỗi từ xa thất bại {#issue-remote-debug-connection-failed}
```yaml
# Configure SSH for debugging
Host debug-server
  HostName server.example.com
  User deploy
  LocalForward 9229 localhost:9229
  ServerAliveInterval 60
```

## Tài liệu hướng dẫn liên quan {#related-guides}

- [Môi trường phát triển](./dev-environments.md) - Thiết lập môi trường phát triển
- [Xử lý lỗi](../advanced/error-handling.md) - Xử lý lỗi vững chắc
- [Kiểm thử](../automation/testing.md) - Kiểm thử các script Xec
