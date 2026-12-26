---
title: "Execution API"
description: "あらゆる環境で一貫した構文によりコマンドを実行するための中核インターフェース"
slug: "/ja/docs/core/execution-engine/api/execution-api"
locale: "ja"
canonicalId: "core/execution-engine/api/execution-api"
canonicalSha256: "b173ab6b3b32d512"
---

# Execution API {#execution-api}

コアの Execution API は、一貫性のある強力な構文を使用してあらゆる環境でコマンドを実行するための基本的なインターフェースを提供します。

## 概要 {#overview}

Execution API（`packages/core/src/core/execution-engine.ts`）は次の機能を提供します:

- 自然なコマンド実行のための **テンプレートリテラル構文**
- 合成可能な操作のための **メソッドチェーン**
- アダプター間の **環境切り替え**
- デフォルト値との **設定マージ**
- 監視のための **イベント発行**
- 型安全性を備えた **結果ハンドリング**

## コア API {#core-api}

### テンプレートリテラル実行 {#template-literal-execution}

```typescript
import { $ } from '@xec-sh/core';

// Basic execution
const listing = await $`ls -la`.text();
console.log(listing);

// With variables
const file = 'document.txt';
await $`cat ${file}`;

// Multi-line commands
await $`
  cd /app
  npm install
  npm run build
`;
```

### ExecutionEngine クラス {#executionengine-class}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Create custom instance
const engine = new ExecutionEngine({
  shell: '/bin/zsh',
  cwd: '/home/user',
  env: {
    NODE_ENV: 'production'
  }
});

// A raw ExecutionEngine instance isn't callable as a template tag itself —
// only $ and the contexts it returns (from .local(), .ssh(), ...) are.
// Use .run() directly:
await engine.run`command`;
```

ここでの `shell` は 2 つのことを同時に決定します: コマンドを実行するシェルと、補間された値をクォートする際の方言です。Linux から `cmd.exe` を指定したり、Windows から `bash` を指定したりすると、実際にそれをパースするシェルに一致したエスケープが行われます。この 2 つが食い違うことは決してありません。

:::caution 0.11.0 での変更点
以前はコンストラクタに渡された `shell` は何も設定せず、`$.defaults({ shell })` とコマンドごとの `.shell(...)` のみが有効でした。構築時に設定して別の場所で回避策を講じていた場合は、その回避策を削除してください。
:::

### アダプターの選択 {#adapter-selection}

```typescript
// Local execution (default)
await $`local-command`;
await $.local()`explicit-local`;

// SSH execution
await $.ssh({ host: 'server', username: 'user' })`remote-command`;

// Docker execution
await $.docker({ container: 'app' })`container-command`;

// Kubernetes execution
await $.k8s({ pod: 'worker', namespace: 'default' })`pod-command`;
```

## コマンドの構築 {#command-building}

### 文字列補間 {#string-interpolation}

```typescript
// Safe interpolation
const userInput = "'; rm -rf /";
await $`echo ${userInput}`;  // Automatically escaped

// Array expansion
const files = ['file1.txt', 'file2.txt', 'file3.txt'];
await $`cat ${files}`;  // Expands to: cat file1.txt file2.txt file3.txt
```

オブジェクトからフラグへの自動変換はありません — オブジェクトを補間すると JSON として文字列化されますが、これはほとんどの場合意図した動作ではありません。フラグのリストは自身で構築してください:

```typescript
const options = { verbose: true, recursive: true };
const flags = [
  options.verbose && '--verbose',
  options.recursive && '--recursive',
].filter(Boolean);
await $`rsync ${flags} source/ dest/`;
```

### コマンドオプション {#command-options}

単一の `.options()` 呼び出しはありません — 各オプションは `ProcessPromise` 上の個別のチェーン可能なメソッドとして提供されるか、メソッドとして公開されていないオプション（`maxBuffer` など）についてはテンプレートタグを実行する前にエンジン上の `.with()` にフィールドとして渡します:

```typescript
// Chainable per-command options
const result = await $`command`
  .timeout(5000)
  .shell('/bin/bash')
  .env({ CUSTOM_VAR: 'value' });

