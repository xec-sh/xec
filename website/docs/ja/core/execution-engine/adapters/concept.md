---
sidebar_label: "コンセプト"
title: "アダプターのコンセプト"
description: "Xec 環境全体で共有される実行、ライフサイクル、結果"
slug: "/ja/docs/core/execution-engine/adapters/concept"
locale: "ja"
canonicalId: "core/execution-engine/adapters/concept"
canonicalSha256: "087d05bf81a3238c"
---

# アダプターのコンセプト {#adapter-concept}

アダプターは実行エンジンを環境に接続します。コマンドは共通の結果、キャンセル、および診断の契約を維持しながら、各アダプターがターゲットに必要なトランスポートとプロセスライフサイクルを所有します。

## アダプターシステムのアーキテクチャ {#adapter-system-architecture}

```mermaid
flowchart TD
    Engine["ExecutionEngine"] --> Base["Shared adapter contract"]
    Base --> Local["Local processes"]
    Base --> SSH["SSH sessions"]
    Base --> Docker["Docker workloads"]
    Base --> Kubernetes["Kubernetes workloads"]
```

## Base Adapter クラス {#base-adapter-class}

`BaseAdapter` は具象アダプター間で共有される内部実装です。コマンドのデフォルト値のマージ、結果の作成、診断情報のマスキング、ストリーム処理の提供を行います。公開パッケージはエンジンと具象アダプタークラスをエクスポートします。通常のコマンド実行にはエンジンを設定してください。

### アダプター設定 {#adapter-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  defaultTimeout: '30s',
  defaultCwd: process.cwd(),
  maxBuffer: 4 * 1024 * 1024,
});
const run = createCallableEngine(engine);
try {
  console.log(await run`node --version`.text());
} finally {
  await engine.dispose();
}
```

## 実行ライフサイクル {#execution-lifecycle}

### 1. アダプターの選択 {#1-adapter-selection}

ターゲット API またはコマンドの型付きアダプターオプションを使用して環境を選択します。通常の `$` コマンドはローカルアダプターを使用します。

```typescript
import { $ } from '@xec-sh/core';

await $.ssh({ host: 'server', username: 'deploy' })`uname -s`;
await $.with({
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' },
})`uname -s`;
await $`node --version`;
```

### 2. コマンドの準備 {#2-command-preparation}

コマンド単位の値はデフォルト値を上書きします。設定メソッドは要求された設定を持つターゲットを返し、共有アダプターリソースを保持します。

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd(process.cwd()).env({ NODE_ENV: 'production' }).timeout('5m');
await build`npm run build`;
```

### 3. 実行 {#3-execution}

エンジンは、コマンド、引数、実行オプションを指定して選択されたアダプターを呼び出します。ローカル実行可能ファイルの場合、`shell: false` は引数を個別の値として保持します。

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec(process.execPath, {
  args: ['--version'],
  shell: false,
  timeout: '5s',
});
console.log(result.text());
```

### 4. 結果の処理 {#4-result-processing}

完了したすべてのコマンドは `ExecutionResult` を返します。その `ok` プロパティは終了コードと終了シグナルの両方を考慮します。

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return { ok: result.ok, exitCode: result.exitCode, signal: result.signal, duration: result.duration };
}
console.log(summarize(await $`node --version`));
```

## アダプターの種類 {#adapter-types}

### LocalAdapter {#localadapter}

ローカルアダプターは OS プロセスとその標準ストリームを所有します。

```typescript
import { $ } from '@xec-sh/core';
await $.local()`node --version`;
```

### SSHAdapter {#sshadapter}

