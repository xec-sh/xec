---
sidebar_position: 4
title: "デバッグ手法"
description: "Xec スクリプトおよび自動化の高度なデバッグ手法"
slug: "/ja/docs/guides/development/debugging"
locale: "ja"
canonicalId: "guides/development/debugging"
canonicalSha256: "91942e624e2ebc0c"
---

# デバッグ手法 {#debugging-techniques}

## 課題 {#problem}

複数の環境（ローカル、SSH、Docker、Kubernetes）にまたがる分散スクリプトのデバッグは困難です。従来のデバッガーはリモート実行ではうまく機能せず、何が失敗したかを把握するにはコマンド実行、環境状態、およびエラー伝播の可視化が必要です。

## 前提条件 {#prerequisites}

- 開発依存関係とともにインストールされた Xec CLI
- Node.js デバッグツール（`node --inspect`）
- Xec 実行モデルの理解
- デバッグ用の Chrome DevTools または VS Code

## 解決策 {#solution}

### ステップ 1: デバッグモードの有効化 {#step-1-enable-debug-mode}

調査対象のスクリプトに対して CLI の詳細診断を有効にします。

```bash
xec --verbose run scripts/check.ts
```

スクリプト内でコマンド単位の出力を行うには、`$.verbose = true` を設定します。Xec を実行している Node プロセスをデバッグするには、インストールされた CLI エントリに対して Node のインスペクターを使用します。

```bash
node --inspect-brk=127.0.0.1:9229 "$(command -v xec)" run scripts/check.ts
```

デバッガーをループバックのインスペクターエンドポイントにアタッチし、スクリプト内にブレークポイントを設定します。リモートのインスペクターにアクセスする場合は SSH トンネルを使用してください。

### ステップ 2: コマンドレベルのデバッグ {#step-2-command-level-debugging}

詳細出力を有効にして個別のコマンドをデバッグします:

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

### ステップ 3: リモートデバッグ {#step-3-remote-debugging}

リモートターゲット上で実行されているスクリプトをデバッグします:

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

### ステップ 4: インタラクティブデバッグ {#step-4-interactive-debugging}

`tsx` が開発依存関係としてインストールされているプロジェクトでは、VS Code から公開 Xec パッケージをインポートするスタンドアロンスクリプトを起動できます。注入された CLI グローバルも必要なスクリプトには、上記の CLI インスペクターコマンドを使用してください。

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

ブレークポイントを使用してスクリプトをデバッグします:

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

### ステップ 5: ロギングとトレース {#step-5-logging-and-tracing}

エンジンの構造化イベントをサブスクライブします。これにより、呼び出し可能かつチェーン可能な API が維持され、既存の診断マスキング機能が使用されます。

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

### ステップ 6: エラー分析 {#step-6-error-analysis}

分類されたエラーと小さな操作コンテキストを保持します。トップレベルの呼び出し元は、このレコードを既存のロガーに転送し、終了ステータスを設定できます。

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

## ベストプラクティス {#best-practices}

1. **構造化ロギングを使用する**
   - 機械パース用の JSON 形式
   - 一貫したログレベル
   - コンテキスト情報

2. **段階的にデバッグする**
   - 詳細出力から始める
   - 対象を絞ったデバッグを追加する
   - インタラクティブデバッガーは最後に使用する

3. **デバッグ情報を保持する**
   - コマンド出力を保存する
   - 環境状態をキャプチャする
   - タイミング情報を記録する

4. **デバッグ用スクリプトをテストする**
   - デバッグ専用のテストケースを用意する
   - エラーハンドリングを検証する
   - ログ出力形式を確認する

5. **デバッグフラグをドキュメント化する**
   - すべてのデバッグオプションを一覧にする
   - 使用例を提供する
   - 出力形式を説明する

## よくある落とし穴 {#common-pitfalls}

1. **本番環境でのデバッグ**
   - ❌ デバッグモードを有効にしたままにする
   - ✅ 環境固有のデバッグ設定を使用する

2. **ログ内の機密データ**
   - ❌ パスワードやトークンをログに出力する
   - ✅ 機密情報をサニタイズする

3. **パフォーマンスへの影響**
   - ❌ ループ内での過剰なロギング
   - ✅ 条件付きロギングを使用する

4. **デバッグ出力の欠落**
   - ❌ stderr をキャプチャしない
   - ✅ すべてのストリームを適切にリダイレクトする

## トラブルシューティング {#troubleshooting}

### 問題: デバッガーがアタッチできない {#issue-debugger-not-attaching}
```bash
# Check if port is available
lsof -i :9229

# Use different port
node --inspect=127.0.0.1:9230 "$(command -v xec)" run script.js

# For remote debugging
ssh -L 9229:localhost:9229 user@server
```

### 問題: スタックトレースの欠落 {#issue-missing-stack-traces}
```javascript
// Enable long stack traces
Error.stackTraceLimit = Infinity;

// Or use
process.env.NODE_OPTIONS = '--stack-trace-limit=1000';
```

### 問題: 非同期エラーがキャッチされない {#issue-async-errors-not-caught}
失敗が単一の最終ハンドラーに到達するよう、スクリプトのエントリポイントを `await` してください。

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

### 問題: ハングまたは暴走したコマンド {#issue-hung-or-runaway-commands}

コマンドに期限を設定し、分類された失敗を検査します。ゼロ以外の終了とタイムアウトは異なる結果です。

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('2m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind, error.message);
  throw error;
}
```

### 問題: リモートデバッグ接続の失敗 {#issue-remote-debug-connection-failed}
```yaml
# Configure SSH for debugging
Host debug-server
  HostName server.example.com
  User deploy
  LocalForward 9229 localhost:9229
  ServerAliveInterval 60
```

## 関連ガイド {#related-guides}

- [開発環境](./dev-environments.md) - 開発環境のセットアップ
- [エラーハンドリング](../advanced/error-handling.md) - 堅牢なエラーハンドリング
- [テスト](../automation/testing.md) - Xec スクリプトのテスト
