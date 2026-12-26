---
title: "Windows とクロスプラットフォームスクリプト"
description: "すべての OS で同一に動作する部分、異なる部分、そして両方で動くコマンドの書き方"
slug: "/ja/docs/targets/local/cross-platform"
locale: "ja"
canonicalId: "targets/local/cross-platform"
canonicalSha256: "114d706312e3c9ee"
---

# Windows とクロスプラットフォームスクリプト {#windows-and-cross-platform-scripts}

Xec は Linux、macOS、Windows 上で動作し、ユニットテストスイートも CI 上の Windows 環境で実行されています。このページでは、Xec が保証できる範囲とできない範囲の境界線を説明します。

要約すると、**Xec はコマンドの結果、クォート処理、ライフサイクルを正規化しますが、シェル構文は選択されたシェルに従います。** コマンドをプログラムと引数の組み合わせとして扱うスクリプトはポータブルです。シェル構文を直接記述するスクリプトの移植性は、その構文自体の移植性に依存します。

## すべてのプラットフォームで同一になる動作 {#what-is-identical-on-every-platform}

以下は Xec 自身の振る舞いであり、プラットフォームによって変化しません：

| | |
|---|---|
| **エスケープ処理** | 展開された値は、中身が何であれ厳密に 1 つの引数としてコマンドに渡されます。どのシェルが使われるかに合わせて、そのシェルが解析できる形式でクォートされます。 |
| **パス** | `cd`、`cwd`、およびすべてのパスオプションは `path.resolve` を通じて合成されるため、ドライブレターが存在するプラットフォームでは自動的に付与されます。 |
| **`glob`** | どの環境でも `/` 区切りのパスを返すため、結果を比較したり、そのまま次のパターンに再利用したりできます。単一の `*` がディレクトリ境界を越えることはありません。 |
| **`lines()` と行イテレーション** | 行は `\n` または `\r\n` で区切られ、行末文字が行の内容に含まれることはありません。 |
| **タイムアウトと `.kill()`** | プロセスおよびそれが起動したすべての子プロセスを終了させます（POSIX ではプロセスグループ、Windows では `taskkill /t` を使用）。 |
| **ストリーム** | `stdout`、`stderr`、`buffer()`、および非同期イテレーションは同じバイト列を配信します。 |
| **終了コードと `ok`** | キルされたプロセスや失敗したプロセスが成功として報告されることは決してありません。 |

## プラットフォームによって決まる動作 {#what-the-platform-decides}

### シェル {#the-shell}

デフォルトの `shell: true` では、コマンドは POSIX 上では `/bin/sh`、Windows 上では `cmd.exe` を通じて実行されます。エスケープ処理もこれに追従し、そのシェルの方言に合わせて値がクォートされるため、保護の仕組みとパーサーは常に一致します。

別のシェルを指定すれば、実行もエスケープもそのシェルに従います：

```javascript
const pattern = 'error';
const file = 'app.log';

// bash on Windows (Git Bash, WSL), with POSIX quoting to match
await $.with({ shell: 'bash' })`grep ${pattern} ${file}`;
```

Xec は Windows 上で bash を自動で探し回ることはしません。たまたまインストールされているものに応じてシェルを選んでしまうと、誰かが Git をインストールした前後で同じマシンの挙動が変わってしまうためです。そのため、デフォルトはプラットフォーム自身のシェルとし、切り替えは明示的に行う設計になっています。

### シェルがコマンドに対して行う処理 {#what-the-shell-does-with-your-command}

ここが移植性の限界であり、どれだけエスケープを行っても変えることはできません：

```javascript
// cmd.exe prints the quotes; its echo does not strip them
await $`echo ${'hello world'}`;   // POSIX: hello world   cmd: "hello world"

// Variable references are spelled differently
await $`echo $HOME`;              // POSIX: expands        cmd: literal $HOME

// Separators, subshells, redirection to a file descriptor
await $`a && b`;                  // sh and cmd.exe support &&
await $`( a; b ) & c`;            // POSIX only

// And the tools themselves
await $`sleep 1`;                 // absent from Windows unless Git Bash is installed
await $`cat f | grep x | tr a-z A-Z`;
```

パーミッションのモードビット（`chmod`）や POSIX シグナルも同じ分類に入ります。Windows にはどちらもないため、`.kill('SIGKILL')` はプロセスを終了させ、シグナルに相当するものがないため `signal` フィールドなしの通常の非ゼロ終了として報告されます。

## 両方で動作するコマンドの書き方 {#writing-commands-that-work-on-both}

### シェルのテキストではなく引数として値を渡す {#pass-values-as-arguments-not-as-shell-text}

これが技術的な要諦のすべてです。プログラムと引数の組はポータブルですが、シェル式はそうではありません。

```javascript
const outputPath = 'report.txt';

// Portable — the value is an argument, escaped for whichever shell runs it
await $`node scripts/report.js ${outputPath}`;

// Not portable — `>` and `$HOME` are the shell's
await $`node scripts/report.js > $HOME/report.txt`;
```

### シェル組み込みコマンドではなくランタイムを使う {#reach-for-the-runtime-instead-of-shell-built-ins}

`echo`、`cat`、`printf`、`test` などで書くような処理は、ランタイム側の同等機能を使えばどこでもまったく同じプログラムとして実行されるため、完全に同一の挙動になります：

```javascript
// Instead of `echo "$SOME_VAR"`
const value = (await $`node -e ${'process.stdout.write(process.env.SOME_VAR ?? "")'}`).stdout;

// Instead of `test -d path && echo yes`
import { existsSync } from 'node:fs';
if (existsSync('reports')) { /* ... */ }
```

ほとんどの場合、そもそもシェルを呼び出す必要すらありません。`node:fs`、`node:path`、および[スクリプトのグローバル変数](../../scripting/basics/execution-context.md)が、これらのコマンドの用途をすでにカバーしています。

### あるいはシェルを明示的に指定する {#or-name-a-shell-and-mean-it}

スクリプトでどうしても POSIX 構文が必要な場合は、その旨を一度明示してください：

```javascript
const sh = $.with({ shell: 'bash' });

await sh`for f in *.log; do gzip "$f"; done`;
```

Windows ではこれにより Git for Windows または WSL の bash が存在することが前提となり、存在しない場合は黙って別の挙動をするのではなく明確に失敗します。

## リモートターゲットはローカルとは異なる {#remote-targets-are-not-local-ones}

SSH、Docker、または Kubernetes のターゲットは**リモート**ホスト上でコマンドを実行するため、問題になるのはあなたのマシンのシェルではなくリモート側のシェルです。Windows から Linux サーバーに対して Xec を実行すれば、相手先が Linux であるため POSIX のセマンティクスで動作します。

## 関連項目 {#see-also}

- [シェル設定](./shell-config.md) — シェルの選択と無効化
- [テンプレートリテラル](../../core/execution-engine/template-literals.md) — 展開とエスケープの仕組み
- [ポータブルスクリプト](../../introduction/portable-scripts.md) — OS ではなく環境をまたいだ移植性と `$target`
