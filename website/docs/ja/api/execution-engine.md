---
title: "実行エンジン API"
description: "コア実行エンジンの API リファレンス"
slug: "/ja/docs/api/execution-engine"
locale: "ja"
canonicalId: "api/execution-engine"
canonicalSha256: "582ba6f24a78bca2"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/core/process-context.ts
  - packages/core/src/adapters/base-adapter.ts
---

# 実行エンジン API {#execution-engine-api}

## 実装リファレンス {#implementation-reference}

**ソースファイル:**
- `packages/core/src/core/execution-engine.ts` - メインのエンジン実装
- `packages/core/src/core/process-context.ts` - `ProcessPromise` の構築と状態管理
- `packages/core/src/adapters/base-adapter.ts` - ベースアダプターインターフェース（内部用・非公開）

## クラス: ExecutionEngine {#class-executionengine}

実行エンジンは、ローカル、SSH、Docker、および Kubernetes の各アダプターを介してコマンドを実行します。`$` は呼び出し可能なエンジンです。`new ExecutionEngine(config)` はテンプレートタグとしての `.run` と、コマンドオブジェクト用の `.execute()` を提供します。`createCallableEngine()` は同じインスタンスを呼び出し可能なタグとして公開します。

### コンストラクタ {#constructor}

```typescript
import { createCallableEngine, ExecutionEngine, type ExecutionEngineConfig } from '@xec-sh/core';

const config = {
  defaultCwd: process.cwd(),
  defaultTimeout: '30s',
  defaultEnv: { NODE_ENV: 'development' },
  captureCallSite: true,
  maxBuffer: 4 * 1024 * 1024,
} satisfies ExecutionEngineConfig;

const engine = createCallableEngine(new ExecutionEngine(config));
try {
  console.log(await engine`node --version`.text());
} finally {
  await engine.dispose();
}
```

第 2 コンストラクタ引数を使用すると、派生エンジンは新しいアダプターを作成する代わりに、既存のアダプターのマップ（およびライブ接続プール）を再利用できます。これが、`.with()`、`.cd()`、`.env()` などが軽量に動作し、チェーン全体で SSH 接続を維持できる仕組みです。

### 設定の更新 {#configuration-updates}

コンストラクタと `engine.config.set()` は同じエイリアスを受け付けます: `env` / `defaultEnv`、`cwd` / `defaultCwd`、`shell` / `defaultShell`、および `timeout` / `defaultTimeout`。期間（duration）はミリ秒に正規化されます。両方の表記が指定された場合は `default*` の値が優先されます。環境変数マップはマージされ、重複キーについては `defaultEnv` が優先されます。

