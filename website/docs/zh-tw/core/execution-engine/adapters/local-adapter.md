---
sidebar_label: "本地配接器"
title: "LocalAdapter"
description: "透過 child_process 在本地系統執行命令"
slug: "/zh-tw/docs/core/execution-engine/adapters/local-adapter"
locale: "zh-tw"
canonicalId: "core/execution-engine/adapters/local-adapter"
canonicalSha256: "500839bc9c6f2698"
---

# LocalAdapter - 本地執行 {#localadapter---local-execution}

LocalAdapter 透過 Node.js 的 `child_process` API 在本地系統中執行命令。這是最基礎且效能最高的配接器。

## 核心功能 {#core-features}

- ✅ 透過 spawn/spawnSync 直接執行
- ✅ 支援 Bun 執行時期
- ✅ 同步與非同步執行
- ✅ 串流輸出處理
- ✅ 完整的處理程序控制
- ✅ 極低的額外負擔

## 使用方式 {#usage}

### 基本執行 {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// LocalAdapter is used by default
await $`ls -la`;

// Explicit specification
const local = $.local();
await local`pwd`;
```

### 組態設定 {#configuration}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,                // Unix user ID
      gid: 1000,                // Unix group ID
      killSignal: 'SIGTERM',    // Signal for termination
      defaultShell: '/bin/bash' // Default shell
    }
  }
});
```

## 執行模式 {#execution-modes}

### Shell 模式 {#shell-mode}

```typescript
// Automatic shell (true)
await $`echo $HOME && ls *.txt`;

// Specific shell
await $`echo $0`.shell('/bin/zsh');

// Without shell (false) - safer
await $`ls`.shell(false);
```

### 同步執行 {#synchronous-execution}

```typescript
import { LocalAdapter } from '@xec-sh/core';

const adapter = new LocalAdapter();
const result = adapter.executeSync({ command: 'node', args: ['--version'], shell: false });
console.log(result.stdout);
```

## 處理程序管理 {#process-management}

### 訊號與終止 {#signals-and-termination}

```typescript
// Graceful shutdown with timeout
const server = $`node server.js`;

setTimeout(() => {
  server.kill('SIGTERM');  // Graceful termination
  
  setTimeout(() => {
    server.kill('SIGKILL'); // Force termination
  }, 5000);
}, 30000);

await server;
```

### AbortController {#abortcontroller}

```typescript
const controller = new AbortController();

const longTask = $`sleep 100`.signal(controller.signal);

// Cancel after 5 seconds
setTimeout(() => controller.abort(), 5000);

try {
  await longTask;
} catch (error) {
  console.log('Task aborted');
}
```

在以 Node 為基礎的本地配接器上，取消操作的作用範圍僅限於該命令的生命週期。已中止的訊號會阻止處理程序建立；當命令完成、失敗或逾時時，會移除中止監聽器。在命令結算（settle）後重複使用或中止控制器，不會對先前的處理程序發送訊號。逾時或取消仍會使用所設定的本地終止訊號。

## 串流處理 {#stream-handling}

### Stdin {#stdin}

```typescript
import { $ } from '@xec-sh/core';
import { createReadStream } from 'node:fs';

await $.with({ stdin: 'Hello, World!' })`cat`;
await $.with({ stdin: Buffer.from('binary data') })`cat`;
const input = createReadStream('input.txt');
try {
  await $.with({ stdin: input })`sort`;
} finally {
  input.destroy();
}
```

### Stdout/Stderr {#stdoutstderr}

```typescript
// Redirect to file
import { createWriteStream } from 'fs';
const output = createWriteStream('output.txt');
await $`ls -la`.stdout(output);

// Inherit - output to console
await $`npm install`.stdout('inherit').stderr('inherit');

// Ignore - ignore output
await $`noisy-command`.stdout('ignore');

// Pipe - default, collects output
const result = await $`echo test`.stdout('pipe');
console.log(result.stdout); // 'test\n'
```

## 環境與內容 {#environment-and-context}

### 工作目錄 {#working-directory}

```typescript
// Change directory
await $`pwd`.cwd('/tmp');  // Output: /tmp

// Chain with cd
const project = $.cd('/projects/my-app');
await project`npm install`;
await project`npm test`;
```

### 環境變數 {#environment-variables}

```typescript
// Add variables
await $`node app.js`.env({
  NODE_ENV: 'production',
  PORT: '3000'
});

// Merge with existing
const withEnv = $.env({ API_KEY: 'secret' });
await withEnv`curl $API_URL`;

// Clear environment
await $`printenv`.env({});  // Empty environment
```

## 錯誤處理 {#error-handling}

### 結束代碼 {#exit-codes}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error({ exitCode: error.exitCode, stderr: error.stderr });
}
const result = await $`exit 1`.nothrow();
console.log(result.ok);
```

### 逾時 {#timeouts}

```typescript
// Execution timeout
try {
  await $`sleep 100`.timeout(1000);  // 1 second
} catch (error) {
  console.log('Command timed out');
}

