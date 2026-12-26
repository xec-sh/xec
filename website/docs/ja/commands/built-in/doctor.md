---
title: "doctor"
description: "xec が実行される環境をチェックする"
slug: "/ja/docs/commands/built-in/doctor"
locale: "ja"
canonicalId: "commands/built-in/doctor"
canonicalSha256: "07f9e1d93c9c7ca7"
---

# doctor {#doctor}

`xec` が実行されようとしているマシンとプロジェクトの状態をレポートします。

## 構文 {#synopsis}

```bash
xec doctor [options]
```

## 説明 {#description}

このコマンドが報告する項目は、すべて別の場所で分かりにくい失敗を引き起こす原因となってきたものです。起動していない Docker デーモン、`.ts` タスクが依存する型除去（type stripping）機能に対して古すぎる Node、プロジェクトが存在しないディレクトリ、リポジトリに誤ってコミットされそうなシークレットストアなどが挙げられます。これらは使用するその瞬間に、タイムアウトや spawn 失敗、原因から遠く離れたパースエラーなど、たまたま最初に遭遇した操作の言葉でエラーを発生させます。

スタックトレースから原因を逆算するよりも、直接確認する方が低コストです。マシンを直接確認できないエージェントにとっては、処理方法を選択する前に何が利用可能かを知るための唯一の方法でもあります。

## オプション {#options}

- `--deep` - Docker デーモンへの接続および現在の Kubernetes コンテキストの読み取りも行います。設定が不正な場合にどちらもハングする可能性があるためデフォルトでは無効ですが、バイナリの探索やバージョンの問い合わせだけでハングすることはありません。
- `-o, --output <format>` - `text`（デフォルト）、`json`、`yaml`、`csv`

## 使用例 {#examples}

```bash
# Report on this machine and project
xec doctor

# The same report as data
xec doctor -o json

# Use as a precondition
xec doctor && ./deploy.sh
```

## 出力 {#output}

```console
$ xec doctor
✓ Node: 22.18.0 on darwin/arm64
✓ Output: interactive
✓ docker: Docker version 27.4.0, build bde2b89
! kubectl: not found
  Install it if you need it — needed for kubernetes targets.
✓ ssh: OpenSSH_9.8p1, LibreSSL 3.3.6
✓ git: git version 2.49.0
✓ Project: /srv/app/.xec/config.yaml (48 lines)
✓ Secrets: /srv/app/.xec/secrets, excluded from git
```

各チェックには **安定した ID**（`runtime.node`、`tool.docker`、`project`、`secrets`）が付与されており、スクリプトではこれを基準に判定する必要があります。表示名は人間向けであり、文言が変更される場合があります。

```json
{
  "ok": true,
  "failed": 0,
  "warnings": 1,
  "checks": [
    { "id": "runtime.node", "name": "Node", "status": "ok", "detail": "22.18.0 on darwin/arm64" },
    { "id": "tool.kubectl", "name": "kubectl", "status": "warn", "detail": "not found",
      "fix": "Install it if you need it — needed for kubernetes targets." }
  ]
}
```

レポート自体が回答であるため stdout に出力され、末尾の集計結果は他のメッセージと同様に stderr に出力されます。

この出力にシークレット名や値そのものが表示されることはありません。Issue に貼り付ける前に編集して隠さなければならないような診断結果は、診断として適切ではないためです。

## 終了コード {#exit-codes}

- `0` - 失敗したチェックはありません。警告（warning）は失敗にはなりません。警告は常に必要とは限らないものが存在しないことを示すため、クラスターのないマシンで `kubectl` が見つからなくても、`xec doctor && ./deploy.sh` がブロックされることはありません。
- `1` - 1 つ以上のチェックが失敗しました。

## 関連コマンド {#related-commands}

- [new](new.md) - `doctor` が不足していると報告するプロジェクトを作成する
- [secrets](secrets.md) - `doctor` が git から除外されていることを確認するストア
