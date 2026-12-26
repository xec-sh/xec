---
title: "ストリーミング"
description: "コマンド出力を到着と同時にストリーミングする"
slug: "/ja/docs/core/execution-engine/features/streaming"
locale: "ja"
canonicalId: "core/execution-engine/features/streaming"
canonicalSha256: "3c12b7b63fc80b2c"
---

# ストリーミング {#streaming}

Xec の実行エンジンは、コマンド出力を完了までバッファリングするのではなく到着と同時にストリーミングし、その出力を別のコマンド、行処理関数、または Node.js ストリームへパイプできます。

## 概要 {#overview}

ストリーミング機能 (`packages/core/src/core/process-context.ts`、`packages/core/src/core/pipe-implementation.ts`) は以下を提供します。

- **`for await` によるリアルタイムの行単位反復処理**
- 別のコマンド、行処理関数、`Transform`、または `Writable` への **パイプ操作**
- stdout と stderr の到着順を保持する **結合出力** (`stdall`)
- カスタムストリームパイプラインを構築するための **ライブプロセスへのアクセス** (`.spawned`/`.child`)

## 基本的なストリーミング {#basic-streaming}

### 行単位の反復処理 {#line-by-line-iteration}

```typescript
import { $ } from '@xec-sh/core';

// Stream output in real time, as lines arrive — not buffered until the
// command finishes, which is what makes this useful for a follow like
// `tail -f`
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('LOG:', line);
}
```

これは stdout のみを反復処理します。

### 行コールバック {#line-callbacks}

```typescript
import { $ } from '@xec-sh/core';

await $`long-running-process`.pipe((line: string) => {
  process.stdout.write(`[OUT] ${line}\n`);
});
```

`.stdout((line) => ...)` および `.stderr((line) => ...)` はこのようには動作**しません**。`.stdout()` と `.stderr()` が受け取るのは出力先ストリーム、ストリームモード、またはチャンク単位のコールバックです。行単位にまとめるのは `.pipe(fn)` の方です。

### ファイルへのストリーム出力 {#stream-to-file}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const output = createWriteStream('build.log', { flags: 'a' });
try {
  await $`pnpm build`.stdout(output).stderr(process.stderr);
} finally {
  output.end();
  await finished(output);
}
```

## パイプ操作 {#pipe-operations}

### コマンドパイプ {#command-piping}

```typescript
import { $ } from '@xec-sh/core';

const filtered = $`cat data.json`.pipe($`jq '.items[]'`);
const result = await filtered.pipe($`sort -n`);
console.log(result.stdout);
```

パイプラインの出力先には、遅延実行の `ProcessPromise`、コマンド文字列、コマンドオブジェクト、またはタグ付きテンプレートを指定できます。パイプラインを実行する前に各コマンドを設定してください。完了した結果には出力とメタデータが含まれます。

### 環境横断パイプ {#cross-environment-piping}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'web-1.example.com', username: 'deploy' });
await $`printf %s ${'configuration'}`.pipe(remote`cat > /srv/app/config.txt`);
```

ターゲットは自身のアダプターとオプションを保持します。大容量ファイルやバイナリファイルには転送 API を使用してください。コマンドパイプラインは、アダプターとパイプラインの実装に応じて出力をバッファリングする場合があります。

## Transform ストリーム {#transform-streams}

### データ変換 {#data-transformation}

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

// Wire the transform's own output first — .stdout() hands it the raw
// output, it does not also arrange where the transformed output goes
uppercase.pipe(process.stdout);
await $`echo "hello world"`.stdout(uppercase);  // Outputs: HELLO WORLD
```

同じく `@xec-sh/core` からエクスポートされている `pipeUtils` には、この用途向けの既製変換ストリームがいくつか用意されています。`pipeUtils.toUpperCase()`、`pipeUtils.grep(pattern)`、`pipeUtils.replace(search, replacement)`、および `pipeUtils.tee(...destinations)` (各チャンクをすべての出力先に書き込み、そのまま通過させます) です。

```typescript
import { pipeUtils } from '@xec-sh/core';

const grep = pipeUtils.grep(/ERROR/);
grep.pipe(process.stdout);
await $`cat app.log`.stdout(grep);
```

### 行処理 {#line-processing}

行単位の処理を行う場合は、自前で `Transform` を書くよりも (前述の) `.pipe(fn)` の方がシンプルで、すでに正しく行バッファリングされています。生の `Transform` の `transform()` コールバックは任意のチャンクを受け取るため、その中で `\n` による分割を行うと 1 行が 2 回の呼び出しにまたがって分断される可能性があります。`.pipe(fn)` にはその問題がありません。

```typescript
await $`tail -f app.log`.pipe((line: string) => {
  if (line.includes('ERROR')) {
    console.log(`[${new Date().toISOString()}] ${line}`);
  }
});
```

## マルチストリーム管理 {#multi-stream-management}

### 個別ストリームの処理 {#separate-stream-handling}

```typescript
// Handle stdout and stderr with separate callbacks
await $`npm test`
  .pipe((line: string) => console.log(`✓ ${line}`));
  // .pipe() only attaches to stdout — see stdall below for a
  // stderr-inclusive view