`config.set()` は状態を変更する前に更新全体を検証し、環境変数キーをマージし、呼び出し元のオブジェクトは変更しません。`config.get()` はプレーンな設定データのスナップショットを返します。後続のコマンドは、`encoding`、`maxBuffer`、および非ゼロ終了ポリシーを含む独自の解決済みデフォルト値を受け取ります。実行中のコマンドは元のスナップショットを保持し、派生エンジンは接続を共有しながら独自のデフォルト値を保持します。

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ timeout: '30s', env: { APP_ENV: 'development' } });
try {
  engine.config.set({ timeout: '10s', encoding: 'utf8', maxBuffer: 1024 * 1024 });
  const result = await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

アダプター設定はエンジンの構築時に固定されます。`config.set({ adapters: ... })` は更新の一部でも適用される前に拒否されます。接続プール、クラスター ID、またはトランスポートポリシーを変更するには、必要なアダプター設定で新しいエンジンを作成してください。`config.set()` が共有接続を暗黙的に再構成することはありません。コマンド単位の設定は `.with()` および `execute()` から引き続き利用できます。

### 正確な API ペイロード {#exact-api-payloads}

キャプチャされた出力は、デフォルトで秘匿（リダクション）されます。構造化された API データを扱う場合は、コマンドごとに `redactOutput: false` スナップショットを使用してください。これにより、正確な `stdout`、`stderr`、`stdall` およびデコードされた JSON が保持されます。エラーオブジェクト、診断イベント、進捗メッセージでは認証情報のマスキングが維持されます。親エンジンは既存のデフォルト設定を保持します。ネイティブプロセスストリームおよび呼び出し元が提供した書き込み可能な出力先には、元のバイト列がそのまま渡されます。

```typescript
import { $ } from '@xec-sh/core';

const response = await $.with({ redactOutput: false })`docker inspect my-app`;
const containers = response.json<unknown[]>();
console.log(containers.length);
```

リダクションは診断用の変換であり、スキーマバリデータではありません。たとえば、`token` という名前の JSON フィールドは認証情報である場合もあれば、アプリケーションデータである場合もあり、Xec はその意味を推測できません。機械的な判定には正確なペイロードモードを使用し、API 境界でデコードされた値を検証し、診断に必要なフィールドのみをログに出力してください。リダクションされていない Docker インスペクション出力全体を出力しないでください。環境の認証情報が含まれている可能性があります。

### メソッド {#methods}

#### execute() {#execute}

完全に指定された `Command` オブジェクトを直接実行します。これは最も低レベルなエントリーポイントであり、他のすべての実行メソッドが最終的に呼び出すメソッドです。

`execute(command: Command): Promise<ExecutionResult>`

**パラメータ:**
- `command` - `Command` オブジェクト（[型定義](./types.md) を参照）。最低限 `command: string` が必要です。

**戻り値:** `Promise<ExecutionResult>` — `ProcessPromise` ではなく通常の Promise です。ここでは `.nothrow()` / `.pipe()` / `.timeout()` のチェーンは利用できません。これらは後述のタグ付きテンプレートおよび `.exec()` 形式に属します。

**例:**
```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
const result = await engine.execute({ command: 'ls -la' });
console.log(result.stdout);
```

`Command` オブジェクトの代わりに生の文字列を渡しても動作しません。アダプターは `command.command` を読み取るため、文字列では `undefined` となり呼び出しが失敗します。すでに文字列として持っているコマンドを実行する場合は、代わりに完全な `ProcessPromise` を返す `$.exec(command, options)` を使用してください。

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec('ls -la').nothrow();
```

#### ssh() {#ssh}

SSH ホストをターゲットにします。単なる `ExecutionEngine` ではなく `SSHExecutionContext` を返します。以下のエンジン機能一式に加えて、SSH 専用メンバー（`.tunnel()`、`.reverseTunnel()`、`.uploadFile()`、`.downloadFile()`、`.uploadDirectory()`）を備えています。

`ssh(target: string | Omit<SSHAdapterOptions, 'type'>): SSHExecutionContext`

**パラメータ:**
- `target` - `[user@]host[:port]` の短縮表記、またはオプションオブジェクト（フィールド名は `user` ではなく `username` である点に注意してください）

**戻り値:** `SSHExecutionContext`

**例:**
```typescript
import { $ as engine } from '@xec-sh/core';

const sshEngine = engine.ssh('deploy@server.example.com');
await sshEngine`uptime`;

// With detailed target
const sshEngine2 = engine.ssh({
  host: 'server.example.com',
  username: 'deploy',
  port: 2222,
  privateKey: '/path/to/key'
});
```

#### docker() {#docker}

Docker コンテナをターゲットにするか、Fluent API を使用してコンテナ操作を構築します。

`docker(container: string): ExecutionEngine;`

`docker(options: Omit<DockerAdapterOptions, 'type'>): ExecutionEngine;`

`docker(): DockerFluentAPI;`

**パラメータ:**
- `container` - コンテナ名 / ID、またはオプションオブジェクト。引数を完全に省略すると Fluent API（`.compose()`、`.network()`、`.volume()`、`.swarm()`、`.pull()`、`.ps()` など）が返されます。

**戻り値:** コンテナが指定された場合は `ExecutionEngine`、引数なしで呼び出された場合は `DockerFluentAPI`。

**例:**
```typescript
import { $ as engine } from '@xec-sh/core';

const dockerEngine = engine.docker('my-app');
await dockerEngine`npm test`;

// With detailed target (field is `workdir`, not `workingDir`)
const dockerEngine2 = engine.docker({
  container: 'my-app',
  user: 'node',
  workdir: '/app'
});
```

#### k8s() {#k8s}

Kubernetes Pod をターゲットにするか、`.pod(name)` を通じて構築します。`kubernetes()` というエイリアスはなく、`k8s()` が唯一の表記です。

`k8s(target?: string | Omit<KubernetesAdapterOptions, 'type'>): K8sExecutionContext`

**パラメータ:**
- `target` - `[namespace/]pod[:container]` の短縮表記、オプションオブジェクト、または `.pod(name)` 経由で Fluent にターゲットを構築する場合は省略します

**戻り値:** `K8sExecutionContext`

**例:**
```typescript
import { $ as engine } from '@xec-sh/core';

const k8sEngine = engine.k8s('app-pod');
await k8sEngine`ls /app`;

// With detailed target
const k8sEngine2 = engine.k8s({
  pod: 'app-pod',
  container: 'main',
  namespace: 'production',
  context: 'prod-cluster'
});

// Or reach a pod's extras (portForward, logs, copyTo/copyFrom) explicitly:
const pod = engine.k8s({ pod: 'app-pod', namespace: 'production', context: 'prod-cluster' }).pod('app-pod');
```

#### local() {#local}

ローカル実行コンテキストを作成します。

`local(): ExecutionEngine`

**戻り値:** `ExecutionEngine` - ローカルコンテキストを持つ新しいエンジン

**例:**
```typescript
import { $ as engine } from '@xec-sh/core';

const localEngine = engine.local();
await localEngine`npm install`;
```

#### cd() {#cd}

新しい作業ディレクトリを持つエンジンを派生させます。`~` や相対パスは現在の作業ディレクトリを基準に解決され、元の `engine` は変更されません。

`cd(path: string): ExecutionEngine`

**パラメータ:**
- `path` - ディレクトリパス（絶対パス、相対パス、または `~` 始まり）

**戻り値:** `ExecutionEngine` - 解決された作業ディレクトリを持つ新しいエンジン

**例:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine.cd('/project')`npm run build`;
```

#### env() {#env}

環境変数を設定します。

`env(variables: Record<string, string>): ExecutionEngine`

**パラメータ:**
- `variables` - 環境変数オブジェクト

**戻り値:** `ExecutionEngine` - 環境変数が設定されたエンジン

**例:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .env({ NODE_ENV: 'production' })`npm start`;
```

#### timeout() {#timeout}

実行タイムアウトを設定します。

`timeout(duration: number | string): ExecutionEngine`

**パラメータ:**
- `duration` - ミリ秒、または `'30s'`、`'5m'` などの期間文字列

**戻り値:** `ExecutionEngine` - タイムアウトが設定されたエンジン

**例:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .timeout('60s')`long-running-task`;
```

#### parallel {#parallel}

同時実行数の上限付きで複数のコマンドを実行します。これは呼び出し可能なメソッドではなく**プロパティ**です。`engine.parallel(...)` は例外をスローするため、代わりにいずれかのメソッドを呼び出してください。

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
type ParallelOptions = Parameters<typeof engine.parallel.settled>[1];
const options = { maxConcurrent: 2 } satisfies ParallelOptions;
const results = await engine.parallel.settled(['npm test', 'npm run lint'], options);
console.log(results.succeeded.length, results.failed.length);
```

| メソッド | 結果 |
| --- | --- |
| `all(commands, options?)` | 成功した結果を返し、失敗したコマンドがあれば拒否する |
| `settled(commands, options?)` | 結果を `succeeded` と `failed` にグループ化する |
| `race(commands)` | 最初に完了（settled）したコマンドの結果 |
| `map(items, fn, options?)` | マップされたコマンドのグループ化された結果 |
| `filter(items, fn, options?)` | コマンドが成功した項目の配列 |
| `some(commands, options?)` | 少なくとも 1 つのコマンドが成功したかどうか |
| `every(commands, options?)` | すべてのコマンドが成功したかどうか |

`ParallelOptions.maxConcurrent` は同時に実行するコマンド数の上限を設定します（未設定の場合は無制限）。`ParallelResult` は終了コードによってコマンドを `succeeded` と `failed` に振り分けます。`.nothrow()` が指定されたコマンドが非ゼロで終了した場合、例外はスローされず、`ExecutionResult` を保持したまま `failed` に分類されます。

**例:**
```typescript
import { $ as engine } from '@xec-sh/core';

const { succeeded, failed } = await engine.parallel.settled(
  ['npm test', 'npm run lint', 'npm run type-check'],
  { maxConcurrent: 2 }
);
```

デフォルトの `$` エンジンに対してバッチコマンドを実行する一般的なケースでは、スタンドアロンの `parallel()` エクスポートを使うと短く書けます。

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel(['npm test', 'npm run lint'], { maxConcurrent: 2 });
```

### 実行可能ファイルの検索 {#executable-lookup}

`await $.which(name)` は、選択されたターゲット上で最初に見つかった実行可能ファイルのパスを返します。検索によって存在しないことが確認された場合は `null` を返します。`await $.isCommandAvailable(name)` は同じ観測結果を使用し、真偽値を返します。どちらもキャンセル、タイムアウト、認証失敗、および利用不可能なトランスポートをそのまま伝播します。ターゲットが利用不可能であることは、コマンドが存在しないことの証拠にはなりません。ローカルの Windows では `where.exe` を使用し、POSIX ターゲットではそれぞれのシェルを介して `which` の結果を確認します。いずれの場合も名前はリテラル引数として渡され、リモートトランスポートの失敗が「実行可能ファイルが存在しない」という結果に化けることはありません。

## ProcessPromise API {#processpromise-api}

`` $`cmd` `` および `.exec()` によって返される、チェーン可能で遅延評価される Promise です。`await` されるか、反復処理されるか、`.start()` / `.spawned` / `.child` / `.pid` のいずれかが読み取られるまで何も実行されません。

### プロパティ {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
type ProcessHandle = Awaited<ProcessPromise['spawned']>;
```

`stdout` / `stderr` はここではプロパティでは**ありません**。出力先を設定する設定用メソッド（`.stdout(stream)`、後述）です。実行中のコマンドのライブストリームを読み取るには、`.child.stdout` / `.child.stderr` を使用するか、まず `.spawned` を `await` してください。

### 正確な API ペイロード {#exact-api-payloads-1}

`ProcessPromise` を `await` する際も、同じ[コマンドごとのペイロードポリシー](#exact-api-payloads)を使用します。解決された結果がキャプチャ済みバイト列を所有し、遅延 Promise は実行とストリームの出力先を構成します。

### メソッド {#methods-1}

#### pipe() {#pipe}

コマンドの出力を別の場所（別のコマンド、ストリーム、または関数）へパイプします。

`pipe(target: PipeTarget, ...args: unknown[]): ProcessPromise`

`PipeTarget` は、テンプレートリテラル、コマンド文字列、`Command` オブジェクト、別の `ProcessPromise`、`Transform` または `Writable` ストリーム、行処理関数 `(line: string) => void`、あるいは条件関数 `(result: ExecutionResult) => Command | string | null` を受け付けます。

**例:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

await $`cat file.txt`.pipe($`grep pattern`);
await $`cat file.txt`.pipe(fs.createWriteStream('out.txt'));
```

#### nothrow() {#nothrow}

非ゼロ終了コードで例外をスローしないようにします。

`nothrow(): ProcessPromise`

**例:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.log('File does not exist');
}
```

#### quiet() {#quiet}

出力を抑制します。

`quiet(): ProcessPromise`

**例:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

#### timeout() {#timeout-1}

指定時間経過後にコマンドを失敗させます。

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**例:**
```typescript
import { $ } from '@xec-sh/core';

