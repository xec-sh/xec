---
sidebar_position: 4
title: "除錯技巧"
description: "Xec 指令碼與自動化流程的進階除錯技巧"
slug: "/zh-tw/docs/guides/development/debugging"
locale: "zh-tw"
canonicalId: "guides/development/debugging"
canonicalSha256: "91942e624e2ebc0c"
---

# 除錯技巧 {#debugging-techniques}

## 問題 {#problem}

在多個環境（本地、SSH、Docker、Kubernetes）之間為分散式指令碼除錯相當具挑戰性。傳統除錯器在遠端執行時往往難以發揮作用，而要釐清問題所在，則需要掌握命令執行、環境狀態與錯誤傳播的可見度。

## 先決條件 {#prerequisites}

- 已安裝 Xec CLI 及其開發相依套件
- Node.js 除錯工具（`node --inspect`）
- 瞭解 Xec 執行模型
- 用於除錯的 Chrome DevTools 或 VS Code

## 解決方案 {#solution}

### 步驟 1：啟用除錯模式 {#step-1-enable-debug-mode}

為您正在調查的指令碼啟用 CLI 的詳細診斷資訊。

```bash
xec --verbose run scripts/check.ts
```

若要在指令碼內部取得命令層級的輸出，請設定 `$.verbose = true`。若要為執行 Xec 的 Node 處理程序除錯，請在已安裝的 CLI 進入點上使用 Node 的檢視器（inspector）。

```bash
node --inspect-brk=127.0.0.1:9229 "$(command -v xec)" run scripts/check.ts
```

將除錯器附加至回環（loopback）檢視器端點，並在指令碼中設定中斷點。存取遠端檢視器時，請使用 SSH 通道（tunnel）。

### 步驟 2：命令層級除錯 {#step-2-command-level-debugging}

使用詳細輸出為個別命令除錯：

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

### 步驟 3：遠端除錯 {#step-3-remote-debugging}

為在遠端目標上執行的指令碼除錯：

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

### 步驟 4：互動式除錯 {#step-4-interactive-debugging}

對於已將 `tsx` 安裝為開發相依套件的專案，VS Code 可以啟動匯入公開 Xec 套件的獨立指令碼。對於同樣需要注入 CLI 全域變數的指令碼，請使用上述的 CLI 檢視器命令。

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

使用中斷點為指令碼除錯：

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

### 步驟 5：日誌記錄與追蹤 {#step-5-logging-and-tracing}

訂閱引擎的結構化事件。這會保留可呼叫與可鏈結的 API，並使用其現有的診斷遮罩機制。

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

### 步驟 6：錯誤分析 {#step-6-error-analysis}

保留分類後的錯誤與小型的操作內容（context）。頂層呼叫端可將此紀錄轉發至其現有的日誌記錄器並設定結束狀態。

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

## 最佳實務 {#best-practices}

1. **使用結構化日誌記錄**
   - 採用便於機器解析的 JSON 格式
   - 維持一致的日誌層級
   - 包含內容資訊

2. **漸進式除錯**
   - 從詳細輸出開始
   - 視需要加入鎖定目標的除錯資訊
   - 最後再使用互動式除錯器

3. **保留除錯資訊**
   - 儲存命令輸出
   - 擷取環境狀態
   - 記錄計時資訊

4. **測試除錯指令碼**
   - 撰寫除錯專用的測試案例
   - 驗證錯誤處理邏輯
   - 檢查日誌輸出格式

5. **記錄除錯旗標**
   - 列出所有除錯選項
   - 提供使用範例
   - 說明輸出格式

## 常見陷阱 {#common-pitfalls}

1. **在正式環境中除錯**
   - ❌ 忘記關閉除錯模式
   - ✅ 使用特定環境的除錯設定

2. **日誌中包含敏感資料**
   - ❌ 記錄密碼或權杖（token）
   - ✅ 清理並遮罩敏感資訊

3. **效能影響**
   - ❌ 在迴圈中過度記錄日誌
   - ✅ 使用條件式日誌記錄

4. **遺失除錯輸出**
   - ❌ 未擷取 stderr
   - ✅ 適當地重新導向所有串流

## 疑難排解 {#troubleshooting}

### 問題：除錯器無法附加 {#issue-debugger-not-attaching}
```bash
# Check if port is available
lsof -i :9229

# Use different port
node --inspect=127.0.0.1:9230 "$(command -v xec)" run script.js

# For remote debugging
ssh -L 9229:localhost:9229 user@server
```

### 問題：遺失堆疊追蹤（Stack Trace） {#issue-missing-stack-traces}
```javascript
// Enable long stack traces
Error.stackTraceLimit = Infinity;

// Or use
process.env.NODE_OPTIONS = '--stack-trace-limit=1000';
```

### 問題：未擷取到非同步錯誤 {#issue-async-errors-not-caught}
請 `await` 指令碼的進入點，使其失敗能夠傳達至單一最終處理常式。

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

### 問題：命令停滯或失控 {#issue-hung-or-runaway-commands}

為命令設定期限並檢查分類後的失敗原因。非零結束與逾時屬於不同的結果。

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('2m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind, error.message);
  throw error;
}
```

### 問題：遠端除錯連線失敗 {#issue-remote-debug-connection-failed}
```yaml
# Configure SSH for debugging
Host debug-server
  HostName server.example.com
  User deploy
  LocalForward 9229 localhost:9229
  ServerAliveInterval 60
```

## 相關指南 {#related-guides}

- [開發環境](./dev-environments.md) - 設定開發環境
- [錯誤處理](../advanced/error-handling.md) - 健全的錯誤處理
- [測試](../automation/testing.md) - 測試 Xec 指令碼
