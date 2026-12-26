---
title: "API リファレンス"
description: "Xec コアおよび CLI パッケージの完全な API リファレンス"
slug: "/ja/docs/api"
locale: "ja"
canonicalId: "api/index"
canonicalSha256: "1abd7afa1e787d4b"
---

# API リファレンス {#api-reference}

## 概要 {#overview}

コア実行エンジン（`@xec-sh/core`）および CLI（`@xec-sh/cli`）パッケージを含む、Xec エコシステムの完全な API リファレンスです。

## パッケージ構成 {#package-structure}

### @xec-sh/core {#xec-shcore}
さまざまな環境にわたって汎用的なコマンド実行を提供するコア実行エンジンです。

- [Execution Engine API](./execution-engine.md) - メイン実行インターフェース
- [Process Promise API](./process-promise.md) - コマンド実行結果
- [型リファレンス](./types.md) - TypeScript 型定義

### @xec-sh/ssh {#xec-shssh}
SSH プロトコル、ホスト鍵の信頼、接続、チャネル、SFTP、およびトンネルを提供します。コアは SSH アダプターにこのパッケージを使用します。コマンドのオーケストレーションではなく接続やチャネルが必要な場合は、直接インポートしてください。

- [SSH の概要](../ssh/overview.md) - 接続の所有権と使用例
- [セキュリティ](../ssh/security.md) - 信頼、暗号技術、および制限事項
- [ssh2 との比較](../ssh/comparison.md) - スコープと API の違い

### @xec-sh/ops {#xec-shops}
CLI が薄いラッパーとして機能する元の運用ライブラリです。デプロイ、パイプライン、ワークフロー、ヘルスチェック、ターゲット検出、シークレットなどを提供します。

- [運用](../ops/index.md) - 概要とエントリーポイント
- [デプロイ](../ops/deploy.md)、[パイプライン](../ops/pipeline.md)、[ワークフロー](../ops/workflow.md)
- [ヘルス](../ops/health.md)、[検出](../ops/discovery.md)、[シークレット](../ops/secrets.md)

### @xec-sh/cli {#xec-shcli}
Xec のコマンドラインインターフェースです。

- [コマンドシステム](../commands/overview.md) - コマンドシステムの概要
- [CLI リファレンス](../commands/cli-reference.md) - 完全な CLI リファレンス
- [設定](../configuration/overview.md) - 設定管理

### @xec-sh/loader {#xec-shloader}
スクリプトの読み込み（TypeScript トランスフォーム、モジュールリゾルバー、REPL、およびウォッチモード）を担当します。`xec run` を通じて使用されますが、直接インポートすることも可能です。

- [最初のスクリプト](../scripting/basics/first-script.md) - スクリプトの実行
- [TypeScript セットアップ](../scripting/basics/typescript-setup.md) - グローバル用の型定義

### @xec-sh/kit {#xec-shkit}
プロンプト、スピナー、テーブル、プログレス、カラーなどのターミナル UI です。スクリプトからは `kit` グローバルとして利用できます。

- [Kit](../kit/index.md) - コンポーネントと使用方法

### @xec-sh/testing {#xec-shtesting}
Docker フィクスチャ管理、kind クラスター、SSH ヘルパーなどのテストユーティリティです。ランタイム上の依存関係はなく、テストスイートからのみ利用されます。

これらの相互依存関係については、[アーキテクチャ](../introduction/architecture.md)を参照してください。

## コアエクスポート {#core-exports}

### メイン関数（`$`） {#main-function-}

```typescript
import { $ } from '@xec-sh/core';

// Template literal syntax
const result = await $`ls -la`;

// With target — string shorthands
const sshResult = await $.ssh('deploy@host:2222')`uptime`;
const k8sResult = await $.k8s('prod/api-pod:sidecar')`ls /app`;
const dockerResult = await $.docker('my-app')`ps aux`;

// With target — full options
const dockerResult2 = await $.docker({ container: 'my-app' })`ps aux`;
```

`$.ssh()` は `[user@]host[:port]` 形式の文字列、またはオプションオブジェクト（`Omit<SSHAdapterOptions, 'type'>`）を受け取ります。`$.k8s()` は `[namespace/]pod[:container]` 形式の文字列、またはオプションオブジェクト（`Omit<KubernetesAdapterOptions, 'type'>`）を受け取ります。`$.docker()` はコンテナ名文字列、オプションオブジェクト、あるいは引数なし（ターゲットにバインドされたエンジンではなく Fluent Docker API を返す）を受け取ります。

### プログラムからの実行 {#programmatic-execution}

