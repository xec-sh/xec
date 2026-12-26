---
title: "初めてのスクリプト"
description: "最初の Xec スクリプトの作成と実行"
slug: "/ja/docs/scripting/basics/first-script"
locale: "ja"
canonicalId: "scripting/basics/first-script"
canonicalSha256: "38def13edfa44453"
---

# 最初の Xec スクリプトを書く {#writing-your-first-xec-script}

Xec スクリプトは、ローカルおよびリモート環境でコマンドを実行する JavaScript または TypeScript ファイルです。このガイドでは、最初のスクリプトを作成する手順を順を追って説明します。

## 基本的なスクリプト構造 {#basic-script-structure}

最小構成の Xec スクリプトは、コマンド実行に `$` テンプレートリテラルを使用するだけの JavaScript または TypeScript ファイルです。

```javascript
// hello.js
import { $ } from '@xec-sh/core';

// Execute a simple command
await $`echo "Hello from Xec!"`;

// Get the current directory
const pwd = await $`pwd`.text();
console.log(`Current directory: ${pwd}`);
```

## スクリプトの実行 {#running-your-script}

`xec run` コマンドを使用してスクリプトを実行します。

```bash
xec run hello.js
```

## スクリプト引数 {#script-arguments}

スクリプトはコマンドライン引数をグローバル変数 `args` として受け取ります。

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

引数を指定して実行します。
```bash
xec greet.js Alice
# Output: Hello, Alice!
```

## TypeScript のサポート {#typescript-support}

Xec は個別のコンパイルステップなしで TypeScript スクリプトを読み込みます。なお、実行時トランスパイルは `tsc --noEmit` による型検証の代わりにはなりません。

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

## Async/Await パターン {#asyncawait-patterns}

すべてのコマンド実行は非同期であり、Promise を返します。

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

## 出力の操作 {#working-with-output}

コマンドは stdout、stderr、および終了コードを含むオブジェクトを返します。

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

## スクリプトコンテキスト変数 {#script-context-variables}

`$` およびユーティリティグローバルに加えて、ターゲットがバインドされたスクリプトでは `$target` と `$targetInfo` を利用できます（[スクリプト実行コンテキスト](./execution-context.md)を参照）。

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

## インタラクティブスクリプト {#interactive-scripts}

スクリプトではユーザーとの対話のためにプロンプトを使用できます。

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

## ウォッチモード {#watch-mode}

ファイルの変更時に自動で再実行するには、ウォッチモードでスクリプトを実行します。

```bash
xec run script.js --watch
```

変更を保存するたびにスクリプトが再実行されるため、開発のイテレーションを高速化できます。

## スピナースタイル {#spinner-styles}

Xec には、さまざまなターミナル環境向けの自動フォールバックを備えた複数の組み込みスピナースタイルが用意されています。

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

各スタイルは非 Unicode ターミナルでも適切にフォールバックします。

- **Unicode ターミナル**: 最適なタイミングでアニメーションフレームを完全表示
- **ASCII ターミナル**: 遅延を調整した簡略化フォールバックフレームを表示
- **CI 環境**: ログの可読性に最適化された出力

## 次のステップ {#next-steps}

- [実行コンテキスト](./execution-context.md)とターゲットの扱い方を学ぶ
- より高度な使い方として[コマンド実行パターン](./command-execution.md)を確認する
- 型安全性を高めるために [TypeScript 設定](./typescript-setup.md)をセットアップする
- 堅牢なスクリプトのための[エラーハンドリングパターン](../patterns/error-handling.md)を見つける

## 完全な例 {#complete-example}

複数の概念を組み合わせた完全な例を以下に示します。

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

この例では以下の機能を示しています。
- ユーザー入力を受け取るインタラクティブプロンプト
- スピナーによる進捗表示
- ユーザーの選択に基づく条件分岐ロジック
- 適切な終了コードを伴うエラーハンドリング
- 可読性を高めるカラー出力