// maxBuffer is set on the engine, not on the ProcessPromise
const result2 = await $.with({ maxBuffer: 10 * 1024 * 1024 })`command`;  // 10MB
```

## 環境設定 {#environment-configuration}

### 作業ディレクトリ {#working-directory}

```typescript
// Change working directory
await $`pwd`.cwd('/tmp');  // Outputs: /tmp

// Chain with cd()
const project = $.cd('/project');
await project`npm install`;
await project`npm test`;

// Temporary directory change
import { within } from '@xec-sh/core';

await within('/tmp', async () => {
  await $`create-temp-files`;
});  // Returns to original directory
```

`within` は独立した関数であり、エンジンのメソッドではありません — `$.within` は存在しません。また、単なる `cwd` 文字列の代わりに完全な設定オブジェクト（`within({ cwd: '/tmp', defaultEnv: {...} }, fn)`）も受け取り、非 async コールバック用の同期版である `withinSync` も用意されています。

### 環境変数 {#environment-variables}

```typescript
// Set environment variables
await $`node script.js`.env({
  NODE_ENV: 'production',
  API_KEY: 'secret'
});

// Merge with existing
const production = $.env({ NODE_ENV: 'production' });
await production`npm start`;
```

`.env()` は継承された環境にマージするだけです — 引数は 1 つの `Record<string, string>` のみを取り、第 2 のオプション引数や、環境を完全に置換またはクリアする方法はありません。

### シェル設定 {#shell-configuration}

```typescript
// Use specific shell
await $`echo $0`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`ls`.shell(false);
```

`.shell()` は文字列（シェルのパスまたは名前）または真偽値のみを受け取ります — 追加のシェルフラグを渡すためのオブジェクト形式はありません。代わりにコマンド自体に記述してください: `` await $`set -eo pipefail; complex-script` ``。

## プロセス制御 {#process-control}

### シグナルと終了 {#signals-and-termination}

```typescript
// Handle signals
const longRunning = $`sleep 100`;

// Send signal
setTimeout(() => longRunning.kill('SIGTERM'), 5000);

// Graceful shutdown
const server = $`node server.js`;
process.on('SIGINT', async () => {
  await server.kill('SIGTERM');
  await new Promise(resolve => setTimeout(resolve, 5000));
  await server.kill('SIGKILL');
});
```

### AbortController {#abort-controller}

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 10_000);
try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof Error && controller.signal.aborted) {
    console.log('Task cancelled');
  } else {
    throw error;
  }
} finally {
  clearTimeout(timer);
}
```

## 入出力制御 {#inputoutput-control}

### 標準入力 {#standard-input}

`stdin` はメソッドではなく、ライブの書き込み可能ストリームであるプロパティです。データをすでに持っているか、ストリームとして流したいかに応じて、コマンドに入力を渡す方法は 2 通りあります。

すでにデータを持っている場合は、テンプレートタグを実行する前にコマンド設定の一部として渡します:

```typescript
// String input
await $.with({ stdin: 'Hello, World!' })`cat`;

// Buffer input
const data = Buffer.from([0x00, 0x01, 0x02]);
await $.with({ stdin: data })`process-binary`;

// Readable stream input
import { createReadStream } from 'fs';
await $.with({ stdin: createReadStream('input.txt') })`sort`;
```

または `.stdin` に直接書き込みます — 書き込みはバッファリングされ、コマンドの開始後に転送されるため、別途開始ステップを呼び出す必要はありません:

```typescript
const proc = $`cat`;
proc.stdin.write('Hello, ');
proc.stdin.write('World!');
proc.stdin.end();
await proc;

// Pipe from another command
await $`generate-data`.pipe($`process-data`);
```

### 標準出力 {#standard-output}

```typescript
// Capture output
const result = await $`echo "test"`;
console.log(result.stdout);  // "test\n"

// Stream to file
import { createWriteStream } from 'fs';
const output = createWriteStream('output.txt');
await $`ls -la`.stdout(output);

// Inherit parent process streams — .interactive() sets stdout, stderr and
// stdin to 'inherit' together; stdin specifically isn't settable through
// .stdout()/.stderr()-style chaining since it's a property, not a method
await $`interactive-command`.interactive();

// The same as an engine: $.interactive() returns a configured engine, so a
// command that owns the terminal — npm login, vim, an ssh session — runs
// attached to it. Output goes to the user, not into result.stdout, and a
// human flow deserves no deadline:
await $.interactive()`npm login`.timeout(0);

// Ignore output
await $`noisy-command`
  .stdout('ignore')
  .stderr('ignore');
```