SSH ターゲットは接続の再利用、検証済みホスト ID、ファイル転送、およびトンネルをサポートします。アプリケーションは、設定済みターゲットに認証情報とホスト検証ポリシーをバインドする必要があります。

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh({ host: 'server.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote`uname -s`;
```

### DockerAdapter {#dockeradapter}

コンテナターゲットは既存のコンテナ内でコマンドを実行します。流暢な Docker API はサービスのライフサイクルやイメージビルド操作も公開しています。

```typescript
import { $ } from '@xec-sh/core';
await $.docker('app')`node --version`;
console.log(await $.docker().container('app').status());
```

### KubernetesAdapter {#kubernetesadapter}

Pod とともにクラスターコンテキストと名前空間を固定します。Pod 操作はそのターゲットをコマンド、ログ、ファイルコピー、ポートフォワーディング間で共有します。

```typescript
import { $ } from '@xec-sh/core';
const target = $.k8s({ pod: 'app-0', namespace: 'staging', context: 'staging' });
await target`node --version`;
console.log(await target.pod('app-0').logs({ tail: 20 }));
```

### リモート Docker（SSH 合成経由） {#remote-docker-via-ssh-composition}

SSH ターゲット経由でリモートホスト上の Docker コマンドを実行します。

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh('deploy@server.example.com');
await remote`docker exec app node --version`;
```

## 共通のアダプター機能 {#common-adapter-capabilities}

### ストリーム処理 {#stream-processing}

コマンドを開始する前に出力コールバックをアタッチします。Promise は引き続き `await` 可能であり、最終的な実行結果を保持します。

```typescript
import { $ } from '@xec-sh/core';
await $`npm run build`.stdout(chunk => { process.stdout.write(chunk); });
```

### 機密データのマスキング {#sensitive-data-masking}

ラベルなしの状態で出力に現れる可能性がある認証情報を登録します。共有境界では、診断情報内で登録済みの値と認識された認証情報パターンを使用します。

```typescript
import { registerSecret } from '@xec-sh/core';
const secret = process.env.SERVICE_TOKEN;
if (!secret || !registerSecret(secret)) throw new Error('A valid SERVICE_TOKEN is required');
```

### タイムアウト処理 {#timeout-handling}

アダプターはコマンドの期限、キャンセル、および終了レポートを所有します。

```typescript
import { $, ExecutionError } from '@xec-sh/core';
try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### アダプターイベント {#adapter-events}

エンジン上の型付きイベントをサブスクライブします。

```typescript
import { $ } from '@xec-sh/core';
$.on('command:complete', event => {
  console.log(event.adapter, event.exitCode, event.duration);
});
$.on('ssh:disconnect', event => {
  console.error(event.host, event.reason);
});
await $`node --version`;
```

## 独自アダプターの作成 {#creating-your-own-adapter}

公開メソッド `registerAdapter` はエンジンのアダプター契約を受け付けます。`BaseAdapter` は現在内部実装のままであるため、サードパーティの実装が保護された動作を継承するには公開拡張契約が必要です。コマンドラインクライアントを持つターゲットには、既存のローカルまたは SSH 実行パスを使用してください。新しいパッケージ内アダプターは、共通実装を通じてキャンセル、正確なコマンド結果、認証情報のマスキング、所有リソースのクリーンアップを維持する必要があります。

## リソース管理 {#resource-management}

### 接続プール {#connection-pools}

1 つの SSH アダプターが自身のプールを所有します。互換性のあるホスト、アカウント、認証情報設定をターゲットとするコマンドはそのプールを再利用します。エンジン作成時にその上限を設定してください。

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const engine = new ExecutionEngine({
  adapters: { ssh: { connectionPool: {
    enabled: true, maxConnections: 10, idleTimeout: 60_000, keepAlive: true,
  } } },
});
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

### 遅延初期化 {#lazy-initialization}

ターゲットコンテキストの作成は操作の宛先を記述するものです。その接続は、コマンドまたはターゲット操作が開始されたときに取得されます。トランスポートリソースを閉じられるように、すべての作業を `await` してから所有元のエンジンを破棄してください。

## エラーハンドリング {#error-handling}

### エラーの種類 {#error-types}

リカバリの判断には、エクスポートされたエラークラスと `ExecutionError.kind` を使用してください。実行開始後に接続が失われた場合、リモート操作は結果不明（unknown outcome）になることがあります。

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';
try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode, error.stderr);
  else if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### 対処戦略 {#handling-strategies}

読み取り専用の準備確認コマンドでは、共有の回数制限付きリトライ API を使用できます。状態を変更する操作については、別の試行を決定する前に永続化された結果を確認してください。

```typescript
import { $, retry } from '@xec-sh/core';
await retry(() => $`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`, {
  maxRetries: 3,
  isRetryable: result => [7, 22, 28].includes(result.exitCode),
});
```

## パフォーマンス {#performance}

### アダプターメトリクス {#adapter-metrics}

エンジンイベントからコマンド計測値を収集し、SSH メトリクスイベントからプール計測値を収集します。

```typescript
import { $ } from '@xec-sh/core';
let completed = 0;
let totalDuration = 0;
$.on('command:complete', event => {
  completed++;
  totalDuration += event.duration;
  console.log({ completed, meanDuration: totalDuration / completed });
});
$.on('ssh:pool-metrics', event => { console.log(event.metrics); });
await $`node --version`;
```

### 最適化 {#optimizations}

エンジンを再利用し、並列処理を利用可能なリソースに制限し、出力を宣言されたバッファ制限内に収めてください。アプリケーションの状態および鮮度要件において再利用が有効な観測結果のみをキャッシュしてください。

## まとめ {#conclusion}

共通の実行契約により、アプリケーションは型付きの結果、ライフサイクルの所有権、および診断機能を維持したまま環境を選択できます。その契約を通じて操作を合成し、アプリケーション固有のリカバリ処理はアプリケーション境界にとどめてください。
