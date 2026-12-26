---
sidebar_label: "概要"
title: "ユニバーサル実行エンジン"
description: "Xec のユニバーサルコマンド実行エンジンのアーキテクチャと原則"
slug: "/ja/docs/core/execution-engine/overview"
locale: "ja"
canonicalId: "core/execution-engine/overview"
canonicalSha256: "838ffb2270b8891d"
---

# ユニバーサル実行エンジン {#universal-execution-engine}

実行エンジン（`ExecutionEngine`）は Xec システムの中核であり、多様な環境を横断して統一されたコマンド実行機能を提供します。ローカルプロセス、SSH 接続、Docker コンテナ、Kubernetes Pod を扱うためのユニバーサルな API を備えています。

## コアコンセプト {#core-concepts}

### ユニバーサルな実行 {#universal-execution}

エンジンは環境固有の詳細を抽象化し、同じコードが異なるターゲットシステム上でそのまま動作するようにします：

```typescript
import { $ } from '@xec-sh/core';

// Local execution
await $`ls -la`;

// SSH execution — string shorthand or options object
const remote = $.ssh('user@server.com');           // [user@]host[:port]
// const remote = $.ssh({ host: 'server.com', username: 'user' });
await remote`ls -la`;

// Docker execution
const container = $.docker({ container: 'my-app' });
await container`ls -la`;

// Kubernetes execution — string shorthand or options object
const pod = $.k8s('my-pod');                       // [namespace/]pod[:container]
// const pod = $.k8s({ pod: 'my-pod', namespace: 'default' });
await pod`ls -la`;

// The pod object API: $.k8s().pod(name) returns a K8sPod whose
// commands run via .exec (the pod object itself is not callable)
await $.k8s().pod('my-pod').exec`ls -la`;
```

### エンジンのアーキテクチャ {#engine-architecture}

エンジンはテンプレートリテラルを解析し、コマンドの構築とエスケープを行ったうえで、ターゲット環境用のアダプターへルーティングします：

```mermaid
flowchart TD
    Engine["ExecutionEngine<br/>template literal API · escaping ·<br/>configuration · events"]

    subgraph Adapters["Adapters"]
        Local["Local"]
        SSH["SSH"]
        Docker["Docker"]
        K8s["Kubernetes"]
    end

    Engine --> Local
    Engine --> SSH
    Engine --> Docker
    Engine --> K8s
```

## コマンドのライフサイクル {#command-lifecycle}

### 1. コマンドの構築 {#1-command-building}

コマンドは自動エスケープ機能を備えたテンプレートリテラルを通じて構築されます：

```typescript
const file = "file with spaces.txt";
const dangerous = "'; rm -rf /";

// Safe escaping — each value becomes one POSIX-quoted argument
await $`cat ${file}`;        // cat 'file with spaces.txt'
await $`echo ${dangerous}`;  // echo ''\''; rm -rf /'
```

### 2. コンテキストの設定 {#2-context-configuration}

コマンドに実行コンテキストが付与されます：

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  defaultTimeout: 30_000,
  defaultCwd: '/app',
  defaultEnv: { NODE_ENV: 'production' },
}));
await run`pnpm build`.cwd('/projects/app').env({ DEBUG: 'true' }).timeout(60_000);
```

### 3. アダプターの選択 {#3-adapter-selection}

エンジンは適切なアダプターを自動的に選択します：

```typescript
// Explicit selection via method
const ssh = $.ssh({ host: 'server', username: 'deploy' });

// Automatic selection via options — adapterOptions.type must match adapter
await $.execute({
  command: 'ls',
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' }
});
```

### 4. 実行と結果の処理 {#4-execution-and-result-processing}

```typescript
const result = await $`ls -la`;

// Result contains:
result.stdout;      // Standard output
result.stderr;      // Error output
result.exitCode;    // Exit code
result.ok;          // true when exitCode === 0
result.duration;    // Execution time (ms)
result.startedAt;   // Start time
result.finishedAt;  // Finish time
```

## ProcessPromise API {#processpromise-api}

`ProcessPromise` は、実行制御のための追加メソッドを備えた拡張 Promise です：

### ストリーム管理 {#stream-management}

```typescript
// Output redirection
await $`ls -la`
  .stdout(process.stdout)
  .stderr(process.stderr);

