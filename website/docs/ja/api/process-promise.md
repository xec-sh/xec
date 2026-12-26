---
title: "ProcessPromise API"
description: "コマンド実行のためのチェーン可能な Promise インターフェース"
slug: "/ja/docs/api/process-promise"
locale: "ja"
canonicalId: "api/process-promise"
canonicalSha256: "01d047582c9d279c"
source_files:
  - packages/core/src/core/process-context.ts
  - packages/core/src/core/result.ts
  - packages/core/src/types/process.ts
---

# ProcessPromise API {#processpromise-api}

## 実装リファレンス {#implementation-reference}

**ソースファイル:**
- `packages/core/src/core/process-context.ts` - すべての ProcessPromise メソッドを構築してアタッチします
- `packages/core/src/core/result.ts` - ProcessPromise が解決する `ExecutionResult`
- `packages/core/src/types/process.ts` - `ProcessPromise` および `ProcessHandle` 型

## クラス: ProcessPromise {#class-processpromise}

コマンドを表すチェーン可能かつ遅延評価される Promise です。`await` されるか、`for await` で反復処理されるか、あるいは `.start()` / `.spawned` / `.child` / `.pid` のいずれかが読み取られるまで何も実行されません。`Promise<ExecutionResult>` インターフェースを実装しています。`` $`cmd` `` または `$.exec()` でコマンドを作成し、結果を `await` します。

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

const command: ProcessPromise = $`node --version`;
const result = await command;
console.log(result.text());
```

### プロパティ {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
```

`stdout` と `stderr` は `ProcessPromise` 上のストリームプロパティでは**ありません** — これらの名前は後述の設定メソッドで使用されています。出力が到着するたびに読み取るには、（`.spawned` の解決後に利用可能な）`.child.stdout` / `.child.stderr` を使用するか、Promise 自体を `for await` で反復処理してください。

## チェーンメソッド {#chaining-methods}

### pipe() {#pipe}

コマンドの出力を別の場所へパイプします。

`pipe(target: PipeTarget, ...values: unknown[]): ProcessPromise`

**パラメータ:**
- `target` - コマンド文字列、別の `ProcessPromise`、`Command` オブジェクト、`Transform`/`Writable` ストリーム、行処理関数 `(line: string) => void`、条件分岐関数 `(result: ExecutionResult) => Command | string | null`、またはテンプレートリテラル（`.pipe` 自体をタグとして呼び出す）

**戻り値:** パイプされたコマンド用の新しい `ProcessPromise`

**例:**
```typescript
import { $ } from '@xec-sh/core';

// Simple pipe
await $`cat file.txt`.pipe('grep pattern');

// Multiple pipes
await $`printf 'b\na\nb\n'`
  .pipe('sort')
  .pipe('uniq');

// With template literals — .pipe itself is a tag
const pattern = 'error';
await $`journalctl -u app`.pipe`grep ${pattern}`;
```

補間された値は、メインタグとまったく同様にターゲットシェル向けにエスケープされます。上記の `pattern` は、何が含まれていても 1 つの引数として `grep` に渡されます。シェルに構文として解釈させたい場合は、通常の文字列を使用してください。

:::caution 0.11.0 での変更点
0.11.0 より前は、タグ付き形式は補間をエスケープ**せず**単純に連結していたため、`;` や `|` を含む値はシェル構文として解釈されていました。その挙動に依存してパイプラインを構築していた場合は、代わりにコマンドを文字列として渡してください。
:::

### nothrow() {#nothrow}

終了コードがゼロ以外の場合に例外をスローしないようにします。

`nothrow(): ProcessPromise`

**戻り値:** エラー時にスローしない ProcessPromise

**例:**
```typescript
import { $ } from '@xec-sh/core';

// Check if file exists without throwing
const result = await $`test -f file.txt`.nothrow();
if (result.ok) {
  console.log('File exists');
} else {
  console.log('File does not exist');
}
```

### quiet() {#quiet}

ターミナルへの stdout/stderr 出力を抑制します（出力は結果オブジェクト上にはキャプチャされます）。

`quiet(): ProcessPromise`

**戻り値:** 出力が抑制された ProcessPromise

**例:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

`.verbose()` チェーンメソッドはありません。同等の機能は、トップレベルの `$` 上のセッターである `$.verbose = true`（実行前にシークレットをマスクした状態で各コマンドを stderr にエコーします）、または任意のエンジンインスタンス上の `.config.set({ verbose: true })` です。