// With custom signal
await $`server`.timeout(5000, 'SIGINT');
```

## 互動模式 {#interactive-mode}

```typescript
import { $ } from '@xec-sh/core';

await $`npm init`.interactive();
await $.with({ stdin: process.stdin })`cat`.stdout('inherit').stderr('inherit');
```

## 執行時期選擇 {#runtime-selection}

使用 Node、Bun 或 Deno 啟動指令碼。本地配接器使用它們共享的 `node:child_process` API，因此取消、輸出傳遞與清理皆遵循同一套實作。`preferBun` 與 `forceImplementation` 已於 Xec 0.12 移除；請將它們從配接器組態中移除。

## 效能 {#performance}

### 模式比較 {#mode-comparison}

| 模式 | 速度 | 安全性 | 用途 |
|------|-------|----------|-------|
| shell: false | 快速 | 高 | 簡單命令 |
| shell: true | 中等 | 中 | 複雜管線 |
| shell: '/bin/sh' | 快速 | 中 | POSIX 相容性 |
| sync | 極快 | 高 | 指令碼、CLI |

### 最佳化 {#optimizations}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c ${files}`;
```

## 平台專屬命令 {#platform-specific-commands}

```typescript
import { platform } from 'os';

// Cross-platform commands
const isWindows = platform() === 'win32';
const listCmd = isWindows ? 'dir' : 'ls -la';
await $`${listCmd}`;

// Or through shell
if (isWindows) {
  await $`dir`.shell('cmd.exe');
} else {
  await $`ls -la`.shell('/bin/bash');
}
```

## 除錯 {#debugging}

### 命令日誌記錄 {#command-logging}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

$.on('command:start', ({ command, cwd }) => {
  console.log(`[LOCAL] Executing: ${command} in ${cwd}`);
});

$.on('command:complete', ({ exitCode, duration }) => {
  console.log(`[LOCAL] Completed: exit=${exitCode}, time=${duration}ms`);
});
```

### 詳細輸出 {#detailed-output}

```typescript
// Verbose mode
const verbose = $.with({
  stdout: 'inherit',
  stderr: 'inherit'
});

await verbose`npm install`;  // Real-time output
```

## 安全性 {#security}

### 防範注入攻擊 {#injection-prevention}

```typescript
// Dangerous - shell injection
const userInput = "'; rm -rf /";
await $.raw`echo ${userInput}`;  // DON'T DO THIS!

// Safe - automatic escaping
await $`echo ${userInput}`;  // Output: '; rm -rf /

// Even safer - without shell
await $.local().execute({
  command: 'echo',
  args: [userInput],
  shell: false
});
```

### 資源限制 {#resource-limitation}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.with({ maxBuffer: 1024 * 1024 })`generate-report`.timeout('5s');
console.log(result.stdout);
```

## 使用範例 {#usage-examples}

### Git 操作 {#git-operations}

```typescript
async function gitStatus() {
  const status = await $`git status --porcelain`.text();
  if (status) {
    const files = status.split('\n').filter(Boolean);
    console.log(`Changed files: ${files.length}`);
    
    for (const file of files) {
      const [status, path] = file.split(/\s+/);
      console.log(`  ${status}: ${path}`);
    }
  }
}
```

### 系統監控 {#system-monitoring}

```typescript
async function systemInfo() {
  const [cpu, memory, disk] = await Promise.all([
    $`top -bn1 | head -5`.text(),
    $`free -h`.text(),
    $`df -h`.text()
  ]);
  
  return { cpu, memory, disk };
}
```

### 建置管線 {#build-pipeline}

```typescript
async function build() {
  // Clean
  await $`rm -rf dist`;
  
  // Install dependencies
  await $`npm ci`.stdout('inherit');
  
  // Linting
  const lintResult = await $`npm run lint`.nothrow();
  if (lintResult.exitCode !== 0) {
    console.warn('Lint warnings:', lintResult.stderr);
  }
  
  // Build
  await $`npm run build`;
  
  // Tests
  await $`npm test`;
}
```

## 疑難排解 {#troubleshooting}

### PATH 問題 {#path-issues}

```typescript
// Explicit path specification
await $`/usr/local/bin/node script.js`;

// Or through env
await $`node script.js`.env({
  PATH: '/usr/local/bin:/usr/bin:/bin'
});
```

### 編碼問題 {#encoding-issues}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({ encoding: 'latin1' }));
try {
  const result = await run`cat file.txt`;
  console.log(result.stdout);
} finally {
  await run.dispose();
}
```

### 殭屍處理程序 {#zombie-processes}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  await engine.run`long-running-task`;
} finally {
  await engine.dispose();
}
```

## 總結 {#conclusion}

LocalAdapter 是在本地系統中快速且安全執行命令的基礎。其優勢包括：

- **效能**：極低的額外負擔
- **彈性**：完整的處理程序控制
- **安全性**：自動跳脫處理
- **相容性**：適用於所有支援 Node.js 的環境
- **簡潔性**：直覺的 API
