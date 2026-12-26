---
title: "completion"
description: "シェル補完スクリプトを出力する"
slug: "/ja/docs/commands/built-in/completion"
locale: "ja"
canonicalId: "commands/built-in/completion"
canonicalSha256: "3bd9c5f158d005d8"
---

# completion {#completion}

プロジェクト固有の名前を含めたタブ補完を提供します。

## 概要 {#synopsis}

```bash
xec completion <bash|zsh|fish>
```

## 説明 {#description}

サブコマンドの静的な一覧は、補完機能の簡単な半分にすぎず、しかもあまり実用的ではありません。12 個程度の名前なら誰でも 1 週間で覚えられるからです。オペレーターが実際に覚えられないのは、`xec on hosts.<tab>` で入力するホスト名のように、設定ファイル内に記述され、編集するたびに変化するため、生成済みスクリプトには含められない名前です。

そのため、出力されるスクリプトは最小限の実装になっており、Tab キーを押すたびに `xec completion --complete` へ候補を問い合わせます。補完のたびに 1 プロセスを起動するコストはかかりますが、これは現代のあらゆる CLI が採用しているトレードオフです。インストール時に埋め込んだリストは、ホストを 1 つ追加した時点で古くなってしまいます。

## インストール {#installation}

```bash
# bash
xec completion bash >> ~/.bashrc

# zsh — anywhere on $fpath
xec completion zsh > ~/.zfunc/_xec

# fish
xec completion fish > ~/.config/fish/completions/xec.fish
```

## 補完対象 {#what-it-completes}

| 入力プレフィックス | 候補 |
|---|---|
| `xec ` | コマンド名 |
| `xec on `, `in`, `copy`, `logs`, `watch`, `forward` | 設定済みターゲットおよび `local` |
| `xec run ` | 設定済みタスク |

```console
$ xec on <tab>
containers.api   hosts.db-master   hosts.web-1   local

$ xec run <tab>
deploy   migrate
```

プロジェクト外で実行した場合や、設定ファイルをパースできない場合、補完はエラーを報告せずに何も候補を提示しません。Tab キーを押してコマンドラインにスタックトレースが出力されるよりは、何も起きない方がはるかに安全だからです。

## 関連コマンド {#related-commands}

- [config](config.md) - 補完対象のターゲット名やタスク名の取得元
