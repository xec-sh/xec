---
title: "ストリーミングパターン"
description: "Xec を通じたライブ出力、バックプレッシャー、キャンセル、および境界付き処理"
slug: "/ja/docs/scripting/patterns/streaming"
locale: "ja"
canonicalId: "scripting/patterns/streaming"
canonicalSha256: "3ff4e95adc5648bd"
---

# ストリーム処理パターン {#stream-processing-patterns}

Xec はコマンドの実行とキャンセルを所有し、その出力を Node ストリームや非同期イテレーターに接続して段階的な処理を行えるようにします。

## `.pipe()` の実際の動作 {#how-pipe-actually-behaves}

`ProcessPromise.pipe()` はコマンドの完了を待機し、収集された出力を転送します。コマンドの設定は呼び出す前に行ってください。

```typescript
import { $ } from '@xec-sh/core';

await $`git status --short`.timeout('10s').pipe(process.stdout);
```

ライブ出力が必要な場合は、`.stdout()` と `.stderr()` を設定するか、コマンドの非同期イテレーターを消費するか、`await command.spawned` を通じて読み取り可能なストリームにアクセスしてください。ログを無期限に追跡するコマンドには、タイムアウトまたは `AbortSignal` を使用してください。

## 基本的な出力ストリーミング {#basic-output-streaming}

### コンソールへのストリーミング {#streaming-to-console}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(process.stdout)
  .stderr(process.stderr)
  .timeout('5m');
```

コマンドはプロセスの完了と出力の配信後に解決されます。非ゼロ終了は reject されます。グローバルの出力ストリームは開いたまま維持されます。

### ファイルへのストリーミング {#streaming-to-files}

```typescript
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(createWriteStream('build.log', { flags: 'a' }))
  .stderr(process.stderr)
  .timeout('5m');
```

ローカルアダプターは、指定されたファイル出力先を終了し、その完了を待機します。同時実行されるコマンドには別々の出力先を与えるか、1 つの明示的な所有者を使って書き込みを直列化してください。

## リアルタイムログ処理 {#real-time-log-processing}

### ログのパースとフィルタリング {#log-parsing-and-filtering}

```typescript
import { $ } from '@xec-sh/core';

const command = $`journalctl --user -u worker -o json -f`
  .signal(AbortSignal.timeout(60_000));
for await (const line of command) {
  const event: unknown = JSON.parse(line);
  if (typeof event === 'object' && event !== null && 'MESSAGE' in event) {
    console.log(event.MESSAGE);
  }
}
```

イテレーターはチャンク境界をまたいでも UTF-8 文字と完全な行境界を保持します。JSON パースエラーは伝播します。ループを抜けるとコマンドがキャンセルされ、その完了まで待機します。

### マルチソースのログ集約 {#multi-source-log-aggregation}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const signal = AbortSignal.timeout(30_000);
const readers = hosts.map(async host => {
  for await (const line of $.ssh(`deploy@${host}`)`journalctl --user -n 100`.signal(signal)) {
    console.log(JSON.stringify({ host, receivedAt: new Date().toISOString(), line }));
  }
});
const outcomes = await Promise.allSettled(readers);
const failures = outcomes.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
if (failures.length) throw new AggregateError(failures, 'Log collection failed');
```

各ソースは自身の順序を保持します。マシン間でイベントを再構築する際は、受信タイムスタンプとあわせてソース側のタイムスタンプも記録してください。

## ストリーム変換 {#stream-transformation}

### データ変換パイプライン {#data-transformation-pipeline}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

const command = $`git log --format=%s -100`.timeout('10s');
await pipeline(
  Readable.from(command),
  async function* (lines) {
    for await (const line of lines) yield `[commit] ${String(line)}\n`;
  },
  createWriteStream('commits.log'),
);
```

Node の pipeline は出力先のエラーを伝播し、入力を閉じます。Xec のイテレーターは、関連するプロセスのライフタイムをそのパイプラインに紐付けたまま保持します。

### JSON ストリーム処理 {#json-stream-processing}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await pipeline(
  Readable.from($`journalctl --user -o json -n 100`.timeout('10s')),
  async function* (lines) {
    for await (const line of lines) {
      const event: unknown = JSON.parse(String(line));
      yield JSON.stringify({ receivedAt: new Date().toISOString(), event }) + '\n';
    }
  },
  createWriteStream('events.ndjson'),
);
```