`$.run` と `$.raw` はタグ付きテンプレートです。通常の関数として呼び出すこと（`$.run('echo hello')`）は実行前に拒否されます。信頼できるコマンドテキストには `$.exec()` を使用し、明示的な実行ファイル引数には `Command` オブジェクトを使用してください。

```typescript
import { $ } from '@xec-sh/core';

// Full control via a Command object
const result = await $.execute({
  command: 'npm install',
  cwd: '/project',
  timeout: 60000,
});

// Command already assembled in a variable
const cmd = 'echo hello';
await $.exec(cmd);

// Interpolated values represent arguments
const message = 'hello; this remains one argument';
await $`printf '%s\n' ${message}`;
```

### 型定義 {#type-definitions}

```typescript
import type {
  ProcessPromise,
  ExecutionResult,
  Command,
  AdapterType,
  SSHAdapterOptions,
  DockerAdapterOptions,
  KubernetesAdapterOptions,
  CallableExecutionEngine,
  SSHExecutionContext,
  K8sExecutionContext,
  K8sPod,
  DockerOptions,
  RetryOptions,
  PipeTarget,
} from '@xec-sh/core';
```

## クイックリファレンス {#quick-reference}

### 実行メソッド {#execution-methods}

| メソッド | 説明 | 戻り値 |
|--------|-------------|---------|
| `` $`command` `` | テンプレートリテラルによる実行 | `ProcessPromise` |
| `$.execute(command)` | `Command` オブジェクトを実行 | `Promise<ExecutionResult>` |
| `$.ssh(target)` | SSH 実行コンテキスト（短縮文字列またはオプション） | `SSHExecutionContext` |
| `$.docker(container)` | Docker 実行コンテキスト（コンテナ名文字列またはオプションオブジェクト） | `ExecutionEngine` |
| `$.docker()` | Fluent Docker API | `DockerFluentAPI` |
| `$.k8s(target?)` | Kubernetes 実行コンテキスト（短縮文字列、オプション、または空） | `K8sExecutionContext` |
| `$.local()` | ローカル実行コンテキスト | `ExecutionEngine` |
| `$.with(config)` | マージされた設定を持つ派生エンジン | `ExecutionEngine` |

### ProcessPromise メソッド {#processpromise-methods}

| メソッド | 説明 | 戻り値 |
|--------|-------------|---------|
| `.pipe(target)` | コマンド、ストリーム、または関数へ出力をパイプ | `ProcessPromise` |
| `.nothrow()` | 非ゼロ終了時に例外をスローしない | `ProcessPromise` |
| `.quiet()` | 出力を抑制 | `ProcessPromise` |
| `.timeout(ms, signal?)` | タイムアウトを設定 | `ProcessPromise` |
| `.signal(abortSignal)` | AbortSignal をアタッチ | `ProcessPromise` |
| `.cwd(path)` | 作業ディレクトリを設定 | `ProcessPromise` |
| `.env(vars)` | 環境変数を設定 | `ProcessPromise` |
| `.shell(shell)` | シェルを選択（文字列または真偽値） | `ProcessPromise` |
| `.interactive()` | 対話型コマンド用に stdio を継承 | `ProcessPromise` |
| `.stdout(stream)` / `.stderr(stream)` | 出力ストリームをリダイレクト | `ProcessPromise` |
| `.cache(options?)` | 結果をキャッシュ | `ProcessPromise` |
| `.kill(signal?)` | プロセスを終了 | `void` |
| `.text()` | 前後の空白を除去したテキスト出力を取得 | `Promise<string>` |
| `.json()` | JSON 出力をパース | `Promise<T>` |
| `.lines()` | 出力を行の配列として取得 | `Promise<string[]>` |
| `.buffer()` | テキストから再エンコードされた `Buffer` として出力を取得 | `Promise<Buffer>` |

`stdin` はメソッドではなくプロパティ（`NodeJS.WritableStream`）です。また、`ProcessPromise` は非同期イテラブルでもあり、コマンドの完了を待たずに到達した行を順次ストリーミングします（`for await (const line of $`cmd`)`）。`ProcessPromise.buffer()` は既にデコードされた `stdout` 文字列を再エンコードするため、バイナリ出力に対して安全ではありません。コマンドが書き込んだ正確なバイト列を取得するには、await した `ExecutionResult` 上で `.buffer()` を呼び出してください（`(await $`cmd`).buffer()`）。

### アダプターオプション型 {#adapter-option-types}

