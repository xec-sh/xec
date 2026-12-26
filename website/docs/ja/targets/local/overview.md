---
sidebar_position: 1
title: "ローカルターゲットの概要"
description: "ローカルでのコマンド実行とシェル環境の管理"
slug: "/ja/docs/targets/local/overview"
locale: "ja"
canonicalId: "targets/local/overview"
canonicalSha256: "5dce1d8c754fe0a2"
---

# ローカルターゲットの概要 {#local-target-overview}

ローカルターゲットは、Node、Bun、および Deno でサポートされている `node:child_process` API を介して、スクリプトを実行しているマシン上で直接コマンドを実行します。これはデフォルトのターゲットであり、使用するための設定は不要です。

```typescript
import { $ } from '@xec-sh/core';

const greeting = await $`echo "Hello, World!"`.text();
console.log(greeting); // "Hello, World!"
```

## ターゲット設定 {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash   # optional: path to a shell binary, or false to skip the shell
    env:
      NODE_ENV: development
    cwd: /project
```

すべてのフィールドはオプションです。`local` では `timeout`、`encoding`、`maxBuffer`、`throwOnNonZeroExit` も指定できます。`shell` には真偽値または単一の実行可能ファイルへのパスを指定します（追加の引数を含めることはできません。[シェル設定](./shell-config.md) を参照してください）。

## 実行モデル {#execution-model}

`LocalAdapter` は、Node、Bun、および Deno 全体で単一のプロセス実装を使用します。ランタイムは、スクリプトを起動する実行可能ファイルによって選択してください。Xec 0.12 では `preferBun` と `forceImplementation` が削除されました。個別の Bun パスではキャンセルおよび出力の完全な契約が実装されていなかったためです。

OS レベルのオプションはエンジン作成時に設定します:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,
      gid: 1000,
      killSignal: 'SIGTERM',
      forceKillAfterDelay: 1000,
    },
  },
});
```

`uid` と `gid` は Unix で適用されます。キャンセル、プロセスツリーの終了、出力の上限、および完了処理は、サポートされているすべてのランタイムで同じライフタイムを使用します。完了したローカルキャンセルは、ネイティブの終了コードやシグナルとは独立して `aborted: true` を報告します。

## 環境変数 {#environment-variables}

コマンドは `process.env` を継承し、`env` として渡されたものはすべてキー単位でその上に重ねられます。完全に空の環境でコマンドを実行する方法はありません。

```typescript
await $`echo $HOME`; // current HOME

await $.env({ NODE_ENV: 'production' })`npm run build`; // persists on the returned engine

await $.with({ env: { DEBUG: 'app:*' } })`node app.js`; // this command only
```

## 作業ディレクトリ {#working-directory}

```typescript
$.pwd();                       // directory the engine currently uses
const proj = $.cd('/project'); // returns a new engine rooted there
await proj`npm install`;

await $`pwd`.cwd('/tmp'); // override for a single command -> /tmp

import { within } from '@xec-sh/core';
await within('/project', async () => {
  await $`npm install`;
  await $`npm test`;
}); // reverts afterward
```

## 出力の読み取り {#reading-output}

```typescript
const result = await $`ls -la`;
result.stdout;  // string
result.stderr;  // string
result.stdall;  // stdout and stderr merged in the order they arrived
result.exitCode;
result.ok;      // exitCode === 0 && no signal
```

保留中のコマンドで直接利用できる便利なリーダーメソッドです:

```typescript
await $`echo hi`.text();          // trimmed stdout
await $`echo '{"a":1}'`.json();
await $`printf 'a\nb\n'`.lines(); // ['a', 'b']
```

バイナリ出力には、`await` された結果の `.buffer()` が必要です。これは再エンコードされた文字列ではなく、書き込まれた正確なバイト列を返します:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

長時間実行されるコマンドを実行中に行単位でストリーミングします:

```typescript
for await (const line of $`tail -f app.log`) {
  console.log(line);
}
```

別のコマンドやストリームにパイプします:

```typescript
await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`npm install`.pipe(process.stdout);

import { createWriteStream } from 'node:fs';
await $`echo content`.pipe(createWriteStream('output.txt'));
```

入力を提供します:

```typescript
await $.with({ stdin: 'hello\n' })`cat`;

import { createReadStream } from 'node:fs';
await $.with({ stdin: createReadStream('input.txt') })`wc -l`;
```

## ライブプロセスへのアクセス {#live-process-access}

`` $`cmd` `` は遅延評価されます。`await` されるか、開始されるか、以下のライブアクセサのいずれかが読み取られるまで何も実行されません。

```typescript
const p = $`sleep 100`;
p.start(); // begins running, without awaiting

const handle = await p.spawned; // resolves once the process exists
p.pid;     // process id (starts the command if it hasn't already)
p.child;   // ProcessHandle: pid, stdin, stdout, stderr, kill()

p.stdin.write('input\n'); // writable immediately; buffered until the process exists
p.stdin.end();

p.kill('SIGTERM'); // signals the whole process tree, not just the direct child
await p.nothrow();
```

POSIX では、コマンドはデフォルトで独自のプロセスグループ内で実行され（オーバーライドされない限り `detached: true`）、`.kill()` はそのグループとそこから抜けたすべての子孫プロセスにシグナルを送信します。`sh -c 'node server.js'` のようなシェルラッパーが起動したプロセスを孤立させることはありません。

## タイムアウト {#timeouts}

```typescript
await $`npm install`.timeout(60000);
await $`npm install`.timeout('60s');
```

コマンドはデフォルトで 30 秒後にタイムアウトします。タイムアウトすると `TimeoutError` で拒否され、アダプターの `killSignal`（デフォルトは `SIGTERM`、上記のように構築時に設定）を使用してプロセスツリーを強制終了します。

## エラー {#errors}

非ゼロの終了コードは、デフォルトで `CommandError`（`exitCode`、`signal`、`stdout`、`stderr`、`command`、`duration`）をスローします。コマンドごとに `.nothrow()` でオプトアウトできます:

```typescript
const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

終了コードの意味やよくある失敗については、[トラブルシューティング](./troubleshooting.md) を参照してください。

## 関連ドキュメント {#related-documentation}

- [シェル設定](./shell-config.md) - シェルの選択、クォート処理、方言
- [ローカルトラブルシューティング](./troubleshooting.md) - よくある問題と解決策
- [実行エンジン](../../core/execution-engine/overview.md) - コア実行アーキテクチャ
- [ローカルアダプター API](../../core/execution-engine/adapters/local-adapter.md) - API リファレンス