await $`slow-command`.timeout('5s');
```

#### signal() {#signal}

`AbortSignal` をアタッチします。中断（abort）されるとプロセスが終了され、`await` された呼び出しは汎用的な `AbortError` ではなく `CommandError`（シグナル終了）で拒否されます。

`signal(signal: AbortSignal): ProcessPromise`

**例:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

#### cwd() {#cwd}

この実行の作業ディレクトリを設定します。

`cwd(path: string): ProcessPromise`

**例:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm build`.cwd('/project');
```

#### env() {#env-1}

この実行の環境変数を設定します。

`env(variables: Record<string, string>): ProcessPromise`

**例:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm start`.env({ PORT: '3000' });
```

#### start() {#start}

`await` せずに実行を開始します。コマンドが完了する前に `.child` / `.spawned` / `.pid` が必要な場合に便利です。

`start(): ProcessPromise`

**例:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
```

#### cache() {#cache}

この単一コマンドの結果をキャッシュします。`command + cwd + env + target` でキーが生成されるため、異なるホストやコンテナに対する同じコマンドが衝突することはありません。

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**例:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

#### kill() {#kill}

プロセスおよびそのプロセスが起動したすべてのプロセス（直接の子プロセスだけでなくプロセスツリー全体）を終了させます。

`kill(signal?: NodeJS.Signals): void`