// Interactive mode
await $`npm init`.interactive();

// Quiet mode (no output)
await $`npm install`.quiet();
```

### エラーハンドリング {#error-handling}

```typescript
// Don't throw on error
const result = await $`may-fail`.nothrow();
if (result.exitCode !== 0) {
  console.log('Command failed:', result.stderr);
}

// Retry on failure (engine-level: $.retry() returns a derived engine)
await $.retry({
  maxRetries: 3,
  initialDelay: 1000
})`flaky-command`;
```

### 実行制御 {#execution-control}

```typescript
// Timeout
await $`long-running`.timeout(5000);

// Cancellation via AbortSignal
const controller = new AbortController();
const promise = $`sleep 100`.signal(controller.signal);
setTimeout(() => controller.abort(), 1000);

// Force termination
const proc = $`server`;
setTimeout(() => proc.kill(), 5000);
```

### 結果の変換 {#result-transformation}

```typescript
// Get trimmed text
const text = await $`cat file.txt`.text();

// Parse JSON
const data = await $`cat config.json`.json();

// Array of lines
const lines = await $`ls`.lines();

// Buffer
const buffer = await $`cat binary.dat`.buffer();
```

## パイプ処理 {#piping}

エンジンは Unix ライクなパイプをサポートしています：

```typescript
import { $ } from '@xec-sh/core';

await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`ls -la`.pipe((line: string) => {
  if (line.includes('.txt')) console.log(line);
});
```

## 並列実行 {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const commands = ['pnpm test:unit', 'pnpm test:integration', 'pnpm test:e2e'];
const outcomes = await $.batch(commands, {
  concurrency: 2,
  onProgress: (completed, total) => console.log(`${completed}/${total}`),
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test batch failed');
```

## イベントとモニタリング {#events-and-monitoring}

エンジンはモニタリング用のイベントシステムを提供します：

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

