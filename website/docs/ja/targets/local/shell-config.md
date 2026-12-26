---
sidebar_position: 2
title: "シェル設定"
description: "ローカル実行におけるシェルの選択、クォート、およびクロスプラットフォームのコマンドエスケープ"
slug: "/ja/docs/targets/local/shell-config"
locale: "ja"
canonicalId: "targets/local/shell-config"
canonicalSha256: "f9b2c8ac4aa1b460"
---

# シェル設定 {#shell-configuration}

`shell` オプションは、コマンドをシェル経由で実行するかどうか、およびどのシェルを使用するかを制御します。`` $`...` `` テンプレート内に展開されたすべての値は、そのシェルに合わせて自動的にクォートされます。

## `shell` オプション {#the-shell-option}

`shell` の型は `boolean | string` です。

- **`true`（デフォルト）** — Node 組み込みのシェル処理に委譲します（POSIX では `/bin/sh -c "command"`、Windows では `cmd.exe`）。`shell` を未設定にした場合、これが使用されます。
- **文字列** — 単一実行ファイルのパスまたはコマンド名であり、`<shell> -c "command"` として呼び出されます。実行ファイル単体で指定する必要があり、`'/bin/bash -i'` は有効なパスではないため起動時に `ENOENT` で失敗します。追加フラグ用の別フィールドはありません。
- **`false`** — シェルを使用しません。`command` は `argv[0]`、引数は `args` として実行され、パイプ、リダイレクト、`$VAR` 展開は利用できません。

```typescript
await $`ls -la`; // shell: true (default)

await $.shell('/bin/bash')`echo $BASH_VERSION`;
await $.shell('/bin/zsh')`echo $ZSH_VERSION`;

// Skip the shell. This needs args as a separate array, which the template
// literal form can't produce — it always collapses to one command string.
await $.exec('node', { args: ['--version'], shell: false });
```

`.shell(...)` は `$` 上（返されるエンジンに永続化）と、単一の未開始コマンド上（`` $`cmd`.shell('/bin/zsh') `` として開始前に適用）の両方に存在します。

文字列で指定されたシェルは常に `-c` 付きで呼び出されるため、`bash`、`zsh`、`sh`、`dash`、`fish` のようにコマンド文字列に対してそのフラグを受け付けるシェルで動作します。Windows では `cmd.exe` をデフォルト（`shell: true`）のままにしてください。明示的に `shell: 'cmd.exe'` を指定すると `-c` 付きで呼び出されてしまいますが、`cmd.exe` は `/c` を必要とするため `-c` を解釈できず、この方法で文字列シェルとして選択することはできません。

## ターゲットのシェルを設定する {#configuring-a-targets-shell}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash
```

`shellArgs` フィールドは存在しません。設定は `shell` がすべてであり、指定できるのは 1 つの実行ファイルパスのみです。

## 起動ファイル {#startup-files}

文字列シェルは `-c` 経由で非インタラクティブに実行されるため、インタラクティブ／ログイン用の起動ファイルは自動的には読み込まれません。

| シェル | `-c` で読み込まれるファイル |
|-------|------------------|
| bash  | 設定されている場合は `$BASH_ENV`（`.bashrc` や `.bash_profile` ではない） |
| zsh   | `$ZDOTDIR/.zshenv`（`.zshrc` ではない） |
| sh    | なし |

必要なファイルは明示的に読み込んでください。

```typescript
await $.shell('/bin/bash')`source ~/.bashrc && my-alias`;
```

## クォートとエスケープ {#quoting-and-escaping}

`` $`...` `` テンプレート内に展開された値は、実行対象のシェルに合わせてクォートされます。方言（`'posix'`、`'cmd'`、`'powershell'`）はホスト OS ではなく、現在 `.shell(...)` で設定されている内容から解決されます。

```typescript
const userInput = "'; rm -rf /";
await $`echo ${userInput}`; // one literal argument, not executed

await $.shell('pwsh')`echo ${userInput}`; // quoted for PowerShell, even on Linux
```

クォートが防ぐのは *値（value）* インジェクションのみです。*オプション（option）* インジェクションは防げません。`-rf` のような値はどの方言でも正当な引数だからです。攻撃者に制御される可能性がある値がフラグとして解釈されないよう、呼び出し側で明示的な `--` セパレーターを使用してください。

自動エスケープのテンプレートではなく、`$.exec()`、生成されたスクリプト、ログ行などのためにコマンド文字列へ値を自分で組み立ててクォートする場合は、次のようにします。

```typescript
import { quoteForShell } from '@xec-sh/core';

const userInput = process.argv[2] ?? 'hello world';
const safe = quoteForShell(userInput, 'posix');
await $.exec('echo ' + safe);
```

## ポータビリティ {#portability}

`sh` は POSIX 専用であり、配列、`[[ ]]`、ブレース展開などは利用できません。

```typescript
// Fails under /bin/sh
await $.shell('/bin/sh')`[[ -f file ]] && echo exists`;

// Works under any POSIX shell
await $`[ -f file ] && echo exists`;
await $.shell('/bin/bash')`[[ -f file ]] && echo exists`;
```

これらはいずれもデフォルトシェルが `cmd.exe` である Windows では動作しません（`[` も同様です）。OS 間で共通して使える機能と使えない機能については、[Windows とクロスプラットフォームスクリプト](./cross-platform.md) を参照してください。

## 関連ドキュメント {#related-documentation}

- [ローカルの概要](./overview.md) - ローカルターゲットの基本
- [Windows とクロスプラットフォームスクリプト](./cross-platform.md) - すべての OS で同一に動作するもの
- [トラブルシューティング](./troubleshooting.md) - よくあるシェルの問題
