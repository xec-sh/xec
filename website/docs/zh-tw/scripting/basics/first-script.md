---
title: "第一個腳本"
description: "撰寫並執行您的第一個 Xec 腳本"
slug: "/zh-tw/docs/scripting/basics/first-script"
locale: "zh-tw"
canonicalId: "scripting/basics/first-script"
canonicalSha256: "38def13edfa44453"
---

# 撰寫您的第一個 Xec 腳本 {#writing-your-first-xec-script}

Xec 腳本是一個能在本地與遠端環境中執行命令的 JavaScript 或 TypeScript 檔案。本指南將帶您建立第一個腳本。

## 基本腳本結構 {#basic-script-structure}

最精簡的 Xec 腳本就是一個使用 `$` 樣板字面值來執行命令的 JavaScript 或 TypeScript 檔案：

```javascript
// hello.js
import { $ } from '@xec-sh/core';

// Execute a simple command
await $`echo "Hello from Xec!"`;

// Get the current directory
const pwd = await $`pwd`.text();
console.log(`Current directory: ${pwd}`);
```

## 執行您的腳本 {#running-your-script}

使用 `xec run` 命令來執行您的腳本：

```bash
xec run hello.js
```

## 腳本引數 {#script-arguments}

腳本會透過全域變數 `args` 接收命令列引數：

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

帶入引數執行：
```bash
xec greet.js Alice
# Output: Hello, Alice!
```

## TypeScript 支援 {#typescript-support}

Xec 載入 TypeScript 腳本時無須額外的編譯步驟。執行時期的即時轉譯並不能取代 `tsc --noEmit` 型別檢查：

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

## Async/Await 模式 {#asyncawait-patterns}

所有命令執行皆為非同步操作並會回傳 Promise：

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

## 處理命令輸出 {#working-with-output}

命令會回傳包含 stdout、stderr 與結束代碼的結果物件：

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

## 腳本執行內容變數 {#script-context-variables}

除了 `$` 與公用全域函式之外，綁定目標的腳本還會取得 `$target` 與 `$targetInfo`（請參閱[腳本執行內容](./execution-context.md)）：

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

## 互動式腳本 {#interactive-scripts}

腳本可以使用互動式提示來接收使用者輸入：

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

## 監看模式 {#watch-mode}

以監看模式執行腳本，即可在檔案變更時自動重新執行：

```bash
xec run script.js --watch
```

每當您儲存變更時，腳本就會自動重新執行，讓開發迭代更加迅速。

## 進度旋轉指示器樣式 {#spinner-styles}

Xec 提供數種內建的進度旋轉指示器（spinner）樣式，並能針對不同終端機環境自動降級：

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

每種樣式都能在非 Unicode 終端機中優雅地降級顯示：

- **Unicode 終端機**：完整動畫影格搭配最佳化時間間隔
- **ASCII 終端機**：簡化的備援字元影格與調整後的延遲
- **CI 環境**：針對日誌可讀性最佳化輸出

## 後續步驟 {#next-steps}

- 認識[執行內容](./execution-context.md)以及如何搭配目標運作
- 探索進階的[命令執行模式](./command-execution.md)
- 設定 [TypeScript 組態](./typescript-setup.md)以獲得更佳的型別安全
- 了解[錯誤處理模式](../patterns/error-handling.md)以打造穩健的腳本

## 完整範例 {#complete-example}

以下是一個結合多項概念的完整範例：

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

此範例展示了：
- 用於接收使用者輸入的互動式提示
- 搭配進度旋轉指示器的進度呈現
- 依據使用者選擇進行的條件分支邏輯
- 保留正確結束代碼的錯誤處理
- 提升可讀性的彩色終端機輸出