### 標準エラー出力 {#standard-error}

```typescript
// Capture stderr
const result = await $`command 2>&1`;
console.log('Errors:', result.stderr);

// Redirect stderr to stdout
await $`command 2>&1`.stdout(process.stdout);
```

`.stdout()` / `.stderr()` は `'pipe' | 'ignore' | 'inherit'` または `Writable` を受け取ります — 行ごとのコールバック関数は受け取りません。stdout と stderr を到着する行ごとに個別に処理するには、実行中のプロセスハンドルからライブストリームを読み取ります:

```typescript
const proc = $`test-command`;
const handle = await proc.spawned;
handle.stdout?.on('data', (chunk) => console.log('OUT:', chunk.toString()));
handle.stderr?.on('data', (chunk) => console.error('ERR:', chunk.toString()));
await proc;
```

stdout だけであれば、よりシンプルな選択肢は非同期イテレータです: `for await (const line of $\`test-command\`)` — 到着した行を順次ストリーミングしますが、対象は stdout のみとなります。

## 結果のハンドリング {#result-handling}

### 結果オブジェクト {#result-object}

```typescript
// Result structure
interface ExecutionResult {
  stdout: string;
  stderr: string;
  stdall: string;       // stdout and stderr merged in arrival order
  exitCode: number;
  signal?: string;
  ok: boolean;          // exitCode === 0 && !signal
  cause?: string;        // set when !ok: 'signal: SIGTERM' or 'exitCode: 1'
  command: string;
  duration: number;
  startedAt: Date;
  finishedAt: Date;
  adapter: string;
  host?: string;         // set for SSH
  container?: string;    // set for Docker/Kubernetes
  text(): string;
  json<T = any>(): T;
  lines(): string[];
  buffer(): Buffer;      // exact bytes, binary-safe
  toMetadata(): object;
  throwIfFailed(): void;
}

const result = await $`echo "test"`;
console.log({
  output: result.stdout,
  errors: result.stderr,
  success: result.ok,
  time: result.duration
});
```

`killed` フィールドはありません — シグナルを受信したプロセスは `signal` と `ok` で判別できます（たとえ `exitCode` が `0` であっても、シグナルが発行された場合は常に `ok` が `false` になります）。

### エラーハンドリング {#error-handling}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error('Command failed:', error.exitCode);
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.error('Configuration file is unavailable');

const checked = await $`test -s config.json`.nothrow();
switch (checked.exitCode) {
  case 0: console.log('Configuration contains data'); break;
  case 1: console.log('Configuration is missing or empty'); break;
  default: throw new Error(`Unexpected check status ${checked.exitCode}`);
}
```

## イベントシステム {#event-system}

### コマンドイベント {#command-events}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

// Listen for execution events
$.on('command:start', ({ command, adapter }) => {
  console.log(`Starting: ${command} (${adapter})`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed in ${duration}ms with code ${exitCode}`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

`command:output` イベントは存在せず、`command:start` には `id` は含まれません — すべてのイベントが持つ `timestamp` / `adapter` に加えて、`command`、`args`、`cwd`、`shell`、`envKeys`（環境変数の *名前* のみで、値は含まれません）のみが含まれます。

### カスタムイベント {#custom-events}

```typescript
import { EventEmitter } from 'node:events';
import { $ } from '@xec-sh/core';

const workflow = new EventEmitter<{ progress: [event: { phase: string }] }>();
const report = (event: { phase: string }) => console.log(event.phase);
workflow.on('progress', report);
try {
  workflow.emit('progress', { phase: 'build' });
  await $`pnpm build`;
  workflow.emit('progress', { phase: 'complete' });
} finally {
  workflow.off('progress', report);
}
```

## ユーティリティメソッド {#utility-methods}

### テキスト処理 {#text-processing}