デコードされた各レコードは、そのフィールドを使用する前にアプリケーションのスキーマに対して検証してください。不正な入力は、ソースおよび位置とともに報告してください。

## 進捗の監視 {#progress-monitoring}

### 進捗ストリーム {#progress-stream}

```typescript
import { $ } from '@xec-sh/core';
import { spinner } from '@xec-sh/kit';

const activity = spinner();
let bytes = 0;
activity.start('Building');
try {
  await $`pnpm build`.timeout('5m').stdout(chunk => {
    bytes += Buffer.byteLength(chunk);
    activity.message(`Building · ${bytes} output bytes`);
  });
  activity.stop('Build complete');
} catch (error) {
  activity.error('Build failed');
  throw error;
}
```

パーセンテージは、プロデューサーが意味のある総量を提供する場合にのみ使用してください。出力バイト数は観測されたアクティビティを示します。

## 並列ストリーム処理 {#parallel-stream-processing}

### マルチストリームプロセッサー {#multi-stream-processor}

独立したコマンドの場合、`$.parallel.settled()` は同時実行数の制限、キャンセル、および受け入れられた各コマンドの結果を提供します。1 つのストリームを変換する場合は、次のグループを消費する前に各境界付きグループを await してください。変換の完了順序が入力順序と異なる可能性がある場合は、順序を明示的に保持してください。

## バッファリングとバッチ処理 {#buffering-and-batching}

### バッチストリームプロセッサー {#batch-stream-processor}

```typescript
import { appendFile } from 'node:fs/promises';
import { $ } from '@xec-sh/core';

let batch: string[] = [];
for await (const line of $`git log --format=%H -1000`.timeout('30s')) {
  batch.push(line);
  if (batch.length === 100) {
    await appendFile('commits.txt', batch.join('\n') + '\n');
    batch = [];
  }
}
if (batch.length) await appendFile('commits.txt', batch.join('\n') + '\n');
```

コンシューマーは最大 100 行を保持します。無制限のプロデューサーに対しては、行の長さと出力の保持量にも上限を設けてください。実行エンジンの `maxBuffer` は収集されるコマンド出力の上限を設定し、オーバーフローを報告します。そのキャプチャ予算を超えるバイトストリームには、直接の書き込み可能（writable）ストリーム出力先が適しています。

## ストリームでのエラーハンドリング {#error-handling-in-streams}

### レジリエントなストリームパイプライン {#resilient-stream-pipeline}

プロセスの結果と変換エラーの両方を保持してください。読み取りをリトライする場合は、新しいコマンドと出力先で実行してください。プロデューサーとライターの両方が成功した後にのみ、アトミックなリネームによって完成ファイルを公開してください。部分的な出力ファイルは未完了の状態を保持するべきです。

## 完全なストリーミング例 {#complete-streaming-example}

この有限エクスポートの例では、各ログレコードを検証し、ストリーム全体が成功した場合にのみ出力を公開します。

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { $ } from '@xec-sh/core';

const directory = await mkdtemp(resolve('.log-export-'));
const temporary = join(directory, 'events.ndjson');
let lineNumber = 0;
try {
  await pipeline(
    Readable.from($`journalctl --user -o json -n 1000`.timeout('30s')),
    async function* (lines) {
      for await (const line of lines) {
        lineNumber++;
        const event: unknown = JSON.parse(String(line));
        if (typeof event !== 'object' || event === null || !('MESSAGE' in event)) {
          throw new Error(`Invalid journal event at line ${lineNumber}`);
        }
        yield JSON.stringify(event) + '\n';
      }
    },
    createWriteStream(temporary, { flags: 'wx', mode: 0o600 }),
  );
  await rename(temporary, resolve('events.ndjson'));
} finally {
  await rm(directory, { recursive: true, force: true });
}
```