### timeout() {#timeout}

指定時間が経過した後にコマンドを失敗させます。

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**パラメータ:**
- `duration` - ミリ秒、または `'30s'`、`'5m'` などの時間文字列
- `timeoutSignal` - タイムアウト時に送信するシグナル（デフォルト: `'SIGTERM'`）

**戻り値:** タイムアウトが設定された ProcessPromise

タイムアウトするとコマンドは拒否されます。アダプター間で分類された原因を処理するには `ExecutionError.kind` で分岐してください。Node ローカルアダプターは `TimeoutError` を保持します。プロセス終了の確認に失敗した場合は専用のエラーが発生します。


```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`slow-command`.timeout('5s');
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out');
  }
}
```

**例:**
```typescript
import { $ } from '@xec-sh/core';

// Timeout after 5 seconds
await $`slow-command`.timeout('5s');

// Custom signal on timeout
await $`server`.timeout('10s', 'SIGKILL');
```

## 環境設定メソッド {#environment-methods}

### cwd() {#cwd}

作業ディレクトリを設定します。

`cwd(path: string): ProcessPromise`

**パラメータ:**
- `path` - 作業ディレクトリのパス

**戻り値:** 作業ディレクトリが設定された ProcessPromise

**例:**
```typescript
import { $ } from '@xec-sh/core';

// Run in specific directory
await $`npm run build`.cwd('/project');

// Chain with other methods
await $`git pull`
  .cwd('/repo')
  .quiet()
  .timeout('30s');
```

### env() {#env}

環境変数を設定します。

`env(variables: Record<string, string>): ProcessPromise`

**パラメータ:**
- `variables` - 環境変数オブジェクト

**戻り値:** 環境変数が設定された ProcessPromise

**例:**
```typescript
import { $ } from '@xec-sh/core';

// Set environment variables
await $`npm start`.env({
  NODE_ENV: 'production',
  PORT: '3000'
});

// Add a required value to the inherited process environment
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
await $`deploy`.env({ API_KEY: apiKey });
```

### shell() {#shell}

実行に使用するシェルを設定します。

`shell(shell: string | boolean): ProcessPromise`

**パラメータ:**
- `shell` - シェルのパス、またはシェルなしで実行する場合は `false`

**戻り値:** シェル設定が適用された ProcessPromise

**例:**
```typescript
import { $ } from '@xec-sh/core';

// Use specific shell
await $`echo $SHELL`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`node script.js`.shell(false);
```

## 入出力メソッド {#inputoutput-methods}

### stdin {#stdin}

メソッドではなく、すぐに利用可能な書き込み可能ストリームプロパティです。書き込みはバッファリングされ、実際にプロセスが起動した時点で転送されるため、事前に `.start()` を呼び出す必要はありません。

`readonly stdin: NodeJS.WritableStream`

**例:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// String input
const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
await p;

// Stream input
const sorted = $`sort`;
fs.createReadStream('input.txt').pipe(sorted.stdin);
console.log((await sorted).stdout);
```

代わりに入力全体を最初から渡すには、`.exec()` / `execute()` を介して `Command` の一部として渡すか、上記のように書き込んでから終了してください。引数の値を受け取る `.stdin(input)` チェーンメソッドはありません。

### kill() {#kill}

プロセスと、それが生成したすべてのプロセスを終了させます。ローカル、Docker、Kubernetes では、直近の子プロセスだけでなくプロセスツリー全体にシグナルを送るため、`sh -c 'node server.js'` によってサーバーが孤立プロセスになることはありません。

`kill(signal?: NodeJS.Signals): void`

**パラメータ:**
- `signal` - 送信するシグナル（デフォルト: `'SIGTERM'`）

**例:**
```typescript
import { $ } from '@xec-sh/core';