#### stdin {#stdin}

メソッドではなく、書き込み可能なストリームプロパティです。書き込みはバッファリングされ、プロセスが起動されると転送されるため、事前に `.start()` を呼び出す必要はありません。

`readonly stdin: NodeJS.WritableStream`

**例:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
const result = await p;
```

#### lines() {#lines}

出力を行の配列として取得します。

`lines(): Promise<string[]>`

**例:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

#### json() {#json}

前後の空白を取り除いた出力を JSON としてパースします。

`json<T = any>(): Promise<T>`

**例:**
```typescript
import { $ } from '@xec-sh/core';

const data = await $`cat package.json`.json();
console.log(data.name, data.version);
```

#### text() {#text}

前後の空白を取り除いた出力を文字列として取得します。

`text(): Promise<string>`

**例:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
```

#### buffer() {#buffer}

出力を `Buffer` として取得します。`await` されていない `ProcessPromise` に対して直接このメソッドを呼び出すと、すでにデコードされた `stdout` 文字列を再エンコードするため、バイナリ出力に対して**安全ではありません**。コマンドが書き込んだ正確なバイト列を取得するには、代わりに `await` した `ExecutionResult` 上で `.buffer()` を呼び出してください。

`buffer(): Promise<Buffer>`

**例:**
```typescript
import { $ } from '@xec-sh/core';

const lossyBuffer = await $`cat image.png`.buffer();       // not binary-safe
const exactBuffer = (await $`cat image.png`).buffer();     // binary-safe
```

