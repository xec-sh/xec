---
title: "メソッドチェーン"
description: "実行エンジンにおける流暢なメソッドチェーン"
slug: "/ja/docs/core/execution-engine/api/chaining"
locale: "ja"
canonicalId: "core/execution-engine/api/chaining"
canonicalSha256: "93d82661ce44b847"
---

# メソッドチェーン {#chaining}

メソッドチェーンを使用すると、1 つの式の中で複数の操作を連結して、流暢で読みやすいコマンド合成を実現できます。

## 概要 {#overview}

メソッドチェーンのサポート（`packages/core/src/core/process-context.ts`）では、以下を提供します。

- 読みやすいコードのための **流暢なインターフェース**
- 副作用を防ぐ **イミュータブルな操作**
- IntelliSense を活用できる **型安全なチェーン**
- 実行時の値に基づく **条件付きチェーン**
- 複雑なフローに対応する **パイプライン合成**
- チェーン全体を通じた **エラー伝播**

## 基本的なチェーン {#basic-chaining}

### メソッドチェーン {#method-chaining}

```typescript
import { $ } from '@xec-sh/core';

// Chain multiple methods
await $`command`
  .cwd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(10000)
  .quiet();

// Each method returns a new instance
const base = $`npm install`;
const production = base.env({ NODE_ENV: 'production' });
const development = base.env({ NODE_ENV: 'development' });
```

`ProcessPromise` には `.retry()` はありません。リトライは実行全体をやり直すために `execute()` をラップする必要があるため、すでに作成されたコマンドではなくエンジン側で設定します。テンプレートタグの前に適用してください：`` $.retry({ maxRetries: 3 })`command` ``。

### 設定のチェーン {#configuration-chaining}

```typescript
// Build complex configurations. maxBuffer isn't a ProcessPromise method —
// set it on the engine with .with() before the template tag runs. There is
// no process-priority control (no .nice()).
const result = await $.with({ maxBuffer: 50 * 1024 * 1024 })`build.sh`
  .cwd('/project')
  .env({
    NODE_ENV: 'production',
    API_URL: 'https://api.example.com'
  })
  .timeout(60000)
  .shell('/bin/bash')
  .nothrow();
```

## パイプチェーン {#pipe-chaining}

### コマンドパイプ {#command-pipes}

```typescript
// Pipe commands together
await $`cat data.json`
  .pipe($`jq '.items[]'`)
  .pipe($`grep "active"`)
  .pipe($`sort`)
  .pipe($`uniq -c`);

// Store intermediate results
const filtered = $`cat large-file.txt`
  .pipe($`grep ERROR`);

const sorted = filtered
  .pipe($`sort -k2`);

const result = await sorted
  .pipe($`head -100`);
```

### クロス環境パイプ {#cross-environment-pipes}

```typescript
// Pipe across different adapters
await $.ssh('server')`cat remote-file.txt`
  .pipe($.docker({ container: 'processor' })`python process.py`)
  .pipe($`gzip > output.gz`);

// Complex pipeline
await $.k8s('pod')`kubectl logs -f`
  .pipe($`grep ERROR`)
  .pipe($.ssh('log-server')`cat >> /var/log/errors.log`);
```

## ストリームチェーン {#stream-chaining}

### 出力ストリームのチェーン {#output-stream-chains}

`.stdout(stream)` は単一の `Writable` を受け取ります。複数回呼び出してもパイプラインは構築されず、前の出力先が置き換えられるだけで、以前のストリームには何も送られません。出力を複数の変換処理に通すには、まず Node ストリーム同士を自分でパイプ接続してから、そのチェーンの先頭を 1 回の `.stdout()` 呼び出しに渡してください。

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

const addTimestamp = new Transform({
  transform(chunk, encoding, callback) {
    const timestamp = new Date().toISOString();
    callback(null, `[${timestamp}] ${chunk}`);
  }
});

uppercase.pipe(addTimestamp).pipe(process.stdout);
await $`tail -f app.log`.stdout(uppercase);
```

### 両ストリームの処理 {#handling-both-streams}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`
  .stdout(chunk => { process.stdout.write(chunk); })
  .stderr(chunk => { process.stderr.write(chunk); });
```

これらのコールバックはチャンクを受け取ります。stdout の行単位で処理する場合は `.pipe((line: string) => ...)` を、Node ストリームのコンシューマーが必要な場合はプロセスハンドルを使用してください。

## 条件付きチェーン {#conditional-chaining}

### 実行時条件 {#runtime-conditions}

```typescript
// Conditional method application
const isProduction = process.env.NODE_ENV === 'production';
const command = $`deploy.sh`;

const configured = isProduction
  ? command.env({ NODE_ENV: 'production' }).timeout(300000)
  : command.env({ NODE_ENV: 'development' }).timeout(60000);

await configured;

// Chain with conditionals
function buildCommand(options: any) {
  let cmd = $`build`;
  
  if (options.verbose) cmd = cmd.env({ VERBOSE: '1' });
  if (options.debug) cmd = cmd.env({ DEBUG: '1' });
  if (options.timeout) cmd = cmd.timeout(options.timeout);
  
  return cmd;
}
```

### 動的チェーン {#dynamic-chaining}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let command: ProcessPromise = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.USE_CACHE === '1') command = command.env({ USE_CACHE: '1' });
if (process.env.VERBOSE === '1') command = command.env({ VERBOSE: '1' });
await command.timeout(60_000);
```