$.on('command:start', ({ command, cwd }) => {
  console.log(`Starting: ${command} in ${cwd}`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed: ${command} (${exitCode}) in ${duration}ms`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

## 結果のキャッシュ {#result-caching}

```typescript
// Cache command results
const data = await $`expensive-operation`.cache({
  ttl: 60000,  // 1 minute
  key: 'operation-result'
});

// Subsequent calls return cached result
const cached = await $`expensive-operation`.cache({
  key: 'operation-result'
});
```

## コンテキスト付き実行 {#contextual-execution}

```typescript
// Create context with settings
const context = $.with({
  cwd: '/app',
  env: { NODE_ENV: 'production' },
  timeout: 30000
});

// All commands in context inherit settings
await context`npm install`;
await context`npm build`;
await context`npm test`;

// Nested contexts — within() is a standalone import, not a $ method
import { within } from '@xec-sh/core';

await within(async () => {
  // $.defaults() inside a within() scope writes to the scope instead of
  // the process-wide engine, so this cwd change doesn't leak outside the
  // callback. $.cd('/project') would not do this — it returns a new
  // engine rather than mutating $, so a bare $.cd(...) statement with a
  // discarded return value has no effect.
  $.defaults({ cwd: '/project' });
  await $`npm install`;
  await $`npm test`;
});
```

## コマンドテンプレート {#command-templates}

```typescript
// Create a template
const gitClone = $.template('git clone {{repo}} {{dir}}', {
  defaults: { dir: '.' },
  validate: (params) => {
    if (!params.repo?.startsWith('http')) {
      throw new Error('Invalid repo URL');
    }
  }
});

// Use the template
await gitClone.execute($, {
  repo: 'https://github.com/user/repo.git',
  dir: '/projects/repo'
});
```

## ユーティリティとヘルパー {#utilities-and-helpers}

### 一時ファイル {#temporary-files}

`$.withTempDir` は新しいプライベートディレクトリ（POSIX ではモード `0700`）を作成し、コールバックが完了したとき（例外がスローされた場合を含む）にクリーンアップします。親ディレクトリを指定するには `dir` オプションを、ディレクトリ名を指定するには `prefix` を使用します。

```typescript
import { $ } from '@xec-sh/core';

await $.withTempFile(async path => {
  await $.writeFile(path, 'temporary data');
  console.log(await $`wc -c ${path}`.text());
});

const repository = 'https://github.com/xec-sh/xec.git';
await $.withTempDir(async directory => {
  await $`git clone --depth 1 ${repository} ${directory}`;
});
```

### ヘルパー関数 {#helper-functions}

パッケージからエクスポートされているスタンドアロンヘルパー：

```typescript
import { echo, glob, sleep, parseDuration } from '@xec-sh/core';

const files = await glob('src/**/*.ts');
echo`Found ${files.length} TypeScript sources`;
await sleep('100ms');
console.log(parseDuration('30s'));
```

### ファイル転送 {#file-transfer}

```typescript
// Between environments: ssh://user@host/path, docker://container:/path
await $.transfer.copy(
  '/local/file.txt',
  'ssh://deploy@server/app/file.txt'
);

// With progress
await $.transfer.sync('/source', 'docker://app:/dest', {
  onProgress: (progress) => {
    console.log(`${progress.transferredBytes}/${progress.totalBytes} bytes`);
  }
});
```

### インタラクティブプロンプト {#interactive-prompts}

インタラクティブプロンプトは `@xec-sh/core` の一部ではなく、独立した TUI/CLI コンポーネントパッケージである `@xec-sh/kit` に含まれています：

```typescript
import { text, confirm, select, password } from '@xec-sh/kit';

const name = await text({ message: 'Enter name:' });
const proceed = await confirm({ message: 'Continue?' });
const option = await select({
  message: 'Choose:',
  options: [{ value: 'dev' }, { value: 'staging' }, { value: 'prod' }],
});
const secret = await password({ message: 'Password:' });
```

## エラーハンドリング {#error-handling-1}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error({ exitCode: error.exitCode, stderr: error.stderr });
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.log('Configuration check failed', result.exitCode);
```

## ランタイムサポート {#runtime-support}

`@xec-sh/core` は Node.js 20+、Bun、および Deno 上で同一の API により動作します。ローカルアダプターは各ランタイムで共通の `node:child_process` API を使用し、キャンセル、ストリーミング、クリーンアップを単一の実装で行います。パッケージをインポートした時点では Node の組み込みモジュールのみが読み込まれ、SSH、Docker、Kubernetes アダプターは初回使用時に遅延ロードされます。

```typescript
import { RuntimeDetector } from '@xec-sh/core';

RuntimeDetector.detect(); // 'node' | 'bun' | 'deno'
```

## パフォーマンスと最適化 {#performance-and-optimizations}

### コネクションプーリング {#connection-pooling}

SSH およびその他のアダプターはコネクションプールを自動的に管理します：

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'server.example.com', username: 'deploy' });
for (const file of ['/srv/app/config.json', '/srv/app/package.json']) {
  await remote`test -r ${file}`;
}
```

### 遅延初期化 {#lazy-initialization}

アダプターは初回使用時にのみ作成されます：

```typescript
// Docker adapter created only here
await $.docker({ container: 'app' })`ls`;
```

### ストリーム処理 {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

await $`generate-report`.stdout(process.stdout);
```

## セキュリティ {#security}

### 自動エスケープ {#automatic-escaping}

テンプレートリテラル内のすべての値は自動的にエスケープされ、展開された各値は厳密に 1 つのシェル引数になります：

```typescript
const userInput = "'; DROP TABLE users; --";
const sql = `SELECT * FROM data WHERE name = ${userInput}`; // plain JS string
await $`mysql -e ${sql}`;
// Safe: the whole -e argument is one escaped token
```

テンプレート内で展開式の周囲を独自の引用符で囲まないでください（`` $`mysql -e "... ${userInput} ..."` ``）。Xec は前後に引用符がない前提の位置に合わせて各値をエスケープするため、エスケープ済みの値を自分で書いた引用符の中に埋め込むと前提と一致しなくなり、`"` を含む値が引用符を早期に閉じてシェルに解釈される可能性があります。代わりに、上記の例のように引数全体を 1 つの展開式として構築してください。

### 機密データのマスキング {#sensitive-data-masking}

マスキングはすべてのアダプターでデフォルトで有効になっており、組み込みパターンに一致するパスワード、トークン、キーはイベントやエラーメッセージ内で `[REDACTED]` に置換されます。設定はアダプターごとに行います：

各組み込みルールには、置換後に何を残すべきかが定義されているため、クレデンシャル周辺の構造が維持されます。以前は `:` と `@` まで消えて `postgres://user[REDACTED]host` となっていましたが、現在では単なる `[REDACTED]` ではなく `PGPASSWORD=[REDACTED]` や `postgres://user:[REDACTED]@host/db` のように出力されます。ユーザーが追加で指定するパターンにはこのような定義済み構造がないため、何を残すかは一致結果から推測されます。

ある名前がシークレットとみなされるかどうかは、大文字・小文字で判定されます。`PASSWORD`、`TOKEN`、`KEY`、`SECRET`、`PWD`、または `APIKEY` を含む**大文字**の識別子は環境変数であるため、位置を問わずマスク対象になります（`PGPASSWORD`、`APIKEY`、`DB_PASSWORD`、`GOOGLE_API_KEY` など）。**小文字**の名前は複合語である必要があります。`db_password` や `stripe_api_key` はマスクされますが、`monkey=banana` や `whiskey=irish` はマスクされません。"key" を含む小文字の単語は通常の英単語であることが多いためです。

大文字側の判定で生じる代償は `MONKEY=` のようなケースですが、実際にそのような名前を書く人はいません。大文字・小文字のどちらの判定も誤った場合のコストは両方向に大きな影響があります。広すぎれば出力を行うあらゆるコマンドの通常の文字列まで書き換えてしまい、狭すぎれば最も一般的なシークレット名の多くを取りこぼすことになります。

設定は使用のたびに読み取られるため、`updateConfig` を通じて `sensitiveDataMasking` を変更すると、次にマスク処理される文字列から即座に有効になります。

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine({
  adapters: {
    local: {
      sensitiveDataMasking: {
        enabled: true,
        patterns: [/password=\w+/gi],
        replacement: '[REDACTED]'
      }
    }
  }
});
```

#### あらかじめ判明している値 {#values-you-already-know}

パターンは形状によってクレデンシャルを認識します。これはテキストについて事前の情報がない場合の最善の推測ですが、推測である以上、見落としが生じます。キー名が付いておらず単独の行に出力されたパスワードは、見た目が通常の出力とまったく同じだからです。

シークレットストアから読み込んだ値やプロンプトで入力された値、復号した値など、値そのものをすでに把握している場合は、`registerSecret` でその値を記録できます。記録した瞬間から、プロセス内のすべてのマスカーが値の一致によってその文字列をマスクします：

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops/secrets/index';

const secrets = new SecretManager();
const password = await secrets.getRequired('pg');
if (!registerSecret(password)) throw new Error('Database credential cannot be safely redacted');
await $`psql -c '\dt'`.env({ PGPASSWORD: password });
```

レジストリはプロセス全体で共有され、追記専用（append-only）です。この仕組みにより、シークレットストアの存在を知らないアダプターの奥深くからスローされたエラーメッセージを含め、このプロセスが出力するあらゆるテキストにその文字列が現れないことが保証されます。また、値のマスキングが停止する隙間は漏洩する隙間になるため、一度登録された値が削除されることはありません。

4 文字未満の値は拒否され、`registerSecret` は `false` を返してその旨を通知します。マスキングはリテラル文字列の置換であるため、たとえば `"ok"` を登録するとあらゆるストリーム内のすべての `ok` が書き換わってしまうためです。シークレットが 1 つも登録されていない場合、このチェックのコストはプロパティを 1 回読み取るだけです。

## async/await との統合 {#integration-with-asyncawait}

エンジンは async/await および Promise API と完全に互換性があります：

```typescript
// Promise chaining
$`npm test`
  .then(result => console.log('Tests passed'))
  .catch(error => console.error('Tests failed'));

// Promise.all
const [test, lint, build] = await Promise.all([
  $`npm test`,
  $`npm run lint`,
  $`npm run build`
]);

// Promise.race
const fastest = await Promise.race([
  $`fetch-from-cache`,
  $`fetch-from-api`
]);
```

## 拡張性 {#extensibility}

### アダプターの登録 {#registering-adapters}

`$.registerAdapter(name, adapter)` は実在するメソッドですが、現時点でアダプター自体を自作することはできません。すべてのアダプターは抽象クラス `BaseAdapter` を継承していますが、これは `@xec-sh/core` からエクスポートされておらず、さらに内部専用の複数クラス（`StreamHandler`、`ProgressReporter`、マスキング用のストリームフィルター）に依存しています。現在、パッケージの外部でカスタムアダプターを実装するためのサポートされた方法はありません。`registerAdapter` は公開の拡張ポイントとしてではなく、4 つの組み込みアダプターが自身を登録するために存在しています。

### イベントリスナー {#event-listeners}

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => console.log({ command: event.command }));
$.on('command:complete', event => console.log({ duration: event.duration, exitCode: event.exitCode }));
await $`node --version`;
```

## 使用例 {#usage-examples}

### CI/CD パイプライン {#cicd-pipeline}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function build(projectDirectory: string) {
  const run = createCallableEngine(new ExecutionEngine({ defaultCwd: projectDirectory }));
  try {
    await run`pnpm install --frozen-lockfile`;
    await run`pnpm build`;
    await run`pnpm test`;
  } finally {
    await run.dispose();
  }
}
```

