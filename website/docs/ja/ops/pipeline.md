---
sidebar_position: 3
sidebar_label: "パイプライン"
title: "CI/CD パイプラインエンジン"
description: "Pipeline クラスによる順次および並列ステップ実行"
slug: "/ja/docs/ops/pipeline"
locale: "ja"
canonicalId: "ops/pipeline"
canonicalSha256: "5a4ca4271de47010"
---

# パイプラインエンジン {#pipeline-engine}

依存関係 DAG、マトリックスビルド、条件付き実行、およびリトライを備えたマルチステップの CI/CD パイプラインを定義します。

## 基本的なパイプライン {#basic-pipeline}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .env({ NODE_ENV: 'test' })
  .step('install', { run: 'pnpm install' })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['lint', 'test'] })
  .run();

console.log(result.summary); // { total: 4, passed: 4, failed: 0, skipped: 0 }
```

## 機能 {#features}

### 依存関係 {#dependencies}
ステップは、自身の依存ステップが完了した後にのみ実行されます。

```typescript
import { Pipeline } from '@xec-sh/ops';

await Pipeline.create('build')
  .step('a', { run: 'echo a' })
  .step('b', { run: 'echo b', dependsOn: ['a'] })
  .step('c', { run: 'echo c', dependsOn: ['a'] })  // b and c can run in parallel
  .step('d', { run: 'echo d', dependsOn: ['b', 'c'] }) // waits for both
  .run({}, { concurrency: 2 });
```

### マトリックスビルド {#matrix-builds}
パラメーターの組み合わせごとに同じステップを実行します。マトリックスの値は環境変数になります。バリアントによって異なる Node バージョンやオペレーティングシステムが必要な場合は、コマンド内で対応するランタイムやリモートターゲットを明示的に選択してください。

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('test', {
    run: 'pnpm test',
    matrix: {
      node: ['22', '24'],
      os: ['linux', 'macos'],
    },
  })
  // Creates four parameter combinations on the current executor.
  .run();
```

### コマンド環境 {#command-environment}

デフォルトでは、コマンドはパイプライン、実行（run）、マトリックスバリアント、ステップ、およびコマンドの順で宣言された変数を受け取ります。SSH ターゲットに値を渡すには、ステップの `env` を使用してください。ローカルコマンドはローカルプロセスの環境も継承します。条件関数および関数ステップはローカルで実行され、`ctx.env` を通じてホスト変数を読み取ることができます。

**0.13.0 API** では、ローカルの `Command` オブジェクトに `envMode: 'replace'` が追加されました。指定された場合、そのコマンド自身の `env` のみが子プロセスに渡されます（`env` を省略した場合は空のマップになります）。パイプライン・実行・マトリックス・ステップの変数、エンジンデフォルト、周囲の環境変数、および `preferLocal` による PATH 追加は除外されます。実行可能ファイルを名前で解決する場合は、`PATH` を明示的に指定してください。シェルや起動されたツールが独自の変数を作成する場合があるため、これは OS サンドボックスではなくプロセス入力を制御する仕組みです。リモートアダプターは、SSH セッション、コンテナー、または Pod の環境を消去できると主張する代わりに、置換指定を拒否します。これは YAML タスクのフィールドではなくライブラリコマンドのオプションです。デフォルトのマージ動作は変更されていません。

### 条件付き実行 {#conditional-execution}
実行時の条件に基づいてステップをスキップします。

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('deploy', {
    run: 'pnpm deploy',
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'feature' }); // skipped
```

### リトライ {#retry}
現在のソースでは、実行に移る前にすべてのステップを検証します。試行回数には正の安全な整数を、ステップのタイムアウトにはミリ秒単位の正の整数を、リトライまでの待ち時間には 0 以上の値を指定してください。コマンドの `run.timeout` はステップのタイムアウトより優先され、`'1.5s'` など Core の時間表記も使用できます。コマンド側で 0 を指定すると、そのコマンドの実行時間の制限が無効になります。タイムアウトと待ち時間の上限はいずれも 2,147,483,647 ミリ秒です。

安全に繰り返せる効果を持つステップのみをリトライしてください。このポリシーは失敗したステップを再実行するものであり、先行する不確実なリモート効果を照合するものではありません。

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('e2e', {
    run: 'pnpm test:e2e',
    retry: { maxAttempts: 3, delay: 5000 },
  })
  .run();
```

### エラー時に続行 {#continue-on-error}
失敗が許容される場合にのみ `continueOnError` を使用してください。このオプションを持つステップは、依存ステップが失敗した後でも実行できます。自身の試行が失敗した場合、パイプラインはエラーとともに `continued: true` を記録し、依存関係チェック上はそのステップを成功として扱います。ただし、キャンセルが発生した場合は実行が停止されます。

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('lint', {
    run: 'pnpm lint',
    continueOnError: true,
  })
  .run();
```

### 関数ステップ {#function-steps}
シェルコマンドの代わりに TypeScript 関数を使用します。

```typescript
import * as fs from 'node:fs/promises';
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('validate', {
    run: async (ctx) => {
      const config = JSON.parse(await fs.readFile('config.json', { encoding: 'utf8', signal: ctx.signal }));
      if (!config.version) throw new Error('Missing version');
    },
  })
  .run();
```

## コンテキスト {#context}

条件関数および関数ステップでは、パイプラインコンテキストを利用できます。

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('release')
  .env({ CI: 'true' })
  .step('deploy', {
    run: async (ctx) => {
      console.log(ctx.env['CI']);        // 'true'
      console.log(ctx.branch);        // from run() options
      console.log(ctx.outputs);       // step outputs
    },
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'main', commit: 'abc123' });
```