## エラーチェーンの処理 {#error-chain-handling}

### エラーリカバリチェーン {#error-recovery-chains}

```typescript
// Chain error handlers
await $`primary-command`
  .catch(() => $`fallback-command`)
  .catch(() => $`emergency-command`)
  .catch(() => {
    console.error('All commands failed');
    process.exit(1);
  });

// With specific error handling — retry configures the engine, so it's
// applied before the template tag rather than chained after it
await $.retry({ maxRetries: 3 })`risky-operation`
  .timeout(5000)
  .nothrow()
  .then(result => {
    if (!result.ok) {
      return $`recovery-operation`;
    }
    return result;
  });
```

### Try-Chain パターン {#try-chain-pattern}

```typescript
// Try multiple approaches
async function executeWithFallbacks(target: string) {
  const attempts = [
    () => $.ssh(target)`command`,
    () => $.docker({ container: target })`command`,
    () => $`command`
  ];
  
  for (const attempt of attempts) {
    const result = await attempt().nothrow();
    if (result.ok) return result;
  }
  
  throw new Error('All attempts failed');
}
```

## 変換チェーン {#transformation-chains}

### 出力変換 {#output-transformations}

```typescript
import { $ } from '@xec-sh/core';

type Item = { name: string; active: boolean };
const names = await $`cat data.json`
  .json<{ items: Item[] }>()
  .then(data => data.items.filter(item => item.active).map(item => item.name));
console.log(names);

const lines = await $`cat file.txt`.text()
  .then(text => text.split('\n').map(line => line.trim()).filter(Boolean));
console.log(lines);
```

### データ処理チェーン {#data-processing-chains}

```typescript
import { $ } from '@xec-sh/core';

type RecordData = { name: string; active: boolean };
const records = await $`generate-csv`.pipe($`csvtojson`).json<RecordData[]>();
const names = records.filter(record => record.active).map(record => record.name.trim());
await $.writeFile('output.json', JSON.stringify(names, null, 2));
```

## 合成パターン {#composition-patterns}

### ビルダーパターン {#builder-pattern}

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd('/app').env({ NODE_ENV: 'production' }).timeout('2m');
await build`pnpm build`;
```

### パイプラインビルダー {#pipeline-builder}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(commands: ProcessPromise[]) {
  const [first, ...rest] = commands;
  if (!first) throw new Error('A pipeline needs an input command');
  return rest.reduce((pipeline, command) => pipeline.pipe(command), first);
}

await runPipeline([$`cat data.txt`, $`sort`, $`uniq`]);
```

## 非同期チェーン操作 {#async-chain-operations}

### Promise チェーン {#promise-chains}

```typescript
import { $ } from '@xec-sh/core';

await $`git log -5 --oneline`
  .then(result => $.writeFile('recent-commits.txt', result.stdout))
  .finally(() => console.log('History export finished'));
```

### 順次実行 {#sequential-execution}

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const commands = ['pnpm install --frozen-lockfile', 'pnpm build', 'pnpm test'];
const results: ExecutionResult[] = [];
for (const command of commands) results.push(await $.exec(command));
console.log(results.map(result => result.exitCode));
```

## 高度なチェーン {#advanced-chaining}

### ミドルウェアパターン {#middleware-pattern}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configure(engine: CallableExecutionEngine) {
  return engine.timeout('10s').env({ LOG_LEVEL: 'debug' });
}
await configure($)`node --version`;
```

### デコレータパターン {#decorator-pattern}

`ProcessPromise` には `.on()` がなく、コマンドにはインスタンスごとのイベントフックがありません。`ProcessPromise` 自体ではなく、実行処理を行うサンク（thunk）をラップすることで実行をデコレートしてください。

```typescript
// Decorate commands with additional behavior
async function withLogging<T>(run: () => Promise<T>): Promise<T> {
  console.log('Starting...');
  const result = await run();
  console.log('Complete');
  return result;
}

function withTiming<T>(run: () => Promise<T>): () => Promise<T> {
  return async () => {
    const start = Date.now();
    try {
      return await run();
    } finally {
      console.log(`Took ${Date.now() - start}ms`);
    }
  };
}

// Apply decorators
const decorated = withTiming(() => withLogging(() => $`long-operation`));
await decorated();
```

## ベストプラクティス {#best-practices}

### 推奨事項 ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';

let command = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.CI) command = command.timeout('2m');
await command;
```

### 非推奨事項 ❌ {#donts-}

条件付きで設定を適用する際は、返された各チェーン値を保持してください。最終的なコマンドまたは出力メソッドを `await` し、リトライは安全に繰り返せる副作用のない操作にのみ設定してください。

## 実装の詳細 {#implementation-details}

チェーン機能は以下のファイルに実装されています。
- `packages/core/src/core/process-context.ts` - `ProcessPromise` の構築とチェーン可能なメソッド
- `packages/core/src/core/execution-engine.ts` - エンジンレベルのチェーンメソッド（`.with()`、`.retry()`、`.env()` など）
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()`

## 関連項目 {#see-also}

- [実行 API](/ja/docs/core/execution-engine/api/execution-api)
- [合成](/ja/docs/core/execution-engine/api/composition)
- [ストリーミング](/ja/docs/core/execution-engine/features/streaming)
- [エラーハンドリング](/ja/docs/core/execution-engine/features/error-handling)