### 非同期イテレーション {#async-iteration}

イテレーションはコンシューマーが 1 行を処理している間、バックプレッシャーを適用します。キャプチャされたコマンド出力には引き続き `maxBuffer` が適用されます。`.nothrow()` が要求されていない限り、通常の非ゼロ終了はすべての出力行が配信された後に報告されます。ループを `break` するとそのコマンドを停止して完了を待機しますが、クリーンアップを確認できなかった場合は成功した停止として報告するのではなく拒否されます。ローカルでのキャンセルは、プロセス終了と出力クリーンアップが確認された後に、結果および `CommandError` 上に `aborted: true` として記録されます。これは、プロセスツリーの停止時に POSIX シグナルなしで終了コード 1 が返されることがある Windows での通常の失敗とは区別されます。ネイティブの終了コードとシグナルはそのまま保持され、シャットダウンハンドラが終了コード 0 で終了した場合でも、中断されたコマンドの `ok` は `false` になります。

`ProcessPromise` は非同期イテラブルであり、コマンドの終了を待つのではなく到達した行を順次ストリーミングします。フォロー（follow）スタイルのコマンドに適した手段です。

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Line:', line);
}
```

## 実行結果 {#execution-result}

`await` された `ProcessPromise`（または `execute()`）が解決する結果オブジェクトです。

```typescript
import type { ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return {
    succeeded: result.ok,
    exitCode: result.exitCode,
    signal: result.signal,
    output: result.stdall,
    durationMs: result.duration,
    metadata: result.toMetadata(),
  };
}
```

## エラーハンドリング {#error-handling}

### ExecutionError と CommandError {#executionerror-and-commanderror}

`ExecutionError` は実行およびアダプターの失敗に対する基底クラスです。メッセージテキストではなく失敗の*理由*で分岐できるように、安定した `kind: FailureKind` と `recoverable` ゲッターを備えています。

```typescript
import type { ExecutionError } from '@xec-sh/core';