const proc = $`node -e 'setInterval(() => {}, 1000)'`.nothrow().start();
await proc.spawned;
proc.kill('SIGTERM');
const result = await proc;
console.log(result.signal, result.exitCode);
```

### start() / spawned / child / pid {#start--spawned--child--pid}

コマンドは遅延評価されます — Promise が `await` されるか、反復処理されるか、これらのいずれかにアクセスするまで何も実行されません。

`start(): ProcessPromise`

`readonly spawned: Promise<ProcessHandle>`

`readonly child?: ProcessHandle`

`readonly pid?: number`

`start()` は結果を待たずに実行を開始します。`.spawned` はコマンドが実際に実行を開始すると解決されます（起動は非同期であり、たとえば SSH「プロセス」は最初に接続が必要です）。`.child` と `.pid` は暗黙的に `.start()` を呼び出す同期的な読み取りプロパティであるため、どちらかにアクセスすると副作用として実行が開始されます。

`ProcessHandle`（`.child` の値、および `.spawned` が解決する値）は環境を問わず共通です:

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessHandle = Awaited<ProcessPromise['spawned']>;

function reportHandle(handle: ProcessHandle) {
  console.log(handle.pid);
  handle.stdout?.on('data', chunk => console.log(chunk.toString()));
}
```

**例:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
handle.stdout?.on('data', chunk => console.log(chunk.toString()));
```

## 出力メソッド {#output-methods}

### lines() {#lines}

コマンド完了後に出力を行の配列として取得します。これは通常の Promise であり非同期イテラブルではないため、戻り値に対して直接 `for await` を使用することはできません。

`lines(): Promise<string[]>`

**例:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

行は `\n` または `\r\n` で終わり、終端文字は行に含まれません。Windows で実行されたコマンドや、どこからでも呼び出された Windows ツールも、POSIX 環境と同等の配列を返します。単独の `\r` はそのまま残ります — これはプログレスバーが行頭に戻るために書き込むものであり、行末ではありません。

コマンドの完了後ではなく、行が到着するたびに処理するには、`ProcessPromise` 自体を反復処理してください — 下の [非同期イテレーション](#async-iteration) を参照してください。

### json() {#json}

トリミングされた出力を JSON としてパースします。

`json<T = any>(): Promise<T>`

**型パラメータ:**
- `T` - 期待される JSON の型

**戻り値:** パースされた JSON に解決される Promise

**例:**
```typescript
import { $ } from '@xec-sh/core';

// Parse JSON output
const data = await $`cat package.json`.json();
console.log(data.name, data.version);

// With type
interface Config {
  host: string;
  port: number;
}
const config = await $`cat config.json`.json<Config>();
```

### text() {#text}

トリミングされた出力を文字列として取得します。

`text(): Promise<string>`

**戻り値:** 出力テキストに解決される Promise

**例:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
console.log(content);
```

### buffer() {#buffer}

出力を `Buffer` として取得します。`await` する前に `ProcessPromise` 上で直接この方法で呼び出すと、すでにデコードされた `stdout` 文字列を再エンコードするため、バイナリデータに対して**安全ではありません**。

`buffer(): Promise<Buffer>`

**例:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

const lossy = await $`cat image.png`.buffer();          // corrupts binary output
const exact = (await $`cat image.png`).buffer();        // the awaited result's buffer() — binary-safe
fs.writeFileSync('copy.png', exact);
```

### cache() {#cache}

このコマンド単体の結果をキャッシュします。コマンド + 作業ディレクトリ + 環境変数 + ターゲット（ホスト/コンテナ/Pod）でキーが生成されるため、異なるマシンに対する同一コマンドが衝突することはありません。

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**パラメータ:**
- `options.key` - 計算されたキャッシュキーを上書きします
- `options.ttl` - 有効期間（ミリ秒、デフォルト: 60000）
- `options.invalidateOn` - 他のキャッシュキーに一致する glob 風パターン（実行成功時に削除されます）

**例:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

## 高度なメソッド {#advanced-methods}

### retry {#retry}

`ProcessPromise` には `.retry()` メソッドはありません。代わりに同じ `RetryOptions` を受け取る 2 つの実際の代替手段があります:

```typescript
import type { RetryOptions } from '@xec-sh/core';

const options = {
  maxRetries: 3,
  initialDelay: 100,
  maxDelay: 30_000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => result.exitCode === 75,
  onRetry: (attempt, result, nextDelay) => console.log(attempt, result.exitCode, nextDelay),
} satisfies RetryOptions;
```

スタンドアロンの `retry()` エクスポートは、1 回の呼び出しをラップし、`CommandError` がスローされる間リトライします（`CommandError` 以外のスローはバグとして扱われ、即座に伝播します）。試行回数が尽きると、すべての試行結果を保持した `RetryError` がスローされます:

```typescript
import { $ } from '@xec-sh/core';

import { retry } from '@xec-sh/core';

