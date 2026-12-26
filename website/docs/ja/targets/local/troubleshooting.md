---
sidebar_position: 3
title: "ローカルターゲットのトラブルシューティング"
description: "ローカルコマンド実行における一般的な問題と解決方法"
slug: "/ja/docs/targets/local/troubleshooting"
locale: "ja"
canonicalId: "targets/local/troubleshooting"
canonicalSha256: "be030a803a13e634"
---

# ローカルターゲットのトラブルシューティング {#local-target-troubleshooting}

## コマンドが見つからない {#command-not-found}

デフォルトのシェル設定（`shell: true`）では、存在しないコマンドの実行は JavaScript の例外にはなりません。シェルが起動し、コマンドが見つからずに終了コード 127 で終了します:

```typescript
import { CommandError } from '@xec-sh/core';

try {
  await $`does-not-exist`;
} catch (error) {
  if (error instanceof CommandError) {
    error.exitCode; // 127
    error.stderr;   // "...: does-not-exist: command not found" (wording varies by shell)
    error.message;  // already includes "127 (command not found)"
  }
}
```

`CommandError` は一般的な終了コードを参照してその意味をメッセージに付加するため、よく使われるコード（127、126、137、139 など。全一覧は [後述](#exit-codes)）用の参照テーブルを自作する必要はありません。

```typescript
const path = await $.which('command-name');       // null if not found
await $.env({ PATH: `/usr/local/bin:${process.env.PATH}` })`command-name`;
await $`/usr/local/bin/command-name`;              // full path
```

macOS では、`/opt/homebrew/bin` 配下の Homebrew バイナリが `PATH` にまだ含まれていないケースがよく見られます。また、ダウンロードしたスクリプトは実行前に検疫属性（quarantine attribute）を削除する必要がある場合があります: `` await $`xattr -d com.apple.quarantine ./script.sh` ``。

## パーミッションが拒否された {#permission-denied}

終了コード 126 は、ファイルは存在するものの実行権限がないことを意味します:

```typescript
await $`chmod +x ./script.sh`;
await $`./script.sh`;

// Or invoke the interpreter directly, which doesn't need +x
await $`bash script.sh`;
```

## 作業ディレクトリが存在しない {#working-directory-does-not-exist}

```typescript
import { existsSync, mkdirSync } from 'node:fs';

if (!existsSync('/project')) mkdirSync('/project', { recursive: true });
await $.cd('/project')`npm install`;
```

存在しない `cwd` は事前ではなくプロセスの spawn 時に失敗するため、専用の「不正なディレクトリ」エラーではなく spawn 失敗のエラーとして表面化します。

## シェル構文エラー {#shell-syntax-errors}

Bash 専用の構文（`[[ ]]`、配列など）は `/bin/sh` では失敗します。POSIX 互換の代替手段については [移植性](./shell-config.md#portability) を参照してください。

## 環境変数 {#environment-variables}

コマンドは常に `process.env` を継承し、`env` はその上に追加のキーを重ねます。完全に空の環境でコマンドを開始する方法はありません。

```typescript
await $`echo $HOME`;                            // inherited
await $.env({ MY_VAR: 'value' })`echo $MY_VAR`;  // added
```

期待した変数が設定されていない場合は、シェルの起動処理を生き残っているか確認してください。[スタートアップファイル](./shell-config.md#startup-files) を参照してください。

## バッファとエンコーディング {#buffer-and-encoding}

`maxBuffer` はプロセス全体に対して設定するか、異なる上限が必要なコマンド向けに派生エンジン上で設定します:

```typescript
import { $, configure } from '@xec-sh/core';

configure({ maxBuffer: 100 * 1024 * 1024 });   // every command after this

const generous = $.with({ maxBuffer: 500 * 1024 * 1024 });
await generous`pg_dump mydb`;                   // only this one
```

`encoding` は引き続きエンジンレベルの設定であり、`configure()` を通じて設定します。

`maxBuffer`（デフォルト 10MB）を超過するとプロセスが強制終了され、打ち切り前に収集されたデータを含む `MaxBufferExceededError` で reject されます:

```typescript
import { MaxBufferExceededError } from '@xec-sh/core';

try {
  await $`cat huge-file`;
} catch (error) {
  if (error instanceof MaxBufferExceededError) {
    error.limit;          // bytes
    error.partialStdout;  // output collected before the kill
  }
}
```

`result.stdout` は常にデコードされたテキストであるため、任意のバイト列に対しては損失が生じます。バイナリ出力を扱う場合は、代わりに await した結果の `.buffer()` を読み取ってください。書き込まれた正確なバイト列が返されます:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

## タイムアウト {#timeouts}

コマンドはデフォルトで 30 秒後にタイムアウトします:

```typescript
await $`slow-command`.timeout(0);      // disable
await $`slow-command`.timeout('5m');   // duration string
await $`slow-command`.timeout(300000); // same, in milliseconds

import { TimeoutError } from '@xec-sh/core';

try {
  await $`potentially-slow-command`.timeout(5000);
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
}
```

タイムアウトするとプロセスツリー全体が強制終了されます（後述）。この際、エンジンの作成時に一度だけ設定されるアダプターの `killSignal`（デフォルトは `SIGTERM`）が使用され、ローカル実行では `.timeout(duration, signal)` の第 2 引数は参照されません。

## コマンドとその子プロセスの強制終了 {#killing-a-command-and-its-children}

ローカルコマンドはデフォルトで独自のプロセスグループ内で実行されます。`.kill()` は（直接呼び出し、タイムアウト、または `maxBuffer` 超過のいずれを経由した場合でも）そのグループ全体に加えて、グループから抜けた子孫プロセスにもシグナルを送るため、`sh -c 'node server.js'` のようなシェルラッパーが起動したプロセスを孤児化させることはありません:

```typescript
const p = $`long-running-build`;
process.on('SIGINT', () => p.kill('SIGTERM'));
```

## 終了コード {#exit-codes}

`CommandError.exitCode` には生の終了コードが入ります。一般的なコードについてはエラーメッセージですでに説明されています:

| コード | 意味 |
|------|---------|
| 2 | シェル組み込みコマンドの誤用 |
| 126 | ファイルは見つかったが実行可能ではない |
| 127 | コマンドが見つからない |
| 130 | SIGINT (Ctrl-C) |
| 134 | SIGABRT |
| 137 | SIGKILL（多くの場合 OOM kill） |
| 139 | セグメンテーション違反（segmentation fault） |
| 141 | SIGPIPE（読み取り側が早期にクローズ） |
| 143 | SIGTERM |

## エラーの種類 {#error-types}

| クラス | スローされる条件 |
|-------|-------------|
| `CommandError` | ゼロ以外の終了コード — `.exitCode`、`.signal`、`.stdout`、`.stderr`、`.command`、`.duration` を保持 |
| `TimeoutError` | `.timeout()` の時間経過 |
| `MaxBufferExceededError` | stdout / stderr が `maxBuffer` を超過 |
| `AdapterError` | プロセスをまったく spawn できなかった（不正な `cwd`、不正なシェルパスなど） |

これらはすべて `ExecutionError` を継承しており、メッセージ文言に依存しない分岐のための安定した `.kind`（例: `'command-failed'`、`'timeout'`）と `.recoverable` フラグを持っています。

```typescript
import { CommandError, TimeoutError } from '@xec-sh/core';

try {
  await $`deploy.sh`;
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
  else if (error instanceof CommandError) { /* ... */ }
  else throw error;
}
```

`.nothrow()` を使用すると例外のスローを完全にスキップできます:

```typescript
const result = await $`deploy.sh`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## コマンドのデバッグ {#debugging-a-command}

実行されるすべてのコマンドをエコー出力します:

```typescript
$.verbose = true; // writes "$ <command>" to stderr, credentials masked
```

`result.stdall` は stdout と stderr を実際に到着した順序でマージしたものを返します。個別の `stdout`/`stderr` 文字列では失われてしまう「どのステップがどの行を出力したか」が重要な場合に便利です:

```typescript
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

スクリプトが実行するすべての内容をログに記録するなど、コマンドのライフサイクルイベントをリッスンします:

```typescript
$.on('command:start', ({ command, cwd }) => console.log('>', command, cwd));
$.on('command:complete', ({ command, exitCode, duration }) =>
  console.log('<', command, exitCode, `${duration}ms`));
$.on('command:error', ({ command, error }) => console.error('!', command, error));
```

失敗したコマンドのエラーメッセージにはすでに呼び出し元の場所（`at file.ts:42`）が含まれているため、独自のコールスタック追跡を構築する必要はありません。

完了を待つのではなく実行中にコマンドを監視する必要がある場合は、[ライブプロセスへのアクセス](./overview.md#live-process-access) を参照してください。`.spawned`、`.child`、`.pid` により、完了を待たずに実際の stdout / stderr ストリームと PID を取得できます。

## 関連ドキュメント {#related-documentation}

- [ローカルターゲットの概要](./overview.md) - ローカル実行の基本
- [シェル設定](./shell-config.md) - シェルのセットアップとクォート処理
- [エラーハンドリング](../../scripting/patterns/error-handling.md) - エラーハンドリングのパターン
- [デバッグガイド](../../guides/development/debugging.md) - 高度なデバッグ手法