type FailureDetails = Pick<ExecutionError, 'kind' | 'code' | 'details' | 'recoverable'>;
```

`CommandError` はコマンドが非ゼロで終了したときに実際にスローされるクラスです。`ExecutionError` を継承し、多くの呼び出し元が参照するフィールドを追加しています。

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
    console.log('Stderr:', error.stderr);
  }
}
```

`FailureKind` の完全な一覧およびその他のエラークラス（`TimeoutError`、`MaxBufferExceededError`、`RetryError`、`AdapterError`、`ConnectionError`、`DockerError`、`KubernetesError`）については、[型定義](./types.md) を参照してください。

## 高度な機能 {#advanced-features}

### コネクションプーリング {#connection-pooling}

SSH 接続はアダプターごとにプールされ、自動的に再利用されます。プールを調整するには、SSH アダプターを直接設定してください。

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300000,     // 5 minutes
        keepAlive: true,
        autoReconnect: true
      }
    }
  }
});

// Connections are reused automatically
for (let i = 0; i < 100; i++) {
  await engine.ssh('server')`echo test`;
}
```

### ストリーム処理 {#stream-processing}

コマンドの終了を待って配列を返す `.lines()` ではなく、非同期イテレータを使用して出力が到達するたびに処理します。

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

ライブストリームへのより低レベルなアクセスには、コマンド開始後に `.child` を使用してください。

```typescript
import { $ } from '@xec-sh/core';

const p = $`tail -f /var/log/app.log`.start();
const handle = await p.spawned;
handle.stdout?.on('data', chunk => console.log('Log:', chunk.toString()));
```

### AbortSignal {#abort-signal}

長時間実行される操作をキャンセルします。コマンドは結果として発生するシグナルによって終了されるため、拒否時のエラーは単なる `AbortError` ではなく `CommandError` になります。

```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after 5 seconds
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

## パフォーマンス特性 {#performance-characteristics}

コマンドの構築は遅延評価されます。派生エンジンはアダプターインスタンスと SSH 接続プールを共有します。`maxBuffer` はキャプチャされる出力に上限を設け、`parallel` は同時実行数制限を提供します。アプリケーションで使用するビルド済みパッケージ、ターゲットシェル、およびトランスポート環境で実行オーバーヘッドを計測してください。接続レイテンシや子プロセスのメモリ使用量は、その環境に依存します。

## 関連ドキュメント {#related-documentation}

- [ProcessPromise](./process-promise.md) - 詳細な ProcessPromise API
- [型定義](./types.md) - TypeScript の型定義
- [設定](../configuration/overview.md) - 設定システム
- [コマンド](../commands/overview.md) - コマンドリファレンス
- [使用例](../scripting/basics/command-execution.md) - 実行例