const result = await retry(() => $`flaky-command`, { maxRetries: 5, initialDelay: 1000 });
```

`$.retry(options)` は**エンジン**のチェーンメソッドです — `ProcessPromise` のメソッドではなく、そのエンジンを通じて実行されるすべてのコマンドにリトライを適用する新しいエンジンを返します:

```typescript
import { $ } from '@xec-sh/core';

await $.retry({ maxRetries: 5 })`network-request`;
```

### signal() {#signal}

中断シグナルを指定します。

`signal(signal: AbortSignal): ProcessPromise`

**パラメータ:**
- `signal` - キャンセル用の AbortSignal

**例:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after timeout
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  // Aborting kills the process, so this is a CommandError carrying the
  // signal it died from — not a generic AbortError.
  if (error instanceof CommandError && error.signal) {
    console.log('Cancelled:', error.signal);
  }
}
```

## 非同期イテレーション {#async-iteration}

`ProcessPromise` 自体は非同期イテラブルであり、コマンドの完了を待たずに到着した行をストリーミングします — これにより、follow スタイルのコマンドでも機能します:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f log.txt`) {
  console.log('Log:', line);
}
```

`.stdout(customWritable)` は、指定した書き込み可能ストリームに出力をリダイレクトします。テキストチャンクを消費する場合はコールバックを使用し、プロセスを書き込み先に接続する場合は `.pipe(writable)` を使用してください。ストリームの動作はコマンドを開始する前に設定してください。コマンドの結果にはその送信先のキャプチャポリシーが反映されます。

## 結果プロパティ {#result-properties}

### ExecutionResult {#executionresult}

`await` された `ProcessPromise` が解決するオブジェクトです:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const result: ExecutionResult = await $`node --version`;
console.log(result.text(), result.duration, result.startedAt, result.finishedAt);
const bytes: Buffer = result.buffer();
```

**例:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`echo hello`.nothrow();

console.log(result.stdout);    // "hello\n"
console.log(result.stderr);    // ""
console.log(result.exitCode);  // 0
console.log(result.ok);        // true
console.log(result.duration);  // e.g. 15
```

`ExecutionResult` は完了した出力の公開契約です。`.buffer()` メソッドは元のキャプチャされたバイト列を公開し、`.text()`、`.json()`、`.lines()` はデコードされたビューを提供します。

## エラーハンドリング {#error-handling}

### CommandError {#commanderror}

（`nothrow()` を使用していない限り）コマンドがゼロ以外の終了コードで終了したときにスローされます。`ProcessError` というクラスは存在せず、実際の名前は `CommandError` であり、基底の `ExecutionError` を継承しています:

```typescript
import type { CommandError } from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
```

**例:**
```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Error output:', error.stderr);
    console.log('Duration:', error.duration, 'ms');
  }
}
```

## パフォーマンス特性 {#performance-characteristics}

遅延構築により、実行前にコマンドを設定できます。ワークロードで使用するアダプターおよびキャプチャポリシーを用いてスループットとメモリを測定してください。デフォルトの `maxBuffer` 上限は、設定されない限り `Command` レベルでは未設定（切り捨てなし）です。設定されている場合、上限を超えると暗黙的に切り捨てるのではなく `MaxBufferExceededError` をスローします。

## 使用パターン {#usage-patterns}

### 順次実行 {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

// Chain commands sequentially
await $`npm install`;
await $`npm test`;
await $`npm run build`;
```

### 並列実行 {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

// Install before starting independent checks
await $`npm install`.quiet();
const [build, lint, test] = await Promise.all([
  $`npm run build`.quiet(),
  $`npm run lint`.nothrow(),
  $`npm test`.timeout('60s')
]);
```

### エラーリカバリ {#error-recovery}

```typescript
import { $ } from '@xec-sh/core';

// Try primary, fallback to secondary
const result = await $`primary-command`.nothrow();
if (!result.ok) {
  await $`fallback-command`;
}
```

### ストリーム処理 {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// Process a live stream of filenames as they're found
for await (const file of $`find . -name "*.log"`) {
  const { size } = await fs.promises.stat(file);
  console.log(`${file}: ${size} bytes`);
}
```

## 関連ドキュメント {#related-documentation}

- [実行エンジン](./execution-engine.md) - ProcessPromise を生成するエンジン
- [型定義](./types.md) - TypeScript の型定義
- [エラーハンドリング](../guides/advanced/error-handling.md) - エラーハンドリングパターン
- [ストリーム処理](../scripting/patterns/streaming.md) - ストリームのパターン