```typescript
// Get output as text (trimmed)
const text = await $`echo "  text  "`.text();
console.log(text);  // "text" (no whitespace)

// Get output lines
const lines = await $`ls -1`.lines();
lines.forEach(line => console.log(`File: ${line}`));

// Get as JSON
const json = await $`echo '{"key": "value"}'`.json();
console.log(json.key);  // "value"
```

### 真偽値チェック {#boolean-checks}

`.succeeds()` / `.fails()` はありません — `.nothrow()` を使用して `.ok` を確認してください:

```typescript
// Check if command succeeds
if ((await $`test -f file.txt`.nothrow()).ok) {
  console.log('File exists');
}

// Check if command fails
if (!(await $`test -f missing.txt`.nothrow()).ok) {
  console.log('File does not exist');
}

// Silent check (no output)
const exists = (await $`which node`.quiet().nothrow()).ok;
```

## パフォーマンスオプション {#performance-options}

### タイムアウト管理 {#timeout-management}

```typescript
// Simple timeout
await $`slow-command`.timeout(5000);  // 5 seconds

// Duration strings work too
await $`slow-command`.timeout('5s');

// Timeout with custom signal
await $`server`.timeout(10000, 'SIGTERM');
```

`.timeout()` は期間（ミリ秒、または `'30s'` のような文字列）とオプションのシグナルを受け取ります — オブジェクト形式はありません。同じ期間文字列は、`.timeout()` 経由だけでなく `Command` 設定を受け付ける場所ならどこでもプレーンな `timeout` オプションとして機能します: `` $.with({ timeout: '30s' })`server` ``。

### バッファ制限 {#buffer-limits}

`maxBuffer` は `ProcessPromise` のメソッドではなく `Command` 設定のフィールドです — テンプレートタグを実行する前に `.with()` を通じて設定してください。これを超えると、出力を暗黙的に切り捨てるのではなく `MaxBufferExceededError` をスローします。

```typescript
// Set max buffer size
await $.with({ maxBuffer: 100 * 1024 * 1024 })`generate-output`;  // 100MB

// Streaming avoids buffering altogether
await $`infinite-output`.stdout(process.stdout);
```

### 並列実行 {#parallel-execution}

```typescript
// Execute commands in parallel
const results = await Promise.all([
  $`command1`,
  $`command2`,
  $`command3`
]);

// With a concurrency limit — parallel() is exported by @xec-sh/core, no
// extra dependency needed
import { parallel } from '@xec-sh/core';

const commands = ['cmd1', 'cmd2', 'cmd3', 'cmd4'];
const { succeeded, failed } = await parallel(commands, { maxConcurrent: 2 });
```

## ベストプラクティス {#best-practices}

### 推奨事項 ✅ {#dos-}

```typescript
// ✅ Use template literals for safety
const userInput = "dangerous';rm -rf /";
await $`echo ${userInput}`;  // Safe

// ✅ Handle errors appropriately
const result = await $`risky-command`.nothrow();
if (!result.ok) {
  // Handle failure
}

// ✅ Set timeouts for network operations
await $`curl https://api.example.com`.timeout(10000);

// ✅ Use events for monitoring
$.on('command:error', (e) => console.error(e));
```

### 非推奨事項 ❌ {#donts-}

値はテンプレートタグを通じて補間し、コマンドの Promise は完了まで保持し、バッファリングされる出力は `maxBuffer` で制限してください。リソースは `finally` でクローズし、失敗した操作を報告する際は元の原因（cause）を保持してください。

## 実装の詳細 {#implementation-details}

Execution API は次のファイルに実装されています:
- `packages/core/src/core/execution-engine.ts` - メインエンジン、アダプター選択、チェーンメソッド
- `packages/core/src/core/process-context.ts` - `ProcessPromise` の構築およびそのチェーン可能メソッド
- `packages/core/src/core/result.ts` - `ExecutionResult`
- `packages/core/src/utils/shell-escape.ts` - テンプレートリテラルの補間とエスケープ

## 関連項目 {#see-also}

- [テンプレートリテラル](/ja/docs/core/execution-engine/template-literals)
- [メソッドチェーン](/ja/docs/core/execution-engine/api/chaining)
- [合成（Composition）](/ja/docs/core/execution-engine/api/composition)
- [エラーハンドリング](/ja/docs/core/execution-engine/features/error-handling)