## 観測可能でキャンセル可能な実行 {#observable-cancellable-execution}

コマンドは非同期の Xec エンジンを使用します。独立したステップグループを並列実行するには、`concurrency` を明示的に設定してください（デフォルトは 1 です）。マトリックスバリアントは所属グループのスロットを共有し、順次実行されます。グラフ全体は実行前に検証され、重複名、不明な依存関係、および循環参照はエラーとなります。

```typescript
import { Pipeline } from '@xec-sh/ops';

const controller = new AbortController();
const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck' })
  .step('tests', { run: 'pnpm test' })
  .run({}, {
    concurrency: 2,
    signal: controller.signal,
    outputLimit: 64 * 1024,
    onEvent: async (event) => {
      // step-start, step-output and step-complete, with timestamps and attempts.
      // Await your journal here: observer failures cancel and reject the run.
      console.log(event);
    },
  });
console.log(result.status); // success | failed | cancelled
```

各ステップはストリームごとに境界付きの UTF-8 出力末尾を保持し、`outputTruncated` は内容が省略されたかどうかを示します。ストリームオブザーバーはバックプレッシャー制御下で全チャンクを受信します。出力が多いコマンドであっても、保持ログが一杯になったという理由だけで失敗することはありません。出力の永続化や機密情報のマスキングは、ホスト側自身のポリシーに従って行ってください。

**現在のソースでは**、失敗したステップより前に宣言された依存ステップへもスキップが伝播します。保持される末尾には完全な文字のみが含まれるため、最後の文字がバイト制限を超える場合は空になることがあります。2 つの出力ストリームはオブザーバーへ並行して通知することがあります。一方のストリームが早期に閉じられた場合でも、ステップの完了は両方のストリームと未処理のコールバックの完了を待機します。最初に発生したオブザーバーエラーによって実行が拒否（reject）されます。

完了通知を受け取るオブザーバーにはスナップショットが渡されます。これを編集しても、記録済みの出力や依存関係のチェックには影響しません。`step-start` オブザーバーの処理完了を待っている間に、コンテキストまたは実行オプションを通じてキャンセルすると、その試行は開始されません。

文字列コマンドはシェルを使用します。`Command` オブジェクトのデフォルトは直接実行であるため、値をデータとして維持する必要がある場合は `{ command: process.execPath, args: ['script.mjs', userInput] }` を使用してください。`execute` にはホスト既存の Xec エンジンを渡すことができます。

ホストが Core の実行結果を完全な形式で返す場合、現在のソースでは終了コードに加えて `ok`、`signal`、`aborted` も確認します。出力ストリームが途中で閉じても、終了シグナルはステップに記録されます。コマンドがキャンセルを報告した場合、ステップをリトライしたり、成功扱いで処理を続行したりすることはありません。`Command` オブジェクト自体の `signal` は、実行開始前、実行中、リトライの待ち時間中を通して有効です。このシグナルで中止を要求すると、該当ステップはキャンセルされますが、独立したステップは引き続き実行できます。

キャンセルを行うと、後続ステップの受け付けを停止し、実行中のエグゼキューターを待機します。関数ステップは `ctx.signal` と協調動作する必要があります。ホストプロセス内部で JavaScript 関数を安全に強制終了することはできないためです。ユーザー作成スクリプトを実行する場合は、下記の別プロセス API を使用してください。リモートキャンセルは SSH チャネルにシグナルを送りますが、デーモン化したリモートジョブやシグナルを無視するリモートジョブが停止したことを保証するものではありません。効果を再試行する前に状態を確認してください。リトライには冪等なステップが必要です。なお、`cache` は予約済みフィールドのままとなっており、実行結果をキャッシュしません。

## 別プロセスでの TypeScript スクリプト実行 {#typescript-scripts-in-a-separate-process}

```typescript
import { Pipeline, prepareScript } from '@xec-sh/ops';

const script = await prepareScript(
  'const result = await $target`uname -s`; console.log(result.stdout);',
  { cwd: process.cwd(), params: { environment: 'staging' } },
);
try {
  const result = await Pipeline.create('inspect')
    .step('script', { run: script.command, timeout: 30_000 })
    .run();
  if (!result.success) throw new Error(result.steps[0]?.stderr);
} finally {
  await script.dispose();
}
```

`prepareScript` は既存のローダーを通じて TypeScript をコンパイルし、呼び出し元プロセス内でソースを評価することなく、Xec 用のコマンドを提供します。スクリプトは `$`、`$target`、`params`、`args`、`argv`、`__filename`、および `__dirname` を受け取ります。`$` はローカルホストを対象とします。`target: { type: 'ssh', host, username, hostKeyChecking: 'strict' }` を指定すると、`$target` はその SSH ホストを対象とし、スクリプトのオーケストレーションおよび JavaScript のファイルシステム操作は引き続きローカルで実行されます。

ソースは `cwd` 配下のプライベートな一時ディレクトリに保持されるため、通常のプロジェクトモジュール解決が可能です。依存関係は事前にインストールされている必要があります。キャンセル時を含め、コマンド完了後は必ず `dispose()` を呼び出してください。ホストがクラッシュした場合、管理者によるクリーンアップが必要な一時ディレクトリが残る場合があります。パラメーターおよび SSH 認証情報はコマンド引数ではなく標準入力（stdin）経由で渡され、認証情報ファイルは作成されません。これはプロセス分離であり、**セキュリティサンドボックスではありません**。スクリプトは起動した OS ユーザーの権限を持ちます。エージェントが作成したコードや信頼できないコードを実行する場合は、外部サンドボックスと別途認可された実行境界が必要です。
