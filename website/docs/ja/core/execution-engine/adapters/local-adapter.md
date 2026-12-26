---
sidebar_label: "Local Adapter"
title: "LocalAdapter"
description: "child_process を介したローカルシステムでのコマンド実行"
slug: "/ja/docs/core/execution-engine/adapters/local-adapter"
locale: "ja"
canonicalId: "core/execution-engine/adapters/local-adapter"
canonicalSha256: "500839bc9c6f2698"
---

# LocalAdapter - ローカル実行 {#localadapter---local-execution}

LocalAdapter は Node.js の child_process API を通じてローカルシステムでのコマンド実行を提供します。これは最も基本的でパフォーマンスの高いアダプターです。

## 主な機能 {#core-features}

- ✅ spawn/spawnSync による直接実行
- ✅ Bun ランタイムサポート
- ✅ 同期実行および非同期実行
- ✅ ストリーム出力処理
- ✅ 完全なプロセス制御
- ✅ 最小限のオーバーヘッド

## 使用方法 {#usage}

### 基本的な実行 {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// LocalAdapter is used by default
await $`ls -la`;

// Explicit specification
const local = $.local();
await local`pwd`;
```

### 設定 {#configuration}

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

## 実行モード {#execution-modes}

### シェルモード {#shell-mode}

```typescript
// Automatic shell (true)
await $`echo $HOME && ls *.txt`;

// Specific shell
await $`echo $0`.shell('/bin/zsh');

// Without shell (false) - safer
await $`ls`.shell(false);
```

### 同期実行 {#synchronous-execution}

```typescript
import { LocalAdapter } from '@xec-sh/core';

const adapter = new LocalAdapter();
const result = adapter.executeSync({ command: 'node', args: ['--version'], shell: false });
console.log(result.stdout);
```

## プロセス管理 {#process-management}

### シグナルと終了処理 {#signals-and-termination}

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

Node ベースのローカルアダプターでは、キャンセルはコマンドのライフタイムにスコープされています。すでに中断されたシグナルはプロセス生成を防止し、完了・失敗・タイムアウト時には abort リスナーが削除されます。コマンド完了後にコントローラーを再利用または中断しても、以前のプロセスにシグナルが送られることはありません。タイムアウトまたはキャンセル時には、引き続き設定されたローカル終了シグナルが使用されます。

## ストリーム処理 {#stream-handling}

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

## 環境とコンテキスト {#environment-and-context}

### 作業ディレクトリ {#working-directory}

```typescript
// Change directory
await $`pwd`.cwd('/tmp');  // Output: /tmp

// Chain with cd
const project = $.cd('/projects/my-app');
await project`npm install`;
await project`npm test`;
```

### 環境変数 {#environment-variables}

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

## エラーハンドリング {#error-handling}

### 終了コード {#exit-codes}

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

### タイムアウト {#timeouts}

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

## インタラクティブモード {#interactive-mode}

```typescript
import { $ } from '@xec-sh/core';

await $`npm init`.interactive();
await $.with({ stdin: process.stdin })`cat`.stdout('inherit').stderr('inherit');
```

## ランタイムの選択 {#runtime-selection}

Node、Bun、または Deno でスクリプトを起動してください。ローカルアダプターは共通の `node:child_process` API を使用するため、キャンセル、出力配信、およびクリーンアップは単一の実装に従います。`preferBun` と `forceImplementation` は Xec 0.12 で削除されました。アダプター設定から削除してください。

## パフォーマンス {#performance}

### モードの比較 {#mode-comparison}

| モード | 速度 | セキュリティ | 用途 |
|------|-------|----------|-------|
| shell: false | 高速 | 高い | シンプルなコマンド |
| shell: true | 中速 | 中程度 | 複雑なパイプライン |
| shell: '/bin/sh' | 高速 | 中程度 | POSIX 互換性 |
| sync | 非常に高速 | 高い | スクリプト、CLI |

### 最適化 {#optimizations}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c ${files}`;
```

## プラットフォーム固有のコマンド {#platform-specific-commands}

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

## デバッグ {#debugging}

### コマンドのロギング {#command-logging}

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

### 詳細出力 {#detailed-output}

```typescript
// Verbose mode
const verbose = $.with({
  stdout: 'inherit',
  stderr: 'inherit'
});

await verbose`npm install`;  // Real-time output
```

## セキュリティ {#security}

### インジェクション防止 {#injection-prevention}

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

### リソース制限 {#resource-limitation}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.with({ maxBuffer: 1024 * 1024 })`generate-report`.timeout('5s');
console.log(result.stdout);
```

## 使用例 {#usage-examples}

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

### システム監視 {#system-monitoring}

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

### ビルドパイプライン {#build-pipeline}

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

## トラブルシューティング {#troubleshooting}

### PATH の問題 {#path-issues}

```typescript
// Explicit path specification
await $`/usr/local/bin/node script.js`;

// Or through env
await $`node script.js`.env({
  PATH: '/usr/local/bin:/usr/bin:/bin'
});
```

### エンコーディングの問題 {#encoding-issues}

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

### ゾンビプロセス {#zombie-processes}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  await engine.run`long-running-task`;
} finally {
  await engine.dispose();
}
```

## まとめ {#conclusion}

LocalAdapter はローカルシステムで高速かつ安全にコマンドを実行するための基盤です。その利点は以下のとおりです:

- **パフォーマンス**: 最小限のオーバーヘッド
- **柔軟性**: 完全なプロセス制御
- **セキュリティ**: 自動エスケープ
- **互換性**: Node.js が利用可能なあらゆる環境で動作
- **シンプルさ**: 直感的な API