```typescript
// SSH (programmatic API uses `username`; YAML target config uses `user`)
interface SSHAdapterOptions {
  type: 'ssh';
  host: string;
  username: string;
  port?: number;
  privateKey?: string | Buffer;
  passphrase?: string;
  password?: string;
  sudo?: {
    enabled: boolean;
    password?: string;
    user?: string;
    passwordMethod?: 'stdin' | 'askpass' | 'echo' | 'secure';
  };
}

// Docker
interface DockerAdapterOptions {
  type: 'docker';
  container: string;
  user?: string;
  workdir?: string;
  tty?: boolean;
  runMode?: 'exec' | 'run';
  image?: string;
  volumes?: string[];
  autoRemove?: boolean;
}

// Kubernetes
interface KubernetesAdapterOptions {
  type: 'kubernetes';
  pod: string;
  container?: string;
  namespace?: string;
  execFlags?: string[];
  tty?: boolean;
  stdin?: boolean;
}
```

### Command オブジェクト {#command-object}

`$.execute()` は `Command` を受け取ります：

```typescript
import { $, type Command } from '@xec-sh/core';

const command = {
  command: process.execPath,
  args: ['--version'],
  shell: false,
  cwd: process.cwd(),
  timeout: '10s',
  maxBuffer: 1024 * 1024,
} satisfies Command;
console.log((await $.execute(command)).stdout);
```

## エラーハンドリング {#error-handling}

### エラー型 {#error-types}

`@xec-sh/core` からエクスポートされるエラークラス：

```typescript
import { $ } from '@xec-sh/core';

import {
  ExecutionError,
  CommandError,
  ConnectionError,
  TimeoutError,
  AdapterError,
  DockerError,
  KubernetesError,
  RetryError,
} from '@xec-sh/core';

try {
  await $`command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Stderr:', error.stderr);
  }
}
```

### 失敗の原因 {#why-a-failure-failed}

すべての `ExecutionError` は、安定した機械可読の分類である `kind` と、`recoverable` フラグを保持しています。バージョンやツールによって変化するメッセージテキストではなく、これらの値に基づいて分岐してください。

```typescript
import { $, ExecutionError } from '@xec-sh/core';

import { classifyFailure, isRecoverable, type FailureKind } from '@xec-sh/core';

try {
  await $.docker({ container: 'api' })`./migrate.sh`;
} catch (error) {
  if (error instanceof ExecutionError && error.recoverable) {
    // The daemon went away mid-flight; a fresh connection may succeed.
    console.error('Transport recovery is available:', error.kind);
    // Reconcile the migration outcome before deciding whether to run it again.
  }
}
```

`kind` は `command-failed`、`outcome-unknown`、`timeout`、`connection-lost`、`connection-refused`、`authentication`、`not-found`、`permission-denied`、`invalid-usage`、`host-key-mismatch`、または `unknown` のいずれかになります。`recoverable` として報告されるのは `connection-lost` と `connection-refused` のみです。拒否された認証情報や存在しないコンテナに対してリトライを行ってもエラーが増幅されるだけであり、記録されたものと一致しなくなったホスト鍵はピアがなりすましである可能性があるため、決して自動的にリトライしてはなりません。

`classifyFailure(error)` は、自分でシェル実行したツールからの生の stderr 文字列を含め、スローされたあらゆる値に対して同じルールを適用します。

### 結果パターン {#result-pattern}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow for Result pattern
const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr);
}
```

## 高度な使用方法 {#advanced-usage}

### SSH 接続の再利用 {#ssh-connection-reuse}

SSH アダプターは自動的に接続をプールするため、同じホストに対する繰り返しのコマンドは 1 つの接続を再利用します。管理用の別個のプールオブジェクトはありません：

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh('deploy@server.example.com');

// All of these share a pooled connection
await server`uptime`;
await server`df -h`;
await server`systemctl status app`;
```

### ストリーム処理 {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

// Stream output line by line
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

### 並列実行 {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];

const results = await Promise.all(
  targets.map(host =>
    $.ssh(host)`uptime`.nothrow()
  )
);

results.forEach((result, i) => {
  console.log(`${targets[i]}: ${result.stdout}`);
});
```

`Promise.all` はすべてのコマンドを同時に実行します。`parallel()` は同時実行数の上限を追加し、終了コードに基づいてコマンドを `succeeded` と `failed` に振り分けます。そのため、`.nothrow()` を指定した失敗はバッチ全体を reject するのではなく、`ExecutionResult` として `failed` に格納されます：

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];
const { succeeded, failed } = await parallel(
  targets.map(host => $.ssh(host)`uptime`.nothrow()),
  { maxConcurrent: 5 }
);
```

## 関連ドキュメント {#related-documentation}

- [Execution Engine](./execution-engine.md) - 詳細なエンジン API
- [Process Promise](./process-promise.md) - Promise チェーン API
- [型定義](./types.md) - TypeScript 定義
- [設定](../configuration/overview.md) - 設定システム
- [コマンド](../commands/overview.md) - コマンドリファレンス
- [使用例](../scripting/basics/first-script.md) - 使用例
