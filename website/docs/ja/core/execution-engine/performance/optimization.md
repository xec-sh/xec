---
title: "パフォーマンス最適化"
description: "キャッシュ、リソース使用量、および実行パフォーマンス"
slug: "/ja/docs/core/execution-engine/performance/optimization"
locale: "ja"
canonicalId: "core/execution-engine/performance/optimization"
canonicalSha256: "54ce636373ddb949"
---

# パフォーマンス最適化 {#performance-optimization}

キャッシュ、効率的なリソース使用、および戦略的なコマンド実行パターンによって、Xec の実行パフォーマンスを最適化します。

## 概要 {#overview}

チューニングを行う前に、コマンドの実行時間とリソース使用量を計測してください。Xec は遅延実行、制限付きの並列バッチ、ターゲット接続プーリング、コマンド単位の結果キャッシュ、およびタスクレベルの依存関係スケジューリングを提供します。これらの仕組みを活用して、ワークフローを小さく観測可能な状態に保ちます。

## コマンドキャッシュ {#command-caching}

### 結果キャッシュ {#result-caching}

エンジンレベルや `$` レベルのキャッシュメソッドはありません。キャッシュはコマンド単位で行われ、await する前に `ProcessPromise` にチェーンして指定します。

```typescript
import { $ } from '@xec-sh/core';

// First call executes and caches; the default TTL is 60000ms
await $`git rev-parse HEAD`.cache({ ttl: 60000 });

// A second call with the same command, cwd, env and target returns the
// cached result instead of running again
await $`git rev-parse HEAD`.cache({ ttl: 60000 });

// Cache with an explicit key, so unrelated commands can share an entry
await $`cat package.json | jq .version`.cache({
  key: 'app-version',
  ttl: 300000,  // 5 minutes
});
```

キャッシュキーは通常、コマンドテキスト、`cwd`、`env`、およびターゲット（ホスト、コンテナ、Pod など）を網羅しているため、異なる 2 つのホスト間でキャッシュ結果が共有されることはありません。`key` を指定するとキャッシュキーを完全に上書きします。`invalidateOn: string[]` には、実行成功時に削除対象となる他のキャッシュキーに一致する glob 形式のパターンを指定します。

### 条件付きキャッシュ {#conditional-caching}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let query: ProcessPromise = $`git show HEAD:package.json`;
if (process.env.CACHE_IMMUTABLE_INPUTS === '1') {
  const revision = (await $`git rev-parse HEAD`.text()).trim();
  query = $`git show ${`${revision}:package.json`}`.cache({ ttl: 60_000 });
}
console.log(await query.json());
```

## リソースプーリング {#resource-pooling}

### プロセスプーリング {#process-pooling}

独立したプロセスの数は `parallel` で制限します。シェルプロセスは状態とコマンド完了の境界を持つため、各コマンドのライフサイクルを明示的に保ってください。

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
if (results.failed.length) throw new AggregateError(results.failed, 'Tool checks failed');
```

### 接続プーリング {#connection-pooling}

SSH 接続は自動的にプールされるため、プールオブジェクトを作成したりドレインしたりする必要はありません。同じターゲットに対して `$.ssh(...)` を繰り返し呼び出すことで再利用が行われます。プールサイズやアイドルタイムアウトはアダプタ全体の設定です。設定の完全な形式については、[接続の再利用](/ja/docs/core/execution-engine/performance/connection-reuse)を参照してください。

```typescript
const server1 = $.ssh({ host: 'server1', username: 'deploy' });
const server2 = $.ssh({ host: 'server2', username: 'deploy' });

await server1`command`;
await server2`command`;
```

## バッチ操作 {#batch-operations}

### コマンドのバッチ処理 {#command-batching}

```typescript
import { $ } from '@xec-sh/core';

const script = 'set -eu\npnpm install --frozen-lockfile\npnpm build\npnpm test\n';
const remote = $.ssh({ host: 'build.example.com', username: 'build' }).cd('/srv/project');
await remote.with({ stdin: script })`sh -s`;
```

### ファイル操作のバッチ処理 {#file-operation-batching}

```typescript
// Batch file operations
async function batchFileOps(operations: Array<{
  action: 'copy' | 'move' | 'delete';
  source: string;
  dest?: string;
}>) {
  const script = operations.map(op => {
    switch (op.action) {
      case 'copy': return `cp ${op.source} ${op.dest}`;
      case 'move': return `mv ${op.source} ${op.dest}`;
      case 'delete': return `rm ${op.source}`;
    }
  }).join('\n');

  const proc = $`bash`;
  proc.stdin.write(script);
  proc.stdin.end();
  return await proc;
}

// Batch remote operations
const remote = $.ssh('server');
await remote`
  cp file1.txt backup/
  mv file2.txt archive/
  rm temp.txt
  chmod 755 script.sh
`;  // Single SSH session
```

## 遅延評価 {#lazy-evaluation}

### 遅延実行 {#deferred-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const checks = [$`node --version`, $`git --version`];
// Constructing a command leaves it pending until it is awaited or started.
const outcomes = await parallel(checks, { maxConcurrent: 2 });
console.log(outcomes.duration);
```

### 条件付き評価 {#conditional-evaluation}

```typescript
import { $ } from '@xec-sh/core';