### データ処理 {#data-processing}

```typescript
async function processLogs() {
  // Get logs from different sources
  const [app1, app2, db] = await $.parallel.all([
    $.docker({ container: 'app1' })`tail -n 1000 /logs/app.log`,
    $.docker({ container: 'app2' })`tail -n 1000 /logs/app.log`,
    $.ssh({ host: 'db-server', username: 'deploy' })`tail -n 1000 /var/log/mysql/error.log`
  ]);
  
  // Process and aggregate
  const errors = [app1.stdout, app2.stdout, db.stdout]
    .flatMap(output => output.split('\n'))
    .filter(line => line.includes('ERROR'));
  
  // Save results
  await $`echo ${errors.join('\n')} > errors-report.txt`;
}
```

### システムモニタリング {#system-monitoring}

`$.parallel.map()` は要素ごとに 1 つのコマンドを構築し、同時実行数の上限付きで実行します。そのコールバックは任意の計算値ではなく `string`、`Command`、または `ProcessPromise` を返す必要があり、メソッド自体もコールバックの戻り値の配列ではなく `ParallelResult` を返します。そのため、サーバーごとに複数の異なるメトリクスを収集して 1 つのオブジェクトにまとめるような場合は、通常の並行マップ処理として実装します：

```typescript
async function monitorSystem() {
  const servers = ['web1', 'web2', 'db1'];

  while (true) {
    const metrics = await Promise.all(
      servers.map(async (server) => {
        const ssh = $.ssh({ host: `${server}.local`, username: 'monitor' });

        const cpu = await ssh`top -bn1 | grep "Cpu(s)"`.text();
        const memory = await ssh`free -m | grep "Mem:"`.text();
        const disk = await ssh`df -h | grep "/dev/sda1"`.text();

        return { server, cpu, memory, disk };
      })
    );

    console.table(metrics);
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
}
```

## まとめ {#conclusion}

ExecutionEngine は、さまざまな環境を横断してコマンドを実行するための強力で柔軟な API を提供します。主な利点は次のとおりです：

- **ユニバーサル性**：すべての環境に対して単一の API を提供
- **セキュリティ**：自動エスケープとデータマスキング
- **パフォーマンス**：コネクションプーリングとキャッシュ
- **利便性**：モダンな JavaScript をサポートする直感的な API
- **拡張性**：アダプターおよびイベントシステム

このエンジンは、複雑な自動化システム、CI/CD パイプライン、インフラ管理ツールを構築するための基盤として機能します。