```

stdout と stderr の到着に応じて別々の反応をさせたい場合は、ライブプロセスハンドルから直接読み取ります。

```typescript
const p = $`npm test`;
const handle = await p.spawned;
handle.stdout?.on('data', (chunk) => console.log(`✓ ${chunk}`));
handle.stderr?.on('data', (chunk) => console.error(`✗ ${chunk}`));
await p;
```

### 結合出力 {#combined-output}

```typescript
// stdout and stderr merged in the order they actually arrived — the full
// picture of which step was running when something printed
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

## ログストリーミング {#log-streaming}

### リアルタイムログ {#real-time-logs}

```typescript
// Stream Docker logs (the docker CLI, piped through a line processor)
await $`docker logs -f --tail 100 --timestamps my-container`
  .pipe((line: string) => {
    const [timestamp, ...message] = line.split(' ');
    console.log({ timestamp, message: message.join(' ') });
  });

// Stream Kubernetes logs — K8sPod.follow, reached through .pod()
const stream = await $.k8s({ namespace: 'production' }).pod('my-pod').follow(line => {
  process.stdout.write(`[K8S] ${line}`);
}, { container: 'app' });
try { await stream.completion; } finally { await stream.stop(); }
```

### マルチソースログ集約 {#multi-source-log-aggregation}

```typescript
// Aggregate logs from multiple SSH hosts
async function aggregateLogs(sources: string[]) {
  await Promise.all(sources.map(source =>
    $.ssh(source)`tail -f /var/log/app.log`
      .pipe((line: string) => {
        console.log(`[${source}] ${line}`);
      })
  ));
}

await aggregateLogs(['server1', 'server2', 'server3']);
```

## カスタムパイプラインの構築 {#building-a-custom-pipeline}

コマンドが実行中になると、`.spawned` は実際の Node.js `stdout`/`stderr`/`stdin` ストリームを持つライブの `ProcessHandle` に解決されます。これは、`.pipe()` や `.stdout()` で直接カバーされない処理のために、Node 独自のストリーム API (`pause()`/`resume()`、`pipeline()`、カスタム `highWaterMark` など) へアクセスする手段となります。

```typescript
import { pipeline } from 'stream/promises';
import { createWriteStream } from 'fs';

const p = $`gunzip -c archive.tar.gz`;
const handle = await p.spawned;

await pipeline(
  handle.stdout!,
  createWriteStream('archive.tar')
);

await p;
```

```typescript
// Pause and resume a live stream
const p = $`tail -f /var/log/syslog`;
const handle = await p.spawned;

setTimeout(() => { handle.stdout?.pause(); console.log('paused'); }, 5000);
setTimeout(() => { handle.stdout?.resume(); console.log('resumed'); }, 10000);
```

## ストリームでのエラーハンドリング {#error-handling-in-streams}

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`journalctl --since '5 minutes ago'`.stdout(process.stdout);
} catch (error) {
  throw new Error('Journal stream failed', { cause: error });
}
```

## ベストプラクティス {#best-practices}

### 推奨事項 ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const destination = createWriteStream('output.txt');
try {
  await $`generate-data`.stdout(destination);
} finally {
  destination.end();
  await finished(destination);
}
```

### 禁止事項 ❌ {#donts-}

実行を await する前に出力先を指定してください。完了状態と出力先エラーを追跡し、所有しているストリームは `finally` で解放し、アダプターのバッファリング動作に応じた適切な出力上限を設定してください。返される `ExecutionResult` は完了したコマンドを表します。

## 実装の詳細 {#implementation-details}

ストリーミングは以下のファイルに実装されています。
- `packages/core/src/core/process-context.ts` - 行反復処理 (`for await`)、`.spawned`/`.child`
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()` および `pipeUtils`
- `packages/core/src/types/process-handle.ts` - 統一的なライブプロセスハンドル

## 関連項目 {#see-also}

- [実行 API](/ja/docs/core/execution-engine/api/execution-api)
- [パイプ操作](/ja/docs/core/execution-engine/api/chaining)
- [ファイル操作](/ja/docs/core/execution-engine/features/file-operations)
- [パフォーマンス最適化](/ja/docs/core/execution-engine/performance/optimization)