if (process.env.RUN_TESTS === 'true') await $`pnpm test`;
await $`pnpm build`;
```

## メモリ管理 {#memory-management}

### 大規模データのストリーミング {#streaming-large-data}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const output = createWriteStream('report.json');
try {
  await $`generate-report`.stdout(output);
} finally {
  output.end();
  await finished(output);
}
```

### リソースのクリーンアップ {#resource-cleanup}

```typescript
import { $ } from '@xec-sh/core';

await $.withTempDir(async directory => {
  await $.writeFile(`${directory}/input.txt`, 'temporary input');
  await $`wc -c ${`${directory}/input.txt`}`;
});
```

## プロファイリングとモニタリング {#profiling-and-monitoring}

### パフォーマンスプロファイリング {#performance-profiling}

```typescript
import { $ } from '@xec-sh/core';

const durations: number[] = [];
const record = ({ duration }: { duration: number }) => { durations.push(duration); };
$.on('command:complete', record);
try {
  await $`pnpm build`;
  console.log({ commands: durations.length, totalMs: durations.reduce((a, b) => a + b, 0) });
} finally {
  $.off('command:complete', record);
}
```

### リソースモニタリング {#resource-monitoring}

```typescript
import { $ } from '@xec-sh/core';

const start = process.cpuUsage();
let peakHeap = process.memoryUsage().heapUsed;
const timer = setInterval(() => {
  peakHeap = Math.max(peakHeap, process.memoryUsage().heapUsed);
}, 100);
try {
  await $`pnpm build`;
} finally {
  clearInterval(timer);
  console.log({ peakHeap, parentCpu: process.cpuUsage(start) });
}
```

## 最適化戦略 {#optimization-strategies}

### 並列実行と順次実行 {#parallel-vs-sequential}

```typescript
// Analyze dependencies for optimal execution
class DependencyOptimizer {
  private tasks = new Map<string, {
    command: any;
    dependencies: string[];
  }>();
  
  addTask(name: string, command: any, dependencies: string[] = []) {
    this.tasks.set(name, { command, dependencies });
  }
  
  async execute() {
    const completed = new Set<string>();
    const executing = new Map<string, Promise<any>>();
    
    const canExecute = (name: string) => {
      const task = this.tasks.get(name)!;
      return task.dependencies.every(dep => completed.has(dep));
    };
    
    while (completed.size < this.tasks.size) {
      // Find tasks that can execute
      const ready = Array.from(this.tasks.keys())
        .filter(name => !completed.has(name) && !executing.has(name) && canExecute(name));
      
      // Execute in parallel
      for (const name of ready) {
        const task = this.tasks.get(name)!;
        const promise = task.command.then((result: any) => {
          completed.add(name);
          executing.delete(name);
          return result;
        });
        executing.set(name, promise);
      }
      
      // Wait for at least one to complete
      if (executing.size > 0) {
        await Promise.race(executing.values());
      }
    }
  }
}

// Optimize execution order
const optimizer = new DependencyOptimizer();
optimizer.addTask('fetch', $`git fetch`);
optimizer.addTask('install', $`npm install`, ['fetch']);
optimizer.addTask('build', $`npm run build`, ['install']);
optimizer.addTask('test', $`npm test`, ['build']);
optimizer.addTask('lint', $`npm run lint`, ['install']);  // Can run parallel with build

await optimizer.execute();
```

## ベストプラクティス {#best-practices}

### 推奨事項 ✅ {#dos-}

コマンドイベントを通じて計測を行い、`parallel` で同時実行数を制限し、ターゲットコンテキストを再利用し、大きな出力は所有する出力先へストリーミングしてください。宣言されたすべての入力を含む Xec タスクのキャッシュキーを使用し、結果キャッシュは不変のクエリに限定して適用してください。

### 非推奨事項 ❌ {#donts-}

```typescript
// ❌ Don't create unnecessary processes
for (let i = 0; i < 1000; i++) {
  await $`echo ${i}`;  // 1000 processes!
}

// ❌ Don't buffer large outputs
const huge = await $`cat 10gb-file.txt`;  // OOM risk

// ❌ Don't ignore connection limits
const connections = [];
for (let i = 0; i < 100; i++) {
  connections.push($.ssh('server'));  // Too many connections
}

// ❌ Don't skip cleanup
const temp = await $`mktemp`;
// Missing cleanup
```

## 実装の詳細 {#implementation-details}

`ProcessPromise.cache()` は次のファイルに実装されています。
- `packages/core/src/utils/cache.ts` - 結果キャッシュおよびキー生成
- `packages/core/src/core/process-context.ts` - `ProcessPromise` への `.cache()` の組み込み

専用のリソースプーリングモジュールやプロファイリングモジュールはありません。接続プーリングは SSH アダプタ内に実装されており（[接続の再利用](/ja/docs/core/execution-engine/performance/connection-reuse)を参照）、プロファイリングは上記のようにホストアプリケーション側で行います。

## 関連項目 {#see-also}

- [接続の再利用](/ja/docs/core/execution-engine/performance/connection-reuse)
- [並列実行](/ja/docs/core/execution-engine/performance/parallel-execution)
- [接続プーリング](/ja/docs/core/execution-engine/features/connection-pooling)
- [ストリーミング](/ja/docs/core/execution-engine/features/streaming)
